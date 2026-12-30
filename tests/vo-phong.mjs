/** Võ Đài Loạn Đả trên máy chủ thật: chọn phái, nhịp đều, phím bấm, rớt mạng, vào trễ, rớt đài, điểm hạng, trận có bot, đấu đội. */
import { KEYS_VO, TICK } from "../src/game/vo-config.js";
import { Bot, api, nap } from "./phong.mjs";

let bad = 0;
const ok = (c, t) => { console.log(c ? "  ĐẠT " : "  HỎNG", t); if (!c) bad++; };
const live = (x) => x.got.filter((m) => m.t === "LIVE").map((m) => m.d); const ticks = (x) => live(x).filter((m) => m.p); const all = (x) => live(x).findLast((m) => m.all)?.all;
const line = (x, who) => ticks(x).at(-1).p[all(x).ids.indexOf(who.id)]; const X = (x, who) => line(x, who)[3]; const key = (x) => `${x.v.rid}|${x.v.no}`; const phase = (x, k, ms = 20000) => x.until((y) => y.v.phase === k, ms);
const who = async (name) => { const user = `vo${Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => x.toString(16).padStart(2, "0")).join("")}`; return (await api("POST", "/register", { user, key: "ab".repeat(32), name, avatar: 1 })).cookie; };
const room = async (settings, n, cookies = []) => { const { code } = await api("POST", "/rooms", { game: "vo", settings: { open: false, minutes: 2, arena: "cho", ...settings } }); const list = []; for (let i = 0; i < n; i++) { const b = new Bot(code, `Bạn ${i}`, { cookie: cookies[i] || "" }); await b.until((x) => x.v); list.push(b); } await list[0].until((x) => x.v.players.length === n); return list; };
let n = 0; const go = (x, dir, btn = 0) => { if (x.ws.readyState === 1 && ticks(x).length) x.send({ t: "LIVE", d: { k: key(x), i: [++n, dir, 0, btn, ticks(x).at(-1).t] } }); };
/** Cứ đi về một phía cho tới khi rớt hết mạng. Trả về hàm dừng. */
const jump = (x, dir) => { const t = setInterval(() => { if (x.v.phase === "FIGHT") go(x, dir); }, 150); return () => clearInterval(t); };
const rooms = await Promise.all([room({}, 2, [await who("Một"), await who("Hai")]), room({}, 1), room({ mode: "doi", arena: "dinh" }, 4)]);
setInterval(() => rooms.flat().forEach((b) => b.ws.readyState === 1 && b.ws.send("ping")), 12000).unref();

