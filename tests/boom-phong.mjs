/** Đặt Boom trên máy chủ thật: nhịp đều, mọi máy thấy một kết quả, vào trễ, rớt mạng, bấm quá nhanh, hết trận thì máy chủ nghỉ. */
import { TICK } from "../src/game/boom-config.js";
import { Bot, api, nap } from "./phong.mjs";

let bad = 0;
const ok = (c, t) => { console.log(c ? "  ĐẠT " : "  HỎNG", t); if (!c) bad++; };
const { code } = await api("POST", "/rooms", { game: "boom", settings: { rounds: 2, roundSec: 60, drop: "nhieu" } });
const all = [];
setInterval(() => all.forEach((b) => b.ws.readyState === 1 && b.ws.send("ping")), 12000).unref();
for (let i = 0; i < 3; i++) { const b = new Bot(code, `Bạn ${i}`); await b.until((x) => x.v); all.push(b); }
const [a, b, d] = all; const c = b; // phòng chỉ có 4 chỗ, chừa một chỗ cho người tới sau
await a.until((x) => x.v.players.length === 3);
ok(a.v.game === "boom" && a.v.settings.roundSec === 60 && a.v.settings.drop === "nhieu", "mở đúng game, đúng cài đặt");
const live = (x) => x.got.filter((m) => m.t === "LIVE").map((m) => m.d);
const ticks = (x) => live(x).filter((m) => m.p);
const at = (x, who) => { const t = ticks(x).at(-1); return t.p[live(x).findLast((m) => m.all).all.ids.indexOf(who.id)]; };
b.act("START"); await nap(300); ok(a.v.phase === "LOBBY", "chỉ chủ phòng mở được ván");
a.act("START"); await d.until((x) => live(x).some((m) => m.all));
ok(all.every((x) => live(x)[0].all?.ids.length === 3) && a.v.phase === "COUNT", "mọi máy nhận đủ bàn đấu trước khi đếm ngược xong");
ok(!all.some((x) => x.raw.includes('"hide"')), "không gửi đồ giấu trong gạch cho máy nào");
await a.until((x) => x.v.phase === "FIGHT"); const k = `${a.v.rid}|${a.v.no}`;
const states = () => c.got.filter((m) => m.t === "STATE").length; const before = states(); const t0 = Date.now(); const n0 = ticks(c).length;
await nap(3000);
const list = ticks(c).slice(n0); const speed = (list.at(-1).t - list[0].t) / ((Date.now() - t0) / 1000);
ok(Math.abs(speed - 1000 / TICK) < 1.5, `máy chủ chạy đều ${speed.toFixed(1)} nhịp mỗi giây`);
ok(list.every((m, i) => !i || m.t > list[i - 1].t) && states() === before, "nhịp không lặp, không kéo theo việc phát lại cả ván");
const size = JSON.stringify(list.at(-1)).length; ok(size < 700, `mỗi nhịp gửi ${size} chữ`);

/* Đi và đặt bom */
const from = at(b, b); const face = [2, 4, 3, 1].find((f) => { const p = live(b).find((m) => m.all).all; const x = from[0] / 1000 + [0, 0, 1, 0, -1][f]; const y = from[1] / 1000 + [0, -1, 0, 1, 0][f]; return x >= 0 && y >= 0 && x < p.w && y < p.h && p.g[y * p.w + x] === "0"; });
b.send({ t: "LIVE", d: { k: "sai", i: [1, face, 0] } }); await nap(200); ok(at(b, b)[4] === 0, "phím bấm của hiệp khác bị bỏ qua");
b.send({ t: "LIVE", d: { k, b: 1 } }); b.send({ t: "LIVE", d: { k, i: [1, face, 0] } }); await nap(450); b.send({ t: "LIVE", d: { k, i: [2, 0, 8] } }); await nap(200);
ok(all.every((x) => at(x, b)[4] === 2 && (at(x, b)[0] !== from[0] || at(x, b)[1] !== from[1])), "một người đi, mọi máy đều thấy");
ok(all.every((x) => ticks(x).at(-1).b.length === 1), "bom hiện trên mọi máy");

