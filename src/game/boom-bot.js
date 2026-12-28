/*
 * Bot của Đặt Boom. Chỉ nhìn những gì người chơi cũng thấy trên màn hình: gạch, bom, lửa, đồ đã rơi ra. Không biết đồ giấu trong gạch.
 * Không nhờ AI nên không tốn lượt. Mỗi bot có độ nhanh và độ liều riêng.
 */
import { DIR, FLAME, FUSE, paceOf } from "./boom-config.js";
import { BRICK, blocked, cell, cellOf, mates, putBomb, rays } from "./boom-luat.js";

/** Mỗi ô còn bao nhiêu nhịp thì có lửa. Tính cả nổ dây chuyền. */
function danger(s, more = []) {
  const list = [...s.bombs, ...more].map((b) => ({ b, at: b.fuse, cells: rays(s, b).cells }));
  for (let again = true; again;) {
    again = false;
    for (const x of list) for (const y of list) if (y.at > x.at && x.cells.includes(cellOf(s, y.b))) { y.at = x.at; again = true; }
  }
  const map = {};
  list.forEach(({ at, cells }) => cells.forEach((i) => { (map[i] = map[i] || []).push(at); }));
  return map;
}
/** Tìm đường từ chỗ đang đứng, bỏ qua ô sẽ có lửa đúng lúc đi ngang. Trả về { ô: { n: số bước, from, d } }. */
function roads(s, p, map) {
  const per = 1 / paceOf(p.speed);
  const hot = (i, at) => (s.fl[i] && s.fl[i].t - s.t >= at - per * 0.6) || (map[i] || []).some((x) => at > x - per && at < x + FLAME + per * 0.6);
  const start = cellOf(s, p);
  const seen = { [start]: { n: 0, d: 0 } };
  const line = [start];
  for (const i of line) {
    const c = i % s.w; const r = Math.floor(i / s.w);
    for (let d = 1; d < 5; d++) {
      const x = c + DIR[d][0]; const y = r + DIR[d][1]; const j = y * s.w + x;
      if (seen[j] || blocked(s, p, x, y) || hot(j, (seen[i].n + 1) * per)) continue;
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
  const seenBombs = s.bombs.filter((b) => b.o === p.id || FUSE - b.fuse > p.slow);
  const map = danger({ ...s, bombs: seenBombs });
  const here = cellOf(s, p);
  const seen = roads(s, p, map);
  const calm = (i) => !map[i] && !s.fl[i];
  if (!calm(here)) { const to = nearest(seen, calm); return to === undefined ? 0 : firstStep(seen, to); }
  const foes = s.ps.filter((q) => q.alive && q !== p && !mates(p, q)).map((q) => cellOf(s, q));
  const mine = s.bombs.filter((b) => b.o === p.id).length;
  const bomb = (i) => ({ n: 0, x: i % s.w, y: Math.floor(i / s.w), o: p.id, fuse: FUSE, r: p.fire, pi: !!p.pierce, v: 0, pass: [p.id] });
  /** Đặt ở ô này thì được gì, và có chạy kịp không. */
  const worth = (i) => {
    const { cells, bricks } = rays(s, bomb(i));
    return bricks.length + foes.filter((f) => cells.includes(f)).length * (p.dare ?? 2) + (cells.some((x) => foes.includes(x - 1) || foes.includes(x + 1)) ? 0.6 : 0);
  };
  const flees = () => {
    const b = bomb(here);
    const next = danger(s, [b]);
    return nearest(roads({ ...s, bombs: [...s.bombs, b] }, p, next), (i) => !next[i] && !s.fl[i]) !== undefined;
  };
  /** Đặt ngay đây thì có ai hết đường chạy không. */
  const traps = () => {
    const b = bomb(here);
    const hit = rays(s, b).cells;
    const after = { ...s, bombs: [...s.bombs, b] };
    const next = danger(s, [b]);
    return s.ps.some((q) => q.alive && q !== p && !mates(p, q) && hit.includes(cellOf(s, q)) && nearest(roads(after, q, next), (i) => !next[i] && !s.fl[i]) === undefined);
  };
  if (mine < p.bomb && foes.some((f) => Math.abs((f % s.w) - (here % s.w)) + Math.abs(Math.floor(f / s.w) - Math.floor(here / s.w)) <= p.fire) && traps() && flees()) { putBomb(s, p); return 0; }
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

/** Mỗi nhịp, trước khi bàn chạy: bot nào tới lúc thì nghĩ. Nghĩ ở giữa ô để không quay đi quay lại. */
function drive(s, ids) {
  for (const p of s.ps) {
    if (!p.alive || !ids.includes(p.id)) continue;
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
