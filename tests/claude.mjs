/** Claude tạo từ và nghĩ hộ bot; lỗi, hết tiền hay hết mức thì quay về AI của Cloudflare. Claude là máy chủ giả, thư viện Anthropic là thật. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fakeClaude } from "./claude-gia.mjs";
import { bad, nap, ok, serve } from "./may.mjs";

const PASS = "mat-khau-chi-de-thu"; const KEY = "khoa-gia-chi-de-thu";
const data = mkdtempSync(join(tmpdir(), "kgl-ai-"));
const c = await fakeClaude(8811);
const srv = await serve(process.cwd(), 8810, data, ["--var", `ADMIN_PASSWORD:${PASS}`, "--var", `ANTHROPIC_API_KEY:${KEY}`, "--var", `ANTHROPIC_BASE_URL:${c.url}`]);
const sha = async (s) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).toString("hex");
let seen = "";
const client = () => { let cookie = ""; return async (method, path, body) => {
  const r = await fetch(`${srv.url}/api${path}`, { method, headers: { "content-type": "application/json", cookie }, body: method === "GET" ? undefined : JSON.stringify(body || {}) });
  cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie; const t = await r.text(); seen += t; return { s: r.status, ...JSON.parse(t) };
}; };
const people = [];
const sit = (code, name) => new Promise((done, no) => {
  const ws = new WebSocket(`${srv.url.replace(/^http/, "ws")}/api/room?code=${code}`, { headers: { origin: srv.url } }); const me = { ws, n: 0, v: null, me: null };
  setTimeout(() => no(new Error("không vào được phòng")), 10000).unref(); people.push(me);
  me.act = (type, d) => ws.send(JSON.stringify({ t: "ACT", n: ++me.n, type, data: d }));
  ws.onopen = () => ws.send(JSON.stringify({ t: "HELLO", seat: crypto.randomUUID(), name, avatar: 1 }));
  ws.onmessage = ({ data: d }) => { seen += d; if (d === "pong") return; const m = JSON.parse(d); if (m.t === "STATE") { me.v = m.v; me.me = m.me; done(me); } };
});
const until = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await nap(80); } return false; };
const boss = client();
/** Mở phòng ba người (hoặc một người với bot), chia bài, trả về từ của chủ phòng. */
async function deal(game = "spy", bots = 0) {
  const { code } = await boss("POST", "/rooms", { settings: { open: false }, game });
  const h = await sit(code, "Chủ"); if (bots) h.act("BOTS", bots); else { await sit(code, "Hai"); await sit(code, "Ba"); }
  await until(() => h.v.players.length >= 3); h.act("THINK", ""); await until(() => h.v.phase !== "LOBBY" || h.v.error); return h;
}
const ai = () => boss("GET", "/admin/ai");
try {
  await boss("POST", "/login", { user: "bittogan", key: "9".repeat(64), proof: await sha(`kgl-setup|bittogan|${PASS}`) });
  const a = client(); await a("POST", "/register", { user: "thuai", key: "a".repeat(64), name: "An" });
  ok((await a("GET", "/admin/ai")).s === 403 && (await a("POST", "/admin/ai", { on: false })).s === 403 && (await client()("POST", "/admin/ai/try")).s === 401, "người chơi và khách không xem, không đổi, không bấm thử được");
  let s = await ai(); ok(s.key === true && s.on && s.model === "claude-haiku-5-5" && s.limit === 0.5 && s.used === 0, "mặc định: Haiku 5.5, 0,5 đô la mỗi ngày");
  ok((await Promise.all([{ model: "gpt" }, { limit: 999 }, { on: "x" }, { model: "__proto__" }].map((b) => boss("POST", "/admin/ai", b)))).every((r) => r.s === 400), "lựa chọn bậy bị chặn");

  let h = await deal(); ok(/^(Khoai|Sắn)\d/.test(h.me?.word || "") || h.me?.word === "Mũ Trắng", `từ do Claude nghĩ: ${h.me?.word}`);
  const { q, headers, url } = c.asks[0]; ok(url === "/v1/messages" && JSON.stringify(headers).includes(KEY) && q.model === "claude-haiku-5-5" && q.output_config.effort === "medium" && !("temperature" in q), "gọi đúng kiểu của Claude");
  s = await ai(); ok(Math.abs(s.used - 0.0003) < 1e-9 && s.last && !s.last.why, `tính đúng tiền: ${s.used} đô la`);
  h = await deal("draw"); ok(c.asks.at(-1).q.messages[0].content.includes("vẽ và đoán") && !h.v.error, "game vẽ: từ do Claude nghĩ");
  let n = c.asks.length; h = await deal("spy", 4); const mine = c.asks.slice(n).map((x) => x.q.messages[0].content);
  ok(h.v.phase !== "LOBBY" && mine.filter((x) => x.includes('"goi_y"')).length === 2, "bot: Claude nghĩ gợi ý cho hai từ, mỗi từ một câu hỏi riêng");
  ok(mine.filter((x) => x.includes('"goi_y"')).every((x) => !(x.includes("Khoai") && x.includes("Sắn"))), "không câu hỏi nào của bot biết cả hai từ");

  for (const [mode, say] of [["key", "Khóa Claude"], ["money", "hết tiền"], ["cap", "giới hạn"], ["place", "từ chối"], ["busy", "quá tải"]]) {
    c.mode = "ok"; await boss("POST", "/admin/ai/try"); c.mode = mode; n = c.asks.length; const before = (await ai()).used;
    h = await deal(); s = await ai(); ok(/^(Lành|Gian)/.test(h.me?.word || "") && s.last.why.includes(say) && s.used === before && c.asks.length === n + 1, `${mode}: ván vẫn chạy bằng AI của Cloudflare, không tính tiền, quản trị đọc được lý do`);
    await deal(); ok(c.asks.length === n + 1, `${mode}: đang nghỉ nên ván sau không gọi Claude nữa`);
  }
  c.mode = "ok"; let t = await boss("POST", "/admin/ai/try"); ok(t.text.includes("Chào cả nhà") && !t.error && !t.last.why, "sửa xong thì bấm thử là chạy lại ngay"); h = await deal(); ok(/^(Khoai|Sắn)/.test(h.me?.word || ""), "ván sau lại dùng Claude");
  for (const mode of ["refuse", "cut", "junk"]) { c.mode = mode; h = await deal(); ok(/^(Lành|Gian)/.test(h.me?.word || ""), `${mode}: chuyển sang AI của Cloudflare`); }
  c.mode = "ok"; await boss("POST", "/admin/ai", { on: false }); n = c.asks.length; h = await deal(); ok(c.asks.length === n && /^(Lành|Gian)/.test(h.me?.word || ""), "tắt thì không gọi Claude"); await boss("POST", "/admin/ai", { on: true });

  // Nhiều câu hỏi cùng lúc: mỗi lần tốn nhiều, tổng không được vượt mức của ngày.
  await boss("POST", "/admin/ai", { model: "claude-opus-5-6", limit: 0.2 }); c.usage = { input_tokens: 500, output_tokens: 4000 }; c.wait = 400;
  const many = await Promise.all(Array.from({ length: 10 }, () => boss("POST", "/admin/ai/try"))); s = await ai();
  ok(c.asks.at(-1).q.model === "claude-opus-5-6" && s.used <= 0.2 && s.used > 0 && many.some((r) => r.error.includes("hết mức")), `10 lần cùng lúc: dừng ở ${s.used} trên 0,2 đô la`);
  for (let i = 0; i < 4; i++) t = await boss("POST", "/admin/ai/try"); s = await ai(); n = c.asks.length; ok(t.error.includes("hết mức") && s.used <= 0.2, "hết mức thì báo rõ"); h = await deal(); ok(c.asks.length === n && /^(Lành|Gian)/.test(h.me?.word || ""), "hết mức: ván vẫn chạy bằng AI của Cloudflare");
  const logs = (await boss("GET", "/admin/logs?kind=error")).rows; ok(logs.length && logs.every((l) => l.target === "Claude"), "nhật ký chỉ có lỗi của Claude"); ok(!seen.includes(KEY), "khóa không lọt ra bất kỳ gói tin nào gửi cho trình duyệt");
} catch (e) { ok(false, e.stack); }
people.forEach((p) => p.ws.close()); await srv.stop(); c.stop(); rmSync(data, { recursive: true, force: true });
console.log(bad ? `HỎNG ${bad}` : "ĐẠT Claude");
process.exit(bad ? 1 : 0);
