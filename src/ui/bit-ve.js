/*
 * Bộ chất liệu của BitParty: gỗ, đá, gạch, lá, vải, tôn… và các nét vẽ mặt đất. Tất cả vẽ bằng code lúc vào trận, không có tệp ảnh.
 * M(loại, màu, lặp ngang, lặp dọc) cho ra chất liệu dùng cho một khối; T(khối, loại, màu, chỗ đặt) là một mảnh có chất liệu.
 * Các hàm vẽ mặt đất dùng thẳng đơn vị của sân: gốc ở giữa sân, một đơn vị bằng bề ngang một người.
 */
import * as THREE from "three";
import { part, tex, toon } from "./boom-hinh.js";

const seeded = (n) => { let a = n >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** Đậm hơn (k âm) hoặc sáng hơn (k dương). */
const tint = (c, k) => { const n = parseInt(c.slice(1), 16); const t = k < 0 ? 0 : 255; const f = Math.abs(k); return `#${[16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - f) + t * f).toString(16).padStart(2, "0")).join("")}`; };
const any = (r, a, b) => a + r() * (b - a);

/** Vệt tròn méo, dùng làm mảng màu loang. */
function blob(x, X, Y, a, b, r, c) { const n = 9; const p = Array.from({ length: n }, (_, i) => { const t = (i / n) * 6.2832; const k = any(r, 0.78, 1.15); return [X + Math.cos(t) * a * k, Y + Math.sin(t) * b * k]; }); x.beginPath(); p.forEach((q, i) => { const m = p[(i + 1) % n]; const e = [(q[0] + m[0]) / 2, (q[1] + m[1]) / 2]; if (!i) { const z = p[n - 1]; x.moveTo((z[0] + q[0]) / 2, (z[1] + q[1]) / 2); } x.quadraticCurveTo(q[0], q[1], e[0], e[1]); }); x.closePath(); x.fillStyle = c; x.fill(); }
const stroke = (x, pts, c, w) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.strokeStyle = c; x.lineWidth = w; x.stroke(); };
const wavy = (x, x0, y0, x1, y1, bend, c, w) => { x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2 + bend, x1, y1); x.strokeStyle = c; x.lineWidth = w; x.stroke(); };
const crack = (x, X, Y, len, r, c, w) => { let a = r() * 6.28; const p = [[X, Y]]; for (let i = 0; i < 4; i++) { a += any(r, -0.8, 0.8); X += Math.cos(a) * len / 4; Y += Math.sin(a) * len / 4; p.push([X, Y]); } stroke(x, p, c, w); };

