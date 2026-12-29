/*
 * Người máy của BitParty. Cứ vài nhịp lại thử 16 hướng, chấm điểm chỗ sẽ tới rồi chọn hướng tốt nhất. Chỉ nhìn những gì người chơi cũng thấy trên màn hình.
 * Mỗi con phản xạ nhanh chậm khác nhau và đôi lúc chọn chưa chuẩn, cho giống người.
 */
import { BALL, DRUM, GAMES, GOLD, HEXES, HOLES, HOMES, KITCHEN, LANES, MACHINES, PACE, PAINT, POLES, TRACK, TURNS, penFace } from "./bit-config.js";
import { act, dirOf, dist, hold, reach, tileAt, toDir } from "./bit-luat.js";
import { MORE, RAIN, drumAt, shut } from "./bit-tro.js";

/** Điểm tới nếu đi hướng d thêm n nhịp. */
const ahead = (key, p, d, n) => { const [x, z] = dirOf(d); const q = { x: p.x, z: p.z }; const v = PACE * (p.run || 1); for (let k = 0; k < n; k += 2) { q.x += x * v * 2; q.z += z * v * 2; hold(key, q); } return q; };
function best(key, p, score, n, rnd, still = true) { let out = 0; let top = still ? score({ x: p.x, z: p.z }) : -Infinity; for (let d = 1; d <= TURNS; d++) { const v = score(ahead(key, p, d, n)) + rnd() * 0.12 + (d === p.d ? 0.15 : 0); if (v > top) { top = v; out = d; } } return out; }
const nearest = (p, list) => list.reduce((a, b) => (!a || dist(p, b) < dist(p, a) ? b : a), null);
const faces = (p, q, d, cos = 0.9) => { const [x, z] = dirOf(d); const k = dist(p, q) || 1; return ((q.x - p.x) * x + (q.z - p.z) * z) / k > cos; };
/** Chỗ thoáng: càng bị dồn vào mép càng tệ. */
const room = (key, q) => { const { wide = 13, tall = 11 } = GAMES[key]; return Math.min(1.4, wide / 2 - Math.abs(q.x)) * 0.5 + Math.min(1.4, tall / 2 - Math.abs(q.z)) * 0.5; };

