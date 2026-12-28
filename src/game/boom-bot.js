/*
 * Bot của Đặt Boom. Chỉ nhìn những gì người chơi cũng thấy trên màn hình: gạch, bom, lửa, đồ đã rơi ra. Không biết đồ giấu trong gạch.
 * Không nhờ AI nên không tốn lượt. Mỗi bot có độ nhanh và độ liều riêng.
 */
import { BURN, DIR, FLAME, FUSE, GHOST, paceOf, sec } from "./boom-config.js";
import { DRIFT, flowing, scorch, stormy } from "./boom-dac-san.js";
import { body, keepOff, threats } from "./boom-trum.js";
import { BRICK, aim, blocked, cell, cellOf, free, lap, mates, putBomb, rays, ringOf, throwBomb } from "./boom-luat.js";

/** Bom đang trượt hoặc trôi thì sẽ nổ ở đâu: đoán tới ô gặp vật cản hoặc tới lúc nổ. */
function rest(s, b) {
  const d = b.v || (flowing(s) ? s.sp.a : 0);
  if (!d) return b;
  let [x, y] = [Math.round(b.x), Math.round(b.y)];
  for (let n = b.slow || !b.v ? Math.ceil((s.sp ? s.sp.end - s.t : 0) * DRIFT) : 20; n > 0 && !cell(s, x + DIR[d][0], y + DIR[d][1]); n--) { x += DIR[d][0]; y += DIR[d][1]; }
  return { ...b, x, y };
}
/** Ô i còn bao nhiêu nhịp thì thành tường lửa. */
const doom = (s, i) => { if (s.boss) return Infinity; const k = ringOf(s, i); return k < BURN.length ? s.left - BURN[k] : Infinity; };
/** Mỗi ô còn bao nhiêu nhịp thì có lửa. Tính cả nổ dây chuyền. */
function danger(s, more = []) {
  const list = [...s.bombs, ...more].map((x) => rest(s, x)).map((b) => ({ b, at: b.fuse, cells: rays(s, b).cells }));
  for (let again = true; again;) {
    again = false;
    for (const x of list) for (const y of list) if (y.at > x.at && x.cells.includes(cellOf(s, y.b))) { y.at = x.at; again = true; }
  }
  const map = {};
  list.forEach(({ at, cells }) => cells.forEach((i) => { (map[i] = map[i] || []).push(at); }));
  if (s.boss) Object.entries(threats(s)).forEach(([i, at]) => { (map[i] = map[i] || []).push(at); });
  scorch(s).forEach((i) => { (map[i] = map[i] || []).push(s.sp.at - s.t); });
  return map;
}
/** Tìm đường từ chỗ đang đứng, bỏ qua ô sẽ có lửa đúng lúc đi ngang. Trả về { ô: { n: số bước, from, d } }. */
function roads(s, p, map) {
  const per = 1 / paceOf(p.speed);
  const hot = (i, at) => doom(s, i) < at + per || (s.fl[i] && s.fl[i].t - s.t >= at - per * 0.6) || (map[i] || []).some((x) => at > x - per && at < x + FLAME + per * 0.6);
  const start = cellOf(s, p);
  const off = s.boss ? keepOff(s) : null; // đừng chui vào trùm; đang đứng trong đó thì được đi ra
  const seen = { [start]: { n: 0, d: 0 } };
  const line = [start];
  for (const i of line) {
    const c = i % s.w; const r = Math.floor(i / s.w);
    for (let d = 1; d < 5; d++) {
      const x = c + DIR[d][0]; const y = r + DIR[d][1]; const j = y * s.w + x;
      if (seen[j] || blocked(s, p, x, y) || (off?.has(j) && !off.has(i)) || hot(j, (seen[i].n + 1) * per)) continue;
      seen[j] = { n: seen[i].n + 1, from: i, d };
      line.push(j);
    }
  }
  return seen;
}
const firstStep = (seen, i) => { let d = 0; while (seen[i]?.from !== undefined) { d = seen[i].d; i = seen[i].from; } return d; };
const nearest = (seen, ok) => Object.keys(seen).filter(ok).sort((a, b) => seen[a].n - seen[b].n)[0];

