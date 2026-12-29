/*
 * Dàn cảnh BitParty: lấy một khung từ Bit.frame() (ai ở đâu, sân đang thế nào) và đổi thành thứ BitScene.draw() vẽ được: tư thế, đồ vật, bụi, sao.
 * Không biết gì về mạng hay React. Mỗi trò một hàm trong STAGE. T là nhịp đang hiện của người khác, N là nhịp phím bấm lúc này được tính.
 */
import { DISGUISE, DRUM, HEX, HOLES, HOMES, JUMP, KITCHEN, LANES, MACHINES, POLES, ROUND, TICK } from "../game/bit-config.js";
import { height } from "../game/bit-luat.js";
import { CARS, HAY, RAIN, carAt, drumAt, shut } from "../game/bit-tro.js";

const H = Math.PI / 2;
const turn = (f) => ((f || 1) - 1) * (Math.PI / 8);
const near = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k; // xoay theo đường ngắn
const fwd = (p, r) => [p.x + Math.sin(p.a) * r, p.z + Math.cos(p.a) * r];
const rand = (a, b) => a + Math.random() * (b - a);
const FRUIT = { dep: 1.5, dep2: 1.5, dua: 1.2, hau: 1.2, sau: 1.35 };
const SHOES = ["dep", "dep2", "dep3"];
const PENS = HOMES.map(([x, z]) => [x, z]);

class Show {
  constructor() { this.reset("", 0); }
  reset(key, n) { Object.assign(this, { key, bits: [], mem: Array.from({ length: n }, () => ({ a: null, dead: -1, one: null, step: 0, land: false })), cells: new Map(), seen: new Map(), ground: [], roll: [0, 0], gaps: POLES.x.map(() => 0.72), T: 0 }); }

