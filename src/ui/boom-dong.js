/*
 * Động tác nhân vật, dùng chung cho Đặt Boom và BitParty. Chỉ là hình: không bao giờ đổi chỗ đứng của người chơi, nên không làm trễ điều khiển.
 *
 * Mỗi khung hình tính một bộ góc C theo ba lớp chồng nhau: đi đứng, rồi tư thế đang giữ (ACT), rồi động tác một lần (ONE), sau đó cho người lướt dần về bộ góc đó nên không bao giờ giật.
 * Thêm động tác: một hàm trong ACT (c, t, g, q) hoặc ONE (c, k chạy từ 0 tới 1, q). t là giây, g là đang chạy bao nhiêu phần (0 đứng, 1 chạy).
 * al ar: tay trái phải, l r: chân. x âm là đưa ra trước, -3 là giơ thẳng lên trời; ao bo là dang tay sang ngang. tx cúi, ty vặn, tz nghiêng, y nhún, sq bóp dẹt (dưới 1) hay kéo dài, hx hy hz đầu.
 */
const S = Math.sin; const C = Math.cos; const PI = Math.PI;
const KEYS = ["alx", "aly", "ao", "arx", "ary", "bo", "lx", "lo", "rx", "ro", "tx", "ty", "tz", "y", "sq", "hx", "hy", "hz"];
const bell = (k) => S(Math.min(1, Math.max(0, k)) * PI);
/** Vung nhanh rồi thu về chậm. at: lúc chạm. */
const snap = (k, at = 0.3) => (k < at ? k / at : Math.max(0, 1 - (k - at) / (1 - at)));
/** Lấy đà: âm lúc đầu, rồi vọt lên 1. */
const wind = (k) => (k < 0.28 ? -S((k / 0.28) * PI) * 0.45 : k < 0.5 ? (k - 0.28) / 0.22 : Math.max(0, 1 - (k - 0.5) / 0.5));
const arms = (c, x, o, y = 0) => { c.alx = c.arx = x; c.ao = c.bo = o; c.aly = -y; c.ary = y; };
const legs = (c, l, r = l, o = 0) => { c.lx = l; c.rx = r; c.lo = c.ro = o; };

