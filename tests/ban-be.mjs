/** Bạn bè, lời mời, trạng thái online và điểm tuần: gọi thẳng máy chủ thử. */
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { award, weekOf } from "../src/online/data.js";
import { Bot, PAIR, api, nap, play, table } from "./phong.mjs";

let bad = 0;
const ok = (c, t) => { console.log(c ? "  ĐẠT " : "  HỎNG", t); if (!c) bad++; };

/* Cập nhật trên dữ liệu cũ, rồi điểm tuần, với đồng hồ giả */
{
  const db = new DatabaseSync(":memory:");
  const files = readdirSync("migrations").sort();
  const at = files.findIndex((f) => f.startsWith("0006"));
  const run = (f) => db.exec(readFileSync(`migrations/${f}`, "utf8"));
  files.slice(0, at).forEach(run);
  const add = (id, points) => db.prepare("INSERT INTO users (id, user, salt, hash, name, points, games, wins, made) VALUES (?, ?, '', '', ?, ?, 9, 4, 1)").run(id, id, id, points);
  add("cu", 120); add("moi", 0); add("ba", 3);
  const before = JSON.stringify(db.prepare("SELECT * FROM users ORDER BY id").all());
  run(files[at]);
  ok(JSON.stringify(db.prepare("SELECT * FROM users ORDER BY id").all()) === before, "thêm bảng mới: tài khoản và điểm cũ còn nguyên");
  files.slice(at + 1).forEach(run);

  // Khoác cho sqlite cách gọi của D1.
  const wrap = (sql, v = []) => ({ bind: (...a) => wrap(sql, a), run: () => db.prepare(sql).run(...v), all: async () => ({ results: db.prepare(sql).all(...v) }), exec: () => db.prepare(sql).all(...v) });
  const d1 = { prepare: (s) => wrap(s.replace(/\?(\d)/g, "?$1")), batch: async (l) => { db.exec("BEGIN"); try { l.forEach((x) => x.exec()); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; } } };
  const real = Date.now;
  const play1 = async (iso, game, rows) => { Date.now = () => Date.parse(iso); try { return await award(d1, game, rows); } finally { Date.now = real; } };
  const week = (iso, id) => db.prepare("SELECT points, games, wins FROM weeks WHERE week = ? AND uid = ?").get(weekOf(Date.parse(iso)), id);
  const sun = "2026-12-27T23:58:00+07:00"; const mon = "2026-12-28T00:01:00+07:00";
  ok(weekOf(Date.parse("2026-12-27T23:59:59+07:00")) + 1 === weekOf(Date.parse("2026-12-28T00:00:00+07:00")) && weekOf(Date.parse(mon)) === weekOf(Date.parse("2027-01-03T23:59:59+07:00")), "tuần đổi đúng 0 giờ thứ Hai giờ Việt Nam, kể cả qua năm mới");
  await play1(sun, "g1", [["cu", 5, 1], ["moi", 2, 0]]); await play1(sun, "g1", [["cu", 5, 1], ["moi", 2, 0]]);
  ok(week(sun, "cu").points === 5 && week(sun, "cu").games === 1 && week(sun, "moi").points === 2, "ghi trùng một ván: điểm tuần chỉ cộng một lần");
  await play1("2026-12-27T23:58:30+07:00", "g2", [["cu", 5, 1], ["ba", 1, 0]]);
  ok(week(sun, "cu").points === 5 && week(sun, "ba").points === 1, "chơi hai ván trong một phút: điểm tuần cũng không tính ván sau");
  const s = await play1(mon, "g3", [["cu", 3, 0], ["moi", 4, 1]]);
  ok(week(mon, "cu").points === 3 && week(mon, "moi").points === 4 && week(sun, "cu").points === 5, "sang thứ Hai: bảng tuần bắt đầu lại từ 0");
  ok(s.cu.points === 128 && s.moi.points === 6 && s.cu.games === 11, "điểm mọi lúc vẫn cộng dồn như cũ");
}