/* ── Chất liệu cho vật ── x: khung vẽ 256 x 256 */
const S = 256;
const KIND = {
  go(x, c, r) { // gỗ: vân dài, mắt gỗ
    x.fillStyle = c; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 26; i++) { const y = r() * S; wavy(x, 0, y, S, y + any(r, -10, 10), any(r, -9, 9), tint(c, r() < 0.7 ? any(r, -0.3, -0.12) : 0.16), any(r, 2, 6)); }
    for (let i = 0; i < 2; i++) { const X = any(r, 40, 210); const Y = any(r, 40, 210); for (const [k, q] of [[17, -0.18], [11, -0.4], [5, -0.55]]) { x.beginPath(); x.ellipse(X, Y, k * 1.7, k, 0, 0, 7); x.fillStyle = tint(c, q); x.fill(); } }
  },
  tre(x, c, r) { x.fillStyle = c; x.fillRect(0, 0, S, S); for (let i = 0; i < 40; i++) { const X = r() * S; stroke(x, [[X, 0], [X + any(r, -4, 4), S]], tint(c, r() < 0.5 ? any(r, -0.3, -0.1) : any(r, 0.1, 0.35)), any(r, 2, 7)); } },
  van(x, c, r) { // ván ghép
    for (let i = 0; i < 4; i++) { const q = tint(c, [-0.06, 0.1, -0.14, 0.03][i]); x.save(); x.translate(0, i * 64); x.beginPath(); x.rect(0, 0, S, 64); x.clip(); x.fillStyle = q; x.fillRect(0, 0, S, 64); for (let k = 0; k < 7; k++) { const y = r() * 64; wavy(x, 0, y, S, y, any(r, -6, 6), tint(q, any(r, -0.28, -0.1)), any(r, 2, 4)); } x.fillStyle = tint(c, -0.62); x.fillRect(0, 59, S, 5); x.fillStyle = tint(q, 0.28); x.fillRect(0, 0, S, 4); for (const X of [16, S - 16]) { x.beginPath(); x.arc(X, 32, 5, 0, 7); x.fillStyle = tint(c, -0.55); x.fill(); } x.restore(); }
  },
  vo(x, c, r) { x.fillStyle = c; x.fillRect(0, 0, S, S); for (let i = 0; i < 30; i++) { const X = r() * S; const y = r() * S; wavy(x, X, y, X + any(r, -8, 8), y + any(r, 40, 110), any(r, -7, 7), tint(c, r() < 0.65 ? -0.36 : 0.18), any(r, 3, 8)); } },
  da(x, c, r) { // đá xếp
    x.fillStyle = tint(c, -0.42); x.fillRect(0, 0, S, S);
    for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) { const X = i * 70 + (j % 2) * 35 + 33; const Y = j * 64 + 32; const q = tint(c, any(r, -0.13, 0.14)); x.save(); blob(x, X, Y, 35, 31, r, q); x.globalAlpha = 0.5; blob(x, X - 6, Y - 10, 20, 9, r, tint(q, 0.28)); x.globalAlpha = 1; x.restore(); if (r() < 0.35) crack(x, X, Y, 30, r, tint(c, -0.4), 3); }
  },
  tang(x, c, r) { x.fillStyle = c; x.fillRect(0, 0, S, S); for (let i = 0; i < 15; i++) blob(x, r() * S, r() * S, any(r, 14, 46), any(r, 9, 26), r, tint(c, i % 2 ? any(r, 0.06, 0.2) : any(r, -0.22, -0.08))); for (let i = 0; i < 5; i++) crack(x, r() * S, r() * S, any(r, 40, 90), r, tint(c, -0.45), 4); }, // tảng đá
  gach(x, c, r) { x.fillStyle = tint(c, 0.5); x.fillRect(0, 0, S, S); for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { const X = i * 64 + (j % 2) * 32; const q = tint(c, any(r, -0.2, 0.12)); x.fillStyle = q; x.fillRect(X + 3, j * 32 + 3, 58, 26); x.fillStyle = tint(q, 0.2); x.fillRect(X + 3, j * 32 + 3, 58, 5); } },
  la(x, c, r) { // tán lá: lá xếp lớp, đầu lá sáng
    x.fillStyle = tint(c, -0.34); x.fillRect(0, 0, S, S);
    for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const X = i * 30 + (j % 2) * 15 + any(r, -5, 5); const Y = j * 30 + any(r, -4, 4); const q = tint(c, any(r, -0.18, 0.2)); x.save(); x.translate(X, Y); x.rotate(any(r, -0.7, 0.7)); x.beginPath(); x.moveTo(0, -17); x.quadraticCurveTo(17, 0, 0, 20); x.quadraticCurveTo(-17, 0, 0, -17); x.fillStyle = q; x.fill(); stroke(x, [[0, -12], [0, 13]], tint(q, 0.3), 2.5); x.restore(); }
  },
  hoa(x, c, r) { KIND.la(x, tint(c, -0.1), r); for (let i = 0; i < 22; i++) { const X = r() * S; const Y = r() * S; const q = tint(c, any(r, 0.15, 0.55)); for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(X + Math.cos(k * 1.257) * 10, Y + Math.sin(k * 1.257) * 10, 8.5, 0, 7); x.fillStyle = q; x.fill(); } x.beginPath(); x.arc(X, Y, 5.5, 0, 7); x.fillStyle = "#fff0a0"; x.fill(); } },
  rom(x, c, r) { x.fillStyle = c; x.fillRect(0, 0, S, S); for (let i = 0; i < 130; i++) { const X = r() * S; const Y = r() * S; const a = any(r, -0.45, 0.45); const l = any(r, 18, 50); stroke(x, [[X, Y], [X + Math.cos(a) * l, Y + Math.sin(a) * l]], tint(c, r() < 0.5 ? any(r, -0.4, -0.15) : any(r, 0.15, 0.45)), any(r, 2, 5)); } },
  ngoi(x, c, r) { x.fillStyle = tint(c, -0.5); x.fillRect(0, 0, S, S); for (let j = 0; j < 7; j++) for (let i = -1; i < 7; i++) { const X = i * 42.67 + (j % 2) * 21; const Y = j * 38; const q = tint(c, any(r, -0.2, 0.16)); x.beginPath(); x.moveTo(X + 2, Y); x.lineTo(X + 2, Y + 24); x.quadraticCurveTo(X + 21, Y + 50, X + 41, Y + 24); x.lineTo(X + 41, Y); x.fillStyle = q; x.fill(); x.strokeStyle = tint(q, 0.28); x.lineWidth = 3; x.beginPath(); x.moveTo(X + 7, Y + 23); x.quadraticCurveTo(X + 21, Y + 40, X + 36, Y + 23); x.stroke(); } },
  dan(x, c, r) { for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const h = (i + j) % 2; const q = tint(c, any(r, -0.1, 0.1) + (h ? 0.08 : -0.12)); x.fillStyle = q; x.fillRect(i * 32, j * 32, 32, 32); for (let k = 0; k < 3; k++) { x.fillStyle = tint(q, -0.25); if (h) x.fillRect(i * 32, j * 32 + 8 + k * 9, 32, 2.5); else x.fillRect(i * 32 + 8 + k * 9, j * 32, 2.5, 32); } } }, // mây tre đan
  ton(x, c, r) { for (let i = 0; i < 16; i++) { x.fillStyle = tint(c, i % 2 ? -0.2 : 0.14); x.fillRect(i * 16, 0, 16, S); } for (let i = 0; i < 7; i++) { x.globalAlpha = 0.55; blob(x, r() * S, r() * S, any(r, 8, 28), any(r, 10, 40), r, "#b5642c"); } x.globalAlpha = 1; }, // tôn lượn sóng rỉ sét
  thep(x, c, r) { x.fillStyle = c; x.fillRect(0, 0, S, S); for (let i = 0; i < 24; i++) { const y = r() * S; stroke(x, [[r() * 100, y], [156 + r() * 100, y]], tint(c, r() < 0.5 ? -0.13 : 0.18), any(r, 1.5, 4)); } x.strokeStyle = tint(c, -0.42); x.lineWidth = 7; x.strokeRect(4, 4, S - 8, S - 8); for (const X of [24, S - 24]) for (const Y of [24, S - 24]) { x.beginPath(); x.arc(X, Y, 8, 0, 7); x.fillStyle = tint(c, 0.4); x.fill(); x.lineWidth = 3; x.stroke(); } },
  voi(x, c, r) { x.fillStyle = c; x.fillRect(0, 0, S, S); for (let i = 0; i < 16; i++) { x.globalAlpha = 0.5; blob(x, r() * S, r() * S, any(r, 14, 50), any(r, 10, 34), r, tint(c, i % 2 ? 0.2 : -0.14)); } x.globalAlpha = 0.6; for (let i = 0; i < 9; i++) blob(x, i * 32, S - 4, 26, any(r, 14, 40), r, tint(c, -0.34)); x.globalAlpha = 1; for (let i = 0; i < 2; i++) crack(x, r() * S, r() * S, 80, r, tint(c, -0.4), 3); const X = any(r, 50, 180); const Y = any(r, 40, 130); x.fillStyle = "#c9704a"; for (let j = 0; j < 3; j++) x.fillRect(X + (j % 2) * 9, Y + j * 14, 32, 11); }, // tường vôi loang, lộ gạch
  soc(x, c, r, d) { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? d || "#ffffff" : c; x.fillRect(i * 32, 0, 32, S); x.fillStyle = "rgba(0,0,0,.13)"; x.fillRect(i * 32, 0, 5, S); } for (let i = 0; i < 40; i++) { x.fillStyle = "rgba(255,255,255,.14)"; x.fillRect(0, i * 6.4, S, 1.6); } },
  tho(x, c, r) { // thổ cẩm
    x.fillStyle = c; x.fillRect(0, 0, S, S); const q = ["#ffd23f", "#ffffff", "#1fa39a", "#ff7a3a"];
    for (let j = 0; j < 4; j++) { const Y = j * 64; x.fillStyle = q[(j + 1) % 4]; x.fillRect(0, Y, S, 6); x.fillRect(0, Y + 56, S, 4); for (let i = 0; i < 8; i++) { const X = i * 32 + 16; x.beginPath(); x.moveTo(X, Y + 11); x.lineTo(X + 14, Y + 31); x.lineTo(X, Y + 51); x.lineTo(X - 14, Y + 31); x.closePath(); x.fillStyle = q[(i + j) % 4]; x.fill(); x.beginPath(); x.moveTo(X, Y + 21); x.lineTo(X + 7, Y + 31); x.lineTo(X, Y + 41); x.lineTo(X - 7, Y + 31); x.closePath(); x.fillStyle = tint(c, -0.35); x.fill(); } } },
  su(x, c, r) { x.fillStyle = "#f3f7ff"; x.fillRect(0, 0, S, S); x.fillStyle = c; x.fillRect(0, 14, S, 9); x.fillRect(0, S - 30, S, 12); for (let i = 0; i < 4; i++) { const X = i * 64 + 32; for (let k = 0; k < 6; k++) { x.beginPath(); x.ellipse(X + Math.cos(k * 1.047) * 17, 118 + Math.sin(k * 1.047) * 17, 13, 7, k * 1.047, 0, 7); x.fill(); } wavy(x, X - 32, 185, X + 32, 185, i % 2 ? 26 : -26, c, 6); wavy(x, X - 32, 52, X + 32, 52, 14, c, 5); } }, // gốm hoa lam
  nhua(x, c, r) { x.fillStyle = c; x.fillRect(0, 0, S, S); x.fillStyle = tint(c, 0.25); x.fillRect(0, 0, S, 22); x.fillStyle = tint(c, -0.2); x.fillRect(0, S - 34, S, 34); for (let i = 0; i < 6; i++) { x.fillStyle = tint(c, -0.12); x.fillRect(i * 43 + 14, 44, 13, 150); } },
  dat(x, c, r) { x.fillStyle = c; x.fillRect(0, 0, S, S); for (let i = 0; i < 22; i++) blob(x, r() * S, r() * S, any(r, 8, 30), any(r, 6, 20), r, tint(c, any(r, -0.25, 0.17))); for (let i = 0; i < 14; i++) blob(x, r() * S, r() * S, 6, 5, r, tint(c, 0.42)); },
  long(x, c, r) { x.fillStyle = c; x.fillRect(0, 0, S, S); for (let i = 0; i < 90; i++) { const X = r() * S; const Y = r() * S; stroke(x, [[X, Y], [X + any(r, -4, 4), Y + any(r, 9, 20)]], tint(c, r() < 0.5 ? -0.2 : 0.2), 3); } },
};
/** Lớp vân mịn ở bit-sang.js, gắn vào lúc nạp để hai tệp không gọi vòng nhau. */
let finish; const setFinish = (f) => { finish = f; };
const mats = new Map();
function M(kind, c = "#ffffff", u = 1, v = 1, d) {
  const k = [kind, c, u, v, d].join();
  if (!mats.has(k)) { const r = seeded([...(kind + c)].reduce((n, q) => (n * 31 + q.charCodeAt(0)) | 0, 7)); const t = tex(S, S, (x) => { KIND[kind](x, c, r, d); finish?.(x, S, S, 0.34, [1]); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(u, v); mats.set(k, toon({ map: t })); }
  return mats.get(k);
}
/** Một mảnh có chất liệu. u, v: lặp mấy lần theo hai chiều. */
const T = (g, kind, c, at, u, v, o = {}) => part(g, "#ffffff", at, { ...o, map: M(kind, c, u, v, o.d) });

/* ── Mặt đất ── */
/** Khung vẽ mặt đất rộng W x H đơn vị, gốc ở giữa. */
const land = (W, H, px, draw, seed = 5) => tex(W * px, H * px, (x) => { x.translate((W * px) / 2, (H * px) / 2); x.scale(px, px); draw(x, seeded(seed), W / 2, H / 2); finish?.(x, W * px, H * px, 0.36); });
const D = {
  fill(x, w, h, c) { x.fillStyle = c; x.fillRect(-w, -h, w * 2, h * 2); },
  /** Mảng loang nhiều sắc độ. */
  mottle(x, r, w, h, c, n = 90, a = 0.55, k = 0.1, big = 1.6) { x.globalAlpha = a; for (let i = 0; i < n; i++) { const s = any(r, 0.3, big); blob(x, any(r, -w, w), any(r, -h, h), s * 1.4, s * 0.8, r, tint(c, i % 2 ? k : -k)); } x.globalAlpha = 1; },
  grass(x, r, w, h, c, n = 700) {
    D.fill(x, w, h, c); D.mottle(x, r, w, h, c, 110, 0.55, 0.09, 1.7);
    for (let i = 0; i < n; i++) { const X = any(r, -w, w); const Y = any(r, -h, h); const q = tint(c, r() < 0.6 ? any(r, -0.34, -0.16) : any(r, 0.18, 0.36)); for (const k of [-0.07, 0, 0.07]) wavy(x, X + k * 0.4, Y, X + k, Y - any(r, 0.12, 0.22), k * 0.3, q, 0.035); }
  },
  flowers(x, r, w, h, n, cs) { for (let i = 0; i < n; i++) { const X = any(r, -w, w); const Y = any(r, -h, h); const c = cs[i % cs.length]; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(X + Math.cos(k * 1.257) * 0.07, Y + Math.sin(k * 1.257) * 0.07, 0.055, 0, 7); x.fillStyle = c; x.fill(); } x.beginPath(); x.arc(X, Y, 0.04, 0, 7); x.fillStyle = "#ffd23f"; x.fill(); } },
  soil(x, r, w, h, c, n = 130) { D.fill(x, w, h, c); D.mottle(x, r, w, h, c, 130, 0.5, 0.11, 1.5); D.stones(x, r, w, h, n, tint(c, 0.32)); for (let i = 0; i < 16; i++) crack(x, any(r, -w, w), any(r, -h, h), any(r, 0.6, 1.5), r, tint(c, -0.28), 0.04); },
  stones(x, r, w, h, n, c) { for (let i = 0; i < n; i++) { const X = any(r, -w, w); const Y = any(r, -h, h); const s = any(r, 0.04, 0.13); blob(x, X + 0.02, Y + 0.04, s * 1.25, s, r, "rgba(40,20,10,.3)"); blob(x, X, Y, s * 1.2, s * 0.85, r, tint(c, any(r, -0.15, 0.25))); } },
  /** Lát gạch: từng viên một sắc độ, viền sáng trên, viền tối dưới, thỉnh thoảng nứt hoặc bám rêu. */
  tiles(x, r, w, h, s, cs, { gap = 0.05, joint, off = 0, cracks = 0.08, moss = 0, long = 1, round = 0.06 } = {}) {
    D.fill(x, w, h, joint || tint(cs[0], -0.42)); const L = s * long;
    for (let j = 0, Y = -h; Y < h; j++, Y += s) for (let i = 0, X = -w - (j % 2) * L * off; X < w; i++, X += L) {
      const c = tint(cs[(i + j) % cs.length], any(r, -0.09, 0.09)); x.fillStyle = c; x.beginPath(); x.roundRect(X + gap / 2, Y + gap / 2, L - gap, s - gap, round); x.fill();
      x.save(); x.clip(); x.globalAlpha = 0.45; blob(x, X + any(r, 0, L), Y + any(r, 0, s), L * 0.35, s * 0.22, r, tint(c, r() < 0.5 ? 0.12 : -0.12)); x.globalAlpha = 0.6; x.fillStyle = tint(c, 0.3); x.fillRect(X, Y + gap / 2, L, s * 0.07); x.fillStyle = tint(c, -0.28); x.fillRect(X, Y + s - gap / 2 - s * 0.07, L, s * 0.07); x.globalAlpha = 1; if (r() < cracks) crack(x, X + L / 2, Y + s / 2, s * 0.9, r, tint(c, -0.45), 0.035); x.restore();
      if (r() < moss) blob(x, X, Y, any(r, 0.1, 0.32), any(r, 0.06, 0.16), r, "#7d9a4e");
    }
  },
  /** Sàn ván gỗ. */
  boards(x, r, w, h, s, c) { for (let j = 0, Y = -h; Y < h; j++, Y += s) for (let X = -w - any(r, 0, 3); X < w;) { const L = any(r, 2.6, 4.6); const q = tint(c, any(r, -0.13, 0.13)); x.save(); x.beginPath(); x.rect(X, Y, L, s); x.clip(); x.fillStyle = q; x.fillRect(X, Y, L, s); for (let k = 0; k < 4; k++) { const y = Y + r() * s; wavy(x, X, y, X + L, y + any(r, -0.05, 0.05), any(r, -0.08, 0.08), tint(q, any(r, -0.24, -0.08)), any(r, 0.02, 0.05)); } if (r() < 0.3) { const kx = X + any(r, 0.4, L - 0.4); x.beginPath(); x.ellipse(kx, Y + s / 2, 0.15, 0.08, 0, 0, 7); x.fillStyle = tint(q, -0.4); x.fill(); } x.fillStyle = tint(q, 0.2); x.fillRect(X, Y, L, 0.045); x.fillStyle = tint(c, -0.55); x.fillRect(X, Y + s - 0.05, L, 0.05); x.fillRect(X + L - 0.045, Y, 0.045, s); for (const nx of [X + 0.14, X + L - 0.2]) { x.beginPath(); x.arc(nx, Y + s / 2, 0.035, 0, 7); x.fill(); } x.restore(); X += L; } },
  water(x, r, w, h, c, n = 90) { D.fill(x, w, h, c); D.mottle(x, r, w, h, c, 90, 0.5, 0.09, 2.2); for (let i = 0; i < n; i++) { const X = any(r, -w, w); const Y = any(r, -h, h); const l = any(r, 0.5, 1.5); x.globalAlpha = any(r, 0.45, 0.9); wavy(x, X, Y, X + l / 2, Y, -0.1, tint(c, 0.45), 0.06); wavy(x, X + l / 2, Y, X + l, Y, 0.1, tint(c, 0.45), 0.06); } x.globalAlpha = 1; },
  sand(x, r, w, h, c) { D.fill(x, w, h, c); D.mottle(x, r, w, h, c, 90, 0.55, 0.08, 1.8); for (let i = 0; i < 150; i++) { const X = any(r, -w, w); const Y = any(r, -h, h); const l = any(r, 0.5, 1.4); wavy(x, X, Y, X + l, Y, any(r, 0.05, 0.14), tint(c, -0.15), 0.045); } for (let i = 0; i < 260; i++) { x.fillStyle = tint(c, r() < 0.5 ? -0.3 : 0.5); x.fillRect(any(r, -w, w), any(r, -h, h), 0.045, 0.045); } },
  /** Lối đi hoặc vũng theo một đường, có viền tối. */
  trail(x, r, pts, wide, c, edge) { const go = (k, q) => { x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(...pts[0]); for (let i = 1; i < pts.length - 1; i++) x.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); x.lineTo(...pts.at(-1)); x.strokeStyle = q; x.lineWidth = k; x.stroke(); }; go(wide + 0.3, edge || tint(c, -0.3)); go(wide, c); go(wide * 0.6, tint(c, 0.07)); },
  patch(x, r, X, Y, a, b, c, edge) { blob(x, X, Y, a + 0.14, b + 0.12, seeded(X * 91 + Y * 17 + 999), edge || tint(c, -0.3)); blob(x, X, Y, a, b, seeded(X * 91 + Y * 17 + 999), c); },
  /** Hoa văn tròn kiểu gạch bông. */
  rosette(x, X, Y, R, cs) { [[1, cs[0]], [0.93, cs[1]], [0.72, cs[2]]].forEach(([k, c]) => { x.beginPath(); x.arc(X, Y, R * k, 0, 7); x.fillStyle = c; x.fill(); }); for (let i = 0; i < 16; i++) { const a = i * 0.3927; x.save(); x.translate(X + Math.cos(a) * R * 0.825, Y + Math.sin(a) * R * 0.825); x.rotate(a); x.beginPath(); x.ellipse(0, 0, R * 0.075, R * 0.045, 0, 0, 7); x.fillStyle = cs[0]; x.fill(); x.restore(); } for (let i = 0; i < 8; i++) { const a = i * 0.7854; x.save(); x.translate(X, Y); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(R * 0.2, R * 0.34, 0, R * 0.64); x.quadraticCurveTo(-R * 0.2, R * 0.34, 0, 0); x.fillStyle = i % 2 ? cs[1] : cs[3] || cs[0]; x.fill(); x.restore(); } x.beginPath(); x.arc(X, Y, R * 0.13, 0, 7); x.fillStyle = cs[0]; x.fill(); },
  /** Thảm chữ nhật có viền hoa văn. */
  rug(x, X, Y, w, h, c, d, e) { x.fillStyle = tint(c, -0.4); x.fillRect(X - w / 2 - 0.05, Y - h / 2 - 0.05, w + 0.1, h + 0.14); x.fillStyle = c; x.fillRect(X - w / 2, Y - h / 2, w, h); x.strokeStyle = d; x.lineWidth = 0.09; x.strokeRect(X - w / 2 + 0.17, Y - h / 2 + 0.17, w - 0.34, h - 0.34); x.strokeRect(X - w / 2 + 0.6, Y - h / 2 + 0.6, w - 1.2, h - 1.2); const dia = (a, b, s, q) => { x.beginPath(); x.moveTo(a, b - s); x.lineTo(a + s, b); x.lineTo(a, b + s); x.lineTo(a - s, b); x.fillStyle = q; x.fill(); }; const nx = Math.max(2, Math.round((w - 0.8) / 0.5)); const ny = Math.max(2, Math.round((h - 0.8) / 0.5)); for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) dia(X - (w - 0.8) / 2 + ((w - 0.8) * i) / nx, Y + s * (h / 2 - 0.39), 0.13, i % 2 ? e : d); for (let i = 1; i < ny; i++) for (const s of [-1, 1]) dia(X + s * (w / 2 - 0.39), Y - (h - 0.8) / 2 + ((h - 0.8) * i) / ny, 0.13, i % 2 ? e : d); const k = Math.min(w, h) * 0.24; if (k > 0.4) { dia(X, Y, k, d); dia(X, Y, k * 0.75, tint(c, -0.2)); dia(X, Y, k * 0.42, e); } },
  leaves(x, r, w, h, n, cs) { for (let i = 0; i < n; i++) { x.save(); x.translate(any(r, -w, w), any(r, -h, h)); x.rotate(r() * 6.3); x.beginPath(); x.moveTo(-0.13, 0); x.quadraticCurveTo(0, -0.1, 0.13, 0); x.quadraticCurveTo(0, 0.1, -0.13, 0); x.fillStyle = cs[i % cs.length]; x.fill(); x.restore(); } },
  glow(x, X, Y, R, c, a = 0.6) { const g = x.createRadialGradient(X, Y, 0, X, Y, R); const n = parseInt(c.slice(1), 16); const q = (k) => `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${k})`; g.addColorStop(0, q(a)); g.addColorStop(1, q(0)); x.fillStyle = g; x.fillRect(X - R, Y - R, R * 2, R * 2); },
  /** Tối dần ra bốn mép, cho mắt nhìn vào giữa sân. */
  edge(x, w, h, c = "#000000", a = 0.3) { const n = parseInt(c.slice(1), 16); const g = x.createRadialGradient(0, 0, h * 0.75, 0, 0, w * 1.05); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`); x.fillStyle = g; x.fillRect(-w, -h, w * 2, h * 2); },
  line: stroke, blob, crack,
};
export { setFinish, D, KIND, M, T, any, land, seeded, tint, wavy };
