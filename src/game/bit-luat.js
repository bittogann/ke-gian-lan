/*
 * Luật chung và sáu trò đầu của BitParty (mười bốn trò còn lại ở bit-tro.js), tính theo nhịp. Chạy trên máy chủ; riêng move() chạy ở cả máy người chơi để đi mượt, nên phải cho ra kết quả y hệt nhau.
 * Bàn đấu s chỉ chứa số và chữ, cất rồi nạp lại được nguyên vẹn. rnd: hàm lấy số ngẫu nhiên từ 0 tới 1.
 */
import { BOMB, DASH, DRUM, GAMES, GOLD, HEX, HEXES, HOMES, HOME_R, JUMP, KNOCK, PACE, PAINT, RAD, ROUND, SICK } from "./bit-config.js";
import { dirOf, dist, gone, hold, toDir } from "./bit-goc.js";
import { MORE, TAP, WALK } from "./bit-tro.js";

/** Một nhịp đi của một người, theo hướng d. Chỉ dùng những gì nằm trong p nên máy người chơi tự tính trước được. */
function move(key, p, d) {
  if (p.cool > 0) p.cool--;
  if (p.air > 0) p.air--;
  if (WALK[key]) { WALK[key](p, d); return; }
  let vx = 0; let vz = 0;
  if (p.stun > 0) p.stun--;
  else if (p.dash > 0) { const [x, z] = dirOf(p.f); vx = x * DASH.speed; vz = z * DASH.speed; p.dash--; }
  else if (d) { const [x, z] = dirOf(d); const v = PACE * (p.run || 1) * (1 - (p.load || 0) * GOLD.slow); vx = x * v; vz = z * v; p.f = d; }
  p.x += vx + p.kx; p.z += vz + p.kz;
  p.kx *= KNOCK.fade; p.kz *= KNOCK.fade;
  if (Math.abs(p.kx) + Math.abs(p.kz) < 0.004) { p.kx = 0; p.kz = 0; }
  hold(key, p);
}
/** Bấm nút: lao tới, hoặc nhảy trong trò Sàn Sập. Trả về có làm được không. */
function press(key, p) {
  if (!p.alive || p.cool > 0 || p.stun > 0) return false;
  if (key === "sap" || key === "nhay") { p.air = JUMP.ticks; p.cool = JUMP.wait; } else { p.dash = DASH.ticks; p.cool = p.sick ? DASH.wait * 2 : DASH.wait; }
  return true;
}
/** Người chơi bấm nút. late: phím tới trễ mấy nhịp vì mạng, chỉ trò tính nhịp mới dùng. */
function act(s, i, e, rnd = Math.random, late = 0) { const p = s.ps[i]; if (s.done || !p?.alive) return false; const m = MORE[s.key]; return m?.press ? m.press(s, p, i, e, rnd, late) : press(s.key, p); }
/** Bấm nút tính trước ở máy người chơi: chỉ phần đổi chính người bấm. Trò nào phải hỏi máy chủ thì không làm gì. */
const tap = (key, p) => (TAP[key] ? p.alive && TAP[key](p) : MORE[key]?.press ? false : press(key, p));
/** Đang ở trên cao bao nhiêu. */
const height = (p) => (p.air > 0 ? Math.sin(((JUMP.ticks - p.air) / JUMP.ticks) * Math.PI) * JUMP.high : 0);

/** Bàn mới. ids: thứ tự ghế, cũng là thứ tự màu và nhà. */
function open(key, ids, rnd = Math.random) {
  const n = ids.length; const turn = Math.floor(rnd() * n);
  const s = { key, t: 0, left: GAMES[key].time || ROUND, done: false, falls: 0, ps: ids.map((id, i) => {
    const a = ((i + turn) / n) * Math.PI * 2; const [x, z] = key === "xu" ? HOMES[i] : key === "huc" ? [Math.sin(a) * 3, Math.cos(a) * 3] : [Math.sin(a) * 6, Math.cos(a) * 3.9];
    const p = { id, x, z, d: 0, f: toDir(-x, -z) || 1, kx: 0, kz: 0, dash: 0, cool: 0, stun: 0, air: 0, run: 1, load: 0, alive: true, out: 0, pts: 0, sick: 0, inv: 0 };
    hold(key, p); return p;
  }) };
  if (key === "sap") { s.tiles = HEXES.map(() => 0); s.ps.forEach((p) => { [p.x, p.z] = HEXES[tileAt(p.x, p.z, 9)]; }); }
  if (key === "bom") Object.assign(s, { hold: -1, fuse: BOMB.rest, no: 0, back: -1, safe: 0 });
  if (key === "zombie") { s.first = Math.floor(rnd() * n); s.bites = 0; }
  if (key === "xu") { s.coins = []; s.id = 0; }
  if (key === "to") s.own = Array(PAINT.w * PAINT.h).fill(-1);
  MORE[key]?.open(s, rnd, turn);
  return s;
}