/** Quyết định cho một bot. Trả về hướng đi. */
function think(s, p) {
  // Như người thật: bom người khác vừa đặt thì phải một lúc mới để ý.
  const fog = stormy(s) ? (i) => Math.abs((i % s.w) - p.x) + Math.abs(Math.floor(i / s.w) - p.y) > 4 : () => false; // bão cát thì chỉ thấy quanh mình
  const seenBombs = s.bombs.filter((b) => b.o === p.id || (FUSE - b.fuse > p.slow && !fog(cellOf(s, b))));
  const map = danger({ ...s, bombs: seenBombs });
  const here = cellOf(s, p);
  const seen = roads(s, p, map);
  const off = s.boss ? keepOff(s) : null;
  const cool = (i) => !map[i] && !s.fl[i] && !off?.has(Number(i));
  const calm = (i) => cool(i) && doom(s, i) > sec(4.5); // tường lửa sắp tới thì cũng coi như có lửa
  if (!calm(here)) {
    const to = nearest(seen, calm) ?? (cool(here) ? undefined : nearest(seen, cool));
    if (to !== undefined) return firstStep(seen, to);
    if (!cool(here)) return 0;
  }
  // Có bóng trong tầm chạy: cứu đồng đội trước, rồi tới chạm vỡ bóng đối thủ.
  const per = 1 / paceOf(p.speed);
  const balls = s.ps.filter((q) => q.alive && q.trap && q !== p && !fog(cellOf(s, q)) && seen[cellOf(s, q)] && seen[cellOf(s, q)].n * per < q.trap - s.t && cool(cellOf(s, q)));
  const ball = balls.sort((a, b) => mates(p, b) - mates(p, a) || seen[cellOf(s, a)].n - seen[cellOf(s, b)].n)[0];
  if (ball && (mates(p, ball) || seen[cellOf(s, ball)].n < 5 + p.dare * 2)) return firstStep(seen, cellOf(s, ball)) || p.face;
  const foes = s.boss ? body(s) : s.ps.filter((q) => free(q) && q !== p && !mates(p, q) && !fog(cellOf(s, q))).map((q) => cellOf(s, q));
  const mine = s.bombs.filter((b) => b.o === p.id).length;
  const bomb = (i) => ({ n: 0, x: i % s.w, y: Math.floor(i / s.w), o: p.id, fuse: FUSE, r: p.fire, pi: !!p.pierce, v: 0, pass: [p.id] });
  /** Đặt ở ô này thì được gì, và có chạy kịp không. */
  const worth = (i) => {
    const { cells, bricks } = rays(s, bomb(i));
    if (s.boss) return Math.min(2, bricks.length) + (cells.some((x) => foes.includes(x)) ? 3 : 0);
    return bricks.length + foes.filter((f) => cells.includes(f)).length * (p.dare ?? 2) + (cells.some((x) => foes.includes(x - 1) || foes.includes(x + 1)) ? 0.6 : 0);
  };
  const flees = () => {
    const b = bomb(here);
    const next = danger(s, [b]);
    return nearest(roads({ ...s, bombs: [...s.bombs, b] }, p, next), (i) => !next[i] && !s.fl[i] && doom(s, i) > sec(2)) !== undefined;
  };
  /** Đặt ngay đây thì có ai hết đường chạy không. */
  const traps = () => {
    const b = bomb(here);
    const hit = rays(s, b).cells;
    const after = { ...s, bombs: [...s.bombs, b] };
    const next = danger(s, [b]);
    return s.ps.some((q) => free(q) && q !== p && !mates(p, q) && hit.includes(cellOf(s, q)) && nearest(roads(after, q, next), (i) => !next[i] && !s.fl[i]) === undefined);
  };
  if (!s.boss && mine < p.bomb && foes.some((f) => Math.abs((f % s.w) - (here % s.w)) + Math.abs(Math.floor(f / s.w) - Math.floor(here / s.w)) <= p.fire) && traps() && flees()) { putBomb(s, p); return 0; }
  const loot = nearest(seen, (i) => s.items[i] && calm(i));
  if (loot !== undefined && seen[loot].n < 9) return firstStep(seen, loot);
  if (mine < p.bomb) {
    if (worth(here) >= 1 && flees()) { putBomb(s, p); return 0; }
    let best = null; let top = 0;
    for (const i of Object.keys(seen)) {
      if (!calm(i) || i === String(here)) continue;
      const v = worth(Number(i));
      const score = v >= 1 ? v - seen[i].n * 0.35 + 6 : 0;
      if (score > top) { top = score; best = i; }
    }
    if (best !== null) return firstStep(seen, best);
    // Hết gạch quanh mình: tiến về phía đối thủ gần nhất.
    const gap = (i) => Math.min(...foes.map((f) => Math.abs((f % s.w) - (i % s.w)) + Math.abs(Math.floor(f / s.w) - Math.floor(i / s.w))));
    const to = foes.length ? Object.keys(seen).filter(calm).sort((a, b) => gap(a) - gap(b) || seen[a].n - seen[b].n)[0] : undefined;
    if (to !== undefined) return firstStep(seen, to);
  }
  return 0;
}