  /* Hạt bụi, sao, sơn: bay rồi rơi rồi biến mất */
  add(kind, x, y, z, s, v = [0, 0, 0], life = 0.5, c = 0) { if (this.bits.length < 110) this.bits.push({ kind, x, y, z, s, v, life, max: life, c }); }
  puff(x, z, n = 6, y = 0.12, s = 0.15, spread = 1.5) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + Math.random(); this.add("dust", x + Math.cos(a) * 0.25, y, z + Math.sin(a) * 0.2, s * rand(0.7, 1.2), [Math.cos(a) * spread, rand(0.4, 1.2), Math.sin(a) * spread * 0.7], rand(0.35, 0.6)); } }
  stars(x, y, z, n = 3) { for (let i = 0; i < n; i++) this.add("star", x + rand(-0.3, 0.3), y + rand(-0.1, 0.3), z, rand(1, 1.6), [rand(-1.6, 1.6), rand(0.6, 2), 0.2], rand(0.35, 0.6)); }
  /** Làm một động tác (ONE của boom-dong.js) trong ms mili giây. Tay mình đã làm ngay lúc bấm thì tin từ máy chủ tới sau không làm lại. */
  play(i, name, ms = 420) { const m = this.mem[i]; if (m && !(m.one && m.one[0] === name && this.now - m.one[1] < Math.max(ms, 600))) m.one = [name, this.now, ms]; }

  /** Một khung. f từ Bit.frame, dt giây. Trả về gói cho BitScene.draw(). */
  frame(f, dt, now) {
    this.now = now; this.T = f.T; const { mem } = this;
    const out = { ps: [], things: [], dust: [], stars: [], goo: [], slime: [], drops: [], coins: null, marks: null };
    f.ps.forEach((p, i) => {
      const m = mem[i]; const to = turn(p.f); m.a = m.a === null ? to : near(m.a, to, Math.min(1, dt * 16));
      const q = { x: p.x, z: p.z, y: height(p), a: m.a, me: p.me, sick: p.sick, load: p.load, p, hide: p.hid };
      if (p.alive) { m.dead = -1; m.x = p.x; m.z = p.z; } else if (m.dead < 0) m.dead = m.x === undefined ? now - 5000 : now;
      if (!p.alive && !p.hid) q.gone = (now - m.dead) / 1000;
      if (m.one) { const k = (now - m.one[1]) / m.one[2]; if (k >= 0 && k < 1) q.one = [m.one[0], k]; }
      q.walk = p.walk && p.alive; q.kind = i % 3;
      if (p.stun > 0) q.act = Math.hypot(p.kx, p.kz) > 0.08 ? "vang" : "choang"; else if (p.dash > 0) { q.act = DASH[this.key] ?? "luot"; if (this.key === "bong" && !m.dash) this.play(i, "da", 480); } else if (p.air > 0) { q.act = "nhay"; q.up = 1 - p.air / JUMP.ticks; }
      m.dash = p.dash > 0; if (p.air > 0) m.land = true; else if (m.land) { m.land = false; m.one = ["dapdat", now, 260]; this.puff(p.x, p.z, 5, 0.1, 0.11); }
      if (q.walk && !(p.air > 0) && (m.step += dt) > 0.24) { m.step = 0; if (this.key !== "dua" && this.key !== "to") this.add("dust", p.x - Math.sin(m.a) * 0.35, 0.1, p.z - Math.cos(m.a) * 0.3, 0.1, [0, 0.3, 0], 0.35); }
      if (p.dash > 0 && Math.random() < dt * 40) this.add("dust", p.x - Math.sin(m.a) * 0.4, 0.14, p.z - Math.cos(m.a) * 0.3, 0.15, [0, 0.5, 0], 0.4);
      out.ps.push(q);
    });
    // Bị loại: trò trên cao thì rơi xuống, trò khác thì ngã rồi tan trong khói.
    const drop = this.key === "huc" || this.key === "sap";
    out.ps.forEach((q, i) => { if (q.gone === undefined) return; const g = q.gone; q.walk = false; q.one = null; q.x = mem[i].x ?? q.x; q.z = mem[i].z ?? q.z; if (drop) { q.act = "roi"; q.y = -4.5 * g * g; q.s = 1 - Math.min(0.3, g * 0.3); q.hide = g > 0.85; } else { q.act = "vang"; q.y = Math.max(0, Math.sin(Math.min(1, g / 0.5) * Math.PI) * 0.5) + 0.01; q.hide = g > 0.55; } });
    STAGE[this.key]?.(this, f, out, dt);
    // Hết vòng: người dẫn đầu ăn mừng, người khác tiu nghỉu.
    if (this.end) out.ps.forEach((q, i) => { if (q.gone !== undefined || q.hide || q.act === "cuoi") return; const won = this.end.has(i); q.act = q.p.sit ? "ngoi" : won ? "mung" : "buon"; q.walk = false; q.one = null; });
    this.bits = this.bits.filter((b) => { b.life -= dt; if (b.life <= 0) return false; b.x += b.v[0] * dt; b.y = Math.max(0.05, b.y + b.v[1] * dt); b.z += b.v[2] * dt; b.v[1] -= 4 * dt; const s = b.s * Math.min(1, (b.life / b.max) * 1.8);
      if (b.kind === "drop") out.drops.push([b.c, b.x, b.y, b.z, s]); else if (b.kind === "goo") out.goo.push([b.x, b.y, b.z, s]); else out[b.kind === "star" ? "stars" : "dust"].push([b.x, b.y, b.z, s]); return true; });
    return out;
  }
}
/** Nút của trò nào thì ra động tác gì. Không có ở đây là lao người ("luot"). */
const DASH = { huc: "huc", xu: "huc", mua: "ne", bong: "" };
/** Ai còn trong tầm r quanh q. */
const close = (out, q, r, ok) => out.ps.some((o) => o !== q && o.p.alive && !o.hide && ok(o) && Math.hypot(o.x - q.x, o.z - q.z) < r);
/** Vật thứ id lần đầu thấy lúc nào, để cho nó nảy lên khi vừa xuất hiện. */
const born = (S, id) => { if (!S.seen.has(id)) S.seen.set(id, S.now); return (S.now - S.seen.get(id)) / 1000; };
const pop = (t) => (t > 0.3 ? 1 : 0.4 + 0.6 * Math.sin((t / 0.3) * 1.9) / 0.946);
/** Một danh sách vật có số thứ tự ở giữa hai gói tin. */
const glide = (f, name) => { const old = new Map((f.a[name] || []).map((v) => [v[0], v])); return (f.b[name] || []).map((v) => { const o = old.get(v[0]) || v; return [v[0], f.mid(o[1], v[1], 250) / 100, f.mid(o[2], v[2], 250) / 100, ...v.slice(3)]; }); };