const MIND = {
  huc(s, p, foes, rnd) {
    const R = Math.min(reach(s.t), reach(s.t + DRUM.warn * 1.2)); const foe = nearest(p, foes);
    const mine = Math.hypot(p.x, p.z);
    if (!foe) return [mine > 1 ? toDir(-p.x, -p.z) : 0];
    const d = best("huc", p, (q) => { const r = Math.hypot(q.x, q.z); const f = Math.hypot(foe.x, foe.z); return -Math.max(0, r - (R - 1.1)) * 6 - Math.abs(dist(q, foe) - (p.cool ? 2.3 : 0.9)) * (p.cool ? 0.8 : 1.2) - r * 0.25 + (r < f ? 0.5 : 0); }, 6, rnd);
    const aim = toDir(foe.x - p.x, foe.z - p.z); const [ax, az] = dirOf(aim); const end = Math.hypot(p.x + ax * 1.6, p.z + az * 1.6); // húc hụt mà vẫn còn trên trống thì mới húc
    return !p.cool && dist(p, foe) < 1.75 && end < R - 0.15 ? [aim, true] : [d];
  },
  sap(s, p, foes, rnd) {
    const ok = (x, z, wait) => { const k = tileAt(x, z); return k >= 0 && s.tiles[k] >= 0 && (s.tiles[k] === 0 || s.tiles[k] > wait) ? k : -1; };
    const near = (q) => { let n = 0; HEXES.forEach(([x, z], i) => { if (s.tiles[i] === 0) { const d = Math.hypot(x - q.x, z - q.z); if (d < 3.4) n += 1 / (1 + d); } }); return n; };
    const free = (d) => { const [x, z] = dirOf(d); for (let k = 1; k <= 8; k++) if (ok(p.x + x * PACE * k, p.z + z * PACE * k, k + 1) < 0) return k; return 9; };
    let out = 0; let top = -Infinity;
    for (let d = 1; d <= TURNS; d++) { const n = free(d); const [x, z] = dirOf(d); const q = { x: p.x + x * 1.4, z: p.z + z * 1.4 }; const v = Math.min(n, 9) * 1.2 + near(q) - foes.filter((f) => dist(f, q) < 1.2).length * 0.8 + (d === p.d ? 0.5 : 0) + rnd() * 0.4; if (v > top) { top = v; out = d; } }
    const here = tileAt(p.x, p.z); const t = here < 0 ? 0 : s.tiles[here];
    if (free(out) > 5) return [t === 0 || t > 7 ? (rnd() < 0.55 && t !== 0 ? 0 : out) : out];
    // Quanh chân sắp hết gạch: chạy lấy đà rồi nhảy qua chỗ hổng.
    let leap = 0; let far = -1; for (let d = 1; d <= TURNS; d++) { const [x, z] = dirOf(d); const L = PACE * 11; const v = ok(p.x + x * L, p.z + z * L, 12) < 0 ? -1 : near({ x: p.x + x * L, z: p.z + z * L }); if (v > far) { far = v; leap = d; } }
    if (leap && !p.cool && !p.air && (t < 6 || rnd() < 0.3)) return [leap, true];
    return [p.air ? p.d : t > 5 ? 0 : out];
  },
  bom(s, p, foes, rnd, i) {
    if (s.hold === i) { const foe = nearest(p, foes.filter((f) => !(s.safe > 0 && s.ps.indexOf(f) === s.back))); if (!foe) return [0]; const d = best("bom", p, (q) => -dist(q, { x: foe.x + dirOf(foe.d)[0] * 0.8, z: foe.z + dirOf(foe.d)[1] * 0.8 }), 6, rnd); return [d, !p.cool && dist(p, foe) < 2.6 && faces(p, foe, d, 0.93)]; }
    const h = s.ps[s.hold]; if (!h) return [best("bom", p, (q) => room("bom", q) * 0.6 - foes.reduce((n, f) => n + Math.max(0, 1.8 - dist(f, q)) * 0.5, 0), 6, rnd)];
    const d = best("bom", p, (q) => Math.min(4.2, dist(q, h)) * 1.3 + room("bom", q) * 0.8, 9, rnd); return [d, !p.cool && dist(p, h) < 1.7 && !faces(p, h, d, 0)];
  },
  zombie(s, p, foes, rnd) {
    const good = foes.filter((f) => !f.sick); const bad = foes.filter((f) => f.sick);
    if (p.sick) { const foe = good.reduce((a, b) => (!a || dist(p, b) + s.ps.filter((q) => q.sick && q !== p && dist(q, b) < 2).length < dist(p, a) ? b : a), null); if (!foe) return [0]; const d = best("zombie", p, (q) => -dist(q, { x: foe.x + dirOf(foe.d)[0], z: foe.z + dirOf(foe.d)[1] }), 6, rnd); return [d, !p.cool && dist(p, foe) < 2.4 && faces(p, foe, d, 0.93)]; }
    if (!bad.length) return [best("zombie", p, (q) => -foes.reduce((n, f) => n + Math.max(0, 3 - dist(f, q)), 0) + room("zombie", q), 6, rnd)];
    const near = nearest(p, bad); const d = best("zombie", p, (q) => bad.reduce((n, z) => n - 3 / Math.max(0.4, dist(z, q)), 0) + room("zombie", q) * 0.9, 9, rnd); return [d, !p.cool && dist(p, near) < 1.8 && !faces(p, near, d, 0)];
  },
  xu(s, p, foes, rnd, i) {
    const home = { x: HOMES[i][0], z: HOMES[i][1] }; const late = s.left < 60 + dist(p, home) * 6;
    const prey = nearest(p, foes.filter((f) => f.load >= 2)); if (prey && !p.cool && dist(p, prey) < 1.6 && p.load < 5) return [toDir(prey.x - p.x, prey.z - p.z), true];
    const goal = p.load && (late || p.load >= Math.min(GOLD.carry, 5) || (p.load > 1 && dist(p, home) < 1.8)) ? home : s.coins.length ? s.coins.map(([, x, z]) => ({ x, z })).reduce((a, b) => { const w = (c) => dist(p, c) + foes.filter((f) => dist(f, c) < dist(p, c)).length * 0.7; return !a || w(b) < w(a) ? b : a; }, null) : p.load ? home : { x: 0, z: 1.8 };
    return [best("xu", p, (q) => -dist(q, goal), 4, rnd, false)];
  },
  to(s, p, foes, rnd, i) {
    const { w, h, cell } = PAINT; const gain = (q) => { let n = 0; const c = Math.round(q.x / cell + (w - 1) / 2); const r = Math.round(q.z / cell + (h - 1) / 2); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const X = c + a; const Y = r + b; if (X >= 0 && Y >= 0 && X < w && Y < h && s.own[Y * w + X] !== i) n += s.own[Y * w + X] < 0 ? 1 : 1.25; } return n; };
    const d = best("to", p, (q) => gain(q) * 0.3 - foes.filter((f) => dist(f, q) < 1.3).length * 0.6, 6, rnd, false); const [x, z] = dirOf(d); return [d, !p.cool && gain({ x: p.x + x * 1.8, z: p.z + z * 1.8 }) > 14];
  },
  mua(s, p, foes, rnd, i) {
    const d = best("mua", p, (q) => room("mua", q) * 0.5 - s.rain.reduce((n, r) => { const far = RAIN[r[1]][0] + 0.55; const k = Math.hypot(q.x - r[2], q.z - r[3]); return n + (r[4] < 13 + (r[0] % 5) && (r[0] * 7 + i * 3) % 10 < 6 && k < far ? (far - k + 0.4) * 5 : 0); }, 0) - foes.filter((f) => dist(f, q) < 1.2).length * 0.2, 5, rnd);
    const soon = s.rain.some((r) => r[4] < 5 && Math.hypot(p.x - r[2], p.z - r[3]) < RAIN[r[1]][0] + 0.2); return [d, soon && !p.cool];
  },
  tron(s, p, foes, rnd, i) {
    const m = (p.memo = p.memo || { seen: [], goal: null, till: 0 }); const seek = s.ps[s.seek];
    if (i === s.seek) {
      if (p.wait > 0) return [0];
      const open = foes.filter((f) => !f.hoa && dist(p, f) < 7).sort((a, b) => dist(p, a) - dist(p, b))[0]; if (open) return [best("tron", p, (q) => -dist(q, open), 5, rnd), dist(p, open) < 1.5 && !p.cool];
      if (s.shy >= 0 && s.t !== m.shy && s.ps[s.shy]?.alive && s.ps[s.shy].hoa && rnd() < 0.3) { m.goal = { x: s.ps[s.shy].x, z: s.ps[s.shy].z, id: s.shy }; m.shy = s.t; m.till = s.t + 160; }
      if (!m.goal || s.t > m.till) { const near = foes.filter((f) => f.hoa && dist(p, f) < 4 && !m.seen.includes(f.id)); const f = near.length && rnd() < 0.5 ? near[0] : null; m.till = s.t + 90; m.goal = f ? { x: f.x, z: f.z } : { x: (rnd() * 2 - 1) * 8.6, z: (rnd() * 2 - 1) * 4.8 }; m.real = !!f; if (f) m.seen.push(f.id); if (m.seen.length > 2) m.seen.shift(); hold("tron", m.goal, 0.8); }
      const k = dist(p, m.goal); const at = foes.some((f) => f.hoa && dist(f, m.goal) < 0.4); if (k < 1.5) { const g = m.goal; if (at) return [toDir(g.x - p.x, g.z - p.z), !p.cool]; m.goal = null; return [p.d, rnd() < 0.08]; }
      return [best("tron", p, (q) => -dist(q, m.goal), 5, rnd, false)];
    }
    if (!m.goal) { let top = -1; for (let k = 0; k < 6; k++) { const q = { x: (rnd() * 2 - 1) * 9, z: (rnd() * 2 - 1) * 5.2 }; hold("tron", q); const v = Math.hypot(q.x, q.z) + foes.reduce((n, f) => Math.min(n, dist(f, q)), 3) + rnd() * 3; if (v > top) { top = v; m.goal = q; } } }
    const danger = dist(p, seek); if (p.hoa) return [0, seek.wait <= 0 && danger < 1.7 && seek.stun > 3 && rnd() < 0.4];
    if (seek.wait <= 0 && danger < 4.5) { if (danger > 3 && rnd() < 0.3) return [0, true]; return [best("tron", p, (q) => dist(q, seek) + room("tron", q) * 0.6, 8, rnd)]; }
    if (dist(p, m.goal) < 0.5 || (seek.wait < 12 && rnd() < 0.3)) return [0, !p.cool]; return [best("tron", p, (q) => -dist(q, m.goal), 5, rnd)];
  },
  pha(s, p, foes, rnd, i) {
    const m = (p.memo = p.memo || {}); if (p.wait > 0) return [0];
    if (m.k === undefined || (s.may[m.k] !== 0 && s.may[m.k] !== -1) || rnd() < 0.004) { const list = MACHINES.map((q, k) => [k, Math.hypot(q[0] - p.x, q[1] - p.z) * 0.5 + foes.filter((f) => f.job === k).length * 2.5 + rnd() * 5 - (s.may[k] < 0 && i !== s.bad ? 3 : 0)]).filter(([k]) => s.may[k] <= 0 && k !== m.last); m.k = list.sort((a, b) => a[1] - b[1])[0]?.[0]; }
    if (m.k === undefined) return [0]; const [x, z] = MACHINES[m.k]; const goal = { x, z }; if (dist(p, goal) < 1.45) { m.last = m.k; return [0, true]; }
    return [route("pha", p, goal, rnd)];
  },
  bong(s, p, foes, rnd) {
    const b = s.ball; const w = p.team ? -1 : 1; const net = { x: w * BALL.x, z: 0 }; const mates = foes.filter((f) => f.team === p.team); const first = !mates.some((f) => dist(f, b) + 0.3 < dist(p, b));
    if (s.box && dist(p, s.box) < 2.6 && !first) return [toDir(s.box.x - p.x, s.box.z - p.z)];
    if (!first) { const g = mates.some((f) => f.x * w < p.x * w) ? { x: b.x - w * 2.6, z: b.z * 0.3 + (p.z > 0 ? 1.8 : -1.8) } : { x: (b.x - w * 9.4) / 2 - w * 1.6, z: b.z * 0.4 + (p.z > 0 ? 0.9 : -0.9) }; return [dist(p, g) < 0.5 ? 0 : best("bong", p, (q) => -dist(q, g) - Math.max(0, 1.8 - dist(q, b)), 5, rnd)]; }
    const k = Math.hypot(net.x - b.x, net.z - b.z) || 1; const u = { x: (net.x - b.x) / k, z: (net.z - b.z) / k }; const back = { x: b.x + b.vx * 4 - u.x * 1.5, z: b.z + b.vz * 4 - u.z * 1.5 }; const line = ((b.x - p.x) * u.x + (b.z - p.z) * u.z) / (dist(p, b) || 1);
    if (line > 0.72) return [toDir(b.x - p.x + u.x * 0.3, b.z - p.z + u.z * 0.3), !p.cool && dist(p, b) < 2.1 && rnd() < 0.6];
    return [best("bong", p, (q) => -dist(q, back) - Math.max(0, BALL.r + 0.6 - dist(q, b)) * 3, 4, rnd, false)];
  },
  quan(s, p, foes, rnd) {
    if (p.wait > 0) return [0]; const m = (p.memo = p.memo || {}); const to = ([x, z], far) => (Math.hypot(p.x - x, p.z - z) < far ? [0, true] : [route("quan", p, { x, z }, rnd)]);
    const nearOf = (list) => list.sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.z) - Math.hypot(b[0] - p.x, b[1] - p.z))[0];
    if (p.has > 2) { const q = nearOf(KITCHEN.seats.filter((_, k) => s.seats[k][0] === p.has)); return q ? to(q, 1.6) : [0]; }
    if (p.has === 1) { const q = nearOf(KITCHEN.pots.filter((_, k) => s.pots[k][0] === 0)); if (q) return to(q, 1.5); const w = nearOf([...KITCHEN.pots]); return Math.hypot(p.x - w[0], p.z - w[1]) < 1.8 ? [0] : [route("quan", p, { x: w[0], z: w[1] }, rnd)]; }
    if (p.has === 2) return to(KITCHEN.board, 1.65);
    const ready = nearOf(KITCHEN.pots.filter((_, k) => s.pots[k][0] >= 2)); if (ready && foes.filter((f) => !f.has && Math.hypot(f.x - ready[0], f.z - ready[1]) < Math.hypot(p.x - ready[0], p.z - ready[1])).length < 1) return to(ready, 1.5);
    if (!m.want || s.t > m.till) { const want = (k) => s.seats.filter((q) => q[0] === k).length + 0.6; const busy = (k) => foes.filter((f) => f.has === k).length + (k === 1 ? s.pots.filter((q) => q[0]).length : 0) * 0.8; const a = want(3) - busy(1); const b = want(4) - busy(2) * 1.1; m.want = a + rnd() > b + rnd() ? 1 : 2; m.till = s.t + 80; }
    return to(m.want === 1 ? KITCHEN.meat : KITCHEN.herb, 1.5);
  },
  vit(s, p, foes, rnd, i) {
    const h = { x: HOMES[i][0], z: HOMES[i][1] }; const [fx, fz] = penFace(HOMES[i]); const door = { x: h.x + fx * 1.4, z: h.z + fz * 1.4 }; const m = (p.memo = p.memo || {});
    let q = s.ducks.find((k) => k[0] === m.id); if (!q || rnd() < 0.02) { q = s.ducks.map((k) => [k, Math.hypot(k[1] - h.x, k[2] - h.z) + Math.hypot(k[1] - p.x, k[2] - p.z) * 0.5 - k[3] * 4 + rnd() * 2 + (k[0] === m.skip ? 9 : 0)]).sort((a, b) => a[1] - b[1])[0]?.[0]; m.id = q?.[0]; } if (!q) return [0];
    const duck = { x: q[1], z: q[2] }; const front = (duck.x - h.x) * fx + (duck.z - h.z) * fz; const side = Math.abs(fx ? duck.z - h.z : duck.x - h.x); const goal = front > 0.6 && side < 1.0 ? h : door; const k = dist(duck, goal) || 1; const back = { x: duck.x + ((duck.x - goal.x) / k) * 1.25, z: duck.z + ((duck.z - goal.z) / k) * 1.25 };
    const line = ((duck.x - p.x) * (goal.x - duck.x) + (duck.z - p.z) * (goal.z - duck.z)) / ((dist(p, duck) || 1) * k);
    hold("vit", back); if (dist(p, back) < 0.25 && dist(p, duck) > 1.7) return [toDir(duck.x - p.x, duck.z - p.z), !p.cool]; if (dist(p, back) > 1.6) return [route("vit", p, back, rnd)]; return [best("vit", p, (a) => -dist(a, back) - Math.max(0, 1.05 - dist(a, duck)) * 3 - (line < 0 ? Math.max(0, 2.1 - dist(a, duck)) * 1.2 : 0), 4, rnd), !p.cool && line > 0.92 && dist(p, duck) < 2.4 && goal === h];
  },
  chuot(s, p, foes, rnd) {
    const list = HOLES.map(([x, z], k) => ({ x, z, k })).filter((q) => s.up[q.k] > 0); const cost = (q) => dist(p, q) - (q.k === s.king ? 4 : 0) + foes.filter((f) => dist(f, q) < dist(p, q)).length * 1.3 + (s.up[q.k] * PACE < dist(p, q) - 1.4 ? 9 : 0); const q = list.sort((a, b) => cost(a) - cost(b))[0];
    if (!q || cost(q) > 11) return [best("chuot", p, (a) => -Math.hypot(a.x * 0.5, a.z) * 0.3 - foes.reduce((n, f) => n + Math.max(0, 3.2 - dist(f, a)) * 0.5, 0), 5, rnd)];
    if (dist(p, q) < 1.5) return [p.cool ? 0 : toDir(q.x - p.x, q.z - p.z), !p.cool && rnd() < 0.8]; return [best("chuot", p, (a) => -dist(a, q), 4, rnd, false)];
  },
  dep(s, p, foes, rnd) {
    const fly = s.shoes.filter((q) => q[6] > 0 && s.ps[q[5]] !== p && (p.x - q[1]) * q[3] + (p.z - q[2]) * q[4] > 0 && Math.hypot(p.x - q[1], p.z - q[2]) < 5);
    const risk = (a) => fly.reduce((n, q) => { const c = Math.abs((a.x - q[1]) * q[4] - (a.z - q[2]) * q[3]) / 0.42; return n + Math.max(0, 1.1 - c) * 5; }, 0);
    if (!p.has) { const q = s.shoes.filter((k) => k[6] <= 0).map((k) => ({ x: k[1], z: k[2] })).sort((a, b) => dist(p, a) - dist(p, b))[0]; return [best("dep", p, (a) => (q ? -dist(a, q) : 0) - risk(a) - foes.filter((f) => f.has && dist(f, a) < 3).length * 0.7, 4, rnd)]; }
    const foe = foes.filter((f) => f.inv <= 6).sort((a, b) => dist(p, a) - dist(p, b))[0] || nearest(p, foes); if (!foe) return [0]; const k = dist(p, foe); const lead = { x: foe.x + dirOf(foe.d)[0] * PACE * (k / 0.42), z: foe.z + dirOf(foe.d)[1] * PACE * (k / 0.42) };
    if (k < 5.5 && !p.cool && foe.inv <= 6 && rnd() < 0.5) return [toDir(lead.x - p.x + (rnd() - 0.5) * k * 0.7, lead.z - p.z + (rnd() - 0.5) * k * 0.7), true]; return [best("dep", p, (a) => -Math.abs(dist(a, foe) - 3.6) - risk(a) + room("dep", a) * 0.4, 5, rnd)];
  },
  ghe(s, p, foes, rnd) {
    if (p.sit) return [0]; if (p.ban) { const a = Math.atan2(p.x, p.z) + 0.35; const q = { x: Math.sin(a) * 4.5, z: Math.cos(a) * 4.3 }; return [toDir(q.x - p.x, q.z - p.z)]; }
    const c = s.chairs.filter((k) => k[2] < 0).map(([x, z]) => ({ x, z })).sort((a, b) => dist(p, a) + foes.filter((f) => !f.sit && dist(f, a) < dist(p, a)).length - dist(p, b) - foes.filter((f) => !f.sit && dist(f, b) < dist(p, b)).length)[0]; if (!c || s.calm > 0) return [0]; const d = toDir(c.x - p.x, c.z - p.z); return [d, !p.cool && dist(p, c) > 1.4 && rnd() < 0.5];
  },
  duong(s, p, foes, rnd) {
    if (p.back > 0) return [0]; const w = -p.side; const safe = (x, z, n) => s.cars.every((c) => { const [cz, dir, v] = LANES[c[2]]; const long = c[1].startsWith("o") ? 1.45 : 0.95; const wide = c[1].startsWith("o") ? 0.7 : 0.4; return Math.abs(z - cz) > wide + 0.42 || Math.abs(x - (c[3] + dir * v * (s.up || 1) * n)) > long + 0.5; });
    let out = 0; let top = -Infinity; for (let d = 0; d <= TURNS; d++) { const [x, z] = dirOf(d); const q = { x: p.x, z: p.z }; let v = 0; for (let n = 1; n <= 14; n++) { q.x += x * PACE; q.z += z * PACE; hold("duong", q); if (!safe(q.x, q.z, n)) { v -= 30 / n; break; } } v += (q.z - p.z) * w * 2.2 - Math.max(0, Math.abs(q.x) - 7.5) + rnd() * 0.3; if (v > top) { top = v; out = d; } } return [out];
  },
  /* Trò không dùng dò hướng */
  nhay(s, p, foes, rnd) {
    const x = POLES.x[p.to]; const k = p.to; const gap = (x - p.x) * p.way; const go = p.way > 0 ? 5 : 13; const left = (ph) => (ph + (k % 2) / 2) % 1; const f = left(s.ph); // cặp sào đang mở thì f dưới 0,66
    if (gap > POLES.wide + 0.32) return [go]; if (gap < -POLES.wide) return [go]; if (Math.abs(gap) < POLES.wide) return [go, f > 0.56 && !p.cool]; const pace = 34 - 14 * Math.min(1, s.t / 1200); const need = 2.05 / (PACE * 0.8);
    if (f < 0.66 && (0.66 - f) * pace > need + rnd() * 2 - 1) return [go]; if (!p.cool && rnd() < 0.3) return [go, true]; return [0];
  },
  dua(s, p, foes, rnd) {
    if (p.fin) return [0]; const a = Math.atan2(p.x / 1.75, p.z) - 0.42; const m = (p.memo = p.memo || { lane: 0.42 + rnd() * 0.2 }); const [A, B, r] = TRACK.out.map((v, k) => TRACK.in[k] + (v - TRACK.in[k]) * m.lane); const ray = { x: Math.sin(a) * 1.75, z: Math.cos(a) }; let k = 0; // điểm trên đường giữa, phía trước mặt
    for (k = 1; k < 9; k += 0.15) { const X = Math.abs(ray.x * k); const Z = Math.abs(ray.z * k); if (Math.hypot(Math.max(0, X - A + r), Math.max(0, Z - B + r)) + Math.min(0, Math.max(X - A + r, Z - B + r)) > r) break; }
    const g = { x: ray.x * k, z: ray.z * k }; if (p.stuck > 0) { p.stuck--; return [toDir(-p.x * 0.2 + (rnd() - 0.5) * 6, (rnd() - 0.5) * 6)]; } return [toDir(g.x - p.x, g.z - p.z), !p.cool && Math.abs(p.z) > 3 && rnd() < 0.2];
  },
  den(s, p, foes, rnd) { if (p.fin) return [0]; const m = (p.memo = p.memo || { nerve: rnd() }); if (s.den === 1) return [5]; if (s.den === 2) return rnd() < 0.35 + m.nerve * 0.1 ? [5] : [0, rnd() < 0.5]; return [0, Math.abs(p.ux) > 0.03 && rnd() < 0.6]; },
  keo(s, p, foes, rnd) { const m = (p.memo = p.memo || { off: 0 }); if (s.rest > 0) return [0]; const n = drumAt(s.beat); if (m.n !== s.beat) { m.n = s.beat; m.off = Math.round((rnd() + rnd() + rnd() - 1.5) * 3.4); } return [0, p.did < s.beat && n + m.off <= s.at + 0.5]; },
};
const EVERY = ["keo", "nhay", "den"]; // trò tính nhịp thì ngày nào cũng phải nghĩ