/** Bot đã bị loại: thong thả đi tới ngang chỗ một đối thủ rồi ném. Ném lệch đi một chút, không nhắm như máy. */
function haunt(s, p) {
  if (s.t < p.ready + (p.lazy ??= sec(1 + Math.random() * 4))) { p.goal = null; return; }
  if (!p.goal) {
    const foes = s.ps.filter((q) => free(q) && !mates(p, q));
    const q = s.boss || foes[Math.floor(Math.random() * foes.length)];
    if (!q) return;
    const far = 1 + Math.floor(Math.random() * GHOST.far); const off = Math.floor(Math.random() * 3) - 1;
    p.goal = { far, u: [q.x + off, s.w + q.y + off, 2 * s.w + s.h - 1 - q.x + off, lap(s) - 1 - q.y + off][Math.floor(Math.random() * 4)] + 0.5 };
  }
  const L = lap(s); const gap = ((((p.goal.u - p.u) % L) + 1.5 * L) % L) - L / 2; // đường ngắn hơn trong hai chiều
  if (Math.abs(gap) > GHOST.pace) { p.u = (p.u + Math.sign(gap) * GHOST.pace + L) % L; return; }
  if (aim(s, p.u, p.goal.far) >= 0) throwBomb(s, p, p.u, p.goal.far);
  p.goal = null; p.lazy = sec(1 + Math.random() * 4);
}
/** Mỗi nhịp, trước khi bàn chạy: bot nào tới lúc thì nghĩ. Nghĩ ở giữa ô để không quay đi quay lại. */
function drive(s, ids) {
  for (const p of s.ps) {
    if (!ids.includes(p.id) || p.gone) continue;
    if (!p.alive) { haunt(s, p); continue; }
    if (p.trap) continue;
    p.dare ??= 1.2 + Math.random() * 2;
    p.slow ??= 6 + Math.floor(Math.random() * 22); // chậm để ý bom tới mức nào
    p.quick ??= 1 + Math.floor(Math.random() * 3);
    const at = cellOf(s, p);
    const mid = Math.abs(p.x - Math.round(p.x)) + Math.abs(p.y - Math.round(p.y)) <= paceOf(p.speed);
    if (p.wait > 0 && p.d === 0) { p.wait--; continue; }
    if (p.d && !(mid && p.was !== at) && s.t % 10) continue;
    const old = p.d;
    p.d = think(s, p);
    p.was = at;
    if (!p.d && !old) p.wait = p.quick; // đang đứng yên thì phản ứng chậm hơn một chút, như người
  }
}

export { danger, drive };
