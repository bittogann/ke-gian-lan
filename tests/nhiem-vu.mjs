/** Điểm danh, nhiệm vụ ngày và đồ trang trí: cộng với đồng hồ giả trên cơ sở dữ liệu thật, rồi thử trên máy chủ, có cả bấm dồn dập và gửi bậy. */
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { openGame } from "../src/game/games.js";
import { QUESTS, STREAK, questsOf, streakAt } from "../src/game/nhiem-vu.js";
import { BOOM_SLOTS, DECOR, readWorn, wearText } from "../src/game/trang-tri.js";
import { award, dayOf } from "../src/online/data.js";
import { dailyRoutes } from "../src/online/nhiem-vu.js";
import { Bot, PAIR, api, nap, open, play, table } from "./phong.mjs";

let bad = 0;
const ok = (c, t) => { console.log(c ? "  ĐẠT " : "  HỎNG", t); if (!c) bad++; };
const real = Date.now;

{ // Danh sách nhiệm vụ
  const days = Array.from({ length: 60 }, (_, i) => questsOf(20000 + i));
  ok(days.every((d) => d.length === 3 && new Set(d).size === 3 && d.every((k) => QUESTS[k])) && new Set(days.flat()).size === Object.keys(QUESTS).length, "mỗi ngày ba nhiệm vụ khác nhau, nhiệm vụ nào cũng có ngày được dùng");
  ok(STREAK.map((_, i) => streakAt(10 + i, 9 + i, i)).join() === "0,1,2,3,4,5,6" && streakAt(20, 19, 7) === 0 && streakAt(20, 18, 3) === 0, "chuỗi điểm danh: tăng dần, hết 7 ngày hoặc bỏ một ngày thì về ngày đầu");
}
{ // Trả thưởng với đồng hồ giả
  const db = new DatabaseSync(":memory:");
  const files = readdirSync("migrations").filter((f) => f.endsWith(".sql")).sort();
  const run = (f) => db.exec(readFileSync(`migrations/${f}`, "utf8"));
  const at = files.findIndex((f) => f.startsWith("0008"));
  files.slice(0, at).forEach(run);
  const add = (id) => db.prepare("INSERT INTO users (id, user, salt, hash, name, points, coins, made) VALUES (?, ?, 's', 'h', ?, 7, 44, 1)").run(id, id, id);
  add("a"); add("b"); files.slice(at).forEach(run);
  const get = (id) => db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  ok(get("a").coins === 44 && get("a").points === 7 && get("a").worn === "", "tài khoản cũ còn nguyên xu và điểm");
  const wrap = (sql, v = []) => ({ bind: (...x) => wrap(sql, x), all: async () => ({ results: db.prepare(sql).all(...v) }), first: async () => db.prepare(sql).get(...v) || null, exec: () => db.prepare(sql).all(...v) });
  const d1 = { prepare: (s) => wrap(s), batch: async (l) => { db.exec("BEGIN"); try { l.forEach((x) => x.exec()); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; } } };
  let t = Date.parse("2026-12-26T10:00:00+07:00"); let no = 0;
  const as = async (f) => { Date.now = () => t; try { return await f(); } finally { Date.now = real; } };
  // Ngày có "Thắng một ván làm Sói"
  while (questsOf(dayOf(t))[2] !== "soi") t += 864e5;
  const day = questsOf(dayOf(t));
  const wolf = (won) => ({ game: "wolf", role: "wolf", won, hits: 0, alive: won });
  const worth = (ks) => ks.reduce((n, k) => n + QUESTS[k].coins, 0);
  const game = (rows, id = `v${++no}`) => as(() => award(d1, id, rows));
  let r = await game([["a", 3, 1, 15, wolf(true)], ["b", 0, 0, 10, { game: "wolf", role: "villager", won: false, hits: 0, alive: false }]], "v");
  ok(r.a.quests.includes("soi") && r.a.coins === 44 + 15 + worth(r.a.quests) && get("a").coins === r.a.coins && !r.b.quests.includes("soi"), `thắng làm Sói: trả thưởng ngay (${r.a.quests})`);
  const c = get("a").coins; r = await game([["a", 3, 1, 15, wolf(true)], ["b", 0, 0, 10, null]], "v");
  ok(r.a.coins === c && r.a.quests.includes("soi"), "ghi lại cùng một ván không trả hai lần");
  t += 3e4; r = await game([["a", 3, 1, 15, wolf(true)], ["b", 0, 0, 10, null]]); ok(r.a.coins === c && !r.a.quests.length, "hai ván trong một phút: ván sau không tính nhiệm vụ");
  for (let i = 0; i < 20; i++) { t += 9e4; await game([["a", 3, 1, 15, { ...wolf(true), hits: 1 }], ["b", 0, 0, 10, null]]); }
  ok(get("a").coins === 44 + 150 + worth(day), `chơi cả ngày: 150 xu từ ván, cộng đủ ${worth(day)} xu nhiệm vụ, mỗi nhiệm vụ một lần`);
  ok(!db.prepare("SELECT 1 FROM quests WHERE uid = 'b' AND n > 1").get(), "ván không đủ điều kiện thì không cộng tiến độ");
  t += 864e5; r = await game([["a", 3, 1, 15, wolf(false)], ["b", 0, 0, 10, null]]); ok(db.prepare("SELECT COUNT(*) AS n FROM quests WHERE uid = 'a' AND day = ? AND n > 0").get(dayOf(t)).n <= 3 && r.a.got === 15, "qua ngày mới thì tính lại từ đầu");
  // Điểm danh
  class Bad extends Error {}
  const post = dailyRoutes({ Bad, say: (_, x) => x, need: (x) => x })["POST /api/daily"];
  const got = []; const take = () => as(() => post({ db: d1, me: get("b") })).then((x) => { got.push(x.got); }, () => { got.push(0); });
  for (let i = 0; i < 8; i++) { await take(); await take(); t += 864e5; } t += 864e5; await take();
  ok(got.join() === [...STREAK, STREAK[0], STREAK[0]].flatMap((x, i, all) => (i < all.length - 1 ? [x, 0] : [x])).join(), `điểm danh: ${got.filter(Boolean).join(", ")} xu, mỗi ngày một lần`);
  db.close();
}
{ // Phòng chơi
  const e = openGame("wolf", null, "ABCDE");
  for (let i = 0; i < 5; i++) e.addPlayer({ name: `Bạn ${i}`, avatar: i, pid: `tk${i}`, worn: i ? "" : "non-la.vao-set.linh-tinh" });
  const v = e.view(); ok(v.players[0].avatar === "0::non-la.vao-set" && v.players[1].avatar === 1 && v.enters[0].k === "vao-set" && v.enters[1].k === "", "cả phòng thấy đồ đang đeo, món lạ bị bỏ");
  e.leave(e.g.players[4].id); e.addPlayer({ name: "Bạn 4", avatar: 4, pid: "tk4" }); ok(e.view().enters.length === 5, "ra vào liên tục không lặp hiệu ứng");
  e.act(e.g.players[0].id, "START"); e.addPlayer({ name: "Muộn", avatar: 1, worn: "vao-khoi" }); ok(!e.view().enters.length, "vào lúc ván đang chạy thì không có hiệu ứng");
  const deal = JSON.stringify(e.view()); ok(!/"role":"(wolf|villager|seer|guard)"/.test(deal) && !deal.includes("quest"), "gói công khai giữa ván không có vai hay nhiệm vụ");
  e.g.began -= 95e3; e.g.players.filter((p) => p.inGame).forEach((p, i) => { p.role = i ? "villager" : "wolf"; }); e.finish("wolf", "outnumber");
  const { rows } = e.events.find((x) => x.t === "result"); ok(rows[0][4].role === "wolf" && rows[0][4].won === true && rows[1][4].won === false, "hết ván mới báo vai để tính nhiệm vụ");
  e.g.began = Date.now(); e.events.length = 0; e.finish("wolf", "outnumber"); ok(e.events.find((x) => x.t === "result").rows.every((x) => x[4] === null), "ván quá ngắn không tính nhiệm vụ");
  ok(wearText("non-la.kinh-ram", "vuong-mien", true) === "vuong-mien.kinh-ram" && wearText("non-la", "non-la", false) === "" && !readWorn("__proto__.constructor").mu, "mỗi chỗ chỉ đeo một món");
  const drawn = ["boom-nguoi", "boom-bom"].flatMap((f) => [...readFileSync(`src/ui/${f}.js`, "utf8").matchAll(/^ {2}"((?:nv|ao|bom)-[a-z-]+)":/gm)].map((m) => m[1])).sort().join();
  ok(drawn === Object.keys(DECOR).filter((k) => Object.hasOwn(BOOM_SLOTS, DECOR[k].slot)).sort().join(), "món nào của Đặt Boom cũng có hình 3D, không thừa không thiếu");
  ok(wearText("non-la.nv-meo.bom-heo", "nv-ho", true) === "non-la.nv-ho.bom-heo" && Object.values(DECOR).every((d) => d.price > 0), "đổi nhân vật không làm mất mũ và bom");
}