const ACT = {
  /* Bị tác động */
  huc(c, t, g) { arms(c, -1.55 + S(t * 40) * 0.05, -0.12); c.tx = 0.42; c.hx = -0.35; c.y = 0.03; if (g < 0.3) legs(c, 0.9, -0.6); },
  vang(c, t) { arms(c, -2.5 + S(t * 22) * 0.35, 0.8 + S(t * 17) * 0.2); legs(c, -1.1 + S(t * 19) * 0.35, -0.7 - S(t * 19) * 0.35, 0.2); c.tx = -0.75; c.tz = S(t * 9) * 0.16; c.hx = 0.35; },
  choang(c, t) { arms(c, -0.35 + S(t * 6) * 0.25, 0.55 + S(t * 5) * 0.15); c.tz = S(t * 6) * 0.2; c.tx = C(t * 6) * 0.12; c.hz = S(t * 6 + 1) * 0.35; c.hx = C(t * 6 + 1) * 0.2; c.sq = 0.95; },
  roi(c, t) { arms(c, -2.8, 0.6 + S(t * 24) * 0.35); legs(c, S(t * 20) * 0.8, -S(t * 20) * 0.8); c.tz = 0.25; c.hx = -0.2; },
  /* Nhảy: p từ 0 lúc bật tới 1 lúc chạm đất */
  nhay(c, t, g, { up = 0.5 }) { const e = bell(up); arms(c, -2.9 + up * 1.3, 0.35 + up * 0.75); legs(c, -0.5 - e * 0.7, 0.35 - e * 0.9, 0.1); c.sq = 1.1 - e * 0.05; c.tx = 0.12; c.hx = -0.15; },
  /* Cầm, vác */
  om(c, t, g) { arms(c, -3.05 + S(t * 26) * 0.05, 0.02); c.tz *= 0.4; c.ty = S(t * 13) * 0.12; c.hy = S(t * 9) * 0.35; c.hx = -0.1; if (g < 0.3) legs(c, Math.max(0, S(t * 16)) * -0.6, Math.max(0, -S(t * 16)) * -0.6); },
  vac(c, t, g) { c.arx = -3.05; c.bo = 0.02; c.alx = -0.5 + c.alx * 0.35; c.ao = 0.75 + S(t * 7) * 0.12; c.tz *= 0.5; c.hx = -0.12; c.sq *= 0.97; },
  bung(c, t, g) { arms(c, -1.42 + S(t * 13) * 0.05 * g, -0.12); c.tx = -0.12; c.ty *= 0.3; },
  den(c, t, g) { c.arx = -1.45; c.bo = -0.35; if (g < 0.4) { c.alx = -2.35; c.ao = -0.05; } c.ty = S(t * 2.4) * 0.22 * (1 - g); c.hy = S(t * 2.4) * 0.4; },
  dep(c, t, g) { c.arx = -2.65 + S(t * 8) * 0.12; c.bo = 0.25; c.hx = -0.1; if (g < 0.3) { c.alx = -1.1; c.ao = 0.15; } },
  bua(c, t, g, { hit = 0 }) { const x = -2.95 + hit * 2; arms(c, x, -0.02 - hit * 0.15); c.tx = -0.12 + hit * 0.5; c.hx = -hit * 0.25; c.sq = 1.04 - hit * 0.12; },
  /* Đánh, làm việc */
  thu(c, t, g) { if (g > 0.4) return; arms(c, -1.35, 0.12); c.alx += S(t * 7) * 0.22; c.arx -= S(t * 7) * 0.22; legs(c, 0.35, -0.35, 0.12); c.y = Math.abs(S(t * 7)) * 0.05; c.tx = 0.08; },
  luot(c, t) { arms(c, 0.95, 0.5 + S(t * 30) * 0.06); c.tx = 0.42; c.hx = -0.35; legs(c, 1, -0.75); c.sq = 0.97; },
  ne(c, t) { arms(c, -2.35, -0.3); c.tx = 0.5; c.hx = 0.1; legs(c, 0.95, -0.75); c.sq = 0.93; },
  che(c, t, g) { arms(c, -2.5 + S(t * 30) * 0.06, -0.42); c.hx = 0.18; c.sq = 0.93; c.tx = 0.06; if (g < 0.3) c.tz = S(t * 26) * 0.03; },
  so(c, t, g) { c.alx = -2.7 + S(t * 15) * 0.35; c.arx = -2.7 - S(t * 15) * 0.35; c.ao = 0.55 + S(t * 19) * 0.2; c.bo = 0.55 - S(t * 19) * 0.2; c.hy = S(t * 8) * 0.35; if (g < 0.3) c.tz = S(t * 28) * 0.04; },
  zombie(c, t, g) { arms(c, -1.5, 0.05); c.alx += S(t * 4) * 0.22; c.arx -= S(t * 4) * 0.22; c.tz = S(t * 4.4) * 0.16; c.tx = 0.12; c.hz = 0.28 + S(t * 3) * 0.12; c.rx *= 0.35; c.y *= 0.6; },
  vo(c) { arms(c, -1.75, 0.25); c.tx = 0.5; c.hx = -0.4; legs(c, 0.9, -0.7); },
  ren(c, t, g) { arms(c, -0.95, 0.05); c.alx += S(t * 5) * 0.12; c.arx -= S(t * 5) * 0.12; c.tx = 0.24; c.hx = -0.3; c.hy = S(t * 3) * 0.55; c.sq = 0.92; c.y *= 0.5; },
  lam(c, t) { const a = S(t * 17); arms(c, -1.4, 0); c.alx += a * 0.5; c.arx -= a * 0.5; c.tx = 0.14; c.ty = a * 0.1; c.hx = 0.12; },
  khuay(c, t) { arms(c, -1.35 + S(t * 9) * 0.22, 0); c.aly = C(t * 9) * 0.45; c.ary = C(t * 9) * 0.45; c.ty = C(t * 9) * 0.14; c.tx = 0.12; c.hz = S(t * 4.5) * 0.12; },
  thai(c, t) { c.alx = -1.15; c.ao = -0.15; c.arx = -1.9 + Math.max(0, S(t * 20)) * 1.05; c.bo = -0.05; c.tx = 0.14; c.hx = 0.15; c.y = Math.abs(S(t * 10)) * 0.02; },
  keo(c, t, g, { lean = 0 }) { const p = S(t * 5) * 0.05; arms(c, -1.3 + lean * 0.35, -0.5 + lean * 0.12); c.tx = -0.3 - lean * 0.42 + p; c.hx = 0.2 + lean * 0.2; legs(c, -0.45 - lean * 0.4, 0.3 + lean * 0.35, 0.12); c.sq = 1 - lean * 0.08; },
  cuoi(c, t, g, { v = 0 }) { const b = Math.abs(S(t * 11)); arms(c, -1.15 + b * 0.14 * v, 0); legs(c, -0.9, -0.9, 0.78); c.y = b * 0.07 * v; c.tx = 0.05 + 0.2 * v; c.hx = -0.15 * v + b * 0.08; c.sq = 1 - b * 0.05 * v; },
  dap(c, t, g) { const a = S(t * 7); c.alx = -0.2; c.arx = -0.2; c.ao = 1.25 + a * 0.4; c.bo = 1.25 - a * 0.4; c.tz = c.tz * 0.5 + a * 0.08; },
  lua(c, t, g) { const a = S(t * 9); c.alx = c.arx = -0.7; c.ao = 1.05 + a * 0.35; c.bo = 1.05 + a * 0.35; c.tx = 0.2; c.hx = -0.2; },
  truot(c, t, g) { if (g < 0.3) return; const a = S(t * 6.5); c.alx = -0.35 - a * 0.7; c.arx = -0.35 + a * 0.7; c.ao = 0.95 + a * 0.3; c.bo = 0.95 - a * 0.3; c.tz = a * 0.17; c.hz = -a * 0.12; },
  vuon(c, t, g) { arms(c, -1.7, 0.1); c.alx += S(t * 14) * 0.2; c.arx -= S(t * 14) * 0.2; c.tx = 0.3; c.hx = -0.3; },
  /* Vui, buồn */
  mung(c, t, g, { kind = 0 }) {
    const h = Math.abs(S(t * 5)); const s = S(t * 10);
    if (kind === 1) { c.arx = -2.9 + h * 0.7; c.bo = 0.15; c.alx = -0.9; c.ao = 0.7; c.y = h * 0.12; c.tz = S(t * 5) * 0.1; legs(c, -0.3 * h, 0.2 * h); } else if (kind === 2) { arms(c, -2.85, 0.35); c.ao += s * 0.35; c.bo -= s * 0.35; c.tz = S(t * 5) * 0.16; c.hz = -S(t * 5) * 0.2; c.y = h * 0.08; legs(c, 0, 0, 0.12); } else { arms(c, -2.75 + s * 0.12, 0.42 + h * 0.2); c.y = 0.05 + h * 0.3; c.sq = 0.94 + h * 0.12; legs(c, -0.7 * h, 0.5 * h, 0.12 * h); c.hx = -0.15; }
  },
  votay(c, t) { const a = Math.abs(S(t * 8)); arms(c, -1.65, -0.42 + a * 0.6); c.y = a * 0.04; c.tz = S(t * 4) * 0.07; c.hz = S(t * 4) * 0.12; },
  buon(c, t) { arms(c, -0.15, 0.02); c.tx = 0.1; c.hx = 0.2; c.hy = S(t * 3) * 0.28; c.sq = 0.94; },
  mua(c, t, g) { const a = S(t * 7.5); c.alx = -1.9 + a * 0.95; c.arx = -1.9 - a * 0.95; c.ao = c.bo = 0.55; c.tz = a * 0.13; c.hz = -a * 0.18; if (g < 0.3) { c.y = Math.abs(a) * 0.07; legs(c, Math.max(0, a) * -0.5, Math.max(0, -a) * -0.5); } },
  ngoi(c, t) { const a = S(t * 6); arms(c, -2.7, 0.4); c.ao += a * 0.25; c.bo -= a * 0.25; legs(c, -1.5 + a * 0.18, -1.5 - a * 0.18, 0.08); c.hz = a * 0.14; },
  /** Đứng hình lúc đèn đỏ: ba kiểu, tuyệt đối không nhúc nhích. */
  yen(c, t, g, { kind = 0 }) { for (const k of KEYS) c[k] = 0; c.sq = 1; if (kind === 1) { arms(c, -2.6, 0.5); legs(c, -0.9, 0.1); c.tz = 0.1; } else if (kind === 2) { arms(c, -0.2, 1.25); legs(c, 0.8, -0.1); c.tx = 0.14; } else { c.alx = -1.5; c.arx = 0.85; c.ao = c.bo = 0.25; legs(c, 0.7, -0.8); c.tx = 0.08; } },
  bong(c, t) { c.alx = S(t * 11) * 0.9 - 1.5; c.arx = -S(t * 11) * 0.9 - 1.5; c.ao = c.bo = 0.5 + S(t * 7) * 0.25; legs(c, S(t * 7) * 0.5, -S(t * 7) * 0.5, 0.1); c.tz = S(t * 2.4) * 0.28; },
};

