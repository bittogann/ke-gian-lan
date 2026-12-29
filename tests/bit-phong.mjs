/** BitParty trên máy chủ thật: nhịp đều, giấu bí mật, vào trễ, rớt mạng, bấm quá nhanh, chọn trò, hết ván. */
import { GAMES, TICK } from "../src/game/bit-config.js";
import { Bot, api, nap } from "./phong.mjs";

let bad = 0;
const ok = (c, t) => { console.log(c ? "  ĐẠT " : "  HỎNG", t); if (!c) bad++; };
const only = (...k) => Object.keys(GAMES).filter((x) => !k.includes(x));
const live = (x) => x.got.filter((m) => m.t === "LIVE").map((m) => m.d); const ticks = (x) => live(x).filter((m) => m.p); const all = (x) => live(x).findLast((m) => m.all)?.all;
const xy = (x, who) => ticks(x).at(-1).p[all(x).ids.indexOf(who.id)]; const key = (x) => `${x.v.rid}|${x.v.no}`; const phase = (x, k, ms) => x.until((y) => y.v.phase === k, ms);
const room = async (settings, n) => { const { code } = await api("POST", "/rooms", { game: "bit", settings: { open: false, ...settings } }); const list = []; for (let i = 0; i < n; i++) { const b = new Bot(code, `Bạn ${i}`); await b.until((x) => x.v); list.push(b); } await list[0].until((x) => x.v.players.length === n); return list; };
setInterval(() => rooms.flat().forEach((b) => b.ws.readyState === 1 && b.ws.send("ping")), 12000).unref();
const rooms = await Promise.all([room({ rounds: 3, off: only("huc") }, 3), room({ rounds: 3, off: only("tron") }, 3), room({ rounds: 3, off: only("pha", "keo") }, 4), room({}, 6)]);

