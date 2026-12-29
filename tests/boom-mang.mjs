/** Đặt Boom qua mạng giả lập: máy người chơi đi trước, máy chủ quyết định, hai bên phải khớp nhau dù mạng chậm hay chập chờn. */
import { openGame } from "../src/game/games.js";
import { TICK } from "../src/game/boom-config.js";
import { Boom } from "../src/ui/boom-may.js";

let bad = 0;
const must = (ok, why) => { if (!ok) { bad++; console.log("✗", why); } };
const rand = (n) => Math.floor(Math.random() * n);

/** Chơi secs giây với độ trễ một chiều lag, dao động jit (mili giây). Gói tin luôn tới đúng thứ tự như WebSocket. */
function play({ lag, jit, secs, lively, spike = 0, roam = false }) {
  const g = openGame("boom", null, "ABCDE");
  ["An", "Bình"].forEach((name) => g.addPlayer({ name }));
  const id = g.g.players[0].id;
  g.act(id, "START");
  const up = []; const down = [];
  const wire = (list) => (t, d) => { const at = Math.max(t + lag + Math.random() * jit + (Math.random() < spike ? 150 + rand(150) : 0), list.length ? list[list.length - 1].at : 0); list.push({ at, d: JSON.parse(JSON.stringify(d)) }); };
  const toServer = wire(up); const toMe = wire(down);
  let now = 1000;
  Boom.clear(); Boom.me = ""; Boom.fixes = 0;
  Boom.send = (d) => toServer(now, d);
  toMe(now, g.picture());
  g.timeout(); // hết đếm ngược
  Boom.use(id, true);
  const s = g.s; const me = s.ps.find((p) => p.id === id);
  s.left = 1e6;
  const pal = s.ps.find((p) => p.id !== id);
  if (roam) pal.inv = 1e9; else Object.assign(pal, { inv: 1e9, trap: 1e9, caught: 1e9 }); // người kia nằm yên trong bóng, chạm vào cũng không sao
  me.inv = 1e9; // không ai chết, để thử cho đủ lâu
  let next = now + 8000; let shut = 0;
  let turns = 0; let far = 0; let jump = 0; let last = null; let bombs = 0; let hop = 0; let seen = null; let turn = 0; let jerks = 0; let frames = 0; let beat = now;
  for (const end = now + secs * 1000; now < end; now += 16) {
    while (up.length && up[0].at <= now) g.live(id, up.shift().d);
    if (!roam && now > next && !me.trap) { next = now + 8000; shut++; Object.assign(me, { trap: s.t + 5 + rand(60), soft: true, caught: s.t, d: 0, next: null }); } // bị nhốt vào bóng rồi tự thoát
    for (; beat <= now; beat += TICK) { if (roam && --turn < 0) { turn = 5 + rand(20); pal.d = 1 + rand(4); } const d = g.beat(beat); if (d) toMe(now, d); }
    while (down.length && down[0].at <= now) Boom.receive(down.shift().d, now);
    if (rand(1000) < lively) { const d = 1 + rand(4); Boom.steer(rand(5) ? d : 0, rand(2) ? 1 + ((d + rand(2) * 2) % 4) : 0); turns++; }
    if (rand(1000) < 12 && Boom.drop(now)) bombs++;
    const f = Boom.frame(now, 16);
    const p = f?.ps.find((x) => x.me);
    if (p && last) jump = Math.max(jump, Math.abs(p.x - last.x) + Math.abs(p.y - last.y));
    const q = f?.ps.find((x) => !x.me);
    if (q && seen) hop = Math.max(hop, Math.abs(q.x - seen.x) + Math.abs(q.y - seen.y));
    if (q) seen = { x: q.x, y: q.y };
    if (p && last) { frames++; if (Math.abs(p.x - last.x) + Math.abs(p.y - last.y) > 0.17) jerks++; }
    if (p) { last = { x: p.x, y: p.y }; far = Math.max(far, Math.abs(p.x - me.x) + Math.abs(p.y - me.y)); }
  }
  // Đứng yên rồi thì hai bên phải ở cùng một chỗ.
  Boom.steer(0);
  for (const end = now + 1500; now < end; now += 16) {
    while (up.length && up[0].at <= now) g.live(id, up.shift().d);
    for (; beat <= now; beat += TICK) { const d = g.beat(beat); if (d) toMe(now, d); }
    while (down.length && down[0].at <= now) Boom.receive(down.shift().d, now);
    Boom.frame(now, 16);
  }
  while (down.length) Boom.receive(down.shift().d, now); // gói cuối cùng còn trên đường
  const gap = Math.abs(Boom.mine.x - me.x) + Math.abs(Boom.mine.y - me.y);
  must((roam || shut > 5) && !Boom.stuck && Boom.live, `trễ ${lag}+${jit}: kẹt trong bóng (${shut} lần, ${JSON.stringify([Boom.stuck, me.alive, me.trap, s.t, s.left])})`);
  must(gap < 0.021, `trễ ${lag}+${jit}: đứng yên rồi vẫn lệch ${gap.toFixed(3)} ô`);
  must(JSON.stringify(Boom.s.grid) === JSON.stringify(s.grid), `trễ ${lag}+${jit}: bàn đấu lệch nhau`);
  must(JSON.stringify(Boom.s.items) === JSON.stringify(s.items), `trễ ${lag}+${jit}: đồ trên sàn lệch nhau`);
  return { turns, bombs, fixes: Boom.fixes, far: far.toFixed(2), jump: jump.toFixed(2), hop, jerks, frames };
}
for (const [lag, jit, most] of [[5, 0, 0.12], [40, 10, 0.12], [90, 40, 0.25], [150, 120, 0.4]]) {
  // Tính chung bốn trận, vì đường đi ngẫu nhiên nên một trận lẻ có thể lệch khá xa mức thường.
  const all = Array.from({ length: 4 }, () => play({ lag, jit, secs: 120, lively: 40 }));
  const sum = (k) => all.reduce((n, x) => n + Number(x[k]), 0); const top = (k) => Math.max(...all.map((x) => Number(x[k])));
  const r = { turns: sum("turns"), bombs: sum("bombs"), fixes: sum("fixes"), far: top("far"), jump: top("jump") };
  const rate = r.fixes / r.turns;
  console.log(`trễ ${lag} ms, dao động ${jit} ms: ${r.turns} lần đổi hướng, ${r.bombs} bom, phải sửa vị trí ${r.fixes} lần, lệch xa nhất ${r.far} ô, nhảy lớn nhất một khung ${r.jump} ô`);
  must(rate <= most, `trễ ${lag}+${jit}: phải sửa vị trí quá nhiều (${rate.toFixed(2)} mỗi lần đổi hướng)`);
}
// Mạng thỉnh thoảng khựng 150 tới 300 mili giây như 4G: người khác phải trôi đều, mình không được giật quá vài khung trong một nghìn.
for (const [lag, jit, spike, most] of [[40, 10, 0, 1], [60, 60, 0, 1.5], [90, 40, 0.02, 3], [150, 120, 0.03, 4]]) {
  const all = Array.from({ length: 4 }, () => play({ lag, jit, spike, secs: 90, lively: 25, roam: true })); const sum = (k) => all.reduce((n, x) => n + x[k], 0);
  const hop = Math.max(...all.map((x) => x.hop)); const rate = (1000 * sum("jerks")) / sum("frames");
  console.log(`trễ ${lag} ms, dao động ${jit} ms${spike ? ", hay khựng" : ""}: mình giật ${rate.toFixed(2)} khung mỗi nghìn, người khác nhích nhiều nhất ${hop.toFixed(2)} ô một khung`);
  must(hop < 0.25, `trễ ${lag}+${jit}: người khác nhảy ${hop.toFixed(2)} ô`); must(rate <= most, `trễ ${lag}+${jit}: mình giật ${rate.toFixed(2)} khung mỗi nghìn`);
}
console.log(bad ? `${bad} lỗi` : "Đặt Boom qua mạng: đạt");
process.exit(bad ? 1 : 0);
