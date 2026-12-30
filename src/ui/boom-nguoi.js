/*
 * Người chơi của Đặt Boom: mười hai gương mặt quen thuộc, các nhân vật và áo mua bằng xu. Tên và giá ở DECOR trong ../game/trang-tri.js, cùng khóa.
 *
 * Mọi nhân vật dùng chung một bộ xương (thân, hai tay, hai chân) nên chạy, nhảy, bị nhốt đều như nhau và to bằng nhau: chỉ khác vẻ ngoài.
 * Màu đội hoặc màu riêng của người chơi luôn nằm ở khăn quàng và vòng tròn dưới chân, dù mặc áo nào.
 *
 * Gốc của đầu ở giữa mặt, bán kính 0.38, mặt nhìn về trục z dương. Gốc của thân ở dưới chân, thân nằm giữa 0.15 và 0.69.
 */
import * as THREE from "three";
import { G, INK, bolt, box, cap, compile, cone, cyl, disc, dome, ext, flame, geo, jointed, line, part, patch, poly, solid, sph, star, tex, toon, tor } from "./boom-hinh.js";

const SKIN = { a: "#fdc79b", b: "#b9713f", c: "#e0a06c", d: "#7c4a2d" };
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const both = (f) => [-1, 1].map(f);
const flat = { bare: true };
const glow = { basic: true, bare: true };
const heart = () => { const h = new THREE.Shape(); h.moveTo(0, -0.17); h.bezierCurveTo(-0.3, 0.05, -0.15, 0.25, 0, 0.1); h.bezierCurveTo(0.15, 0.25, 0.3, 0.05, 0, -0.17); return h; };

/* ── Mặt người ── */
const face = (beard, glasses, brow) => tex(256, 256, (x) => {
  if (beard) { x.beginPath(); x.moveTo(40, 150); x.quadraticCurveTo(60, 256, 128, 256); x.quadraticCurveTo(196, 256, 216, 150); x.quadraticCurveTo(170, 168, 128, 162); x.quadraticCurveTo(86, 168, 40, 150); x.fillStyle = brow; x.fill(); }
  for (const s of [-1, 1]) {
    const X = 128 + s * 45; const Y = 108;
    disc(x, X, Y, 35, "#fff", INK, 9); disc(x, X + 4, Y + 4, 15, INK); disc(x, X, Y - 2, 5, "#fff");
    line(x, [[X - s * 24, Y - 50], [X + s * 28, Y - 54]], brow, 13);
    if (glasses) { disc(x, X, Y, 44, null, INK, 9); line(x, [[X + s * 44, Y], [X + s * 72, Y - 10]], INK, 9); }
  }
  line(x, [[128, 124], [120, 152], [132, 154]], INK, 6);
  const mouth = () => { x.beginPath(); x.moveTo(88, 172); x.quadraticCurveTo(130, 186, 172, 166); x.quadraticCurveTo(160, 226, 124, 220); x.quadraticCurveTo(96, 212, 88, 172); };
  mouth(); x.fillStyle = "#a3182a"; x.fill(); x.save(); x.clip(); disc(x, 134, 226, 24, "#ff7c8d"); x.restore(); mouth(); x.lineWidth = 8; x.strokeStyle = INK; x.stroke();
});
const jacket = () => tex(128, 128, (x) => { x.beginPath(); x.moveTo(42, 0); x.lineTo(64, 48); x.lineTo(86, 0); x.fillStyle = "#fff"; x.fill(); line(x, [[42, 0], [64, 48], [86, 0]], INK, 4); line(x, [[64, 48], [64, 128]], INK, 4); });


/* ── Tóc ── */
const hairs = {
  quiff: (c) => [part(dome(0.42), c, [0, 0.035, -0.045, -0.42]), [[-0.27, 0.27, 0.24, 0.9, -0.25, 0.62], [-0.1, 0.33, 0.3, 1.05, 0, 0.5], [0.09, 0.34, 0.29, 1.05, 0.1, 0.38], [0.26, 0.27, 0.22, 0.9, 0.3, 0.1]].map(([x, y, z, a, b, r]) => part(cone(0.13, 0.34), c, [x, y, z, a + 0.9, b, r])), [[0, 0.47, -0.04, -0.3, 0, -0.3], [0.16, 0.43, -0.12, -0.6, 0, -0.6], [-0.15, 0.44, -0.12, -0.6, 0, 0.3]].map((a) => part(cone(0.13, 0.3), c, a))],
  spike: (c) => [part(dome(0.42), c, [0, 0.035, -0.045, -0.42]), [[0, 0.5, 0.02, 0.1, 0], [-0.22, 0.43, 0.02, 0.1, 0.5], [0.22, 0.43, 0.02, 0.1, -0.5], [-0.37, 0.25, -0.02, 0, 1], [0.37, 0.25, -0.02, 0, -1], [0, 0.42, -0.25, -0.7, 0], [-0.22, 0.32, -0.27, -0.8, 0.5], [0.22, 0.32, -0.27, -0.8, -0.5], [-0.12, 0.36, 0.26, 1, 0.3], [0.12, 0.36, 0.26, 1, -0.3]].map(([x, y, z, a, r]) => part(cone(0.13, 0.34), c, [x, y, z, a, 0, r]))],
  long: (c) => [part(dome(0.42), c, [0, 0.03, -0.04, -0.36]), part(cap(0.21, 0.32), c, [0, -0.16, -0.24, 0.15, 0, 0, [1.55, 1, 0.8]]), [-1, 1].map((s) => part(cap(0.09, 0.3), c, [s * 0.36, -0.12, -0.02, 0, 0, s * 0.06]))],
  bob: (c) => [part(dome(0.43, 1.5), c, [0, 0.03, -0.04, -0.34]), part(cap(0.22, 0.1), c, [0, -0.06, -0.24, 0, 0, 0, [1.6, 1, 0.8]]), [-1, 1].map((s) => part(cap(0.12, 0.12), c, [s * 0.36, -0.04, 0.02]))],
  bun: (c) => [part(dome(0.42), c, [0, 0.03, -0.04, -0.36]), part(sph(0.17), c, [0, 0.5, -0.16])],
  curly: (c) => [[0, 0.4, 0.05, 0.2], [-0.22, 0.34, 0.14, 0.17], [0.22, 0.34, 0.14, 0.17], [-0.36, 0.17, 0, 0.16], [0.36, 0.17, 0, 0.16], [0, 0.32, 0.26, 0.14], [-0.2, 0.36, -0.16, 0.2], [0.2, 0.36, -0.16, 0.2], [0, 0.2, -0.3, 0.22], [-0.28, 0.08, -0.22, 0.18], [0.28, 0.08, -0.22, 0.18]].map(([x, y, z, r]) => part(sph(1, 12), c, [x, y, z, 0, 0, 0, r])),
  buzz: (c) => part(dome(0.4, 1.3), c, [0, 0.02, -0.03, -0.32]),
  cap: (c, k) => [part(dome(0.4), c, [0, -0.02, -0.06, -0.5]), part(dome(0.44, 1.4), k, [0, 0.06, -0.02, -0.16]), part(cyl(0.3, 0.3, 0.05), k, [0, 0.17, 0.34, 0.12, 0, 0, [1, 1, 0.8]]), part(sph(0.05, 8), k, [0, 0.5, -0.08])],
  hood: (c) => [part(geo("hood", () => new THREE.SphereGeometry(0.47, 20, 14, 0, Math.PI * 2, 0, 1.75)), c, [0, 0, -0.07, -0.95]), part(tor(0.4, 0.06), c, [0, 0.03, 0.1, -0.2])],
};