const X = Date.now().toString(36);
const K = "ab".repeat(32);
const join = async (n, name) => { const u = await api("POST", "/register", { user: `${n}${X}`, key: K, name, avatar: 1 }); return { ...u, call: (m, p, b) => api(m, p, b, u.cookie) }; };
try {
  const [a, b, c] = [await join("a", "An"), await join("b", "Bình"), await join("c", "Cường")];
  const list = (u) => u.call("GET", "/friends");
  const act = (u, x, action) => u.call("POST", "/friends/act", { id: x.id, action });
  const pulse = (u) => u.call("POST", "/friends/pulse", {});
  const doors = [["GET", "/friends"], ["POST", "/friends/pulse"], ["POST", "/friends/ask"], ["POST", "/friends/act"], ["POST", "/friends/invite"], ["POST", "/friends/seen"]];
  ok((await Promise.all(doors.map(([m, p]) => api(m, p, m === "POST" ? { id: a.id } : null)))).every((r) => r.status === 401), "khách không dùng được phần bạn bè");

  ok((await a.call("POST", "/friends/ask", { user: "khong.co.ai" })).status === 404 && (await a.call("POST", "/friends/ask", { user: a.user })).status === 400, "tên sai và tự kết bạn với mình: báo rõ");
  await a.call("POST", "/friends/ask", { user: ` ${b.user.toUpperCase()} ` });
  let l = await list(b); ok(l.asks.length === 1 && l.asks[0].id === a.id && !l.friends.length && !JSON.stringify(l).includes(a.user), "lời mời kết bạn tới nơi, không lộ tên đăng nhập");
  l = await list(a); ok(l.sent.length === 1 && !l.friends.length && !("live" in l.sent[0]), "chưa đồng ý thì chưa là bạn, chưa thấy online");
  ok((await act(a, b, "accept")).status === 404 && !(await list(a)).friends.length, "không tự đồng ý thay người kia được");
  await pulse(b); await Promise.all([act(b, a, "accept"), act(b, a, "accept")]);
  l = await list(a); ok(l.friends.length === 1 && l.friends[0].live === "on" && !l.sent.length && (await list(b)).friends.length === 1, "đồng ý thì thành bạn hai chiều, thấy bạn đang online");
  await a.call("POST", "/friends/ask", { id: c.id }); await c.call("POST", "/friends/ask", { id: a.id });
  ok((await list(a)).friends.length === 2, "hai người cùng xin nhau thì thành bạn luôn");
  await act(a, c, "remove"); ok(!(await list(c)).friends.length && (await list(a)).friends.length === 1, "xóa bạn thì mất ở cả hai bên");

  // Từ chối và chặn
  await c.call("POST", "/friends/ask", { id: b.id }); await act(b, c, "decline"); await c.call("POST", "/friends/ask", { id: b.id });
  ok(!(await list(b)).asks.length && (await list(c)).sent.length === 1, "đã từ chối thì không bị xin lại, người xin chỉ thấy đang chờ");
  await act(b, c, "block"); const again = await c.call("POST", "/friends/ask", { id: b.id });
  ok(again.status === 200 && again.state === "sent" && !(await list(b)).asks.length && (await pulse(b)).asks === 0 && (await list(b)).blocked.length === 1, "bị chặn thì lời xin không tới, và không biết mình bị chặn");
  ok(!JSON.stringify(await list(c)).includes("block\":true") && !(await list(c)).blocked.length, "danh sách của người bị chặn không có dấu hiệu gì");

  // Mời vào phòng
  const { code, all } = await table(2, { settings: { open: false }, cookies: [a.cookie, ""] });
  await nap(500); l = await list(b); ok(l.friends[0].live === "room" && !JSON.stringify(l).includes(code), "bạn bè chỉ thấy đang trong phòng, không thấy mã phòng");
  await pulse(a); ok((await list(b)).friends[0].live === "room", "hỏi thăm từ phòng chờ không xóa trạng thái đang trong phòng");
  ok((await c.call("POST", "/friends/invite", { id: b.id, code })).status === 403, "người lạ không mời được");
  ok((await b.call("POST", "/friends/invite", { id: a.id, code })).status === 403, "không ngồi trong phòng thì không mời vào phòng đó được");
  ok((await a.call("POST", "/friends/invite", { id: b.id, code })).status === 200, "mời bạn vào phòng riêng");
  let p = await pulse(b); ok(p.invites.length === 1 && p.invites[0].code === code && p.invites[0].name === "An" && !(await pulse(c)).invites.length, "chỉ người được mời nhận lời mời");
  const guest = new Bot(p.invites[0].code, "x", { cookie: b.cookie }); await guest.until((x) => x.v); ok(guest.v.players.some((x) => x.name === "Bình"), "vào phòng bằng lời mời");
  await b.call("POST", "/friends/seen", { id: a.id }); ok(!(await pulse(b)).invites.length, "vào rồi thì lời mời biến mất");
  await a.call("POST", "/friends/invite", { id: b.id, code }); await act(b, a, "block"); await act(b, a, "unblock");
  ok(!(await pulse(b)).invites.length && !(await list(a)).friends.length, "chặn thì lời mời đang treo và quan hệ bạn bè cũng hết");
  guest.send({ t: "LEAVE" }); all.forEach((x) => x.send({ t: "LEAVE" })); await nap(500);

  // Điểm tuần qua một ván thật
  const t2 = await table(4, { settings: { voteSec: 15, waves: 1, minutes: 1, white: false }, cookies: [a.cookie, b.cookie, "", ""] });
  t2.all[0].act("DEAL", PAIR); await play(t2.all); await t2.all[0].until((x) => x.last("SCORE"));
  const me = await a.call("GET", "/me"); const top = await a.call("GET", "/top?in=week");
  ok(top.me.week.points === me.points && top.me.week.games === 1 && top.me.place >= 1 && top.rows.some((r) => r.id === a.id && r.games === 1 && r.total === me.points), `ván thật vào cả bảng tuần và bảng mọi lúc (${me.points} điểm)`);
  ok(!JSON.stringify(top.rows).includes(a.user) && (await api("GET", "/top?in=week&by=games")).me === null && (await a.call("GET", "/top")).rows.some((r) => r.id === a.id), "bảng tuần không lộ tên đăng nhập, khách xem được, bảng cũ vẫn chạy");
  t2.all.forEach((x) => x.send({ t: "LEAVE" })); await nap(200);

  await act(b, a, "accept").catch(() => {}); await a.call("POST", "/friends/ask", { id: b.id }); await act(b, a, "accept");
  ok((await a.call("POST", "/delete", { key: K })).status === 200 && !(await list(b)).friends.length && !(await b.call("GET", "/top?in=week")).rows.some((r) => r.id === a.id), "xóa tài khoản thì biến mất khỏi danh sách bạn và bảng tuần");
  let r; for (let i = 0; i < 41; i++) r = await c.call("POST", "/friends/ask", { user: "khong.co.ai" });
  ok(r.status === 429, "xin kết bạn hàng loạt bị chặn");
} catch (e) { ok(false, e.stack.slice(0, 500)); }
console.log(bad ? `HỎNG ${bad}` : "ĐẠT bạn bè và bảng tuần");
process.exit(bad ? 1 : 0);
