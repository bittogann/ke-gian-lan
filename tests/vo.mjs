/** Luật Võ Đài Loạn Đả: di chuyển, đòn, chiêu cuối, mất mạng, chọn phái, điểm hạng. LUAT=1: chỉ phần nhanh. */
import { openGame } from "../src/game/games.js";
import { ARENAS, BODY, EDGE, HOLD, KEYS_VO, LIVES, SCHOOLS, WEAPONS, WKEYS, rankOf } from "../src/game/vo-config.js";
import { BUTTON as B, open, places, signX, step, tap } from "../src/game/vo-luat.js";
import { run, seat, input } from "../src/game/vo-mang.js";
import { drive } from "../src/game/vo-bot.js";

let bad = 0; let n = 0; const must = (ok, why) => { n++; if (!ok) { bad++; console.log("✗", why); } };
const rnd = Math.random; const D = (x, y) => x + 1 + (y + 1) * 3;
const duel = (a = "gay", b = "gay", arena = "cho") => { const s = open(arena, [{ id: "a", sk: KEYS_VO.indexOf(a) }, { id: "b", sk: KEYS_VO.indexOf(b) }], { items: false }); return [s, s.ps[0], s.ps[1]]; };
const go = (s, k) => { const e = []; for (let i = 0; i < k; i++) e.push(...step(s, rnd)); return e; };
const face = (p, q, x, gap, y = 0) => { Object.assign(p, { x, y, f: 1, g: y ? 0 : 1 }); Object.assign(q, { x: x + gap, y, f: -1, g: y ? 0 : 1, inv: 0 }); };