/* Rớt mạng, vào trễ */
c.ws.close(); await nap(400); c.got = []; c.connect(); await c.until((x) => live(x).some((m) => m.all)); await nap(200);
ok(ticks(c).length > 1 && ticks(c)[0].t >= live(c).find((m) => m.all).all.t, "nối lại thì có ngay cả bàn đấu rồi chạy tiếp");
const e = new Bot(code, "Tới sau"); all.push(e); await e.until((x) => live(x).some((m) => m.all)); ok(live(e).find((m) => m.all).all.ids.length === 3 && !e.v.players.find((p) => p.id === e.id).inGame, "người vào giữa trận được xem, chưa được đấu");
e.send({ t: "LIVE", d: { k, b: 1 } });

/* Mọi người trừ d tự nổ: d thắng */
await a.until((x) => ticks(x).some((m) => m.e.some((y) => y[0] === "f")), 6000);
const same = (f) => new Set(all.filter((x) => x !== c && x !== e).map((x) => JSON.stringify(ticks(x).flatMap((m) => m.e.filter((y) => y[0] === f))))).size === 1;
ok(same("f") && same("g"), "mọi máy thấy cùng vụ nổ, cùng gạch vỡ");
/** Đứng yên đặt bom hoài cho tới khi bị loại: đấu lẻ thì lần đầu còn tự thoát khỏi bóng. */
const boomer = (list, key) => { const t = setInterval(() => list.forEach((x) => x.ws.readyState === 1 && x.send({ t: "LIVE", d: { k: key, b: 1 } })), 300); return () => clearInterval(t); };
let stop = boomer([a, b], k);
ok(await a.until((x) => ticks(x).some((m) => m.e.some((y) => y[0] === "t")), 6000), "dính lửa thì bị nhốt trong bóng");
ok(await a.until((x) => x.v.phase === "SCORE", 25000), "chỉ còn một người thì hết hiệp ngay"); stop(); await nap(100);
ok(all.every((x) => x.v.show?.by === d.id && x.v.show.why === "last") && a.v.players.find((p) => p.id === d.id).rounds === 1, "mọi máy cùng thấy một người thắng hiệp");
const idle = ticks(a).length; await nap(1000); ok(ticks(a).length === idle, "nghỉ giữa hiệp thì máy chủ không gõ nhịp");
ok(await e.until((x) => x.v.phase === "FIGHT" && x.v.no === 2, 12000) && live(e).findLast((m) => m.all).all.ids.length === 4, "hiệp sau người tới trễ được đấu");

/* Bấm quá nhanh, rời giữa trận, hết ván */
const k2 = `${a.v.rid}|2`; for (let i = 0; i < 400; i++) b.ws.readyState === 1 && b.ws.send(JSON.stringify({ t: "LIVE", d: { k: k2, i: [i + 1, i % 5, 0] } })); await nap(500); ok(b.ws.readyState > 1, "gửi dồn dập thì bị ngắt");
b.connect(); await nap(600); stop = boomer([b, d, e], k2);
ok(await a.until((x) => x.v.phase === "END_GAME", 35000), "đủ số hiệp thì tổng kết"); stop();
const top = a.v.players.filter((p) => p.won); ok(top.length === 2 && top.every((p) => p.rounds === 1 && p.gain > 0) && [a, d].every((x) => top.some((p) => p.id === x.id)) && a.v.end.titles, `hai người cùng thắng một hiệp thì đồng hạng nhất`);
a.act("START"); ok(await a.until((x) => x.v.phase === "COUNT" && x.v.gid === 2), "chơi ván mới ngay được");
all.forEach((x) => x.ws.close());
console.log(bad ? `HỎNG ${bad}` : "ĐẠT Đặt Boom trên máy chủ");
process.exit(bad ? 1 : 0);