/* ── Vẽ mặt ── */
const oval = (x, X, Y, a, b, f, s, w, r = 0) => { x.beginPath(); x.ellipse(X, Y, a, b, r, 0, 7); if (f) { x.fillStyle = f; x.fill(); } if (s) { x.strokeStyle = s; x.lineWidth = w; x.stroke(); } };
const curve = (x, a, c, b, s, w) => { x.beginPath(); x.moveTo(...a); x.quadraticCurveTo(...c, ...b); x.strokeStyle = s; x.lineWidth = w; x.stroke(); };
const EYES = {
  tron: (x, X, Y) => { oval(x, X, Y, 25, 32, INK); disc(x, X - 8, Y - 12, 10, "#fff"); disc(x, X + 9, Y + 11, 5, "#fff"); },
  to: (x, X, Y) => { disc(x, X, Y, 35, "#fff", INK, 9); disc(x, X + 3, Y + 3, 17, INK); disc(x, X - 3, Y - 4, 6, "#fff"); },
  vui: (x, X, Y) => { curve(x, [X - 28, Y + 12], [X, Y - 34], [X + 28, Y + 12], INK, 13); },
  meo: (x, X, Y) => { oval(x, X, Y, 30, 33, "#c8f36a", INK, 8); oval(x, X, Y, 10, 26, INK); disc(x, X - 8, Y - 12, 7, "#fff"); },
  ngau: (x, X, Y, s) => { disc(x, X, Y, 33, "#fff", INK, 9); disc(x, X, Y + 5, 15, INK); disc(x, X - 5, Y, 5, "#fff"); line(x, [[X - s * 34, Y - 18], [X + s * 36, Y - 42]], INK, 15); },
  sang: (x, X, Y) => { oval(x, X, Y, 26, 30, "#7df9ff"); oval(x, X, Y, 13, 17, "#ffffff"); },
};
const MOUTHS = {
  meo: (x, y) => { curve(x, [128, y], [122, y + 24], [98, y + 14], INK, 7); curve(x, [128, y], [134, y + 24], [158, y + 14], INK, 7); },
  cuoi: (x, y) => { x.beginPath(); x.moveTo(96, y); x.quadraticCurveTo(128, y + 10, 160, y); x.quadraticCurveTo(154, y + 46, 128, y + 46); x.quadraticCurveTo(102, y + 46, 96, y); x.fillStyle = "#a3182a"; x.fill(); x.save(); x.clip(); disc(x, 128, y + 48, 22, "#ff7c8d"); x.restore(); x.strokeStyle = INK; x.lineWidth = 7; x.stroke(); },
  mim: (x, y) => curve(x, [106, y + 4], [128, y + 22], [150, y + 4], INK, 8),
  nanh: (x, y) => { MOUTHS.cuoi(x, y); for (const s of [-1, 1]) { x.beginPath(); x.moveTo(128 + s * 26, y + 3); x.lineTo(128 + s * 18, y + 20); x.lineTo(128 + s * 10, y + 6); x.fillStyle = "#fff"; x.fill(); x.lineWidth = 3; x.stroke(); } },
};
const blush = (x, c = "#ff8fa0", y = 152) => both((s) => { x.globalAlpha = 0.65; oval(x, 128 + s * 80, y, 20, 12, c); x.globalAlpha = 1; });
const nose = (x, c = INK, y = 146) => { oval(x, 128, y, 15, 10, c); disc(x, 123, y - 4, 3, "#ffffff"); };
const whiskers = (x, c = INK) => both((s) => [[-8, -10], [6, 4]].forEach(([a, b]) => line(x, [[128 + s * 74, 158 + a], [128 + s * 116, 158 + b + a]], c, 5)));
/** under vẽ trước mắt, over vẽ sau miệng. */
const mug = ({ eyes = "tron", y = 108, gap = 47, mouth = "mim", my = 164, under, over }) => tex(256, 256, (x) => { under?.(x); both((s) => EYES[eyes](x, 128 + s * gap, y, s)); if (mouth) MOUTHS[mouth](x, my); over?.(x); });

/* ── Mảnh rời ── */
const tri = (k, pts) => ext(`tai-${k}`, poly(pts), 0.07, 0.03);
const ear = (c, inner, { x = 0.25, y = 0.3, h = 0.32, w = 0.15, lean = 0.42 } = {}) => both((s) => [part(tri(`${h},${w}`, [[-w, 0], [w, 0], [0.02, h]]), c, [s * x, y + h * 0.4, -0.02, -0.12, 0, -s * lean]), part(tri(`${h},${w}n`, [[-w * 0.5, 0], [w * 0.5, 0], [0.01, h * 0.62]]), inner, [s * x * 1.01, y + h * 0.36, 0.055, -0.12, 0, -s * lean], flat)]);
const pad = (c, inner, r = 0.15, x = 0.29, y = 0.3) => both((s) => [part(sph(r, 12), c, [s * x, y, -0.04, 0, 0, 0, [1, 1, 0.6]]), part(sph(r * 0.6, 10), inner, [s * x, y, 0.035, 0, 0, 0, [1, 1, 0.4]], flat)]);
const horn = (c, n = 3, { x = 0.24, y = 0.36, out = 0.12, r = 0.09, turn = 0.5 } = {}) => both((s) => many(n, (i) => part(cone(r - i * 0.018, 0.2, 9), c, [s * (x + out * i * 0.75), y + i * 0.1, -0.04, 0, 0, -s * (turn + (n > 2 ? 0.55 - i * 0.55 : 0))])));
const belly = (c) => part(sph(1, 12), c, [0, 0.4, 0.07, 0, 0, 0, [0.2, 0.22, 0.185]], flat);
const tail = (list) => list.map(([x, y, z, r, c]) => part(sph(r, 10), c, [x, y, z]));
const stripes = (x, c) => { for (const [a, b] of [[128, 0], [96, 10], [160, 10]]) line(x, [[a, b], [128 + (a - 128) * 0.75, b + 40]], c, 15); both((s) => [136, 164].forEach((y) => line(x, [[128 + s * 122, y], [128 + s * 92, y + 4]], c, 13))); };

