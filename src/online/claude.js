/*
 * Gọi Claude của Anthropic bằng khóa của chủ game. Khóa chỉ nằm ở Cloudflare (Secret ANTHROPIC_API_KEY), không bao giờ gửi cho trình duyệt.
 * Tiền: giữ trước mức tốn nhất có thể của câu hỏi rồi mới gọi, gọi xong trả lại phần thừa. Vì vậy nhiều phòng hỏi cùng lúc cũng không vượt mức trong ngày.
 */
import Anthropic from "@anthropic-ai/sdk";
import { CLAUDES, LIMITS, costOf, deskOf, readAi } from "../game/claude.js";
import { log } from "./data.js";

const DAY = 86400e3;
const THINK = 4000; // Claude nghĩ trước khi trả lời, phần nghĩ cũng tính vào max_tokens
const today = () => `claude|${Math.floor(Date.now() / DAY)}`; // đổi lúc 7 giờ sáng Việt Nam

/** Vì sao không gọi được. rest: nghỉ chừng này rồi mới thử lại, để ván sau không phải chờ một lần gọi chắc chắn hỏng. */
const WHY = {
  key: { text: "Khóa Claude không đúng hoặc đã bị xóa.", rest: 10 * 60e3 },
  money: { text: "Tài khoản Claude đã hết tiền. Hãy nạp thêm.", rest: 10 * 60e3 },
  cap: { text: "Đã chạm giới hạn chi tiêu đặt trong Claude Console.", rest: 10 * 60e3 },
  place: { text: "Claude từ chối: khóa không có quyền dùng, hoặc máy chủ đang ở nơi Claude không phục vụ.", rest: 10 * 60e3 },
  model: { text: "Loại Claude này không dùng được nữa. Hãy chọn loại khác.", rest: 10 * 60e3 },
  busy: { text: "Claude đang quá tải.", rest: 60e3 },
  slow: { text: "Claude trả lời quá lâu.", rest: 60e3 },
  net: { text: "Không nối được tới Claude.", rest: 60e3 },
  refuse: { text: "Claude từ chối trả lời câu hỏi này.", rest: 0 },
  empty: { text: "Claude trả lời dở dang.", rest: 0 },
  other: { text: "Claude báo lỗi lạ.", rest: 60e3 },
  day: { text: "Đã dùng hết mức tiêu của hôm nay.", rest: 0 },
};
function whyOf(e) {
  if (e instanceof Anthropic.APIConnectionTimeoutError) return "slow";
  if (e instanceof Anthropic.APIConnectionError) return "net";
  if (e instanceof Anthropic.AuthenticationError) return "key";
  if (!(e instanceof Anthropic.APIError)) return "other";
  // Hết tiền và chạm giới hạn tự đặt đều là lỗi 400, chỉ khác nhau ở câu chữ.
  if (e.status === 402 || /credit balance is too low/i.test(e.message)) return "money";
  if (/reached your (specified )?API usage limits/i.test(e.message)) return "cap";
  if (e.status === 403) return "place";
  if (e.status === 404) return "model";
  return e.status === 429 || e.status >= 500 ? "busy" : "other";
}

const readRows = async (db) => {
  const { results } = await db.prepare("SELECT k, v FROM settings WHERE k IN ('ai', 'ai-state')").all();
  let state = null;
  try { state = JSON.parse(results.find((r) => r.k === "ai-state")?.v || "null"); } catch { /* coi như chưa gọi lần nào */ }
  return { set: readAi(results.find((r) => r.k === "ai")), state };
};
const put = (db, k, v) => db.prepare("INSERT INTO settings (k, v) VALUES (?1, ?2) ON CONFLICT (k) DO UPDATE SET v = ?2").bind(k, JSON.stringify(v));
/** Giữ trước tiền. Không còn đủ trong mức của ngày thì trả về false. */
const hold = async (db, key, n, limit) => !!(await db.prepare(`INSERT INTO tries (k, n, until) SELECT ?1, ?2, ?3 WHERE ?2 <= ?4
  ON CONFLICT (k) DO UPDATE SET n = n + ?2 WHERE n + ?2 <= ?4 RETURNING n`).bind(key, n, Date.now() + 2 * DAY, limit * 1e6).first());
const settle = (db, key, change) => db.prepare("UPDATE tries SET n = MAX(0, n + ?2) WHERE k = ?1").bind(key, change).run();