const STAGE = {
  huc(S, f, out) {
    out.wedges = DRUM.rings.map((_, k) => Array.from({ length: DRUM.n }, (__, i) => { const d = f.N - DRUM.fall[k]; if (d < -DRUM.warn) return 0; if (d < 0) return 0.1 + 0.9 * (1 + d / DRUM.warn); const v = 1 + Math.max(0, d - (i * 7) % 5) / 11; return v > 2.6 ? 9 : v; }));
    out.ps.forEach((q) => { if (q.gone !== undefined) return; if (q.act === "vang") q.y = Math.min(0.5, Math.hypot(q.p.kx, q.p.kz)); else if (!q.act) q.act = "thu"; });
  },
  sap(S, f, out) {
    const g = f.b.g || ""; const prev = S.tiles || "";
    if (g !== prev) { for (let i = 0; i < g.length; i++) if (g[i] !== prev[i]) S.cells.set(i, S.now); S.tiles = g; }
    out.tiles = Array.from(g, (v, i) => { const t = (S.now - (S.cells.get(i) ?? 0)) / 1000; if (v === "0") return 0; if (v === "1") return 0.1 + 1.85 * Math.min(1, t / (HEX.crack * TICK / 1000)); const d = 2 + t * 2.4; return d > 3.6 ? 9 : d; });
    out.ps.forEach((q) => { if (q.gone === undefined && !q.act && f.on) q.act = "dap"; }); // dang tay giữ thăng bằng trên gạch sắp rơi
  },
  bom(S, f, out) {
    const [who, end, all] = f.b.b; if (who < 0) return; out.hold = who; out.fuse = Math.max(0, (end - f.N) / all); out.red = out.fuse < 0.12;
    out.ps.forEach((q, i) => { if (!q.p.alive) return; if (i === who) { q.act = "om"; q.one = null; } else if (!q.act && close(out, q, 3, (o) => o === out.ps[who])) q.act = "so"; });
  },
  mua(S, f, out) {
    out.marks = []; (f.b.r || []).forEach(([id, k, x, z, at, all]) => { const left = Math.max(0, (at - f.N) / all); if (at - f.N < -2) return; const [r] = RAIN[k]; out.marks.push([x / 100, z / 100, r * (1.25 - left * 0.5)]); out.things.push([k, x / 100, 0.1 + left * 6.5, z / 100, FRUIT[k], id + left * 4, left * 3, id, 0]); });
    S.ground = S.ground.filter((g) => S.now - g[4] < 1400); S.ground.forEach(([k, x, z, a, t]) => { const u = (S.now - t) / 1400; out.things.push([k, x, k.startsWith("dep") ? 0.08 : 0, z, FRUIT[k] * (u > 0.75 ? (1 - u) * 4 : 1), a, k.startsWith("dep") ? -H : 0, k.startsWith("dep") ? a : 0]); });
    out.ps.forEach((q) => { if (q.p.alive && !q.act && out.marks.some(([x, z, r]) => Math.hypot(x - q.x, z - q.z) < r + 0.9)) q.act = "che"; });
  },
  tron(S, f, out) {
    const { q: seek, h = [] } = f.b; const prop = (k, x, z, itch, eyes) => { const s = itch ? Math.sin(S.now / 28) * 0.13 : 0; out.things.push([DISGUISE[k - 1], x, 0, z, 1, s, 0, s * 0.8]); if (eyes) out.things.push(["mat", x, k === 3 ? 0.36 : k === 1 ? 0.4 : 0.62, z + (k === 3 ? 0.38 : 0.47), 1, 0, 0, 0, 0]); };
    if (f.mask) f.mask.forEach(([k, x, z, itch]) => (k ? prop(k, x / 100, z / 100, itch) : 0));
    out.ps.forEach((q, i) => { const { p } = q; const k = h[i] ?? p.hoa; if (!p.alive || !k || q.hide || i === seek) return; q.hide = true; q.prop = true; prop(k, q.x, q.z, S.mem[i].itch > S.now, true); });
    const s = out.ps[seek]; if (s?.p.alive) { if (s.p.wait > 0) s.act = "che"; else { const [x, z] = fwd(s, 0.1); out.beam = [[x, z, s.a - H]]; const [u, v] = fwd(s, 0.62); out.things.push(["den", u, 0.95, v, 1.1, s.a, 0, 0, 0]); if (!s.act) s.act = "den"; } }
    out.ps.forEach((q, i) => { if (i !== seek && q.p.alive && !q.hide && !q.act) q.act = "ren"; });
  },
  zombie(S, f, out, dt) {
    out.ps.forEach((q, i) => { if (!q.p.sick || !q.p.alive) return; if (q.p.dash > 0) q.act = "vo"; else if (!q.act) q.act = "zombie"; const m = S.mem[i]; m.slime = (m.slime || 0) + dt; if (q.p.walk && m.slime > 0.35) { m.slime = 0; S.ground.push([q.x + rand(-0.15, 0.15), q.z + rand(-0.1, 0.1), rand(0.1, 0.2), S.now]); } if (Math.random() < dt * 2) S.add("goo", q.x + rand(-0.4, 0.4), 1.7, q.z, 0.08, [0, 0.8, 0], 0.7); });
    out.ps.forEach((q) => { if (q.p.alive && !q.p.sick && !q.act && close(out, q, 3.2, (o) => o.p.sick)) q.act = "so"; });
    S.ground = S.ground.filter((g) => S.now - g[3] < 3500).slice(-55); out.slime = S.ground.map(([x, z, r, t]) => [x, z, r * Math.min(1, (3500 - (S.now - t)) / 900)]);
  },
  pha(S, f, out, dt) {
    (f.b.m || []).forEach((v, k) => { const [x, z] = MACHINES[k]; if (v) out.things.push([v === 2 ? "dien" : "xong", x, 2.1 + Math.sin(S.now / 260 + k) * 0.07, z + 0.1, 1.2, 0, -0.6, 0, 0]); if (v === 2 && Math.random() < dt * 5) S.add("dust", x + rand(-0.4, 0.4), 1.3, z, 0.15, [0, 1.6, 0], 0.7); });
    out.ps.forEach((q, i) => { if (q.p.alive && q.p.wait > 0 && !f.b.w) { q.act = "lam"; const j = f.b.i?.[i]?.[0]; if (j >= 0) q.a = S.mem[i].a = near(S.mem[i].a, Math.atan2(MACHINES[j][0] - q.x, MACHINES[j][1] - q.z), 0.2); } else if (q.p.alive && !q.act && f.b.w) q.act = q.kind === 1 ? "so" : ""; });
  },
  xu(S, f, out) {
    const { c = [], i: info = [] } = f.b; out.coins = c.map(([id, x, z]) => { const t = born(S, id); return [x / 100, z / 100, t < 0.45 ? Math.sin((t / 0.45) * Math.PI) * 0.8 : 0]; }); out.homes = info.map(([n]) => n);
    out.ps.forEach((q) => { if (q.act === "vang") q.y = Math.min(0.5, Math.hypot(q.p.kx, q.p.kz)); else if (!q.act && q.load > 0) q.act = "vac"; });
  },
  to(S, f, out, dt) { out.own = f.own; out.ps.forEach((q, i) => { if (q.p.alive && !q.act) q.act = "truot"; if (q.p.alive && q.p.walk && Math.random() < dt * 9) S.add("drop", q.x - Math.sin(q.a) * 0.4, 0.2, q.z - Math.cos(q.a) * 0.3, 0.09, [rand(-0.8, 0.8), 1.5, rand(-0.5, 0.5)], 0.45, i); }); },
  bong(S, f, out, dt) {
    const a = f.a.b; const b = f.b.b; const ahead = Math.min(5, Math.max(0, f.N - f.T)); const fresh = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 2500;
    // Bóng được đoán trước một chút theo đà lăn, để chân mình chạm vào là thấy bóng ở đúng đó.
    let x = (fresh ? b[0] : f.mid(a[0], b[0], 2500) + b[2] * ahead) / 1000; let z = (fresh ? b[1] : f.mid(a[1], b[1], 2500) + b[3] * ahead) / 1000; z = Math.max(-5.05, Math.min(5.05, z));
    const o = S.ball; if (o && Math.hypot(o[0] - x, o[1] - z) < 2.5) { const k = Math.min(1, dt * 22); x = o[0] + (x - o[0]) * k; z = o[1] + (z - o[1]) * k; S.roll[0] += (z - o[1]) / 0.95; S.roll[1] -= (x - o[0]) / 0.95; } S.ball = [x, z];
    out.things.push(["bong", x, 0.95, z, 1, 0, S.roll[0], S.roll[1], 1.1]);
    (f.b.l || []).forEach(([id, u, v]) => out.things.push(["vo", u / 100, 0, v / 100, 1.1 * pop(born(S, id)), id, 0, 0, 0.3]));
    if (f.b.o) out.things.push(["hop", f.b.o[0] / 100, 0.2 + Math.abs(Math.sin(S.now / 240)) * 0.16, f.b.o[1] / 100, 1, Math.sin(S.now / 500) * 0.4, 0, 0]);
    out.ps.forEach((q, i) => { if (f.b.i?.[i]?.[1] && q.walk && Math.random() < dt * 14) S.add("dust", q.x, 0.2, q.z, 0.16, [0, 0.5, 0], 0.4); });
  },
  quan(S, f, out, dt) {
    (f.b.o || []).forEach(([st, end], k) => { const [x, z] = KITCHEN.pots[k]; if (st === 1 && Math.random() < dt * 5) S.add("dust", x + rand(-0.15, 0.15), 1.6, z - 0.1, 0.13, [0, 1.8, 0], 0.7); if (st === 2) { const hot = (end - f.N) * TICK < 3000; out.things.push(["pho", x, 1.75 + Math.abs(Math.sin(S.now / (hot ? 110 : 260))) * 0.2, z + 0.1, 0.95, 0, 0, 0, 0]); } if (st === 3 && Math.random() < dt * 14) S.add("dust", x + rand(-0.2, 0.2), 1.5, z, 0.22, [0, 2.4, 0], 0.8); });
    (f.b.k || []).forEach(([want, end], k) => { if (!want) return; const [x, z] = KITCHEN.seats[k]; const left = ((end - f.N) * TICK) / 1000; const X = x + (k % 2 ? 0.12 : -0.12); out.things.push(["khach", X, 0, z - 0.1, 1.1, 0, 0, left < 5 ? Math.sin(S.now / 40) * 0.05 : 0]); out.things.push([want === 3 ? "goi" : "goi2", X, 2.65 + Math.sin(S.now / 300 + k) * 0.04, z - 0.2, 0.95, 0, -0.8, 0, 0]); });
    out.ps.forEach((q, i) => { const { p } = q; const has = f.b.i?.[i]?.[1] || 0; if (!p.alive) return; if (has) { const [x, z] = fwd(q, 0.6); out.things.push([[, "thit", "rau", "pho", "cuon"][has], x, 1, z, 1, q.a, 0, 0, 0]); q.act = "bung"; } else if (p.wait > 0) q.act = KITCHEN.pots.some(([x, z]) => Math.hypot(x - q.x, z - q.z) < 1.9) ? "khuay" : "thai"; });
  },
  keo(S, f, out) {
    const rope = f.mid(f.a.r, f.b.r, 900) / 1000; out.things.push(["day", rope, 0.8, 0.42, [13.4, 1.5, 1.5], 0, 0, 0, 0], ["no", rope, 0.88, 0.5, 1.4, 0, 0, 0, 0]);
    out.ps.forEach((q, i) => { const m = S.mem[i]; q.x = f.ps[i].x; q.z = 0.3; q.walk = false; q.lean = Math.max(0, Math.min(1, ((m.heave || 0) - S.now) / 260)); q.act = q.p.stun > 0 ? "choang" : "keo"; });
    // Nhịp trống: vòng tròn khép lại đúng lúc trống đánh.
    if (f.b.a) { const at = f.N - f.b.a; let n = 0; while (drumAt(n) < at - 3) n++; out.drum = { at, next: Array.from({ length: 4 }, (_, k) => [n + k, drumAt(n + k) - at]) }; }
  },
  nhay(S, f, out, dt) {
    const ph = f.mid(f.a.h, f.b.h, 9e9) / 1000 + (f.N - f.T) / (34 - 14 * Math.min(1, f.N / ROUND));
    POLES.x.forEach((x, k) => { const to = shut(ph, k) ? 0.2 : 0.72; S.gaps[k] += (to - S.gaps[k]) * Math.min(1, dt * (to < 0.5 ? 26 : 12)); for (const w of [-1, 1]) out.things.push(["sao", x + w * S.gaps[k], 0, 0, 1, 0, 0, 0, 0]); });
    out.ps.forEach((q) => { if (q.p.stun > 0) { q.act = ""; q.one = ["chan", (S.now % 900) / 900]; q.walk = false; } else if (!q.act && !q.walk) q.act = "votay"; });
  },
  dua(S, f, out, dt) {
    out.ps.forEach((q, i) => { const { p } = q; const v = Math.hypot(p.ux, p.uz); if (v > 0.03) S.mem[i].ride = near(S.mem[i].ride ?? -H, Math.atan2(p.ux, p.uz), Math.min(1, dt * 12)); const a = (q.a = S.mem[i].ride ?? -H); if (!p.alive) { q.hide = true; return; } const hop = v > 0.03 ? Math.abs(Math.sin(S.now / 90 + i)) * 0.07 : 0; q.y = 1 + hop; q.walk = false; q.act = p.fin ? "mung" : "cuoi"; q.v = Math.min(1, v * 6); out.things.push(["trau", q.x, hop * 0.6, q.z, 1, a, 0, 0, 0.8]);
      if (v > 0.1 && Math.random() < dt * (p.dash > 0 ? 26 : 9)) S.add("dust", q.x - Math.sin(a) * 1.2, 0.15, q.z - Math.cos(a) * 1.2, p.dash > 0 ? 0.24 : 0.16, [0, 0.8, 0], 0.5); });
    HAY.forEach(([x, z]) => out.things.push(["rom", x, 0, z, 1]));
  },
  den(S, f, out) {
    const d = f.b.d; const k = d === 1 ? 2 : d === 2 ? 1 : 0; const r = 0.75; out.things.push([`bong${k}`, 9.6 - Math.sin(r) * 0.36, (2.98 - k * 0.58) * 1.25, -1.2 + Math.cos(r) * 0.36, 1, 0, 0, 0, 0]);
    out.ps.forEach((q) => { const { p } = q; if (!p.alive || q.act) return; if (p.fin) q.act = "mung"; else if (d === 3 && !q.walk) q.act = "yen"; else if (d === 2) q.act = "ren"; });
  },
  duong(S, f, out, dt) {
    (f.b.c || []).forEach(([id, k, lane, x0, t]) => { const x = carAt([id, k, lane, 0, x0 / 100, t], f.N); const [z, dir] = LANES[lane]; if (Math.abs(x) > 14) return; const s = CARS[k][0] > 1 ? 1.15 : 1.25; out.things.push([k, x, Math.abs(Math.sin(S.now / 55 + id)) * 0.02, z, s, dir * H, 0, 0, CARS[k][0] > 1 ? 1 : 0.7]); if (Math.random() < dt * 3) S.add("dust", x - dir * CARS[k][0] * 1.2, 0.2, z, 0.14, [-dir, 0.5, 0], 0.4); });
    out.ps.forEach((q) => { const { p } = q; if (p.alive && p.stun > 0) { q.act = "vang"; q.y = Math.min(0.7, p.stun * 0.05); } else if (p.alive && !q.act && out.things.some(([k, x, , z]) => CARS[k] && Math.abs(z - q.z) < 0.9 && Math.abs(x - q.x) < CARS[k][0] + 1.8)) q.act = "so"; });
  },
  vit(S, f, out) {
    out.ps.forEach((q) => { if (q.p.alive && !q.act && glide(f, "d").some(([, x, z]) => Math.hypot(x - q.x, z - q.z) < 2.6)) q.act = "lua"; });
    glide(f, "d").forEach(([id, x, z, gold]) => { const o = S.seen.get(id); const a = o && Math.hypot(x - o[0], z - o[1]) > 0.004 ? near(o[2], Math.atan2(x - o[0], z - o[1]), 0.25) : o?.[2] ?? id; S.seen.set(id, [x, z, a]); out.things.push([gold ? "vang" : "vit", x, Math.abs(Math.sin(S.now / 120 + id)) * 0.04, z, 1, a, 0, Math.sin(S.now / 120 + id) * 0.06, 0.28]); });
    (f.b.i || []).forEach(([n], i) => { const [x, z] = PENS[i]; for (let k = 0; k < Math.min(6, n); k++) out.things.push(["vit", x - 0.6 + (k % 3) * 0.6, 0, z - 0.3 + Math.floor(k / 3) * 0.5, 0.85, k * 1.7 + i, 0, 0, 0.25]); });
  },
  chuot(S, f, out, dt) {
    const u = f.b.u || ""; HOLES.forEach(([x, z], k) => { const up = u[k] !== "0"; if (up) S.cells.set(`k${k}`, u[k]); const y = S.cells.get(k) ?? -1.1; const to = up ? 0 : -1.15; const v = y + (to - y) * Math.min(1, dt * (up ? 15 : 11)); S.cells.set(k, v); if (v > -1.05) out.things.push([S.cells.get(`k${k}`) === "2" ? "vua" : "chuot", x, v, z, 1.15, Math.sin(S.now / 300 + k) * 0.15, 0, 0, 0]); });
    out.ps.forEach((q, i) => { const { p } = q; if (!p.alive) return; const m = S.mem[i]; const t = (S.now - (m.swing || 0)) / 1000; const hit = t < 0.09 ? t / 0.09 : t < 0.28 ? 1 - (t - 0.09) / 0.19 : 0; const [x, z] = fwd(q, 0.12 + hit * 0.7); out.things.push(["bua", x, 1.62 - hit * 1.02, z, 1.15, q.a, -0.25 + hit * 1.65, 0, 0]); q.act = "bua"; q.hit = hit; });
  },
  dep(S, f, out) {
    glide(f, "s").forEach(([id, x, z, fly]) => out.things.push(fly ? [SHOES[id % 3], x, 1.05, z, 1.4, 0, -0.9, S.now / 45, 0.25] : [SHOES[id % 3], x, 0.08, z, 1.4 * pop(born(S, id)), 0, -H, id]));
    out.ps.forEach((q, i) => { if (!q.p.alive || !f.b.i?.[i]?.[1]) return; const [x, z] = fwd(q, 0.16); out.things.push(["dep", x + Math.cos(q.a) * 0.44, 1.5, z - Math.sin(q.a) * 0.44, 1.2, 0, -0.9, 0.5, 0]); if (!q.act) q.act = "dep"; });
  },
  ghe(S, f, out, dt) {
    (f.b.c || []).forEach(([x, z], k) => out.things.push([k % 2 ? "ghe2" : "ghe", x / 100, 0, z / 100, 1]));
    out.ps.forEach((q) => { if (q.p.sit && q.p.alive) { q.act = "ngoi"; q.y = 0.42; q.a = 0.1; q.walk = false; } else if (q.p.alive && !q.act) q.act = f.b.p ? "mua" : "vuon"; });
    if (f.b.p) { [[-6.4, -4.8], [6.6, -4.9], [-4.2, -5.2], [4.4, -5.3]].forEach(([x, z], k) => out.things.push(["not", x + Math.sin(S.now / 400 + k) * 0.3, 1.9 + Math.abs(Math.sin(S.now / 330 + k * 1.3)) * 0.6, z, 1.1, 0, -0.4, Math.sin(S.now / 300 + k) * 0.3, 0])); void dt; }
  },
};

export { Show, turn };
