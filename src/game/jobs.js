/*
 * Việc chậm mà luật chơi nhờ máy chủ làm (gọi AI, trừ kho đồ ném). Engine gửi sự kiện { t: "job", id, name, data }, phòng chạy runJob
 * rồi trả kết quả vào engine.done(id, kết quả). Thêm loại việc mới thì thêm vào đây, không phải sửa nền online.
 */
import { hasBad } from "./filter.js";
import { HAVE_MAX } from "./config.js";
import { FriendlyError, makePair, makeWords } from "./ai.js";
import { botJobs } from "./bot-ai.js";
import { claudeFor } from "./claude.js";
import { fresh, learn } from "./bot-hoc.js";

const DAY = 86400e3;
const DAILY = 30; // số ván dùng AI miễn phí mỗi ngày cho một mạng hoặc một tài khoản, để một nhóm không dùng hết phần của mọi người
const PAUSE = 10 * 60e3; // AI trục trặc thì cho dùng key riêng trong chừng này rồi thử lại AI miễn phí
const RECENT = 40; // số cặp từ gần đây của mọi phòng, để không gặp lại

const TIRED = "Chưa nghĩ ra từ cho ván này. Đợi một chút rồi chủ phòng bấm lại nhé."; // cả phòng cùng đọc nên không nói chuyện kỹ thuật

/** Lượt miễn phí của Cloudflare làm mới lúc 0 giờ UTC, tức 7 giờ sáng Việt Nam. */
const tomorrow = () => (Math.floor(Date.now() / DAY) + 1) * DAY;

/** Mạng hoặc tài khoản này đã dùng hết số ván trong ngày thì trả về lời báo. */
async function spent(who, take) {
  const day = Math.floor(Date.now() / DAY);
  for (const id of new Set([who.ip, who.uid].filter(Boolean)))
    if (!(await take(`w|${day}|${id}`, DAILY, DAY))) return { error: `Hôm nay nhóm mình đã chơi đủ ${DAILY} ván. Hẹn chơi tiếp sau 7 giờ sáng mai nhé!`, keyUntil: tomorrow() };
  return null;
}
function noWords(e) {
  if (!(e instanceof FriendlyError)) throw e;
  if (e.empty) return { error: "Hôm nay game đã hết lượt chơi. Hẹn chơi tiếp sau 7 giờ sáng mai nhé!", keyUntil: tomorrow() };
  return { error: TIRED, keyUntil: Date.now() + PAUSE };
}

const jobs = {
  /** Nghĩ cặp từ cho ván mới. Trả về { pair } hoặc { error, keyUntil }. */
  async pair({ hint, used }, { env, who, take }) {
    const full = await spent(who, take);
    if (full) return full;
    const { results } = await env.DB.prepare("SELECT a, b FROM words ORDER BY id DESC LIMIT ?").bind(RECENT).all();
    const seen = [...results.reverse().flatMap((x) => [x.a, x.b]), ...used];
    const claude = claudeFor(env, { max: 400, effort: "medium" });
    try {
      let pair = await makePair(env.AI, { hint, used: seen }, claude);
      if (Object.values(pair).some(hasBad)) pair = await makePair(env.AI, { hint, used: seen }, claude);
      await env.DB.batch([
        env.DB.prepare("INSERT INTO words (a, b) VALUES (?, ?)").bind(pair.civilianWord, pair.impostorWord),
        env.DB.prepare("DELETE FROM words WHERE id < (SELECT MAX(id) FROM words) - 200"),
      ]);
      return { pair };
    } catch (e) { return noWords(e); }
  },
  /** Nghĩ từ để vẽ cho cả ván. extra: xin thêm giữa ván, không tính là ván mới. Trả về { words } hoặc { error, keyUntil }. */
  async words({ hint, fast, used, n, need, extra }, { env, who, take }) {
    const full = !extra && await spent(who, take);
    if (full) return full;
    try { return { words: await makeWords(env.AI, { hint, fast, used, n, need }, claudeFor(env, { max: 1500, effort: "medium" })) }; } catch (e) { return noWords(e); }
  },
  /** Lấy một món khỏi kho của người ném. Một lệnh duy nhất nên bấm từ hai máy cùng lúc cũng không ném quá số đang có. */
  async pay({ uid, k }, { env }) {
    const r = await env.DB.prepare("UPDATE items SET n = n - 1 WHERE uid = ? AND k = ? AND n > 0 RETURNING n").bind(uid, k).first();
    return r ? { ok: true, n: r.n } : { ok: false, n: 0 };
  },
  /** Trả lại món đã lấy mà không ném được. */
  async refund({ uid, k }, { env }) {
    await env.DB.prepare("UPDATE items SET n = MIN(n + 1, ?) WHERE uid = ? AND k = ?").bind(HAVE_MAX, uid, k).run();
    return { ok: true };
  },
  ...botJobs,
  /** Những gì bot đã học được về game này. */
  async brain({ game }, { env }) {
    const r = await env.DB.prepare("SELECT v FROM bots WHERE k = ?").bind(game).first();
    return { brain: r ? JSON.parse(r.v) : fresh(game) };
  },
  /** Điểm hạng Võ Đài của vài người. Ai chưa đấu ván nào thì là 0. */
  async voRank({ uids }, { env }) {
    const { results } = await env.DB.prepare(`SELECT uid, pts FROM vo WHERE uid IN (${uids.map(() => "?").join(",")})`).bind(...uids).all();
    return { pts: { ...Object.fromEntries(uids.map((u) => [u, 0])), ...Object.fromEntries(results.map((r) => [r.uid, r.pts])) } };
  },
  /** Cộng, trừ điểm hạng Võ Đài: rows [mã tài khoản, điểm, có thắng không]. Không bao giờ dưới 0; một ván chỉ tính một lần dù gọi lại. */
  async voGive({ game, rows }, { env }) {
    await env.DB.batch(rows.map(([u, d, won]) => env.DB.prepare("INSERT INTO vo (uid, pts, games, wins, last) SELECT id, MAX(0, ?2), 1, ?3, ?4 FROM users WHERE id = ?1 ON CONFLICT (uid) DO UPDATE SET pts = MAX(0, pts + ?2), games = games + 1, wins = wins + ?3, last = ?4 WHERE last <> ?4").bind(u, d, won, game)));
    return { ...await jobs.voRank({ uids: rows.map(([u]) => u) }, { env }), given: true };
  },
  /** Hết ván: rút kinh nghiệm. Hai phòng cùng xong một lúc thì có thể mất bài học của một ván, không sao. */
  async learn({ game, rows, levels }, { env }) {
    const r = await env.DB.prepare("SELECT v FROM bots WHERE k = ?").bind(game).first();
    await env.DB.prepare("INSERT INTO bots (k, v) VALUES (?1, ?2) ON CONFLICT (k) DO UPDATE SET v = ?2").bind(game, JSON.stringify(learn(game, r && JSON.parse(r.v), { rows, levels }))).run();
    return {};
  },
};

export async function runJob(name, data, tools) {
  try { return await jobs[name](data, tools); } catch (e) {
    console.error("job", name, e);
    return { error: TIRED, keyUntil: Date.now() + PAUSE, fault: String(e?.message || e) };
  }
}