const ONE = {
  day(c, k) { const v = wind(k); c.alx = c.arx = -1.35 - v * 0.35; c.ao = c.bo = -0.05 + Math.max(0, -v) * 0.6; c.tx = v * 0.42; c.hx = -v * 0.25; },
  da(c, k) { const v = wind(k); c.rx = v < 0 ? -v * 2.4 : -v * 1.75; c.lx = 0.12; c.alx = -v * 1.3; c.arx = v * 1.1; c.ao = c.bo = 0.75; c.tx = -v * 0.32; c.y += Math.max(0, v) * 0.06; },
  nem(c, k) { const v = wind(k); c.arx = v < 0 ? -2.8 + v * 0.9 : -2.8 + v * 2.3; c.bo = 0.2; c.alx = -1.2 + Math.max(0, v) * 1.7; c.ao = 0.35; c.tx = v * 0.38; c.ty = -v * 0.45; },
  nhat(c, k) { const v = bell(k); c.alx += (-0.7 - c.alx) * v; c.arx += (-0.95 - c.arx) * v; c.ao *= 1 - v; c.bo *= 1 - v; c.tx += v * 0.6; c.sq -= v * 0.12; c.hx -= v * 0.2; },
  tha(c, k) { const v = bell(k); arms(c, -2.7 + v * 1.6, 0.2 + v * 0.35); c.tx += v * 0.3; c.y += v * 0.05; },
  bat(c, k) { const v = bell(k); arms(c, -2.6, 0.1 + v * 0.4); c.sq -= v * 0.16; c.hx -= v * 0.2; },
  quat(c, k) { const v = wind(k); c.arx = -2.7 + v * 1.9; c.bo = 0.55 - v * 0.4; c.ty -= v * 0.3; c.tx += v * 0.18; },
  hu(c, k) { const v = snap(k, 0.22); c.alx = c.arx = -2.2; c.ao = c.bo = 0.2 + v * 0.85 + S(k * 50) * 0.12; c.sq += v * 0.13; c.tx += v * 0.22; c.y += v * 0.12; c.hx -= v * 0.15; },
  dau(c, k) { const v = 1 - k; arms(c, -2.35, -0.35); c.hx = 0.3 * v; c.tz += S(k * 40) * 0.12 * v; c.sq -= 0.14 * snap(k, 0.12); },
  chan(c, k) { const v = Math.abs(S(k * PI * 4)); c.rx = -1.25; c.ro = 0.2; c.arx = -0.95; c.alx = -2.2; c.ao = 0.5; c.bo = 0; c.y += v * 0.16; c.tz = 0.14; c.hx = 0.2; },
  reo(c, k, q) { ACT.mung(c, k * 1.6, 0, q); },
  dat(c, k) { const v = bell(k); c.alx = c.arx = -1.1 * v; c.ao = c.bo = 0.1; c.tx += v * 0.5; c.sq -= v * 0.12; c.hx -= v * 0.15; },
  tru(c, k) { const v = bell(k); arms(c, -0.4, 0.5 + v * 0.8); c.tx = -0.3 * v; legs(c, -0.85 * v, -0.55 * v); c.hx = 0.15 * v; },
  dapdat(c, k) { const v = snap(k, 0.25); c.sq -= 0.2 * v; c.ao += 0.6 * v; c.bo += 0.6 * v; legs(c, -0.35 * v, 0.35 * v, 0.18 * v); },
  /* Lúc đứng rảnh */
  vay(c, k) { const v = Math.min(1, bell(k) * 2.5); c.arx += (-2.75 - c.arx) * v; c.bo += (0.35 + S(k * 28) * 0.4 - c.bo) * v; c.hz += 0.14 * v; },
  vuonvai(c, k) { const v = Math.min(1, bell(k) * 1.8); c.alx += (-2.95 - c.alx) * v; c.arx += (-2.95 - c.arx) * v; c.ao = c.bo = 0.1 + v * 0.18; c.sq += 0.07 * v; c.tz += S(k * 7) * 0.12 * v; c.hx -= 0.2 * v; },
  nhun(c, k) { const v = Math.abs(S(k * PI * 3)); c.y += v * 0.1; c.sq += (v - 0.5) * 0.08; c.alx = c.arx = -0.7 - v * 0.4; c.ao = c.bo = 0.25; },
};
const REST = ["vay", "vuonvai", "nhun"];