/* Hai người có tài khoản: chọn phái, phím bấm, mạng, điểm hạng */
const main = async ([a, b]) => {
  ok(a.v.game === "vo" && await a.until((x) => x.v.players.every((p) => p.vo === 0)), "người có tài khoản bắt đầu với 0 điểm hạng");
  b.act("START"); await nap(250); ok(a.v.phase === "LOBBY", "chỉ chủ phòng mở được trận");
  a.act("START"); await phase(a, "PICK"); ok(a.v.players.every((p) => KEYS_VO.includes(p.school) && !p.lock) && a.v.remain > 9000, "vào trận là chọn phái, có gợi ý sẵn");
  a.act("PICK", { k: "khong-co" }); a.act("PICK", { k: "lan" }); await b.until((x) => x.v.players[0].school === "lan"); ok(b.v.players[0].school === "lan", "đổi phái thì mọi máy thấy, phái lạ bị bỏ qua");
  a.act("PICK", { k: "gay", lock: true }); await nap(150); a.act("PICK", { k: "dep" }); await nap(150); ok(b.v.players[0].school === "gay" && b.v.phase === "PICK", "chốt rồi thì không đổi được nữa, còn đợi người kia");
  b.act("PICK", { k: "vovi", lock: true }); await phase(a, "COUNT", 2000); ok(a.v.phase === "COUNT" && all(a)?.ids.length === 2 && all(b)?.arena === "cho", "ai cũng chốt thì đếm ngược ngay, mọi máy có đủ võ đài");
  await phase(a, "FIGHT"); const began = Date.now(); const states = () => a.got.filter((m) => m.t === "STATE").length; await nap(300); const s0 = states(); const n0 = ticks(b).length; const t0 = Date.now(); await nap(2500); const list = ticks(b).slice(n0); const speed = (list.at(-1).t - list[0].t) / ((Date.now() - t0) / 1000);
  ok(Math.abs(speed - 1000 / TICK) < 1.8 && states() === s0, `máy chủ chạy đều ${speed.toFixed(1)} nhịp mỗi giây, không phát lại cả ván`); const size = Math.round(list.reduce((q, m) => q + JSON.stringify(m).length, 0) / list.length); ok(size < 450, `mỗi nhịp gửi trung bình ${size} chữ`);
  const x0 = X(b, b); b.send({ t: "LIVE", d: { k: "sai", i: [1, 5, 0, 0, 0] } }); b.send({ t: "LIVE", d: { k: key(b), i: ["x"] } }); b.send({ t: "LIVE", d: { k: key(b), i: [1, 99, 0, 0, 0] } }); await nap(250); ok(X(b, b) === x0, "phím bấm sai hay của trận khác bị bỏ qua");
  const dir = x0 > 0 ? 3 : 5; go(b, dir); await nap(350); go(b, 4); await nap(250); ok([a, b].every((x) => Math.abs(X(x, b) - x0) > 40), "một người chạy, mọi máy đều thấy");
  b.ws.close(); await nap(300); b.got = []; b.connect(); await b.until((x) => !!all(x)); await nap(250); ok(ticks(b).length > 1, "nối lại thì có ngay cả võ đài rồi đánh tiếp"); const x1 = X(b, b); n = 0; go(b, dir); await nap(300); go(b, 4); await nap(150); ok(X(b, b) !== x1, "nối lại xong bấm phím ăn ngay");
  const c = new Bot(a.code, "Tới sau"); rooms[0].push(c); await c.until((x) => !!all(x)); ok(all(c).ids.length === 2 && !c.v.players.find((p) => p.id === c.id).inGame, "người vào giữa trận được xem, chưa được đánh"); n = 100;
  await nap(Math.max(0, 34000 - (Date.now() - began))); const stop = jump(b, X(b, b) > 0 ? 5 : 3); ok(await phase(a, "END_GAME", 45000), "rớt hết mạng thì hết trận"); stop(); await nap(400);
  const e = a.v.end; const row = (x) => a.v.end.rows.find((r) => r.id === x.id); ok(row(a).place === 1 && row(b).place === 2 && row(b).lives === 0 && JSON.stringify(c.v.end) === JSON.stringify(e), "người trụ lại đứng nhất, mọi máy cùng một kết quả");
  if (!e.ranked || row(a).pts !== 20) console.log(JSON.stringify(e)); ok(e.ranked && row(a).delta === 20 && row(b).delta === -10 && row(a).pts === 20 && row(b).pts === 0, "trận toàn người thật có tính điểm hạng, không xuống dưới 0"); ok(await c.until((x) => x.v.players.find((p) => p.id === a.id).vo === 20), "điểm hạng đã lưu trên máy chủ, cả phòng thấy");
  const idle = ticks(a).length; await nap(600); ok(ticks(a).length === idle, "hết trận thì máy chủ không gõ nhịp"); a.act("START"); ok(await phase(c, "PICK") && c.v.players.find((p) => p.id === c.id).inGame && c.v.arena === "cho", "đánh tiếp ngay từ bảng kết quả, người tới trễ được vào");
  b.send({ t: "LEAVE" }); await nap(300); a.act("PICK", { lock: true }); c.act("PICK", { lock: true }); ok(await phase(a, "COUNT", 3000), "người rời đi thì không phải đợi họ chọn phái");
};
/* Một người với ba bot: không tính hạng, thua hết thì máy chủ đánh nốt */
const bots = async ([a]) => {
  a.act("BOTS", 3); if (!await a.until((x) => x.v.players.length === 4, 1500)) { for (let i = 0; i < 3; i++) { a.act("BOT_ADD"); await nap(120); } } ok(await a.until((x) => x.v.players.length === 4), "thêm được ba bot"); a.act("START"); await phase(a, "PICK"); ok(a.v.players.filter((p) => p.bot).every((p) => p.lock) && new Set(a.v.players.filter((p) => p.bot).map((p) => p.school)).size === 3, "bot tự chọn ba phái khác nhau"); a.act("PICK", { lock: true });
  await phase(a, "FIGHT"); await nap(400); const stop = jump(a, X(a, a) > 0 ? 5 : 3); ok(await phase(a, "END_GAME", 60000), "người thật hết mạng thì trận xong sớm, không bắt xem bot"); stop(); ok(!a.v.end.ranked && a.v.end.rows.length === 4 && a.v.end.rows.every((r) => r.delta === null) && a.v.end.rows[0].place === 1, "trận có bot không tính điểm hạng, vẫn có người thắng");
};
const duo = async (l) => {
  l[0].act("START"); await phase(l[0], "PICK"); l.forEach((x) => x.act("PICK", { lock: true })); await phase(l[0], "COUNT"); const s = all(l[0]); ok(s.teams && s.team.filter((t) => t === 0).length === 2 && s.arena === "dinh", "2 đấu 2 chia đúng hai đội"); await phase(l[0], "FIGHT"); await nap(400);
  const lose = s.ids.filter((_, i) => s.team[i] === 1).map((id) => l.find((x) => x.id === id)); const stops = lose.map((x) => jump(x, X(x, x) > 0 ? 5 : 3)); ok(await phase(l[0], "END_GAME", 60000), "một đội hết mạng thì xong trận"); stops.forEach((f) => f()); const { rows } = l[0].v.end; ok(rows.filter((r) => r.place === 1).length === 2 && rows.filter((r) => r.place === 1).every((r) => r.team === 0), "cả đội thắng cùng đứng nhất");
};
await Promise.all([main(rooms[0]), bots(rooms[1]), duo(rooms[2])].map((p) => p.catch((e) => ok(false, e.stack.slice(0, 400)))));
rooms.flat().forEach((b) => b.ws.close());
console.log(bad ? `HỎNG ${bad}` : "ĐẠT phòng Võ Đài Loạn Đả");
process.exit(bad ? 1 : 0);