const X = Date.now().toString(36).slice(-6);
const signUp = async (n) => { const u = await api("POST", "/register", { user: `nv${n}${X}`, key: `${n}`.repeat(64), name: `Nv ${n}` }); return { ...u, call: (m, p, b) => api(m, p, b, u.cookie), rich: (c) => api("GET", `/thu/xu?user=nv${n}${X}&n=${c}`) }; };
const [A, B] = [await signUp(1), await signUp(2)];
const none = await api("GET", "/daily"); ok(none.quests.length === 3 && !none.checkin && (await api("POST", "/daily", {})).status === 401, "khách xem được nhiệm vụ nhưng không nhận xu");
ok((await A.call("GET", "/shop")).checkin === true, "tài khoản mới được nhắc điểm danh");
const taps = await Promise.all(Array.from({ length: 8 }, () => A.call("POST", "/daily", {})));
ok(taps.filter((r) => r.status === 200).length === 1 && (await A.call("GET", "/shop")).coins === 30 + STREAK[0] && !(await A.call("GET", "/shop")).checkin, "bấm điểm danh dồn dập chỉ nhận một lần");
ok((await A.call("POST", "/shop/buy", { k: "vuong-mien" })).status === 400 && (await A.call("POST", "/shop/wear", { k: "vuong-mien", on: true })).status === 400, "chưa đủ xu, chưa có đồ thì không mua, không đeo được");
await A.rich(200); const buys = await Promise.all(Array.from({ length: 8 }, () => A.call("POST", "/shop/buy", { k: "non-la" })));
let s = await A.call("GET", "/shop"); ok(buys.every((r) => r.status === 200) && s.coins === 200 - DECOR["non-la"].price && s.items["non-la"] === 1 && s.worn === "non-la", "bấm mua dồn dập: trừ xu một lần, có một món, đeo luôn");
await Promise.all(["kinh-ram", "kinh-3d"].map((k) => A.call("POST", "/shop/buy", { k }))); s = await A.call("GET", "/shop"); ok(s.coins >= 0 && s.coins === 200 - 80 - (s.items["kinh-ram"] ? 60 : 0) - (s.items["kinh-3d"] ? 70 : 0), "mua hai món cùng lúc không bị âm xu");
ok((await Promise.all(["__proto__", "", null, { a: 1 }, "mu-la"].flatMap((k) => [A.call("POST", "/shop/wear", { k, on: true }), A.call("POST", "/shop/buy", { k })]))).every((r) => r.status === 400), "món lạ bị chặn");
await A.call("PUT", "/me", { name: "Nv", avatar: 2, worn: "vuong-mien" }); ok(!(await A.call("GET", "/me")).worn.includes("vuong-mien"), "không tự gắn đồ chưa mua được");
await A.rich(100); await A.call("POST", "/shop/buy", { k: "vao-phao-giay" });
const code = await open(); const b = new Bot(code, "x", { cookie: B.cookie }); await b.until((x) => x.v); const a = new Bot(code, "x", { cookie: A.cookie });
ok(await b.until((x) => x.v.enters.some((q) => q.k === "vao-phao-giay")) && b.v.players[1].avatar.includes("non-la"), "vào phòng: người khác thấy hiệu ứng và mũ");
await A.call("POST", "/shop/wear", { k: "non-la", on: false }); a.ws.close(); await nap(200); a.connect(); ok(await b.until((x) => x.v.players[1]?.connected && !String(x.v.players[1].avatar).includes("non-la")), "tháo ra thì cả phòng thấy sau khi nối lại");
const g = await table(3, { cookies: [A.cookie, B.cookie], settings: { waves: 1 } }); g.all[0].act("DEAL", PAIR); await play(g.all); await g.all[0].until((x) => x.last("SCORE")); ok(!g.all[0].last("SCORE").quests.length, "ván chơi vội không tính nhiệm vụ");
ok((await B.call("POST", "/delete", { key: "2".repeat(64) })).status === 200, "xóa tài khoản kèm nhiệm vụ");
console.log(bad ? `HỎNG ${bad}` : "ĐẠT nhiệm vụ và trang trí");
process.exit(bad ? 1 : 0);