/** Viên gạch dưới chân, -1 nếu bước hụt ra ngoài sàn. */
function tileAt(x, z, far = HEX.r * 0.98) {
  let best = -1; let b = far;
  const row = (r) => r * HEX.w - (r >> 1); const mid = Math.round(z / (HEX.r * 1.5) + (HEX.h - 1) / 2); // thường chỉ cần dò ba hàng gần nhất
  const in8 = (r) => Math.max(0, Math.min(HEX.h, r)); const from = far > 2 ? 0 : in8(mid - 1); const to = far > 2 ? HEX.h : in8(mid + 2);
  for (let i = row(from); i < row(to); i++) { const d = Math.hypot(HEXES[i][0] - x, HEXES[i][1] - z); if (d < b) { b = d; best = i; } }
  return best;
}
/** Bán kính mặt trống lúc này. */
const reach = (t) => DRUM.r - DRUM.rings.reduce((sum, w, i) => sum + (t >= DRUM.fall[i] ? w : 0), 0);
/** Các ô sơn trong tầm chân. */
function cells(x, z) {
  const { w, h, cell, r } = PAINT; const out = []; const c = (x / cell) + (w - 1) / 2; const q = (z / cell) + (h - 1) / 2; const k = r / cell;
  for (let j = Math.max(0, Math.ceil(q - k)); j <= Math.min(h - 1, Math.floor(q + k)); j++) for (let i = Math.max(0, Math.ceil(c - k)); i <= Math.min(w - 1, Math.floor(c + k)); i++) if (Math.hypot(i - c, j - q) <= k) out.push(j * w + i);
  return out;
}