/** Một cánh tay. Đầu to nhìn từ trên xuống che mất tay, nên tay dài ra khi vung và vai nhấc lên, dạt ra ngoài khi giơ cao: lúc nào cũng thấy tay đang làm gì. */
function arm(a, side, x, y, out) {
  const up = (1 - C(x) * C(out)) / 2; const far = Math.min(1, Math.abs(x) * 0.7 + Math.abs(out) * 0.5); const wide = 1.2 + up * 0.12;
  a.rotation.set(x, y, side * out); a.position.set(side * (0.23 + up * 0.13), 0.55 + up * 0.27, up * 0.05); a.scale.set(wide, 1.2 + far * 0.42, wide);
}

/**
 * Đặt người o vào động tác của khung này.
 * q: { walk, act: tên trong ACT, one: [tên trong ONE, 0..1], up, hit, lean, v, kind, calm: đứng yên không làm trò lúc rảnh }. turn: hướng quay người. v: đang đi bao nhiêu ô mỗi giây.
 */
function move(o, q, dt, T, i, turn, v = 4.5) {
  const m = o.rig = o.rig || { now: null, go: 0, still: 0, turn, spin: 0, c: {} }; const { c } = m; const near = (r) => 1 - Math.exp(-dt * r);
  m.go += ((q.walk ? 1 : 0) - m.go) * near(14); const g = m.go; m.still = q.walk || q.act || q.one ? 0 : m.still + dt;
  if (q.walk) o.walk += dt * Math.min(19, 7 + v * 1.5);
  const s = S(o.walk) * g; const w = Math.abs(C(o.walk)) * g; const b = S(T * 2.6 + i * 1.3) * (1 - g);
  const d = Math.atan2(S(turn - m.turn), C(turn - m.turn)); m.turn = turn; m.spin += ((dt > 0 ? Math.max(-1, Math.min(1, d / dt / 9)) : 0) - m.spin) * near(9);
  // Lớp 1: chạy thì đánh tay hết cỡ, người nhún và nghiêng theo bước; đứng thì thở, ngó quanh.
  c.lx = s * 1.05; c.rx = -s * 1.05; c.lo = c.ro = 0; c.alx = -s * 1.35 - 0.25 * g; c.arx = s * 1.35 - 0.25 * g; c.aly = c.ary = 0; c.ao = c.bo = 0.14 + 0.34 * g + b * 0.07;
  c.tx = 0.08 * g; c.ty = s * 0.17; c.tz = C(o.walk) * 0.07 * g - m.spin * 0.16 * g; c.y = w * 0.1; c.sq = 1 + (w - 0.5 * g) * 0.09 + b * 0.02; c.hx = -0.06 * g + b * 0.03; c.hy = S(T * 0.8 + i * 2.1) * 0.28 * (1 - g) - s * 0.1; c.hz = -c.tz * 0.8;
  // Lớp 2 và 3.
  if (ACT[q.act]) ACT[q.act](c, T + i * 0.37, g, q);
  if (q.one && ONE[q.one[0]]) ONE[q.one[0]](c, q.one[1], q);
  else if (m.still > 2.2 && !q.calm) { const u = (m.still - 2.2 + i * 0.7) % 5.5; if (u < 1.7) ONE[REST[(i + Math.floor((m.still - 2.2 + i * 0.7) / 5.5)) % 3]](c, u / 1.7, q); }
  // Lướt tới bộ góc mới: đòn đánh thì nhanh, còn lại mềm hơn. Lần đầu thì đặt luôn.
  const n = m.now; if (!n) m.now = { ...c }; else { const fast = near(q.one || q.act === "bua" ? 38 : 26); const soft = near(20); for (const k of KEYS) n[k] += (c[k] - n[k]) * (k[0] === "a" || k[0] === "b" || k[0] === "l" || k[0] === "r" ? fast : soft); }
  const p = m.now; const lean = p.tx > 0 ? p.tx * (0.55 + 0.45 * (1 - C(turn)) / 2) : p.tx; // cúi về phía người xem thì cúi ít thôi, kẻo đầu che hết mình
  arm(o.al, -1, p.alx, p.aly, p.ao); arm(o.ar, 1, p.arx, p.ary, p.bo); o.l.rotation.set(p.lx, 0, -p.lo); o.r.rotation.set(p.rx, 0, p.ro);
  o.spin.rotation.set(-0.1 + lean, turn + p.ty, p.tz); o.spin.position.y = p.y; const wide = 1 / Math.sqrt(p.sq); o.spin.scale.set(wide, p.sq, wide);
  o.head.rotation.set(p.hx, p.hy, p.hz);
}

export { ACT, ONE, move };