/** Hỏi Claude một câu. Trả về { text } hoặc { why }. force: quản trị bấm thử, bỏ qua lúc đang nghỉ và công tắc. */
export async function askClaude(env, { prompt, max, effort, force = false, timeout = 25000 }) {
  const db = env.DB;
  const { set: { on, model, limit }, state } = await readRows(db);
  if (!force && (!on || state?.until > Date.now())) return { why: "rest" };
  const key = today();
  const room = max + THINK;
  const held = costOf(model, prompt.length + 100, room); // tiếng Việt không quá một token mỗi chữ cái
  if (!(await hold(db, key, held, limit))) return { why: "day" };
  let why = "";
  let text = "";
  let cost = 0;
  try {
    const client = new Anthropic({ apiKey: String(env.ANTHROPIC_API_KEY).trim(), maxRetries: 0, timeout, ...(env.ANTHROPIC_BASE_URL && { baseURL: env.ANTHROPIC_BASE_URL }) });
    const r = await client.messages.create({ model, max_tokens: room, output_config: { effort }, messages: [{ role: "user", content: prompt }] });
    cost = costOf(model, r.usage.input_tokens, r.usage.output_tokens);
    text = r.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    if (r.stop_reason === "refusal") why = "refuse"; else if (r.stop_reason !== "end_turn" || !text) why = "empty";
  } catch (e) {
    why = whyOf(e);
    console.error("claude", why, e?.status, e?.message);
    if (why === "slow") cost = held; // có thể vẫn bị tính tiền nên không trả lại phần đã giữ
  }
  await settle(db, key, cost - held);
  // Chỉ ghi khi tình hình đổi hoặc lần ghi trước đã lâu, để đỡ tốn lượt ghi.
  if (why !== (state?.why || "") || !state || Date.now() - state.at > 10 * 60e3 || state.until) {
    const rest = why ? WHY[why].rest : 0;
    await db.batch([put(db, "ai-state", { at: Date.now(), why, until: rest ? Date.now() + rest : 0 }),
      ...(rest && why !== state?.why ? [log(db, "error", "", "Claude", WHY[why].text)] : [])]);
  }
  return why ? { why } : { text, cost };
}

/** Trang Quản trị, mục AI. tools: { Bad, say, boss } của worker.js. */
export function aiRoutes({ Bad, say, boss }) {
  const show = async (env) => {
    const { set, state } = await readRows(env.DB);
    const used = (await env.DB.prepare("SELECT n FROM tries WHERE k = ?").bind(today()).first())?.n || 0;
    return { ...set, key: !!env.ANTHROPIC_API_KEY, used: used / 1e6, last: state && { at: state.at, why: state.why ? WHY[state.why]?.text || "" : "" },
      limits: LIMITS, models: Object.entries(CLAUDES).map(([id, m]) => [id, m.name]) };
  };
  return {
    async "GET /api/admin/ai"({ env, me }) { boss(me); return say(200, await show(env)); },
    /** { on?, model?, limit? } */
    async "POST /api/admin/ai"({ db, env, me, body }) {
      boss(me);
      const { set } = await readRows(db);
      const next = { on: body.on ?? set.on, model: body.model ?? set.model, limit: body.limit ?? set.limit };
      if (typeof next.on !== "boolean" || !Object.hasOwn(CLAUDES, next.model) || !LIMITS.includes(next.limit)) throw new Bad(400, "Lựa chọn không hợp lệ.");
      await db.batch([put(db, "ai", next), log(db, "admin", me.user, "Claude", `${next.on ? "Bật" : "Tắt"}, ${CLAUDES[next.model].name}, tối đa ${next.limit} đô la mỗi ngày`)]);
      return say(200, await show(env));
    },
    /** Gọi thử một câu ngắn, đi đúng đường mà các phòng chơi dùng. */
    async "POST /api/admin/ai/try"({ env, me }) {
      boss(me);
      if (!env.ANTHROPIC_API_KEY) throw new Bad(400, "Chưa có khóa Claude trên Cloudflare.");
      const r = await deskOf(env).claude({ prompt: "Viết một câu chào vui, dưới 15 từ, bằng tiếng Việt, cho người sắp chơi game tiệc tùng cùng bạn bè. Chỉ trả về câu đó.", max: 200, effort: "low", force: true, timeout: 9000 });
      return say(200, { ...(await show(env)), text: r.text?.trim().slice(0, 200) || "", error: r.why ? WHY[r.why].text : "" });
    },
  };
}