/** Tìm đường vòng qua vật cản trên lưới ô nửa đơn vị, trả về hướng đi tiếp. Lưới của mỗi sân chỉ dựng một lần. */
const GRID = {}; const [CW, CH, CELL] = [41, 24, 0.5]; const at = (i) => ({ x: ((i % CW) - 20) * CELL, z: (Math.floor(i / CW) - 11.5) * CELL });
function gridOf(key) { if (!GRID[key]) GRID[key] = Array.from({ length: CW * CH }, (_, i) => { const q = at(i); const a = { ...q }; hold(key, a); return Math.hypot(a.x - q.x, a.z - q.z) < 0.12; }); return GRID[key]; }
function route(key, p, goal, rnd) {
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25); for (let k = 1; k < n; k++) { const q = { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n }; if (Math.hypot(q.x - goal.x, q.z - goal.z) < 1.2) return true; const c = { ...q }; hold(key, c); if (Math.hypot(c.x - q.x, c.z - q.z) > 0.02) return false; } return true; };
  const m = (p.memo = p.memo || {}); if (clear(p, goal)) { m.path = null; return toDir(goal.x - p.x, goal.z - p.z); }
  if (!m.path || m.to !== `${goal.x},${goal.z}` || rnd() < 0.05) {
    const g = gridOf(key); const cell = (q) => { let b = -1; let d = 99; for (let i = 0; i < g.length; i++) if (g[i]) { const k = Math.hypot(at(i).x - q.x, at(i).z - q.z); if (k < d) { d = k; b = i; } } return b; };
    const from = cell(p); const to = cell(goal); const back = new Int32Array(g.length).fill(-1); back[to] = to; const list = [to];
    for (let h = 0; h < list.length && back[from] < 0; h++) { const i = list[h]; const c = i % CW; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const j = i + a + b * CW; if (c + a < 0 || c + a >= CW || j < 0 || j >= g.length || !g[j] || back[j] >= 0 || (a && b && (!g[i + a] || !g[i + b * CW]))) continue; back[j] = i; list.push(j); } }
    m.to = `${goal.x},${goal.z}`; m.path = []; for (let i = from; back[i] >= 0 && i !== to && m.path.length < 90; i = back[i]) m.path.push(back[i]);
  }
  while (m.path.length > 1 && (dist(p, at(m.path[0])) < 0.4 || clear(p, at(m.path[1])))) m.path.shift(); const q = m.path.length ? at(m.path[0]) : goal; return toDir(q.x - p.x, q.z - p.z);
}