/**
 * Các nhân vật. skin: màu đầu, face: ảnh mặt, top: những gì gắn trên đầu, bald: bỏ khối đầu chung.
 * suit: màu thân khi chưa mặc áo, on: những gì gắn trên thân, back: đuôi và đồ sau lưng (mặc áo vẫn còn), arm, hand, leg, shoe: màu tay chân.
 */
const PEOPLE = {
  "nv-meo": {
    skin: "#f9a63f", suit: "#f9a63f", arm: "#f9a63f", hand: "#fff4e2", leg: "#f9a63f", shoe: "#fff4e2", on: belly("#fff4e2"),
    face: () => mug({ eyes: "meo", mouth: "meo", under: (x) => { stripes(x, "#cf6a14"); oval(x, 128, 172, 52, 36, "#fff4e2"); }, over: (x) => { nose(x, "#ff7f93", 154); whiskers(x); } }),
    top: () => ear("#f9a63f", "#ffb7c0"), back: () => tail([[0.05, 0.3, -0.27, 0.09, "#f9a63f"], [0.14, 0.38, -0.36, 0.085, "#cf6a14"], [0.2, 0.5, -0.4, 0.08, "#f9a63f"], [0.2, 0.62, -0.4, 0.085, "#fff4e2"]]),
  },
  "nv-cun": {
    skin: "#fff3df", suit: "#fff3df", arm: "#fff3df", hand: "#a8683a", leg: "#fff3df", shoe: "#a8683a", on: part(sph(1, 10), "#a8683a", [0.13, 0.46, 0.1, 0, 0, 0, [0.15, 0.13, 0.15]], flat),
    face: () => mug({ eyes: "tron", mouth: "cuoi", my: 170, under: (x) => oval(x, 178, 98, 52, 62, "#a8683a", null, 0, 0.2), over: (x) => { nose(x, INK, 150); blush(x); } }),
    top: () => [both((s) => part(cap(0.12, 0.2), "#a8683a", [s * 0.4, 0.05, -0.02, 0, 0, s * 0.42, [1, 1, 0.55]])), part(sph(0.12, 10), "#a8683a", [0.1, 0.36, 0.02, 0, 0, 0, [1.3, 0.5, 1.2]], flat)],
    back: () => part(cap(0.06, 0.18), "#a8683a", [0, 0.44, -0.3, -0.7]),
  },
  "nv-tho": {
    skin: "#ffffff", suit: "#ff9fbd", arm: "#ffffff", hand: "#ffffff", leg: "#ffffff", shoe: "#ff9fbd", on: [part(tor(0.245, 0.03), "#ffffff", [0, 0.27, 0, Math.PI / 2, 0, 0, [1, 0.84, 1]], flat), part(sph(0.045, 8), "#ffe14d", [0, 0.42, 0.235], flat)],
    face: () => mug({ eyes: "tron", mouth: "meo", my: 158, over: (x) => { nose(x, "#ff7f9d", 150); blush(x, "#ff8fae"); x.fillStyle = "#fff"; x.fillRect(118, 174, 20, 16); x.strokeStyle = INK; x.lineWidth = 4; x.strokeRect(118, 174, 20, 16); } }),
    top: () => both((s) => [part(cap(0.1, 0.36), "#ffffff", [s * 0.16, 0.56, -0.04, -0.12, 0, -s * 0.2, [1, 1, 0.6]]), part(cap(0.05, 0.28), "#ffb1c6", [s * 0.16, 0.56, 0.018, -0.12, 0, -s * 0.2, [1, 1, 0.5]], flat)]),
    back: () => part(sph(0.12, 10), "#ffffff", [0, 0.3, -0.27]),
  },
  "nv-ech": {
    skin: "#6fcf4a", suit: "#6fcf4a", arm: "#6fcf4a", hand: "#c9f08a", leg: "#6fcf4a", shoe: "#ffb52e", on: belly("#e6f9b8"),
    face: () => tex(256, 256, (x) => { curve(x, [58, 142], [128, 206], [198, 142], INK, 10); disc(x, 112, 118, 4, INK); disc(x, 144, 118, 4, INK); blush(x, "#ff9d7a", 134); oval(x, 128, 188, 18, 12, "#ff7c8d"); }),
    top: () => [both((s) => [part(sph(0.17, 14), "#6fcf4a", [s * 0.22, 0.33, 0.12]), part(sph(0.125, 12), "#ffffff", [s * 0.22, 0.355, 0.2], flat), part(sph(0.07, 10), INK, [s * 0.215, 0.37, 0.285], flat), part(sph(0.024, 6), "#ffffff", [s * 0.215 - 0.02, 0.4, 0.345], flat)]), part(sph(1, 10), "#58b638", [0, 0.36, -0.12, 0, 0, 0, [0.14, 0.05, 0.12]], flat)],
  },
  "nv-ga": {
    skin: "#fff6e6", suit: "#d8452c", arm: "#1f8f6b", hand: "#1f8f6b", leg: "#ffb52e", shoe: "#ffb52e", on: part(sph(1, 12), "#ffb03a", [0, 0.5, 0.05, 0, 0, 0, [0.235, 0.15, 0.2]], flat),
    face: () => mug({ eyes: "ngau", mouth: null, gap: 50 }),
    top: () => [many(4, (i) => part(sph(0.115 - Math.abs(i - 1.3) * 0.015, 10), "#f0302c", [0, 0.44 - Math.abs(i - 1.2) * 0.045, 0.2 - i * 0.14, 0, 0, 0, [0.62, 1.2, 1]])), part(cone(0.12, 0.26, 4), "#ffb52e", [0, -0.06, 0.45, Math.PI / 2 - 0.1, 0.785, 0, [1, 1, 1]]), both((s) => part(sph(0.075, 8), "#f0302c", [s * 0.07, -0.22, 0.38, 0, 0, 0, [0.9, 1.4, 0.7]]))],
    back: () => [["#1f8f6b", -0.5], ["#2fb98c", -0.17], ["#1b6fd0", 0.17], ["#f0302c", 0.5]].map(([c, a], i) => part(cap(0.06, 0.34), c, [a * 0.42, 0.52 + (i % 3 ? 0.07 : 0), -0.34, -0.55, 0, -a])),
  },
  "nv-gau-truc": {
    skin: "#ffffff", suit: "#ffffff", arm: "#262b38", hand: "#262b38", leg: "#262b38", shoe: "#262b38", on: part(sph(1, 12), "#262b38", [0, 0.56, 0, 0, 0, 0, [0.262, 0.14, 0.225]], flat),
    face: () => mug({ eyes: "tron", mouth: "mim", my: 164, under: (x) => both((s) => oval(x, 128 + s * 52, 114, 40, 52, "#262b38", null, 0, s * 0.5)), over: (x) => { both((s) => { disc(x, 128 + s * 45, 108, 17, "#fff"); disc(x, 128 + s * 44, 110, 10, INK); }); nose(x, INK, 150); blush(x, "#ff9db0", 166); } }),
    top: () => [pad("#262b38", "#262b38", 0.15, 0.3, 0.32), part(cap(0.03, 0.2), "#5dbb4a", [0.2, 0.42, 0.12, 0.2, 0, -0.7]), both((s) => part(sph(1, 8), "#7bd45e", [0.32 + s * 0.05, 0.52, 0.13, 0, 0, s * 0.8 - 0.5, [0.1, 0.035, 0.05]]))],
  },
  "nv-trau": {
    skin: "#7f8fa8", suit: "#7f8fa8", arm: "#7f8fa8", hand: "#4a566c", leg: "#7f8fa8", shoe: "#4a566c", on: belly("#c4cfdf"),
    face: () => mug({ eyes: "tron", y: 96, mouth: null, under: (x) => { oval(x, 128, 178, 74, 48, "#e7c3b2", INK, 6); }, over: (x) => { both((s) => oval(x, 128 + s * 28, 166, 9, 12, "#7a4a48")); curve(x, [100, 196], [128, 212], [156, 196], INK, 7); blush(x, "#ff9d8f", 136); } }),
    top: () => [both((s) => [part(cone(0.12, 0.3, 10), "#f3e4c2", [s * 0.36, 0.3, -0.04, 0, 0, -s * 1.15]), part(cone(0.085, 0.3, 10), "#f3e4c2", [s * 0.52, 0.45, -0.04, 0, 0, -s * 0.15]), part(sph(1, 10), "#6d7c95", [s * 0.44, 0.08, -0.04, 0, 0, s * 0.3, [0.15, 0.08, 0.06]])]), many(3, (i) => part(cone(0.07, 0.18, 7), "#3a455a", [(i - 1) * 0.09, 0.38, 0.14, 0.9, 0, (1 - i) * 0.4])), part(tor(0.06, 0.02), "#ffc93c", [0, -0.2, 0.395, 0.35])],
    back: () => [part(cap(0.03, 0.26), "#7f8fa8", [0.06, 0.32, -0.3, 0.5, 0, 0.2]), part(sph(0.07, 8), "#3a455a", [0.09, 0.18, -0.37])],
  },
  "nv-cao": {
    skin: "#ff7a2b", suit: "#ff7a2b", arm: "#ff7a2b", hand: "#33252b", leg: "#ff7a2b", shoe: "#33252b", on: belly("#fff4e6"),
    face: () => mug({ eyes: "tron", mouth: "meo", my: 168, under: (x) => { both((s) => { x.beginPath(); x.moveTo(128, 130); x.quadraticCurveTo(128 + s * 90, 96, 128 + s * 130, 132); x.quadraticCurveTo(128 + s * 100, 230, 128, 232); x.fillStyle = "#fff4e6"; x.fill(); }); }, over: (x) => { nose(x, INK, 156); } }),
    top: () => ear("#ff7a2b", "#33252b", { h: 0.38, w: 0.17, lean: 0.38 }),
    back: () => [part(sph(1, 12), "#ff7a2b", [0.12, 0.4, -0.38, 0.7, 0, -0.2, [0.15, 0.27, 0.15]]), part(sph(1, 10), "#fff4e6", [0.17, 0.62, -0.5, 0.7, 0, -0.2, [0.1, 0.13, 0.1]])],
  },
  "nv-ho": {
    skin: "#ffbe2e", suit: "#ffbe2e", arm: "#ffbe2e", hand: "#fff6e0", leg: "#ffbe2e", shoe: "#fff6e0", on: [belly("#fff6e0"), both((s) => [0.36, 0.5].map((y) => part(cap(0.022, 0.1), "#2c2226", [s * 0.23, y, 0.1, 0, 0, s * 1.2], flat)))],
    face: () => mug({ eyes: "to", mouth: "nanh", my: 170, under: (x) => { stripes(x, "#2c2226"); both((s) => oval(x, 128 + s * 26, 172, 36, 30, "#fff6e0")); }, over: (x) => { nose(x, "#ff6f86", 154); } }),
    top: () => pad("#ffbe2e", "#2c2226", 0.145, 0.28, 0.31),
    back: () => tail([[0.05, 0.28, -0.27, 0.075, "#ffbe2e"], [0.14, 0.34, -0.36, 0.075, "#2c2226"], [0.22, 0.44, -0.4, 0.075, "#ffbe2e"], [0.25, 0.56, -0.4, 0.08, "#2c2226"]]),
  },
  "nv-ca-map": {
    skin: "#fdc79b", suit: "#4d8fd6", arm: "#4d8fd6", hand: "#4d8fd6", leg: "#4d8fd6", shoe: "#2f6db3", on: belly("#ffffff"),
    face: () => mug({ eyes: "to", mouth: "cuoi", over: (x) => { blush(x); x.fillStyle = "#4d8fd6"; } }),
    top: () => [part(geo("trum", () => new THREE.SphereGeometry(0.48, 20, 14, 0, Math.PI * 2, 0, 1.75)), "#4d8fd6", [0, 0.01, -0.07, -0.95]), many(7, (i) => { const a = (i - 3) * 0.36; return part(cone(0.055, 0.12, 4), "#ffffff", [Math.sin(a) * 0.4, 0.05 + Math.cos(a) * 0.36, 0.24, Math.PI - 0.5, 0, a], flat); }), both((s) => [part(sph(0.075, 10), "#ffffff", [s * 0.3, 0.36, 0.1]), part(sph(0.04, 8), INK, [s * 0.31, 0.375, 0.16], flat)]), part(tri("vay", [[-0.2, 0], [0.18, 0], [0.16, 0.12], [-0.16, 0.3]]), "#2f6db3", [0, 0.44, -0.16, 0, -Math.PI / 2, 0])],
    back: () => both((s) => part(cone(0.08, 0.3, 6), "#2f6db3", [0, 0.36 + s * 0.12, -0.38, -Math.PI / 2 + s * 0.7])),
  },
  "nv-bi-ngo": {
    skin: "#ff8a1f", suit: "#5b3b8c", arm: "#5b3b8c", hand: "#ff8a1f", leg: "#3a2560", shoe: "#ff8a1f", on: [many(3, (i) => part(sph(0.03, 6), "#ffd23f", [0, 0.54 - i * 0.12, 0.225 + (i === 1 ? 0.01 : 0)], flat))],
    face: () => tex(256, 256, (x) => {
      const cut = (pts) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); x.fillStyle = "#ffe95a"; x.fill(); x.strokeStyle = "#5a2208"; x.lineWidth = 9; x.stroke(); };
      both((s) => cut([[128 + s * 20, 122], [128 + s * 50, 66], [128 + s * 84, 122]])); cut([[118, 146], [128, 130], [138, 146]]);
      cut([[46, 160], [80, 174], [92, 162], [110, 180], [128, 166], [146, 180], [164, 162], [176, 174], [210, 160], [176, 212], [128, 222], [80, 212]]);
    }),
    top: () => [many(8, (i) => part(tor(0.385, 0.018, Math.PI * 0.62), "#d9640c", [0, 0, 0, 0, i * 0.785 + 0.39, 0.95, [1.06, 0.98, 1.06]], flat)), part(cyl(0.055, 0.085, 0.2, 8), "#4d8a3a", [0.02, 0.43, 0, 0.1, 0, -0.25]), part(sph(1, 8), "#6fbf4a", [0.17, 0.39, 0.06, 0, 0, -0.3, [0.15, 0.04, 0.1]])],
  },
  "nv-ninja": {
    skin: "#fdc79b", suit: "#2a3150", arm: "#2a3150", hand: "#1b2036", leg: "#2a3150", shoe: "#1b2036", on: [part(tor(0.235, 0.04), "#e8364a", [0, 0.29, 0, Math.PI / 2, 0, 0, [1, 0.84, 1]], flat), part(box(0.05, 0.4, 0.02, 0.005), "#4a5380", [0.05, 0.47, 0.2, -0.2, 0, 0.5], flat)],
    face: () => mug({ eyes: "ngau", mouth: null, y: 112, under: (x) => { x.fillStyle = "#2a3150"; x.beginPath(); x.moveTo(0, 150); x.quadraticCurveTo(128, 166, 256, 150); x.lineTo(256, 256); x.lineTo(0, 256); x.fill(); x.fillRect(0, 0, 256, 62); line(x, [[0, 62], [256, 62]], INK, 6); curve(x, [0, 150], [128, 166], [256, 150], INK, 6); } }),
    top: () => [part(dome(0.41, 1.5), "#2a3150", [0, 0.02, -0.04, -0.5]), part(dome(0.42, 2), "#2a3150", [0, 0, -0.03, -1.7]), part(tor(0.41, 0.05), "#e8364a", [0, 0.17, -0.01, Math.PI / 2 - 0.32]), part(box(0.24, 0.12, 0.04, 0.02), "#dfe6f2", [0, 0.26, 0.355, -0.55]), both((s) => part(cap(0.045, 0.26), "#e8364a", [0.05 + s * 0.09, 0.1, -0.5, 0.9, 0, s * 0.5]))],
    back: () => [part(box(0.07, 0.62, 0.05, 0.02), "#1b2036", [0, 0.5, -0.27, 0, 0, 0.75]), part(cyl(0.035, 0.035, 0.2, 8), "#ffc93c", [-0.27, 0.77, -0.27, 0, 0, 0.75])],
  },
  "nv-robot": {
    skin: "#c3d3e6", bald: true, suit: "#c3d3e6", arm: "#8ea3bd", hand: "#ff8a2b", leg: "#8ea3bd", shoe: "#ff8a2b", on: [part(box(0.3, 0.2, 0.06, 0.03), "#3b4a63", [0, 0.44, 0.205], flat), many(3, (i) => part(sph(0.035, 8), ["#ff5a5a", "#ffe14d", "#5af08a"][i], [(i - 1) * 0.085, 0.44, 0.245], glow))],
    face: null,
    top: () => [part(box(0.82, 0.68, 0.68, 0.16), "#c3d3e6", [0, 0.01, 0]), part(box(0.66, 0.42, 0.08, 0.04), "#1f2b40", [0, 0.02, 0.33]), both((s) => [part(sph(1, 12), "#66f2ff", [s * 0.15, 0.06, 0.375, 0, 0, 0, [0.075, 0.095, 0.03]], glow), part(sph(1, 8), "#ffffff", [s * 0.15 - 0.02, 0.095, 0.4, 0, 0, 0, [0.025, 0.03, 0.02]], glow), part(cyl(0.12, 0.12, 0.12, 14), "#ff8a2b", [s * 0.45, 0, 0, 0, 0, Math.PI / 2])]), many(5, (i) => part(box(0.045, 0.05, 0.02, 0.005), "#66f2ff", [(i - 2) * 0.06, -0.1 + Math.abs(i - 2) * 0.016, 0.38], glow)), part(cyl(0.025, 0.025, 0.2, 6), "#8ea3bd", [0, 0.44, 0]), part(sph(0.075, 10), "#ff5a5a", [0, 0.56, 0])],
    back: () => part(box(0.32, 0.3, 0.14, 0.04), "#8ea3bd", [0, 0.44, -0.26]),
  },
  "nv-phi-hanh": {
    skin: "#fdc79b", suit: "#ffffff", arm: "#ffffff", hand: "#ff8a2b", leg: "#ffffff", shoe: "#5b6b86", on: [part(box(0.26, 0.17, 0.06, 0.03), "#5b6b86", [0, 0.42, 0.21], flat), part(sph(0.035, 8), "#ff5a5a", [-0.07, 0.43, 0.245], glow), part(box(0.09, 0.05, 0.03, 0.01), "#66f2ff", [0.05, 0.43, 0.245], glow)],
    face: () => mug({ eyes: "to", mouth: "cuoi", over: (x) => blush(x) }),
    top: () => [part(geo("mu-pha", () => new THREE.SphereGeometry(0.52, 24, 16, 0, Math.PI * 2, 0, 1.95)), "#ffffff", [0, 0, -0.06, -1.12]), part(tor(0.44, 0.06), "#ff8a2b", [0, 0.0, 0.15, -0.02]), both((s) => part(cyl(0.12, 0.12, 0.1, 14), "#5b6b86", [s * 0.5, 0, -0.05, 0, 0, Math.PI / 2])), part(sph(1, 8), "#bfeaff", [-0.24, 0.3, 0.3, 0, 0, 0.7, [0.11, 0.035, 0.03]], glow)],
    back: () => [part(box(0.42, 0.42, 0.2, 0.06), "#d5deea", [0, 0.46, -0.3]), both((s) => part(cyl(0.05, 0.07, 0.1, 10), "#5b6b86", [s * 0.12, 0.22, -0.3]))],
  },
  "nv-phu-thuy": {
    skin: "#fdc79b", suit: "#6b3fb5", arm: "#6b3fb5", hand: "#fdc79b", leg: "#2e2350", shoe: "#ffc93c", on: [part(cone(0.36, 0.42, 16), "#6b3fb5", [0, 0.32, 0]), part(tor(0.21, 0.03), "#ffc93c", [0, 0.42, 0, Math.PI / 2], flat)],
    face: () => mug({ eyes: "tron", mouth: "cuoi", over: (x) => blush(x) }),
    top: () => [hairs.long("#ff9d3c"), part(cyl(0.6, 0.62, 0.05, 24), "#4a2a8a", [0, 0.24, -0.04, -0.2]), part(cone(0.36, 0.5, 18), "#4a2a8a", [0, 0.48, -0.1, -0.2]), part(cone(0.17, 0.36, 12), "#4a2a8a", [0.09, 0.79, -0.18, -0.3, 0, -0.7]), part(tor(0.33, 0.045), "#ffc93c", [0, 0.31, -0.06, Math.PI / 2 - 0.2]), part(ext("sao-mu", star, 0.04, 0.012), "#fff6a8", [0, 0.44, 0.24, -0.5, 0, 0, 0.75], flat)],
  },
  "nv-hai-tac": {
    skin: "#e0a06c", suit: "#c8313c", arm: "#c8313c", hand: "#e0a06c", leg: "#2c3350", shoe: "#5a3a22", on: [part(tor(0.24, 0.04), "#5a3a22", [0, 0.28, 0, Math.PI / 2, 0, 0, [1, 0.84, 1]], flat), part(box(0.12, 0.09, 0.05, 0.02), "#ffc93c", [0, 0.28, 0.23], flat), both((s) => many(2, (i) => part(sph(0.026, 6), "#ffc93c", [s * 0.08, 0.42 + i * 0.1, 0.225], flat)))],
    face: () => tex(256, 256, (x) => { EYES.to(x, 83, 108); disc(x, 173, 108, 38, INK); line(x, [[256, 60], [173, 104], [0, 40]], INK, 10); MOUTHS.cuoi(x, 178); both((s) => { x.beginPath(); x.moveTo(128, 154); x.quadraticCurveTo(128 + s * 40, 142, 128 + s * 78, 172); x.quadraticCurveTo(128 + s * 40, 182, 128, 168); x.fillStyle = "#3a2415"; x.fill(); x.strokeStyle = INK; x.lineWidth = 5; x.stroke(); }); }),
    top: () => [part(dome(0.4, 1.3), "#3a2415", [0, 0, -0.06, -0.5]), part(sph(1, 14), "#20263c", [0, 0.36, -0.06, -0.15, 0, 0, [0.36, 0.24, 0.32]]), part(ext("vanh", () => { const s = new THREE.Shape(); s.moveTo(-0.62, 0.06); s.quadraticCurveTo(-0.3, -0.12, 0, -0.1); s.quadraticCurveTo(0.3, -0.12, 0.62, 0.06); s.quadraticCurveTo(0.34, 0.2, 0, 0.36); s.quadraticCurveTo(-0.34, 0.2, -0.62, 0.06); return s; }, 0.08, 0.03), "#20263c", [0, 0.36, 0.18, -0.42]), part(sph(0.085, 10), "#ffffff", [0, 0.44, 0.24], flat), both((s) => part(sph(0.024, 6), INK, [s * 0.032, 0.45, 0.32], flat)), both((s) => part(cap(0.018, 0.2), "#ffffff", [0, 0.35, 0.29, -0.42, 0, s * 1.15], flat))],
  },
  "nv-sen": {
    skin: "#fdc79b", suit: "#ff8fb8", arm: "#ff8fb8", hand: "#fdc79b", leg: "#ffffff", shoe: "#ff6f9f", on: [many(8, (i) => { const a = i * 0.785; return part(sph(1, 9), i % 2 ? "#ffc4d9" : "#ff8fb8", [Math.sin(a) * 0.2, 0.25, Math.cos(a) * 0.2, 0.5 * Math.cos(a), 0, -0.5 * Math.sin(a), [0.13, 0.17, 0.13]]); }), part(sph(0.04, 8), "#ffe14d", [0, 0.52, 0.215], flat)],
    face: () => mug({ eyes: "tron", mouth: "mim", my: 160, over: (x) => { blush(x, "#ff7f9d"); both((s) => [0, 1].forEach((i) => line(x, [[128 + s * (66 + i * 7), 92 + i * 12], [128 + s * (82 + i * 5), 84 + i * 14]], INK, 6))); } }),
    top: () => [hairs.long("#20161a"), many(7, (i) => { const a = (i - 3) * 0.42; return part(sph(1, 9), i % 2 ? "#ffc4d9" : "#ff7fae", [Math.sin(a) * 0.3, 0.38 + Math.cos(a) * 0.09, 0.1 - Math.abs(i - 3) * 0.03, -0.25, 0, -a, [0.085, 0.19, 0.06]]); }), part(sph(0.075, 10), "#ffe14d", [0, 0.36, 0.22])],
  },
  "nv-rong": {
    skin: "#22b8a0", suit: "#22b8a0", arm: "#22b8a0", hand: "#ffd95a", leg: "#22b8a0", shoe: "#ffd95a", on: [belly("#fff0b8"), many(3, (i) => part(box(0.24, 0.018, 0.02, 0.004), "#e0b850", [0, 0.31 + i * 0.09, 0.245 + (i === 1 ? 0.012 : 0)], flat))],
    face: () => mug({ eyes: "to", y: 98, mouth: "nanh", my: 186, under: (x) => oval(x, 128, 174, 78, 46, "#6fe0c8"), over: (x) => { both((s) => oval(x, 128 + s * 24, 160, 8, 6, "#0f6a5c")); blush(x, "#ff9d8f", 140); } }),
    top: () => [both((s) => [part(cone(0.075, 0.3, 8), "#ffc93c", [s * 0.17, 0.48, -0.06, -0.25, 0, -s * 0.3]), part(cone(0.045, 0.17, 7), "#ffc93c", [s * 0.27, 0.53, -0.06, -0.2, 0, -s * 1]), part(tri("ria", [[0, -0.11], [0.3, 0.1], [0.17, 0], [0.26, -0.12], [0.1, -0.12]]), "#ff7a3a", [s * 0.48, 0.03, -0.08, 0, s > 0 ? 0 : Math.PI, 0]), part(cap(0.022, 0.2), "#ffc93c", [s * 0.36, -0.13, 0.27, 0, s * 0.7, s * 1.25])]), many(4, (i) => part(cone(0.075, 0.18, 6), "#ff7a3a", [0, 0.42 - i * i * 0.05, -0.02 - i * 0.13, -0.3 - i * 0.4]))],
    back: () => [many(4, (i) => part(sph(0.115 - i * 0.018, 10), "#22b8a0", [i * i * 0.028, 0.27 + i * i * 0.028, -0.26 - i * 0.09])), part(cone(0.1, 0.2, 6), "#ff7a3a", [0.3, 0.64, -0.55, -0.3, 0, -0.5])],
  },
};