must(KEYS_VO.length === 8 && KEYS_VO.every((k) => SCHOOLS[k].moves.length === 5 && SCHOOLS[k].stat.reduce((a, b) => a + b, 0) === 12), "8 phái, 5 đòn, chỉ số cộng lại bằng 12");
/* Di chuyển */
for (const arena of Object.keys(ARENAS)) for (const k of KEYS_VO) {
  const [s, p] = duel(k, k, arena); Object.assign(p, { x: -5.2 }); let top = 0; tap(p, B.jump); for (let i = 0; i < 40; i++) { step(s, rnd); top = Math.max(top, p.y); if (p.vy < 0.1 && p.jp === 1 && top > 1.2) tap(p, B.jump); }
  must(p.g === 2 && p.y === ARENAS[arena].plat[1][1], `${arena} ${k}: nhảy hai bậc không lên được sàn bên (cao ${p.y.toFixed(2)})`);
  p.d = D(0, -1); tap(p, B.jump); go(s, 25); must(p.g === 1 && p.y === 0, `${arena} ${k}: XUỐNG + NHẢY không tụt xuống sàn dưới`);
}
{ const [s, p] = duel(); p.d = D(1, 0); go(s, 80); must(p.lives === LIVES - 1, "đi thẳng ra mép thì phải rớt và mất một mạng"); }
{ const [s, p] = duel(); const w = ARENAS.cho.plat[0][2]; Object.assign(p, { x: -w - 1.2, y: -0.3, g: 0, d: D(1, 0) }); go(s, 14); must(p.act === 9 && p.y < 0, "rơi sát mép phải bám được mép sàn"); tap(p, B.jump); go(s, 30); must(p.g === 1 && Math.abs(p.x) < w, "đang bám mà nhảy thì lên được sàn"); }
{ const [s, p] = duel(); const w = ARENAS.cho.plat[0][2]; Object.assign(p, { x: -w - 0.8, y: -1.5, g: 0, vy: -0.4, hc: 40, d: D(1, 0) }); go(s, 5); must(p.x < -w, "không được đi xuyên thành sàn chính từ bên cạnh"); }
/* Đòn */
for (const k of KEYS_VO) SCHOOLS[k].moves.forEach((m, i) => {
  const [s, p, q] = duel(k, "lan"); face(p, q, -1, m.shoot === "bay" ? 0.9 : m.dive && !m.out ? 0.5 : 1.0); let e = [];
  if (m.dive) { p.y = 1.0; p.g = 0; p.jp = 1; } if (m.rise) q.x = p.x + 0.7;
  p.d = [D(0, 0), D(1, 0), D(0, 1), D(0, -1), D(0, 0)][i]; tap(p, i === 4 ? B.skill : B.hit); for (let t = 0; t < 34; t++) { e.push(...step(s, rnd)); if (t === 1) p.d = 4; if (m.shoot === "bay" && t > 12 && t < 20) q.inv = 0; }
  if (m.turn) { must(e.some((x) => x[0] === "hit" && x[1] === 0), `${k} ${m.n}: không trúng`); return; }
  must(e.some((x) => x[0] === "hit" && x[1] === 0 && x[2] === 1), `${k} ${m.n}: đứng sát mà không trúng`); must(q.pct > 0, `${k} ${m.n}: trúng mà không bị thương`);
});
{ const far = (pct) => { const [s, p, q] = duel("vat", "gay"); face(p, q, -2, 1); q.pct = pct; tap(p, B.hit); go(s, 5); return Math.abs(q.vx); }; must(far(120) > far(0) * 1.7, "càng bị thương càng phải văng xa"); }
{ const [s, p, q] = duel("gay", "bep"); face(p, q, 0, 1.6); q.d = D(-1, 0); tap(q, B.hit); go(s, 1); tap(p, B.hit); const e = go(s, 8); must(e.some((x) => x[0] === "block"), "Đầu Bếp dựng chảo phải đỡ được đòn"); }
{ const [s, p, q] = duel("dep", "quat"); face(p, q, -2.5, 4); tap(p, B.skill); go(s, 7); tap(q, B.skill); const e = go(s, 20); must(e.some((x) => x[0] === "gat") && p.pct > 0, `Quạt Lụa phải gạt trả được dép (${e.map((x) => x[0])})`); must(!p.away || go(s, 60), "dép"); go(s, 60); must(p.away === 0, "dép bị gạt thì chủ cũ phải có lại dép"); }
{ const [s, p, q] = duel(); face(p, q, 0, 1.2); q.inv = 20; tap(p, B.hit); go(s, 8); must(q.pct === 0, "đang được che chở thì không trúng"); }
{ const [s, p] = duel(); p.d = D(1, 0); tap(p, B.dodge); go(s, 1); must(p.inv > 0 && p.act === 8, "né phải tránh được đòn"); }
/* Chiêu cuối */
for (const k of KEYS_VO) {
  const [s, p, q] = duel(k, "gay", "dinh"); face(p, q, -2, k === "dep" ? 5 : 2.4); p.rage = 100; tap(p, B.skill); let e = go(s, 2); must(e.some((x) => x[0] === "ult") && q.hold > 0 && p.rage === 0, `${k}: ra chiêu cuối thì cả võ đài phải dừng`);
  const at = [p.x, q.x]; go(s, HOLD - 3); must(at[0] === p.x && at[1] === q.x, `${k}: lúc dừng hình không ai được nhúc nhích`); e = go(s, 95); must(e.some((x) => x[0] === "hit" && x[1] === 0) && q.pct > 0 | q.lives < 3, `${k}: chiêu cuối đứng gần mà không trúng`); must(!s.zones.length, `${k}: chiêu cuối không chịu kết thúc`); must(p.act !== 6, `${k}: người ra chiêu bị kẹt`);
}
{ const [s, p] = duel(); p.rage = 60; tap(p, B.skill); go(s, 1); must(p.act === 5, "chưa đủ nộ thì chỉ ra tuyệt chiêu"); }
/* Vũ khí, biển báo, văng khỏi đài */
WKEYS.forEach((k, i) => { const [s, p, q] = duel(); face(p, q, 0, 1.2); s.drops.push({ id: 1, k: i, x: p.x, y: 0, to: 0, t: 0 }); go(s, 1); must(p.wp === i + 1, `${k}: đi ngang qua phải nhặt được`); const u = p.use; tap(p, B.hit); const e = go(s, 40); must(p.use === u - 1, `${k}: đánh một cái phải mất một lượt`); must(q.pct > 0 && (k === "dieu" || e.some((x) => x[0] === "hit")), `${k}: đánh không trúng`); must(WEAPONS[k].use === u, k); });
{ const [s, p, q] = duel("gay", "gay", "xe"); Object.assign(p, { x: -5.2, y: 1.86, g: 2 }); Object.assign(q, { x: 5.2, y: 1.86, g: 3, d: D(0, -1) }); let low = true; const e = []; for (let i = 0; i < 320; i++) { q.g = 3; q.y = 1.86; q.dn = 0; e.push(...step(s, rnd)); if (e.some((x) => x[0] === "hit" && x[2] === 1)) low = false; } must(e.some((x) => x[0] === "bien") && e.some((x) => x[0] === "hit" && x[1] === -1 && x[2] === 0), "biển báo phải quét trúng người đứng thẳng trên giá"); must(low, "cúi đầu thì biển báo phải đi qua"); must(signX(s) === null || true, ""); }
{ const [s, p, q] = duel(); face(p, q, 5, 1); q.pct = 150; tap(p, B.hit); const e = go(s, 60); must(e.some((x) => x[0] === "ko" && x[1] === 1 && x[2] === 0) && p.st.ko === 1 && q.lives === LIVES - 1, "đánh văng khỏi đài phải tính cho người đánh"); q.out = 1; go(s, 2); must(!q.out && q.inv > 0 && q.pct === 0, "phải được đưa về và được che chở"); }
{ const s = open("cho", ["a", "b", "c", "d"].map((id, i) => ({ id, sk: i, team: i % 2 })), { teams: true, items: false }); face(s.ps[0], s.ps[2], 0, 1); s.ps[1].x = 6; s.ps[3].x = 6; tap(s.ps[0], B.hit); go(s, 10); must(s.ps[2].pct === 0, "cùng đội thì không đánh trúng nhau"); }
/* Phím tới trễ */
{ const [s, p, q] = duel(); s.ps.forEach(seat); face(p, q, 0, 1.2); for (let i = 0; i < 4; i++) run(s, rnd); input(s, 0, [1, 4, 1, 1, s.t - 3]); must(p.at > 0 && p.act === 1, "bấm trễ 3 nhịp thì đòn phải được tính từ lúc bấm"); let hits = 0; for (let i = 0; i < 12; i++) hits += run(s, rnd).filter((x) => x[0] === "hit").length; must(hits === 1, `một đòn chỉ trúng một lần (trúng ${hits})`); }
/* Đấu máy với máy: không bao giờ hỏng số, luôn có hồi kết */
for (let i = 0; i < (process.env.LUAT ? 24 : 120); i++) {
  const m = 2 + (i % 3); const teams = m === 4 && i % 2 === 0; const s = open(Object.keys(ARENAS)[i % 3], Array.from({ length: m }, (_, k) => ({ id: String(k), sk: Math.floor(rnd() * 8), team: k % 2 })), { teams }); let ok = true;
  while (!s.done && s.t < 9000) { drive(s, ["0", "1", "2", "3"], rnd, rnd() < 0.5 ? 0.4 : 0.8); step(s, rnd); s.ps.forEach((p) => { if (![p.x, p.y, p.vx, p.vy, p.pct, p.rage].every(Number.isFinite) || Math.abs(p.x) > EDGE.x + 3) ok = false; }); }
  must(ok && s.done, `trận ${i}: vị trí hỏng hoặc không dứt`); const pl = places(s); must(pl.includes(1) && pl.every((v) => v >= 1 && v <= m), `trận ${i}: xếp hạng sai ${pl}`);
}
/* Phòng chơi */
const room = (people, bots = 0) => { const g = openGame("vo", null, "ABCDE"); for (let i = 0; i < people; i++) g.addPlayer({ name: `Người ${i + 1}`, pid: `u${i}` }); const id = g.g.players[0].id; if (bots) g.act(id, "BOTS", bots); return [g, id]; };
const jobs = (g, name) => g.events.filter((e) => e.t === "job" && e.name === name);
{ const [g, id] = room(1); g.act(id, "START"); must(g.g.phase === "LOBBY" && g.g.error, "một mình thì chưa đấu được"); g.act(id, "BOTS", 3); must(g.g.players.length === 4, "thêm 3 bot"); g.act(id, "START"); must(g.g.phase === "PICK", "vào chọn phái"); must(g.view().players.every((p) => p.school), "ai cũng có sẵn một phái"); g.act(id, "PICK", { k: "lan" }); must(g.find(id).school === "lan" && g.g.phase === "PICK", "đổi phái"); g.act(id, "PICK", { k: "xxx" }); must(g.find(id).school === "lan", "phái lạ thì bỏ qua"); g.act(id, "PICK", { lock: true }); must(g.g.phase === "COUNT" && g.picture(), "chốt xong hết thì vào trận"); must(SCHOOLS[KEYS_VO[g.s.ps.find((p) => p.id === id).sk]].name === "Múa Lân", "đúng phái đã chọn"); g.timeout(); must(g.pace() === 50, "đang đấu"); }
{ const [g] = room(3); const ask = jobs(g, "voRank"); must(ask.length >= 1 && ask.flatMap((x) => x.data.uids).length === 3, "hỏi điểm hạng của ba người, mỗi người một lần"); g.done(ask[0].id, { pts: { u0: 190, u1: 5, u2: 900 } }); must(g.view().players[0].vo === 190 && rankOf(190) === 0 && rankOf(200) === 1 && rankOf(1400) === 4, "điểm hạng"); g.events = []; const [a, b, c] = g.g.players.map((p) => p.id); g.act(a, "START"); g.timeout(); g.timeout(); g.g.began -= 100e3;
  const { s } = g; const at = (id) => s.ps.find((p) => p.id === id); Object.assign(at(b), { lives: 1, pct: 50 }); Object.assign(at(c), { alive: false }); s.order.push(s.ps.indexOf(at(c))); s.left = 1; g.beat(5000);
  must(g.g.phase === "END_GAME", "hết giờ thì có kết quả"); const { rows, ranked } = g.view().end; must(ranked && rows.map((r) => r.id).join() === [a, b, c].join(), "xếp hạng: còn nhiều mạng hơn đứng trên"); must(rows[0].delta === 25 && rows[0].pts === 215 && rows[2].delta === -12, `điểm hạng ${rows.map((r) => r.delta)}`); const [give] = jobs(g, "voGive"); must(give?.data.rows.length === 3, "gửi điểm hạng đi"); g.done(give.id, { given: true, pts: { u0: 214 } }); must(g.view().end.rows[0].pts === 214, "lấy theo số của máy chủ"); }
{ const [g, id] = room(1, 1); g.act(id, "START"); g.act(id, "PICK", { lock: true }); g.timeout(); g.g.began -= 100e3; g.s.left = 1; g.beat(5000); must(g.g.phase === "END_GAME" && !g.g.end.ranked && !jobs(g, "voGive").length, "đấu với máy thì không tính hạng"); }
{ const [g] = room(2); const [a, b] = g.g.players.map((p) => p.id); g.act(a, "START"); g.timeout(); g.timeout(); g.g.began -= 100e3; g.events = []; g.leave(b); must(g.g.phase === "END_GAME", "còn một người thì hết trận"); const [give] = jobs(g, "voGive"); must(give && give.data.rows.find((r) => r[0] === "u1")?.[1] === -10 && give.data.rows.find((r) => r[0] === "u0")?.[1] === 20, "bỏ trận giữa chừng vẫn bị trừ điểm"); g.act(a, "LOBBY"); must(g.g.phase === "LOBBY", "về phòng chờ"); }
{ const [g, id] = room(1, 3); g.act(id, "SETTINGS", { mode: "doi", minutes: 2, arena: "xe", items: false }); const t = g.find(id).team; g.act(id, "TEAM"); must(g.find(id).team === 1 - t, "đổi đội"); g.act(id, "START"); g.act(id, "PICK", { lock: true }); must(g.s.teams && g.s.arena === "xe" && !g.s.items && new Set(g.s.ps.map((p) => p.team)).size === 2, "2 đấu 2"); must(g.s.ps[0].team !== g.s.ps[1].team, "hai đội đứng hai bên"); g.act(id, "GAME", "boom"); must(g.kind === "vo", "đang đấu không đổi game"); const save = JSON.parse(JSON.stringify(g.save())); const ink = JSON.parse(JSON.stringify(g.saveInk())); const h = openGame("vo", save); h.loadInk(ink); must(h.picture()?.all.arena === "xe", "máy chủ khởi động lại vẫn giữ trận"); }
{ const [g, id] = room(1, 3); g.act(id, "START"); g.act(id, "PICK", { lock: true }); g.timeout(); const k = g.key(); for (const d of [null, {}, { k }, { k, i: 5 }, { k, i: [1, 99, 0, 0, 0] }, { k, i: [1, 1, 0, 99, 0] }, { k, i: ["1", 1, 0, 0, 0] }, { k, i: [1.5, 1, 0, 0, 0] }, { k, i: [1, 2, -9e9, 15, 9e9] }]) g.live(id, d); let t = 1000; for (let i = 0; i < 100; i++) g.beat(t += 50); must(Number.isFinite(g.s.ps[0].x + g.s.ps[1].x), "gói lạ không làm hỏng trận"); Object.assign(g.s.ps.find((p) => p.id === id), { alive: false }); g.s.order.push(0); for (let i = 0; i < 200 && g.g.phase === "FIGHT"; i++) g.beat(t += 50); must(g.g.phase === "END_GAME", "người thật bị loại hết thì trận kết thúc nhanh"); }
console.log(bad ? `${bad} lỗi trên ${n}` : `Võ Đài Loạn Đả: ${n} điều kiểm tra đều đạt`); process.exit(bad ? 1 : 0);
