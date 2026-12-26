/** Xu, kho đồ và cửa hàng: cộng xu với đồng hồ giả, rồi mua và ném trên máy chủ thử, có cả bấm dồn dập và gửi bậy. */
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { COINS, HAVE_MAX, START_COINS, TOSSES } from "../src/game/config.js";
import { QUESTS } from "../src/game/nhiem-vu.js";
import { award } from "../src/online/data.js";
import { PAIR, api, nap, play, table } from "./phong.mjs";

let bad = 0;
const ok = (c, t) => { console.log(c ? "  ĐẠT " : "  HỎNG", t); if (!c) bad++; };
const COUNT = Number(process.env.KGL_DAI ?? 1);

{
  const db = new DatabaseSync(":memory:");
  const files = readdirSync("migrations").filter((f) => f.endsWith(".sql")).sort();
  const at = files.findIndex((f) => f.startsWith("0007"));
  const run = (f) => db.exec(readFileSync(`migrations/${f}`, "utf8"));
  files.slice(0, at).forEach(run);
  const add = (id, points) => db.prepare("INSERT INTO users (id, user, salt, hash, name, points, games, wins, made) VALUES (?, ?, 's', 'h', ?, ?, 9, 4, 1)").run(id, id, id, points);
  add("cu", 120); add("moi", 0);
  const old = () => JSON.stringify(db.prepare("SELECT id, user, salt, hash, name, avatar, photo, points, games, wins, last_game, made, admin, banned FROM users ORDER BY id").all());
  const before = old(); files.slice(at).forEach(run);
  ok(old() === before, "thêm xu: tài khoản, điểm và bậc cũ còn nguyên");
  const get = (id) => db.prepare("SELECT coins, points, games FROM users WHERE id = ?").get(id);
  ok(get("cu").coins === START_COINS && db.prepare("SELECT n FROM items WHERE uid = 'cu' AND k = 'tomato'").get().n === 5, "tài khoản cũ cũng được quà ban đầu");
  const wrap = (sql, v = []) => ({ bind: (...a) => wrap(sql, a), all: async () => ({ results: db.prepare(sql).all(...v) }), exec: () => db.prepare(sql).all(...v) });
  const d1 = { prepare: (s) => wrap(s), batch: async (l) => { db.exec("BEGIN"); try { l.forEach((x) => x.exec()); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; } } };
  const real = Date.now; let t = Date.parse("2026-12-25T10:00:00+07:00"); let no = 0;
  const game = async (rows, id = `v${++no}`) => { Date.now = () => t; try { return await award(d1, id, rows); } finally { Date.now = real; } };
  let r = await game([["cu", 4, 1, 15], ["moi", 0, 0, 10]], "v");
  ok(r.cu.got === 15 && r.cu.coins === START_COINS + 15 && r.moi.got === 10 && r.cu.points === 124, "hết ván: cộng xu và điểm riêng nhau");
  t += 9e4; r = await game([["cu", 4, 1, 15], ["moi", 0, 0, 10]], "v"); ok(r.cu.coins === START_COINS + 15 && r.cu.got === 15, "ghi lại cùng một ván không cộng xu hai lần");
  await game([["cu", 1, 0, 10]]); t += 3e4; r = await game([["cu", 1, 1, 15]]); ok(r.cu.got === 0 && get("cu").coins === START_COINS + 25, "hai ván trong một phút: ván sau không có xu");
  t += 9e4; await game([["cu", 1, 0]]); ok(get("cu").coins === START_COINS + 25, "kết quả lưu từ bản trước, chưa có xu, vẫn ghi được");
  for (let i = 0; i < 20; i++) { t += 9e4; r = await game([["cu", 1, 1, 15]]); }
  ok(get("cu").coins === START_COINS + COINS.day && r.cu.got === 0 && r.cu.points > 124, `mỗi ngày tối đa ${COINS.day} xu, điểm vẫn cộng bình thường`);
  t = Date.parse("2026-12-26T00:01:00+07:00"); r = await game([["cu", 1, 1, 15]]); ok(r.cu.got === 15, "qua 0 giờ thì được nhận tiếp");
  db.close();
}