/* ── Áo ── */
/** Vải quấn quanh thân: ảnh 512 x 256, giữa ngực ở x = 128. */
const cloth = (draw) => tex(512, 256, draw);
const pot = (x, X, Y, r, c, c2) => { for (let i = 0; i < 5; i++) disc(x, X + Math.cos(i * 1.257) * r, Y + Math.sin(i * 1.257) * r, r * 0.75, c); disc(x, X, Y, r * 0.6, c2); };
const five = (x, X, Y, r, c) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2; const q = i % 2 ? r * 0.4 : r; x.lineTo(X + Math.cos(a) * q, Y + Math.sin(a) * q); } x.closePath(); x.fillStyle = c; x.fill(); };
/** arm: màu tay áo, draw: vẽ vải, on: chi tiết phía trước, back: đồ sau lưng (thay đuôi của nhân vật). */
const SHIRTS = {
  "ao-soc": { arm: "#ffffff", draw: (x) => { x.fillStyle = "#ffffff"; x.fillRect(0, 0, 512, 256); x.fillStyle = "#2563c9"; for (let i = 0; i < 6; i++) x.fillRect(0, 22 + i * 40, 512, 19); } },
  "ao-ca-ro": { arm: "#d9363e", draw: (x) => { x.fillStyle = "#d9363e"; x.fillRect(0, 0, 512, 256); x.fillStyle = "rgba(20,16,24,.5)"; for (let i = 0; i < 13; i++) x.fillRect(i * 42, 0, 20, 256); for (let i = 0; i < 7; i++) x.fillRect(0, i * 42, 512, 20); line(x, [[128, 0], [128, 256]], "#fff2d8", 7); [70, 115, 160].forEach((y) => disc(x, 128, y, 6, "#fff2d8")); } },
  "ao-hoa": { arm: "#12b3b8", draw: (x) => { x.fillStyle = "#12b3b8"; x.fillRect(0, 0, 512, 256); [[70, 70, 20, "#ffffff", "#ffd23f"], [176, 100, 22, "#ff7a9d", "#fff0b0"], [92, 160, 20, "#ffd23f", "#ff7a3a"], [186, 186, 17, "#ffffff", "#ff7a9d"], [290, 90, 22, "#ffd23f", "#ff7a3a"], [370, 150, 22, "#ffffff", "#ffd23f"], [450, 80, 22, "#ff7a9d", "#fff0b0"], [280, 190, 20, "#ff7a9d", "#fff0b0"]].forEach((a) => pot(x, ...a)); line(x, [[128, 0], [128, 256]], "#0b7f86", 6); } },
  "ao-sao-vang": { arm: "#e3202b", draw: (x) => { x.fillStyle = "#e3202b"; x.fillRect(0, 0, 512, 256); five(x, 128, 148, 46, "#ffe100"); five(x, 384, 140, 50, "#ffe100"); } },
  "ao-xuong": { arm: "#1f2434", draw: (x) => { x.fillStyle = "#1f2434"; x.fillRect(0, 0, 512, 256); for (const X of [128, 384]) { line(x, [[X, 80], [X, 226]], "#ffffff", 11); [116, 146, 176].forEach((y, i) => { for (const s of [-1, 1]) curve(x, [X, y], [X + s * 30, y - 8], [X + s * (44 - i * 6), y + 14], "#ffffff", 9); }); } } },
  "ao-mua": { arm: "#ffcb1f", color: "#ffcb1f", on: () => [part(cone(0.37, 0.4, 18), "#ffcb1f", [0, 0.34, 0]), many(3, (i) => part(cyl(0.028, 0.028, 0.03, 8), "#2b3a55", [0, 0.48 - i * 0.11, 0.2 + i * 0.05, Math.PI / 2 - 0.4], flat)), part(tor(0.355, 0.018), "#e09a00", [0, 0.17, 0, Math.PI / 2], flat)] },
  "ao-vest": { arm: "#242a3d", draw: (x) => { x.fillStyle = "#242a3d"; x.fillRect(0, 0, 512, 256); x.beginPath(); x.moveTo(62, 0); x.lineTo(128, 186); x.lineTo(194, 0); x.fillStyle = "#ffffff"; x.fill(); line(x, [[62, 0], [128, 186], [194, 0]], INK, 5); [204, 224].forEach((y) => disc(x, 128, y, 6, "#ffc93c")); }, on: () => [both((s) => part(cone(0.055, 0.11, 6), "#e8364a", [s * 0.055, 0.47, 0.25, 0, 0, s * Math.PI / 2])), part(sph(0.03, 6), "#b51f33", [0, 0.47, 0.27], flat)] },
  "ao-dai": { arm: "#ffffff", color: "#ffffff", on: () => [part(cone(0.33, 0.46, 18), "#ffffff", [0, 0.31, 0]), both((s) => part(tor(0.33, 0.016), "#ffc93c", [0, 0.09, 0, Math.PI / 2, 0, 0, s], flat)), part(tor(0.16, 0.035), "#ffc93c", [0, 0.63, 0.02, Math.PI / 2], flat), [[0, 0.3, 0.262, 1], [0.1, 0.2, 0.28, 0.7]].map(([x, y, z, k]) => [many(5, (i) => { const a = i * 1.257; return part(sph(1, 7), "#ff7fae", [x + Math.sin(a) * 0.05 * k, y + Math.cos(a) * 0.05 * k, z, 0, 0, -a, [0.03 * k, 0.045 * k, 0.018]], flat); }), part(sph(0.024 * k, 6), "#ffe14d", [x, y, z + 0.02], flat)])] },
  "ao-choang": { arm: "#2f6fe0", color: "#2f6fe0", on: () => [part(ext("sam", bolt, 0.04, 0.012), "#ffe14d", [0, 0.44, 0.25, -0.1, 0, 0, 0.55], flat), part(tor(0.235, 0.035), "#ffe14d", [0, 0.29, 0, Math.PI / 2, 0, 0, [1, 0.84, 1]], flat)], back: () => [part(ext("choang", poly([[-0.2, 0.3], [0.2, 0.3], [0.4, -0.3], [0.14, -0.24], [-0.14, -0.24], [-0.4, -0.3]]), 0.03, 0.02), "#e8364a", [0, 0.36, -0.36, 0.42])] },
  "ao-giap": { arm: "#aebdd0", color: "#c9d6e6", on: () => [part(sph(1, 14), "#e4ecf6", [0, 0.45, 0.05, 0, 0, 0, [0.23, 0.2, 0.21]], flat), part(box(0.05, 0.3, 0.03, 0.01), "#ffc93c", [0, 0.44, 0.255, -0.05], flat), part(box(0.2, 0.05, 0.03, 0.01), "#ffc93c", [0, 0.48, 0.25], flat), both((s) => [part(dome(0.15, 1.5), "#c9d6e6", [s * 0.27, 0.56, 0, 0, 0, -s * 0.6]), part(cone(0.05, 0.12, 6), "#ffc93c", [s * 0.36, 0.68, 0, 0, 0, -s * 0.6])]), part(tor(0.24, 0.035), "#7f8fa8", [0, 0.28, 0, Math.PI / 2, 0, 0, [1, 0.84, 1]], flat)] },
  "ao-ten-lua": { arm: "#ff8a2b", color: "#ff8a2b", on: () => both((s) => part(box(0.055, 0.4, 0.03, 0.01), "#3b4a63", [s * 0.12, 0.46, 0.215, -0.12, 0, 0], flat)), back: () => both((s) => [part(cyl(0.11, 0.11, 0.4, 14), "#e4ecf6", [s * 0.14, 0.48, -0.33]), part(cone(0.11, 0.17, 14), "#e8364a", [s * 0.14, 0.76, -0.33]), part(cyl(0.06, 0.09, 0.08, 10), "#3b4a63", [s * 0.14, 0.25, -0.33]), part(ext("lua", flame, 0.12), "#ff6a1f", [s * 0.14, 0.09, -0.33, 0, 0, Math.PI, 0.5]), part(ext("lua", flame, 0.12), "#ffe14d", [s * 0.14, 0.13, -0.29, 0, 0, Math.PI, 0.28], flat)]) },
  "ao-canh": { arm: "#fff6da", color: "#fff6da", on: () => [part(tor(0.24, 0.03), "#ffc93c", [0, 0.29, 0, Math.PI / 2, 0, 0, [1, 0.84, 1]], flat), part(ext("tim", heart, 0.05, 0.015), "#ff7a9d", [0, 0.42, 0.24, 0, 0, 0, 0.5], flat)], back: () => both((s) => many(4, (i) => part(sph(1, 10), i % 2 ? "#e8f3ff" : "#ffffff", [s * (0.27 + i * 0.09), 0.66 - i * 0.1, -0.28 - i * 0.01, 0, 0, s * (-0.95 - i * 0.22), [0.085, 0.27 - i * 0.03, 0.05]]))) },
};

