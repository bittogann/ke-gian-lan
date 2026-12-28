/** Quản trị tặng và trừ xu. Gọi thẳng API trên một máy chủ thử riêng. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { START_COINS } from "../src/game/config.js";
import { bad, ok, serve } from "./may.mjs";

const data = mkdtempSync(join(tmpdir(), "kgl-tx-"));
const PASS = "mat-khau-chi-de-thu";
const srv = await serve(process.cwd(), 8798, data, ["--var", `ADMIN_PASSWORD:${PASS}`]);
const sha = async (s) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).toString("hex");
const client = () => {
  let cookie = "";
  return async (method, path, body) => {
    const r = await fetch(`${srv.url}/api${path}`, { method, headers: { "content-type": "application/json", cookie }, body: method === "GET" ? undefined : JSON.stringify(body || {}) });
    cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
    return { s: r.status, ...(await r.json()) };
  };
};
try {
  const [a, guest, boss] = [client(), client(), client()];
  const A = await a("POST", "/register", { user: "tanga", key: "a".repeat(64), name: "An" });
  const Q = await boss("POST", "/login", { user: "bittogan", key: "9".repeat(64), proof: await sha(`kgl-setup|bittogan|${PASS}`) });
  const give = (n, { who = boss, uid = A.id, id = crypto.randomUUID() } = {}) => who("POST", "/admin/coins", { id, uid, n });
  const have = async () => (await boss("GET", "/admin/users?q=tanga")).rows[0].coins;
  const logs = async () => (await boss("GET", "/admin/logs?kind=coins")).rows;

  ok((await give(500, { who: a })).s === 403 && (await give(500, { who: guest })).s === 401 && (await have()) === START_COINS, "người chơi và khách không tự tặng xu được");
  ok((await Promise.all([0, 1.5, "500", null, 100001, -100001, 1e99].map((n) => give(n)))).every((r) => r.s === 400) && (await give(5, { id: "x" })).s === 400, "số xu hay mã yêu cầu bậy bị chặn");
  ok((await give(5, { uid: "khong-co" })).s === 404 && (await give(-5, { uid: "khong-co" })).s === 404, "không có tài khoản thì báo rõ");
  ok((await have()) === START_COINS && !(await logs()).length, "yêu cầu hỏng không đổi xu, không vào nhật ký");

  const id = crypto.randomUUID();
  const many = await Promise.all(Array.from({ length: 6 }, () => give(5000, { id })));
  ok(many.every((r) => r.s === 200 && r.n === 5000 && r.coins === START_COINS + 5000) && (await have()) === START_COINS + 5000 && (await logs()).length === 1, "gửi trùng 6 lần chỉ cộng một lần, một dòng nhật ký");
  const l = (await logs())[0]; ok(l.who === "bittogan" && l.target === "tanga" && l.detail === "Tặng 5.000 xu, còn 5.030 xu", "nhật ký ghi ai tặng, cho ai, bao nhiêu");
  let s = await a("GET", "/shop"); ok(s.gift === 5000 && s.coins === START_COINS + 5000 && !(await a("GET", "/shop")).gift, "người nhận được báo đúng một lần");

  let r = await give(-99999); ok(r.n === -(START_COINS + 5000) && r.coins === 0, "trừ quá số đang có thì dừng ở 0");
  ok((await give(-5)).s === 400 && (await have()) === 0, "hết xu thì không trừ được nữa");
  ok(!(await a("GET", "/shop")).gift, "bị trừ thì không hiện lời báo tặng");
  await give(700); r = await give(-700); ok(r.coins === 0 && !(await a("GET", "/shop")).gift, "tặng nhầm rồi hoàn tác ngay thì người chơi không bị báo");
  await Promise.all([give(100), give(200), give(300)]); ok((await have()) === 600, "ba lần tặng cùng lúc cộng đủ"); s = await a("GET", "/shop"); ok(s.gift === 600, "nhiều lần tặng gộp thành một lời báo");
  const me = await a("GET", "/me"); ok(me.points === 0 && me.games === 0, "điểm xếp hạng không đổi");
  r = await give(50, { uid: Q.id }); ok(r.s === 200 && r.coins === START_COINS + 50 && !(await boss("GET", "/shop")).gift, "quản trị tự tặng mình được");
  await boss("POST", "/admin/act", { uid: A.id, action: "ban", days: 1 }); ok((await give(10)).coins === 610, "tài khoản đang bị khóa vẫn tặng được");
  await boss("POST", "/admin/act", { uid: A.id, action: "unban" }); await a("POST", "/login", { user: "tanga", key: "a".repeat(64) });
  ok((await a("POST", "/delete", { key: "a".repeat(64) })).s === 200 && (await give(10)).s === 404, "tài khoản đã xóa thì không tặng được");
  ok(!(await boss("GET", "/admin/logs?kind=error")).rows.length, "máy chủ không ghi lỗi nào");
} catch (e) { ok(false, e.stack); }
await srv.stop(); rmSync(data, { recursive: true, force: true });
console.log(bad ? `HỎNG ${bad}` : "ĐẠT tặng xu");
process.exit(bad ? 1 : 0);