/* Phòng 1: nhịp, phím bấm, rớt mạng, vào trễ, hết ván */
const main = async ([a, b, c]) => {
  ok(a.v.game === "bit" && a.v.settings.rounds === 3 && a.v.settings.off.length === 19, "mở đúng game, đúng cài đặt, chỉ bật một trò");
  a.act("SETTINGS", { off: only("pha") }); await nap(200); ok(a.v.settings.off.length === 19 && !a.v.settings.off.includes("huc"), "không cho tắt hết các trò hai người chơi được");
  b.act("START"); await nap(250); ok(a.v.phase === "LOBBY", "chỉ chủ phòng mở được ván");
  a.act("START"); await phase(a, "FIGHT", 9000); ok([a, b, c].every((x) => all(x)?.ids.length === 3) && a.v.play === "huc", "mọi máy nhận đủ sân trước khi vào chơi");
  const states = () => c.got.filter((m) => m.t === "STATE").length; await nap(300); const before = states(); const n0 = ticks(c).length; const t0 = Date.now(); await nap(2500); const list = ticks(c).slice(n0); const speed = (list.at(-1).t - list[0].t) / ((Date.now() - t0) / 1000);
  ok(Math.abs(speed - 1000 / TICK) < 1.6, `máy chủ chạy đều ${speed.toFixed(1)} nhịp mỗi giây`); ok(list.every((m, i) => !i || m.t > list[i - 1].t) && states() === before, "nhịp không lặp, không kéo theo việc phát lại cả ván"); const size = Math.round(list.reduce((n, m) => n + JSON.stringify(m).length, 0) / list.length); ok(size < 500, `mỗi nhịp gửi trung bình ${size} chữ`);
  const k = key(a); const from = xy(b, b); b.send({ t: "LIVE", d: { k: "sai", i: [1, 5, 0, 0, 0] } }); b.send({ t: "LIVE", d: { k, i: ["x"] } }); b.send({ t: "LIVE", d: { k, i: [1, 99, 0, 0, 0] } }); await nap(200); ok(JSON.stringify(xy(b, b).slice(0, 2)) === JSON.stringify(from.slice(0, 2)), "phím bấm sai hay của vòng khác bị bỏ qua");
  const to = from[0] > 0 ? 13 : 5; b.send({ t: "LIVE", d: { k, i: [1, to, 0, 0, ticks(b).at(-1).t] } }); await nap(400); b.send({ t: "LIVE", d: { k, i: [2, 0, 8, 0, ticks(b).at(-1).t] } }); await nap(200); ok([a, b, c].every((x) => Math.abs(xy(x, b)[0] - from[0]) > 100), "một người đi, mọi máy đều thấy");
  c.ws.close(); await nap(300); c.got = []; c.connect(); await c.until((x) => !!all(x)); await nap(200); ok(ticks(c).length > 1, "nối lại thì có ngay cả sân rồi chạy tiếp");
  const e = new Bot(a.code, "Tới sau"); rooms[0].push(e); await e.until((x) => !!all(x)); ok(all(e).ids.length === 3 && !e.v.players.find((p) => p.id === e.id).inGame, "người vào giữa vòng được xem, chưa được chơi");
  /* a và b chạy khỏi trống: c thắng */
  let n = 10; const out = setInterval(() => [a, b].forEach((x) => { if (x.ws.readyState !== 1 || !ticks(x).length) return; const p = xy(x, x); const d = ((Math.round((Math.atan2(p[0], p[1]) / (Math.PI * 2)) * 16) + 16) % 16) + 1; x.send({ t: "LIVE", d: { k: key(x), i: [n++, d, 1, 0, ticks(x).at(-1).t] } }); }), 150);
  ok(await phase(a, "SCORE", 30000), "chỉ còn một người thì hết vòng ngay"); await nap(150); const top = a.v.show; ok(top.rows.find((r) => r.id === c.id).gain === 3 && [b, c, e].every((x) => JSON.stringify(x.v.show) === JSON.stringify(top)), "mọi máy cùng thấy một kết quả, người trụ lại được 3 điểm"); const idle = ticks(a).length; await nap(700); ok(ticks(a).length === idle, "nghỉ giữa vòng thì máy chủ không gõ nhịp");
  ok(await a.until((x) => x.v.phase === "FIGHT" && x.v.no === 2, 16000) && all(e).ids.length === 4, "vòng sau người tới trễ được chơi"); clearInterval(out);
  for (let i = 0; i < 700; i++) if (b.ws.readyState === 1) b.ws.send(JSON.stringify({ t: "LIVE", d: { k: key(a), i: [1000 + i, i % 17, 0, 0, 0] } })); await nap(500); ok(b.ws.readyState > 1, "gửi dồn dập thì bị ngắt"); b.connect(); await nap(400);
};
/* Phòng 2: trốn tìm giấu người hóa đồ vật */
const hide = async (list) => {
  list[0].act("START"); await phase(list[0], "FIGHT", 9000); await nap(300); const ids = all(list[0]).ids; const seek = list.find((x) => x.id === ids[all(x).x.q]); const others = list.filter((x) => x !== seek);
  await nap(500); ok(ticks(seek).at(-1).p.filter((p) => p[0] === 0 && p[1] === 0 && (p[3] & 16)).length === 2 && !ticks(seek).at(-1).m.length, "người tìm đang bịt mắt thì máy họ không nhận được chỗ của ai");
  const go = (x, b) => x.send({ t: "LIVE", d: { k: key(x), i: [x.k = (x.k || 0) + 1, 0, 1, b, ticks(x).at(-1).t] } }); others.forEach((x) => go(x, 1)); await nap(7000);
  const t = ticks(seek).at(-1); const txt = JSON.stringify(ticks(seek)); ok(t.m.length === 2 && ids.every((id, i) => id === seek.id || (t.p[i][0] === 0 && t.p[i][1] === 0)), "hết bịt mắt: thấy đồ vật nhưng không biết là ai"); ok(!txt.includes('"morph"') && !txt.includes('"itch"') && !/"h":/.test(txt) && !live(seek).some((m) => m.all?.x?.h), "không gói nào lộ ai hóa thành gì"); ok(Array.isArray(ticks(others[0]).at(-1).p) && !ticks(others[0]).at(-1).m, "người trốn thì thấy đủ mọi người");
  seek.ws.close(); await nap(300); seek.got = []; seek.connect(); await seek.until((x) => !!all(x)); const f = all(seek); ok(!f.x.h && f.p.every((p, i) => f.ids[i] === seek.id || (p[0] === 0 && p[1] === 0)), "nối lại thì cả sân gửi lại cũng được che");
};
/* Phòng 3: chỉ kẻ phá hoại biết mình là ai; bỏ phiếu */
const spy = async (list) => {
  list[0].act("START"); await phase(list[0], "FIGHT", 9000); if (list[0].v.play !== "pha") { const end = setInterval(() => {}, 1e6); await list[0].until((x) => x.v.phase === "FIGHT" && x.v.play === "pha", 100000); clearInterval(end); } await nap(400); const k = key(list[0]);
  const know = list.filter((x) => live(x).some((m) => m.k === k && (m.bad || m.all?.bad))); ok(know.length === 1, "chỉ đúng một máy được biết mình là kẻ phá hoại"); const bad0 = know[0]; const seat = all(bad0).ids.indexOf(bad0.id);
  ok(await list[0].until((x) => ticks(x).some((m) => m.x?.w > 0), 40000), "tới giờ thì họp"); list.forEach((x) => x.send({ t: "LIVE", d: { k, v: x === bad0 ? -2 : seat } })); ok(await phase(list[0], "SCORE", 4000) && list[0].v.show.saved && list[0].v.show.bad === bad0.id, "ai cũng bỏ phiếu xong thì có kết quả ngay, mời đúng người thì cả nhóm thắng");
};
/* Phòng 4: đủ 6 người, đủ các vòng */
const full = async (list) => {
  const extra = new Bot(list[0].code, "Thứ bảy"); await nap(700); ok(!extra.v?.players?.some((p) => p.id === extra.id) && list[0].v.players.length === 6, "phòng đủ 6 người thì không vào thêm được"); extra.ws.close();
  ok(list[0].v.settings.rounds === 5, "mặc định 5 vòng"); list[0].act("START"); await phase(list[0], "FIGHT", 9000); ok(all(list[5]).ids.length === 6, "sáu người vào chung một sân"); list.slice(1).forEach((x) => x.send({ t: "LEAVE" })); ok(await phase(list[0], "END_GAME", 4000) || list[0].v.phase === "LOBBY", "mọi người rời hết thì ván tự kết thúc");
};
await Promise.all([main, hide, spy, full].map((f, i) => (!process.env.PHONG || process.env.PHONG.includes(i + 1) ? f(rooms[i]) : 0)));
rooms.flat().forEach((x) => x.ws.close());
console.log(bad ? `HỎNG ${bad}` : "ĐẠT BitParty trên máy chủ");
process.exit(bad ? 1 : 0);