/* ── Dựng một người ── */
const straw = () => { const t = tex(256, 128, (x) => { x.fillStyle = "#f0cf7a"; x.fillRect(0, 0, 256, 128); for (let i = 0; i < 9; i++) line(x, [[0, 13 + i * 13.5], [256, 13 + i * 13.5]], "#c2903a", 3); }); return toon({ map: t }); };
const mats = {};
const skinMat = (k, f) => mats[k] || (mats[k] = toon({ map: f(), transparent: true, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -2 }));
const NECK = 0.29; // tâm đầu cao hơn cổ bao nhiêu; đầu xoay quanh cổ
/** who: { look: một dòng của AVATARS, hat: đội nón lá, color: màu đội hoặc màu riêng, nv: nhân vật mua, ao: áo mua }. */
function hero({ look, hat, color, nv, ao }) {
  const who = PEOPLE[nv]; const top = SHIRTS[ao];
  const skin = who ? who.skin : SKIN[look.skin];
  const round = [1.06, 0.97, 0.97];
  const mask = who ? who.face && skinMat(nv, who.face) : skinMat(`${look.beard ? 1 : 0}${look.glasses ? 1 : 0}${look.hc}`, () => face(look.beard, look.glasses, look.hair === "hood" ? "#33180a" : look.hc));
  const hair = who ? who.top() : [
    both((s) => part(sph(0.085, 10), skin, [s * 0.4, -0.04, 0])),
    hat ? [part(dome(0.42), look.hc, [0, 0, -0.05, -0.5]), part(cone(0.56, 0.4, 24), "#f0cf7a", [0, 0.36, -0.05, -0.14], { map: mats.straw = mats.straw || straw() })] : hairs[look.hair](look.hc, look.cap),
    look.band && !hat && [part(tor(0.425, 0.042, Math.PI), look.band, [0, 0.03, -0.02, -0.2]), part(sph(0.08, 10), look.band, [0.3, 0.34, 0])],
  ];
  const head = G(!who?.bald && part(sph(0.38, 20), skin, [0, 0, 0, 0, 0, 0, round]), mask && part(patch(0.387, 0.92, 0.82, 1.62), "#fff", [0, 0, 0, 0, 0, 0, round], { map: mask, decal: true }), hair);
  head.position.set(0, NECK, 0.02); head.rotation.x = -0.42;
  const own = who || top; // có đồ riêng thì màu đội chuyển sang khăn quàng
  const base = top ? top.color || "#ffffff" : who ? who.suit : color;
  const chest = [0, 0.42, 0, 0, 0, 0, [1, 1.02, 0.82]];
  const trunk = G(
    part(sph(0.27), base, chest, top?.draw && { map: mats[ao] = mats[ao] || toon({ map: cloth(top.draw) }) }),
    !own && part(patch(0.274, 0.8, 0.55, 1.6), "#fff", chest, { map: skinMat("jacket", jacket), decal: true }),
    top ? top.on?.() : who?.on, top?.back ? top.back() : who?.back?.(),
    own && [part(tor(0.19, 0.062), color, [0, 0.62, 0.03, Math.PI / 2 + 0.15]), !top && both((s) => part(cap(0.045, 0.12), color, [0.12 + s * 0.035, 0.52, 0.235, 0.2, 0, s * 0.45]))],
  );
  const limbs = []; const limb = (g, x, y) => { const p = new THREE.Bone(); p.position.set(x, y, 0); limbs.push({ bone: p, parts: compile(g, { sticker: true }) }); return p; };
  const leg = (s) => limb(G(part(cap(0.085, 0.1), who?.leg || "#26406e", [0, -0.1, 0]), part(box(0.19, 0.13, 0.29), who?.shoe || "#ffffff", [0.005 * s, -0.2, 0.05])), s * 0.12, 0.27);
  const arm = (s) => limb(G(part(cap(0.075, 0.15), top?.arm || who?.arm || color, [s * 0.05, -0.1, 0, 0, 0, s * 0.5]), part(sph(0.095, 12), who?.hand || skin, [s * 0.12, -0.22, 0.02])), s * 0.23, 0.55);
  const bits = { body: limb(trunk, 0, 0), head: limb(head, 0, 0.93 - NECK), l: leg(-1), r: leg(1), al: arm(-1), ar: arm(1) };
  const spin = G(...Object.values(bits), jointed(limbs)); // xoay theo hướng đi
  const root = G(spin); root.scale.setScalar(1.14);
  spin.rotation.order = "YXZ"; bits.al.scale.setScalar(1.14); bits.ar.scale.setScalar(1.14);
  return { root, spin, ...bits };
}

export { PEOPLE, SHIRTS, hero, hairs, face, jacket, cloth, SKIN, skinMat, mats, straw };