const RULES = {
  huc(s, e) { const R = reach(s.t); if (DRUM.fall.includes(s.t)) e.push(["ring", DRUM.fall.indexOf(s.t)]); s.ps.forEach((p, i) => { if (p.alive && Math.hypot(p.x, p.z) > R + 0.1) gone(s, i, e); }); },
  sap(s, e) {
    const { tiles } = s; // 0 còn lành, số dương: còn mấy nhịp thì rơi, số âm: còn mấy nhịp thì mọc lại, -9999: mất hẳn
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] > 0 && --tiles[i] === 0) { tiles[i] = s.t < HEX.grow ? -HEX.back : -9999; e.push(["tile", i]); }
      else if (tiles[i] < 0 && tiles[i] > -9999 && ++tiles[i] === 0) e.push(["grow", i]);
    }
    s.ps.forEach((p, i) => { if (!p.alive || p.air > 0) return; const k = tileAt(p.x, p.z); if (k < 0 || tiles[k] < 0) gone(s, i, e); else if (!tiles[k]) { tiles[k] = HEX.crack; e.push(["crack", k]); } });
  },
  bom(s, e, rnd) {
    const live = s.ps.flatMap((p, i) => (p.alive ? [i] : []));
    if (s.safe > 0) s.safe--;
    if (s.hold < 0) { if (--s.fuse > 0 || live.length < 2) return; s.hold = live[Math.floor(rnd() * live.length)]; s.fuse = BOMB.fuse[Math.min(s.no++, BOMB.fuse.length - 1)]; s.back = -1; s.safe = BOMB.back; s.ps[s.hold].run = BOMB.run; e.push(["hold", s.hold]); return; }
    const p = s.ps[s.hold];
    if (!p.alive) { s.hold = -1; s.fuse = BOMB.rest; return; } // người ôm bom rời ván
    if (--s.fuse <= 0) { const i = s.hold; p.run = 1; s.hold = -1; s.fuse = BOMB.rest; e.push(["boom", i]); gone(s, i, e); return; }
    const to = live.filter((i) => i !== s.hold && !(i === s.back && s.safe > 0) && dist(s.ps[i], p) < RAD * 2 + 0.12).sort((a, b) => dist(s.ps[a], p) - dist(s.ps[b], p))[0];
    if (to === undefined || (s.safe > 0 && s.back < 0)) return;
    p.run = 1; s.back = s.hold; s.safe = BOMB.back; s.hold = to; s.ps[to].run = BOMB.run; e.push(["pass", s.back, to]);
  },
  zombie(s, e) {
    if (s.t === SICK.wait) { const z = s.ps[s.first].alive ? s.first : s.ps.findIndex((p) => p.alive); if (z >= 0) { s.first = z; Object.assign(s.ps[z], { sick: 1, run: SICK.run }); e.push(["bite", z, z]); } }
    const bad = s.ps.filter((p) => p.alive && p.sick); const hit = [];
    s.ps.forEach((p, i) => { if (p.alive && !p.sick) { const by = bad.find((z) => dist(z, p) < SICK.reach); if (by) hit.push([i, s.ps.indexOf(by)]); } });
    hit.forEach(([i, by]) => { Object.assign(s.ps[i], { sick: s.t, run: SICK.run, stun: SICK.daze, dash: 0 }); s.bites++; e.push(["bite", by, i]); });
  },
  xu(s, e, rnd) {
    if (s.t % GOLD.every === 0 && s.coins.length < GOLD.max) { const a = rnd() * Math.PI * 2; const r = Math.sqrt(2 + rnd() * 9.5); const c = { x: Math.sin(a) * r * 1.4, z: Math.cos(a) * r }; hold("xu", c, 0.25); s.coins.push([++s.id, c.x, c.z, 8]); e.push(["coin", s.id, 0, 0, c.x, c.z]); }
    s.coins.forEach((c) => { if (c[3] > 0) c[3]--; });
    s.ps.forEach((p, i) => {
      if (!p.alive) return;
      if (p.stun <= 0 && p.load < GOLD.carry) { const k = s.coins.findIndex((c) => c[3] <= 0 && Math.hypot(c[1] - p.x, c[2] - p.z) < RAD + 0.25); if (k >= 0) { e.push(["take", i, s.coins[k][0]]); s.coins.splice(k, 1); p.load++; } }
      if (p.load && Math.hypot(HOMES[i][0] - p.x, HOMES[i][1] - p.z) < HOME_R) { p.pts += p.load; e.push(["bank", i, p.load]); p.load = 0; }
    });
  },
  to(s) {
    // Hai người cùng giẫm một ô thì người đứng gần tâm ô hơn được ô đó, không phải người có ghế nhỏ hơn.
    const near = new Map(); const { w, h, cell } = PAINT;
    s.ps.forEach((p, i) => { if (p.alive) for (const c of cells(p.x, p.z)) { const d = Math.hypot(((c % w) - (w - 1) / 2) * cell - p.x, (Math.floor(c / w) - (h - 1) / 2) * cell - p.z); if (!near.has(c) || d < near.get(c)[1]) near.set(c, [i, d]); } });
    near.forEach(([i], c) => { s.own[c] = i; });
  },
};
/** Người chạm người: đẩy nhau ra, và ai đang húc thì hất văng người kia. */
function bump(s, e, rnd) {
  const { ps, key } = s; if (MORE[key]?.calm?.(s)) return; const shove = key === "huc" || key === "xu";
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i]; const b = ps[j];
    if (!a.alive || !b.alive || (a.air > 0) !== (b.air > 0)) continue;
    let dx = b.x - a.x; let dz = b.z - a.z; let d = Math.hypot(dx, dz); const need = RAD * 2;
    if (d >= need + (shove && (a.dash || b.dash) ? 0.14 : 0)) continue;
    if (d < 1e-6) { const t = rnd() * 6.28; dx = Math.sin(t); dz = Math.cos(t); d = 1; }
    dx /= d; dz /= d; const gap = Math.max(0, need - Math.hypot(b.x - a.x, b.z - a.z)); const u = a.hoa ? 0 : b.hoa ? 1 : 0.5; // người đang hóa đồ vật thì đứng vững như đồ thật
    a.x -= dx * gap * u; a.z -= dz * gap * u; b.x += dx * gap * (1 - u); b.z += dz * gap * (1 - u);
    if (shove) {
      const aims = (p, x, z) => { const [u, v] = dirOf(p.f); return p.dash > 0 && u * x + v * z > 0.3; }; // phải húc trúng phía trước mặt
      const A = aims(a, dx, dz); const B = aims(b, -dx, -dz);
      const fly = (p, x, z, k, by, at) => { Object.assign(p, { kx: x * KNOCK.power * k, kz: z * KNOCK.power * k, stun: KNOCK.stun, dash: 0 }); if (k === 1) { p.by = by; e.push(["hit", by, at]); if (key === "xu" && p.load) spill(s, p, e, rnd); } };
      if (A && B) { fly(a, -dx, -dz, 0.6); fly(b, dx, dz, 0.6); e.push(["clash", i, j]); } else if (A) { fly(b, dx, dz, 1, i, j); a.dash = 0; } else if (B) { fly(a, -dx, -dz, 1, j, i); b.dash = 0; }
    }
    hold(key, a); hold(key, b);
  }
}
/** Xu đang vác văng ra chung quanh. */
function spill(s, p, e, rnd) {
  const n = Math.ceil(p.load * GOLD.spill); p.load -= n;
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + rnd(); const c = { x: p.x + Math.sin(a) * 1.1, z: p.z + Math.cos(a) * 1.1 }; hold("xu", c, 0.25); s.coins.push([++s.id, c.x, c.z, 10]); e.push(["coin", s.id, p.x, p.z, c.x, c.z]); }
}