/** Người máy bỏ phiếu trong trò Kẻ Phá Hoại: nghi người hay đứng gần chỗ máy vừa hỏng, đôi khi nghi nhầm. */
function vote(s, i, rnd) {
  const pool = s.ps.flatMap((p, j) => (p.alive && j !== i ? [j] : [])); if (i === s.bad) return rnd() < 0.25 ? -2 : pool[Math.floor(rnd() * pool.length)];
  const n = pool.map((j) => [j, (s.clue || []).filter((c, k) => c.includes(j) && (i * 5 + k * 3) % 7 < 3).length + rnd() * 2.2]).sort((a, b) => b[1] - a[1]); return n[0][1] < 1.9 ? -2 : n[0][0];
}

/** Cho các người máy trong ids suy nghĩ một nhịp. */
function drive(s, ids, rnd = Math.random) {
  const e = [];
  s.ps.forEach((p, i) => {
    if (!p.alive || !ids.includes(p.id) || s.done) return;
    if (s.vote) { if (s.votes[i] === -1 && s.vote < 230 && rnd() < 0.02) MORE.pha.choose(s, i, vote(s, i, rnd)); return; }
    p.think = (p.think || 0) - 1;
    if (p.think > 0 && !EVERY.includes(s.key)) return;
    p.think = 2 + Math.floor(rnd() * 3); // nghĩ lại sau 0,1 tới 0,2 giây
    // Đi mãi mà vẫn đứng một chỗ thì bỏ hướng đó, rẽ đại sang bên một lúc.
    const near = p.at && Math.hypot(p.at[0] - p.x, p.at[1] - p.z) < 0.05 && p.d && !p.stun && !p.wait && !p.sit && !EVERY.includes(s.key) && !(s.wait > 0); p.at = [p.x, p.z]; p.jam = near ? (p.jam || 0) + 1 : 0;
    if (p.jam > 3) { p.jam = 0; if (p.memo?.id) { p.memo.skip = p.memo.id; p.memo.id = 0; } p.think = 8; p.d = Math.floor(rnd() * TURNS) + 1; return; }
    const [d, go] = MIND[s.key](s, p, s.ps.filter((q) => q !== p && q.alive), rnd, i);
    p.d = d || 0; if (go && (s.key === "keo" || rnd() < 0.75)) { if (d) p.f = d; act(s, i, e, rnd); }
  });
  return e; // việc người máy vừa làm, gửi kèm sự kiện của nhịp này
}
export { drive };