const X = Date.now().toString(36).slice(-6);
const signUp = (n) => api("POST", "/register", { user: `xu${n}${X}`, key: `${n}`.repeat(64), name: `Xu ${n}` });
const [A, B] = [await signUp(1), await signUp(2)];
const shop = (who) => api("GET", "/shop", undefined, who.cookie);
const buy = (who, k) => api("POST", "/shop/buy", { k }, who.cookie);
let s = await shop(A);
ok(s.coins === START_COINS && s.items.tomato === 5 && Object.keys(s.items).length === 1, "tài khoản mới có xu và cà chua dùng thử");
ok((await shop({ cookie: "" })).status === 401 && (await buy({ cookie: "" }, "egg")).status === 401, "khách không vào được kho");
ok((await Promise.all(["clap", "vang", "__proto__", "", null, { a: 1 }].map((k) => buy(A, k)))).every((r) => r.status === 400), "mua món lạ bị chặn");
const many = await Promise.all(Array.from({ length: 8 }, () => buy(A, "tomato")));
s = await shop(A); const got = many.filter((r) => r.status === 200).length;
ok(got === Math.floor(START_COINS / TOSSES.tomato.price) && s.coins === START_COINS - got * TOSSES.tomato.price && s.items.tomato === 5 + got * TOSSES.tomato.pack, "bấm mua dồn dập: không mua quá số xu, không mất xu oan");
ok((await buy(A, "egg")).status === 400 && !(await shop(A)).items.egg, "hết xu thì không mua được");
await api("PUT", "/me", { name: "Xu", avatar: 1, coins: 9999, items: { egg: 99 } }, A.cookie); ok((await shop(A)).coins === s.coins, "không tự cộng xu được");
ok(s.items.tomato <= HAVE_MAX, "không vượt mức giữ tối đa");

const { all } = await table(3, { cookies: [A.cookie, B.cookie], settings: { waves: 1 } });
const [a, b, guest] = all;
const n0 = s.items.tomato;
a.act("THROW", { to: b.id, k: "tomato" }); ok(await b.until((x) => x.v.throws.some((t) => t.k === "tomato" && t.by === a.id)), "ném cà chua: người khác thấy");
ok(await a.until((x) => x.v.bag?.n === n0 - 1) && (await shop(A)).items.tomato === n0 - 1, "kho bị trừ đúng một quả");
await nap(300); ok(!b.raw.includes('"bag"') && !guest.raw.includes('"bag"'), "người khác không thấy kho của mình");
b.act("THROW", { to: a.id, k: "kiss" }); ok(await b.until((x) => x.v.bag?.ok === false) && !a.raw.includes('"kiss"'), "chưa mua mà gửi thẳng lên máy chủ thì không ném được");
guest.act("THROW", { to: a.id, k: "tomato" }); guest.act("THROW", { to: b.id, k: "clap" }); ok(await a.until((x) => x.v.throws.some((t) => t.by === guest.id && t.k === "clap")) && !a.v.throws.some((t) => t.by === guest.id && t.k === "tomato"), "khách chỉ dùng được món miễn phí");
// Ván quá ngắn thì không có xu; ván đủ dài thì có
const before = (await shop(A)).coins;
a.act("DEAL", PAIR); await play(all); await a.until((x) => x.last("SCORE")); ok(a.last("SCORE").got === 0 && (await shop(A)).coins === before, "ván chơi vội dưới một phút rưỡi: có điểm, không có xu");
if (COUNT) {
  const t2 = await table(3, { cookies: [A.cookie, B.cookie], settings: { waves: 1 } }); const [c, d] = t2.all;
  c.act("DEAL", PAIR); await c.until((x) => x.v.phase === "ROLE_REVEAL"); t2.all.forEach((x) => x.act("READY")); await c.until((x) => x.v.phase === "DISCUSSION");
  const beat = setInterval(() => t2.all.forEach((x) => { try { x.ws.send("ping"); } catch { /* đã đóng */ } }), 10e3); // im lặng 45 giây là máy chủ coi như rớt mạng
  await nap(45e3); t2.all.find((x) => x.id === c.v.order[c.v.turn])?.act("END_TURN", "ngọt"); await nap(46e3);
  await play(t2.all); await d.until((x) => x.last("SCORE")); await c.until((x) => x.last("SCORE")); clearInterval(beat); const m = c.last("SCORE") || {};
  ok(m.got >= COINS.play && m.coins === before + m.got + m.quests.reduce((n, k) => n + QUESTS[k].coins, 0) && (await shop(A)).coins === m.coins, `ván thật đủ dài: nhận ${m.got} xu`);
}
ok((await api("POST", "/delete", { key: "2".repeat(64) }, B.cookie)).status === 200, "xóa tài khoản kèm kho đồ");
console.log(bad ? `HỎNG ${bad}` : "ĐẠT xu và cửa hàng");
process.exit(bad ? 1 : 0);