/** Một nhịp của cả sân. Trả về danh sách sự kiện để máy người chơi phát hình và tiếng. */
function step(s, rnd = Math.random) {
  const e = [];
  if (s.done) return e;
  s.t++; if (!s.vote) s.left--;
  s.ps.forEach((p) => { if (!p.alive) return; if (p.inv > 0) p.inv--; move(s.key, p, p.d); });
  bump(s, e, rnd);
  const more = MORE[s.key]; if (more) more.step(s, e, rnd); else RULES[s.key](s, e, rnd);
  const live = s.ps.filter((p) => p.alive);
  const last = more ? more.over(s) || !live.length : ["huc", "sap", "bom"].includes(s.key) ? live.length < 2 : s.key === "zombie" ? s.t > SICK.wait && !live.some((p) => !p.sick) : live.length < 1;
  if (last || s.left <= 0) s.done = true;
  return e;
}

/** Thành tích từng người trong vòng này, càng lớn càng tốt; bằng nhau là hòa. */
function marks(s) {
  const over = 1e6; if (MORE[s.key]) return MORE[s.key].marks(s);
  if (s.key === "xu") return s.ps.map((p) => p.pts);
  if (s.key === "to") { const n = s.ps.map(() => 0); s.own.forEach((o) => { if (o >= 0) n[o]++; }); return n; }
  // Zombie đầu tiên: hơn mọi người đã bị lây, thua những ai còn sống sót.
  if (s.key === "zombie") return s.ps.map((p, i) => (!p.alive ? -1 : i === s.first && p.sick ? (s.bites ? over / 2 : 0) : p.sick ? p.sick : over));
  return s.ps.map((p) => (p.alive ? over : p.out));
}
/** Điểm của vòng: mỗi người mình vượt qua được 1 điểm, một mình đứng nhất thêm 1 điểm. */
function prizes(s) { if (MORE[s.key]?.prizes) return MORE[s.key].prizes(s); const m = marks(s); return m.map((v) => m.filter((x) => x < v).length + (m.every((x) => x <= v) && m.filter((x) => x === v).length === 1 ? 1 : 0)); }

export { act, bump, cells, dirOf, dist, height, hold, marks, move, open, press, prizes, reach, step, tap, tileAt, toDir };
