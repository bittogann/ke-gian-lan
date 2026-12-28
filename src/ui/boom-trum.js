/*
 * Bảy con trùm của Đặt Boom, mỗi bản đồ một con. Luật đánh ở ../game/boom-trum.js, cùng khóa với bản đồ.
 *
 * Gốc nằm trên sàn, giữa thân, mặt nhìn về trục z dương. Thân rộng chừng ba ô, tức từ -1.4 tới 1.4.
 * frame: [giữa ảnh cao bao nhiêu, khung rộng mấy ô] khi chụp chân dung.
 * make(): dựng các mảnh cử động được. pose(o, b, T): đặt tay chân theo việc trùm đang làm. b.act: đang làm gì, b.k: đã được bao nhiêu phần (0 tới 1).
 */
import * as THREE from "three";
import { G, INK, box, cap, compile, cone, cyl, ext, flame, line, part, poly, solid, sph, tex, toon, tor } from "./boom-hinh.js";

const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const both = (f) => [-1, 1].map(f);
const flat = { bare: true };
const glow = { basic: true, bare: true };
const mats = {};
const paint = (k, w, h, draw) => mats[k] || (mats[k] = toon({ map: tex(w, h, draw) }));
/** Một mảnh cử động quanh điểm (x, y, z). */
const limb = (g, x = 0, y = 0, z = 0) => { const p = new THREE.Group(); p.position.set(x, y, z); p.add(solid(compile(G(g), { sticker: true }))); return p; };
/** Mắt giận dữ: tròng trắng, con ngươi, mí xếch. */
const eyes = (x, y, z, r, { lid = "#222", iris = INK, white = "#fff", tilt = 0.45 } = {}) => both((s) => [
  part(sph(r, 14), white, [s * x, y, z, 0, 0, 0, [1, 1, 0.6]]), part(sph(r * 0.5, 10), iris, [s * x * 0.93, y - r * 0.08, z + r * 0.48, 0, 0, 0, [1, 1.15, 0.5]], flat), part(sph(r * 0.17, 6), "#fff", [s * x * 0.93 - r * 0.15, y + r * 0.16, z + r * 0.72], glow),
  part(box(r * 2.3, r * 0.62, r * 0.9, 0.04), lid, [s * x, y + r * 0.72, z + r * 0.22, 0, 0, s * tilt]),
]);
const teeth = (n, w, y, z, h, up, c = "#fffaf0") => many(n, (i) => part(cone(h * 0.42, h, 5), c, [((i + 0.5) / n - 0.5) * w, y, z - Math.abs((i + 0.5) / n - 0.5) * 0.18, up ? 0 : Math.PI]));

const BOSS = {
  /* Rồng Thép: đầu to, thân nhiều khúc nối đuôi nhau. */
  "cau-rong": {
    frame: [1.15, 5],
    make() {
      const Y = "#ffb01f"; const D = "#e8780c"; const S = "#55617a";
      const head = limb([
        part(box(1.35, 0.95, 1.25, 0.28), Y, [0, 0.95, -0.1]), part(box(1.1, 0.42, 1.0, 0.18), Y, [0, 0.82, 0.78]), part(box(1.16, 0.12, 0.2, 0.05), S, [0, 0.98, 0.5]),
        both((s) => [part(sph(0.13, 10), D, [s * 0.32, 1.04, 1.16]), part(sph(0.06, 8), INK, [s * 0.32, 1.07, 1.27], flat), part(sph(0.07, 8), S, [s * 0.69, 0.95, 0.1], flat),
          part(cone(0.17, 0.75, 8), "#fff1c4", [s * 0.42, 1.72, -0.35, -0.55, 0, -s * 0.35]), part(cone(0.1, 0.35, 7), "#fff1c4", [s * 0.66, 1.5, -0.15, -0.3, 0, -s * 0.9]),
          part(ext("mang-rong", poly([[0, -0.3], [0.62, 0.3], [0.42, 0.02], [0.66, -0.12], [0.36, -0.2], [0.42, -0.46]]), 0.1, 0.04), "#ff4d2e", [s * 1.0, 0.95, -0.3, 0, s > 0 ? 0 : Math.PI, 0]), part(cap(0.04, 0.6), "#ff4d2e", [s * 0.75, 0.7, 1.05, 0, 0, s * 1.1])]),
        many(4, (i) => part(cone(0.17, 0.42, 6), "#ff4d2e", [0, 1.5 - i * 0.12, -0.1 - i * 0.24, -0.4 - i * 0.25])),
        eyes(0.36, 1.32, 0.42, 0.24, { lid: D, iris: "#c0161a" }), teeth(6, 0.95, 0.56, 1.18, 0.22, false),
      ]);
      const jaw = limb([part(box(1.0, 0.24, 1.0, 0.1), D, [0, -0.06, 0.45]), part(box(0.6, 0.1, 0.8, 0.04), "#ff6a86", [0, 0.09, 0.42], flat), teeth(5, 0.8, 0.14, 0.88, 0.18, true)], 0, 0.52, 0.25);
      const top = G(head, jaw); top.rotation.x = -0.25;
      const ring = [part(sph(0.72, 18), Y, [0, 0.62, 0, 0, 0, 0, [1, 0.88, 0.86]]), part(tor(0.62, 0.09), S, [0, 0.62, 0.3, 0, 0, 0, [1, 0.88, 1]]), part(sph(0.5, 12), "#fff1c4", [0, 0.42, 0.05, 0, 0, 0, [1, 0.8, 1.2]], flat), part(cone(0.2, 0.5, 6), "#ff4d2e", [0, 1.35, -0.05, -0.35]), both((s) => part(sph(0.07, 8), "#dfe6f2", [s * 0.62, 0.78, 0.22], flat))];
      const body = compile(G(ring), { sticker: true });
      const segs = many(7, (i) => { const g = solid(body); g.scale.setScalar(1 - i * 0.07); return g; });
      const tail = limb([part(sph(0.34, 12), Y, [0, 0.4, 0.1]), part(ext("duoi-rong", flame, 0.12), "#ff4d2e", [0, 0.6, -0.4, -1.1, 0, 0, 1.7])]);
      return { root: G(top), top, jaw, loose: [...segs, tail] };
    },
    pose(o, b, T) {
      const wide = b.act === "phun" ? Math.min(1, b.k * 1.3) : b.act === "gam" ? 0.9 : 0.15 + Math.sin(T * 5) * 0.1;
      o.jaw.rotation.x = wide * 0.62; o.top.position.y = Math.sin(T * 4) * 0.05; o.top.rotation.x = -0.25 - (b.act === "phun" ? b.k * 0.2 : 0);
    },
  },
  /* Vua Kẹt Xe: xe tải lai xe máy, đội vương miện nón giao thông. */
  "sai-gon": {
    make() {
      const R = "#e23b3b"; const D = "#a8202c"; const K = "#2c3346";
      const cone1 = (x, y, z, k, rz = 0) => [part(cone(0.2 * k, 0.55 * k, 12), "#ff7a1f", [x, y, z, 0, 0, rz]), part(cyl(0.1 * k, 0.135 * k, 0.12 * k, 12), "#fff", [x + Math.sin(-rz) * 0.02, y, z, 0, 0, rz], flat), part(box(0.46 * k, 0.07, 0.46 * k, 0.02), "#ff7a1f", [x - Math.sin(-rz) * 0.28 * k, y - 0.27 * k, z, 0, 0, rz])];
      const body = limb([
        part(box(2.0, 1.25, 1.9, 0.3), R, [0, 1.05, -0.1]), part(box(2.12, 0.22, 2.0, 0.08), D, [0, 0.72, -0.1]), part(box(1.6, 0.35, 1.3, 0.12), "#ffd23f", [0, 1.72, -0.25]),
        eyes(0.5, 1.28, 0.86, 0.33, { lid: D, iris: "#ff7a00", white: "#fff7b8", tilt: 0.38 }),
        part(box(1.5, 0.42, 0.22, 0.09), K, [0, 0.68, 0.92]), many(7, (i) => part(box(0.12, 0.34, 0.1, 0.03), "#e8edf5", [(i - 3) * 0.2, 0.68, 1.04], flat)),
        both((s) => [part(cyl(0.1, 0.1, 1.1, 12), "#c7cfdd", [s * 1.12, 1.45, -0.7, -0.25]), part(cyl(0.15, 0.1, 0.2, 12), "#8c96aa", [s * 1.12, 2.0, -0.84, -0.25]), part(cone(0.26, 0.4, 14), "#ffc23f", [s * 1.12, 1.25, 0.55, -Math.PI / 2]), part(sph(0.1, 8), "#ffc23f", [s * 1.12, 1.25, 0.3])]),
        cone1(0, 2.22, -0.2, 1.15), cone1(-0.5, 2.1, -0.2, 0.9, 0.28), cone1(0.5, 2.1, -0.2, 0.9, -0.28),
        part(box(0.5, 0.2, 0.08, 0.03), "#fff", [0, 0.36, 1.0]), part(box(0.34, 0.06, 0.04, 0.01), INK, [0, 0.36, 1.05], flat),
      ]);
      const wheel = (x, z) => limb([part(cyl(0.44, 0.44, 0.34, 20), K, [0, 0, 0, 0, 0, Math.PI / 2]), part(cyl(0.22, 0.22, 0.38, 14), "#c7cfdd", [0, 0, 0, 0, 0, Math.PI / 2], flat), many(3, (i) => part(box(0.4, 0.08, 0.36, 0.02), "#7d879b", [0, 0, 0, i * 1.047], flat))], x, 0.44, z);
      const wheels = [wheel(-1.0, 0.55), wheel(1.0, 0.55), wheel(-1.0, -0.75), wheel(1.0, -0.75)];
      return { root: G(body, wheels), body, wheels };
    },
    pose(o, b, T) {
      const go = b.act === "huc" ? 26 : b.act === "no-may" ? 34 : b.act === "di" ? 6 : 0;
      o.wheels.forEach((w) => { w.rotation.x = (T * go) % 6.283; });
      o.body.position.y = b.act === "choang" ? 0 : Math.abs(Math.sin(T * (b.act === "no-may" ? 40 : 14))) * (b.act === "no-may" ? 0.07 : 0.03);
      o.body.rotation.set(b.act === "no-may" ? -0.12 * b.k : b.act === "huc" ? 0.1 : 0, 0, b.act === "choang" ? Math.sin(T * 6) * 0.13 : 0);
    },
  },
  /* Đèn Lồng Ma: đèn lồng lụa khổng lồ, hai bàn tay ma bay cạnh. */
  "hoi-an": {
    frame: [1.55, 4.4],
    make() {
      const silk = paint("lua", 512, 256, (x) => { x.fillStyle = "#e5283c"; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 17; i++) line(x, [[i * 32, 0], [i * 32, 256]], i % 2 ? "#b3142a" : "#ff5a5a", 7); });
      const gold = "#ffc93c";
      const fang = poly([[-0.62, 0.12], [-0.45, 0.02], [-0.3, 0.12], [-0.15, 0.0], [0, 0.12], [0.15, 0.0], [0.3, 0.12], [0.45, 0.02], [0.62, 0.12], [0.5, -0.2], [0.34, -0.08], [0.17, -0.28], [0, -0.12], [-0.17, -0.28], [-0.34, -0.08], [-0.5, -0.2]]);
      const body = limb([
        part(sph(1.1, 28), "#fff", [0, 0, 0, 0, -0.3, 0, [1, 0.86, 1]], { map: silk }), part(cyl(0.55, 0.62, 0.2, 24), gold, [0, 0.95, 0]), part(cyl(0.62, 0.55, 0.2, 24), gold, [0, -0.95, 0]), part(tor(0.2, 0.05), gold, [0, 1.2, 0]),
        both((s) => [part(ext("mat-ma", poly([[-0.3, 0.02], [0.28, 0.24], [0.2, -0.16], [-0.12, -0.2]]), 0.06, 0.03), "#fff27a", [s * 0.42, 0.24, 1.0, -0.12, s > 0 ? 0.32 : Math.PI - 0.32, 0], { basic: true }), part(sph(0.07, 8), "#8a0f1f", [s * 0.4, 0.21, 1.1], flat)]),
        part(ext("mieng-ma", fang, 0.05, 0.03), "#fff27a", [0, -0.28, 1.04, 0.2], { basic: true }), many(8, (i) => { const a = i * 0.785 + 0.39; return part(cone(0.1, 0.24, 6), gold, [Math.sin(a) * 0.72, 1.0, Math.cos(a) * 0.72, Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9]); }),
      ], 0, 1.65, 0);
      const fringe = limb([many(5, (i) => part(cap(0.06, 0.32 - Math.abs(i - 2) * 0.05), "#ff7a3a", [(i - 2) * 0.2, -0.2, 0.05])), part(sph(0.14, 10), "#33c2a0", [0, 0.02, 0.05])], 0, 0.56, 0);
      const fire = limb([part(ext("lua-ma", flame, 0.16), "#4fe0ff", [0, 0.2, 0, 0, 0, 0, 1.5]), part(ext("lua-ma", flame, 0.16), "#eaffff", [0, 0.12, 0.1, 0, 0, 0, 0.8], glow)], 0, 2.75, 0);
      const hand = (s) => limb([part(sph(0.3, 14), "#d9f3ff", [0, 0, 0, 0, 0, 0, [1, 1, 0.8]]), many(3, (i) => part(cap(0.09, 0.2), "#d9f3ff", [(i - 1) * 0.19, 0.32, 0.08, 0.3, 0, -(i - 1) * 0.3])), part(cap(0.09, 0.14), "#d9f3ff", [-s * 0.32, 0.05, 0.08, 0, 0, s * 1.1]), part(cone(0.24, 0.5, 10), "#9fd9f5", [0, -0.42, -0.05, Math.PI])], s * 1.5, 1.35, 0.35);
      const hands = [hand(-1), hand(1)];
      return { root: G(body, fringe, fire, hands), body, fringe, fire, hands };
    },
    pose(o, b, T) {
      const up = Math.sin(T * 2.6) * 0.12; const gone = b.act === "bien" ? 1 - b.k : b.act === "hien" ? b.k : 1;
      o.root.children.forEach((c) => c.scale.setScalar(Math.max(0.01, gone)));
      o.body.position.y = 1.65 + up; o.fire.position.y = 2.78 + up; o.fire.scale.y = gone * (1 + Math.sin(T * 13) * 0.15); o.fringe.position.y = 0.56 + up; o.fringe.rotation.z = Math.sin(T * 3) * 0.25; o.body.rotation.z = Math.sin(T * 1.7) * 0.08;
      const lift = b.act === "tha-den" ? Math.sin(b.k * Math.PI) * 0.9 : 0;
      o.hands.forEach((h, i) => { h.position.y = 1.3 + Math.sin(T * 3 + i * 2) * 0.15 + lift; h.rotation.z = (i ? -1 : 1) * (0.2 + lift * 0.5); });
    },
  },
  /* Cá Sấu Chúa: hàm dài, quàng khăn rằn. */
  "cuu-long": {
    frame: [0.95, 3.9],
    make() {
      const C = "#4fae3f"; const D = "#2f7d33"; const B = "#e9efaa";
      const plaid = paint("khan-ran", 128, 128, (x) => { x.fillStyle = "#fff"; x.fillRect(0, 0, 128, 128); x.fillStyle = "rgba(20,24,40,.62)"; for (let i = 0; i < 4; i++) { x.fillRect(i * 32, 0, 16, 128); x.fillRect(0, i * 32, 128, 16); } });
      const body = limb([
        part(sph(1, 20), C, [0, 0.75, -0.45, 0, 0, 0, [1.1, 0.8, 1.1]]), part(sph(1, 16), B, [0, 0.55, -0.2, 0, 0, 0, [0.85, 0.6, 1.0]], flat), many(5, (i) => [part(cone(0.2, 0.42, 5), D, [0, 1.52 - Math.abs(i - 1.5) * 0.09, 0.1 - i * 0.36, -0.2 - i * 0.12]), both((s) => part(cone(0.14, 0.28, 5), D, [s * 0.45, 1.38 - Math.abs(i - 1.5) * 0.09, -0.02 - i * 0.36, -0.2, 0, -s * 0.4]))]),
        part(tor(0.78, 0.2), "#fff", [0, 0.92, 0.38, 0.25, 0, 0, [1, 0.88, 1]], { map: plaid }), part(cone(0.3, 0.6, 4), "#fff", [0.42, 0.42, 0.85, Math.PI - 0.3, 0, 0.3, [1, 1, 0.4]], { map: plaid }),
        both((s) => [part(cap(0.22, 0.3), C, [s * 1.05, 0.35, 0.25, 0.7, 0, s * 0.5]), many(3, (i) => part(cone(0.07, 0.2, 5), "#fffbe6", [s * 1.18 + (i - 1) * 0.13, 0.1, 0.62, 1.4]))]),
      ]);
      const head = limb([
        part(box(1.35, 0.55, 0.95, 0.22), C, [0, 0.12, 0.2]), part(box(1.0, 0.36, 1.35, 0.16), C, [0, 0.05, 1.0]), both((s) => [part(sph(0.17, 10), D, [s * 0.26, 0.26, 1.5]), part(sph(0.07, 8), INK, [s * 0.26, 0.33, 1.6], flat), part(sph(0.34, 14), C, [s * 0.42, 0.45, 0.2]), many(4, (i) => part(cone(0.09, 0.24, 5), "#fffbe6", [s * 0.47, -0.2, 0.55 + i * 0.29, Math.PI]))]),
        eyes(0.42, 0.56, 0.42, 0.23, { lid: D, iris: "#d11a1a", white: "#fff27a" }), teeth(4, 0.75, -0.18, 1.62, 0.22, false, "#fffbe6"),
      ], 0, 1.15, 0.45);
      const jaw = limb([part(box(1.0, 0.24, 1.7, 0.1), B, [0, -0.1, 0.75]), part(box(0.7, 0.1, 1.4, 0.04), "#ff6f86", [0, 0.05, 0.72], flat), both((s) => many(4, (i) => part(cone(0.08, 0.2, 5), "#fffbe6", [s * 0.42, 0.1, 0.45 + i * 0.3])))], 0, 0.92, 0.5);
      const tail = limb([many(4, (i) => part(sph(0.5 - i * 0.1, 12), C, [0, 0.05 + i * 0.07, -0.2 - i * 0.42])), many(4, (i) => part(cone(0.15, 0.32, 5), D, [0, 0.5 - i * 0.03, -0.2 - i * 0.42, -0.4]))], 0, 0.5, -1.35);
      const root = G(body, head, jaw, tail); return { root, body, head, jaw, tail };
    },
    pose(o, b, T) {
      const wide = b.act === "vot" ? 1 - b.k * 0.4 : b.act === "met" ? 0.35 + Math.sin(T * 5) * 0.12 : 0.15;
      o.head.rotation.x = -0.22 - wide * 0.55; o.jaw.rotation.x = wide * 0.3; o.tail.rotation.y = b.act === "quat" ? Math.sin(b.k * 9) * 1.3 : Math.sin(T * 3) * 0.35;
      o.root.position.y = b.act === "vot" ? Math.sin(Math.min(1, b.k) * Math.PI) * 0.9 : 0; o.root.rotation.y += b.act === "quat" ? b.k * 6.283 : 0;
    },
  },
  /* Bạch Tuộc Vịnh: đầu tròn đội cánh buồm, xúc tu quật từ ngoài vào (hình arm()). */
  "ha-long": {
    frame: [1.5, 4.3],
    make() {
      const P = "#8d4fd6"; const L = "#b983f2"; const S = "#ffc4e4";
      const body = limb([
        part(sph(1.05, 24), P, [0, 1.45, -0.1, 0, 0, 0, [1, 1.08, 0.95]]), part(sph(0.8, 16), P, [0, 0.75, 0.05, 0, 0, 0, [1.15, 0.75, 1]]), [[-0.55, 2.15, 0.35, 0.16], [0.62, 2.0, 0.25, 0.2], [-0.8, 1.75, 0.35, 0.1], [0.2, 2.42, 0.1, 0.12]].map(([x, y, z, r]) => part(sph(r, 10), L, [x, y, z, 0, 0, 0, [1, 1, 0.6]], flat)),
        eyes(0.42, 1.42, 0.72, 0.33, { lid: "#5f2ba3", iris: "#1c1040", white: "#fff6c9" }), part(cyl(0.2, 0.26, 0.24, 14), L, [0, 0.86, 0.95, Math.PI / 2 - 0.2]), part(cyl(0.12, 0.14, 0.1, 12), INK, [0, 0.9, 1.07, Math.PI / 2 - 0.2], flat),
        part(cyl(0.05, 0.06, 1.0, 8), "#7a4a2a", [0.1, 2.85, -0.15, 0, 0, -0.12]), part(ext("buom", poly([[0, -0.4], [0, 0.45], [0.62, 0.2], [0.72, -0.35]]), 0.04, 0.02), "#e2703a", [0.5, 2.9, -0.12, 0, -0.15, -0.12]), many(2, (i) => part(box(0.62, 0.03, 0.03, 0.008), "#8a3514", [0.48, 2.78 + i * 0.22, -0.04, 0, -0.15, -0.1 + i * 0.1], flat)),
      ]);
      const arms = many(8, (i) => {
        const a = i * 0.785 + 0.39; const g = G(many(5, (j) => { const r = 0.62 + j * 0.24; return part(sph(0.34 - j * 0.05, 10), P, [0, 0.3 - j * 0.04 + (j > 3 ? 0.12 : 0), r]); }), many(4, (j) => part(sph(0.1 - j * 0.012, 8), S, [0.12, 0.42 - j * 0.05, 0.8 + j * 0.23], flat)));
        const l = limb(g); l.rotation.y = a; return l;
      });
      return { root: G(arms, body), body, arms };
    },
    pose(o, b, T) {
      const puff = b.act === "muc" ? 1 + Math.sin(b.k * Math.PI) * 0.16 : 1 + Math.sin(T * 3) * 0.02;
      o.body.scale.set(puff, b.act === "muc" ? 2 - puff : 1, puff); o.body.rotation.z = Math.sin(T * 1.8) * 0.05;
      o.arms.forEach((a, i) => { a.rotation.x = Math.sin(T * 3 + i * 1.3) * 0.12 - (b.act === "quat" ? Math.sin(b.k * Math.PI) * 0.6 : 0); });
    },
    /** Xúc tu quật vào bàn, dài n ô dọc trục z dương. */
    arm(n) {
      const P = "#8d4fd6"; const S = "#ffc4e4"; const m = Math.ceil(n * 2.4);
      return limb([many(m, (i) => { const k = i / m; return part(sph(0.46 - k * 0.24, 10), P, [Math.sin(k * 7) * 0.05, 0.4 - k * 0.14, k * (n - 0.4)]); }), many(m >> 1, (i) => { const k = (i * 2) / m; return both((s) => part(sph(0.13 - k * 0.05, 8), S, [s * (0.17 - k * 0.07), 0.76 - k * 0.3, 0.2 + k * (n - 0.5)], flat)); })]);
    },
  },
  /* Bọ Cạp Cát: hai càng, đuôi độc, đeo kính gió. */
  "mui-ne": {
    frame: [1.15, 4.3],
    make() {
      const O = "#e08a2e"; const D = "#a8561a"; const Y = "#ffd27a";
      const body = limb([
        part(sph(1, 20), O, [0, 0.72, 0, 0, 0, 0, [0.95, 0.6, 0.85]]), many(3, (i) => part(sph(1, 14), i % 2 ? O : D, [0, 0.7 + i * 0.05, -0.62 - i * 0.34, 0, 0, 0, [0.78 - i * 0.13, 0.5 - i * 0.05, 0.36]])), part(sph(1, 14), Y, [0, 0.5, 0.25, 0, 0, 0, [0.7, 0.4, 0.7]], flat),
        both((s) => [part(cyl(0.3, 0.3, 0.16, 18), "#3a2a55", [s * 0.34, 1.0, 0.72, Math.PI / 2 - 0.35]), part(cyl(0.22, 0.22, 0.1, 18), "#8af3ff", [s * 0.34, 1.03, 0.8, Math.PI / 2 - 0.35], glow), part(sph(0.1, 8), INK, [s * 0.3, 1.02, 0.86], flat), part(box(0.5, 0.13, 0.2, 0.04), D, [s * 0.36, 1.32, 0.68, 0, 0, s * 0.42]), part(cone(0.12, 0.34, 6), "#fff4d8", [s * 0.17, 0.52, 0.95, Math.PI - 0.3, 0, s * 0.2])]), part(tor(0.92, 0.05), "#3a2a55", [0, 0.98, 0.05, Math.PI / 2 - 0.2, 0, 0, [0.92, 0.75, 1]], flat),
      ]);
      const legs = both((s) => many(3, (i) => limb([part(cap(0.09, 0.45), D, [s * 0.28, 0.14, 0, 0, 0, s * 1.1]), part(cap(0.075, 0.42), D, [s * 0.62, -0.12, 0, 0, 0, -s * 0.45])], s * 0.72, 0.42, 0.25 - i * 0.42))).flat();
      const claws = both((s) => limb([part(cap(0.13, 0.4), D, [s * 0.18, 0, 0.12, 0.9, 0, s * 0.5]), part(sph(1, 14), O, [s * 0.3, 0.1, 0.62, 0, 0, 0, [0.36, 0.3, 0.42]]), part(ext(`cang${s}`, poly([[-0.14, -0.3], [0.22, -0.3], [0.32, 0.12], [0.2, 0.5], [-0.1, 0.72], [0.04, 0.34], [-0.02, 0.05]].map(([x, y]) => [x * s, y])), 0.22, 0.06), O, [s * 0.42, 0.14, 1.0, Math.PI / 2, 0, 0, 0.88]), part(ext(`cang2${s}`, poly([[-0.1, -0.3], [0.12, -0.3], [0.04, 0.05], [0.12, 0.36], [-0.12, 0.2]].map(([x, y]) => [x * s, y])), 0.22, 0.06), Y, [s * 0.1, 0.14, 0.92, Math.PI / 2, 0, 0, 0.88])], s * 0.75, 0.62, 0.4));
      const tail = limb([many(6, (i) => { const a = i * 0.42; return part(sph(0.34 - i * 0.025, 12), i % 2 ? D : O, [0, Math.sin(a) * 1.15 + i * 0.05, -Math.cos(a) * 0.75 + 0.55 - 0.55]); }), part(sph(0.33, 12), "#a83fd0", [0, 1.52, 0.68]), part(cone(0.17, 0.55, 8), "#d98bff", [0, 1.36, 1.02, 2.0])], 0, 0.75, -1.15);
      return { root: G(tail, legs, body, claws), body, legs, claws, tail };
    },
    pose(o, b, T) {
      const w = b.act === "di" ? 1 : 0.25;
      o.legs.forEach((l, i) => { l.rotation.y = Math.sin(T * 13 + i * 2.1) * 0.4 * w; }); o.body.position.y = Math.abs(Math.sin(T * 9)) * 0.05 * w;
      o.claws.forEach((c, i) => { c.rotation.y = (i ? -1 : 1) * (0.02 + Math.sin(T * 4) * 0.15 + (b.act === "goi-con" ? 0.5 * Math.sin(b.k * 12) : 0)); c.rotation.x = b.act === "goi-con" ? -0.6 : -0.1; });
      o.tail.rotation.x = b.act === "chich" ? (b.k < 0.75 ? -0.45 * b.k : 0.9) : Math.sin(T * 2) * 0.08;
    },
    /** Bọ cạp con. */
    kid: () => G(
      part(sph(0.24, 12), "#f0a84a", [0, 0.24, 0, 0, 0, 0, [1, 0.8, 1.1]]), both((s) => [part(sph(0.075, 8), "#fff", [s * 0.1, 0.36, 0.2]), part(sph(0.04, 6), INK, [s * 0.1, 0.36, 0.26], flat), part(sph(1, 8), "#e08a2e", [s * 0.28, 0.2, 0.26, 0, 0, 0, [0.11, 0.09, 0.15]]), many(2, (i) => part(cap(0.03, 0.14), "#a8561a", [s * 0.27, 0.12, 0.02 - i * 0.16, 0, 0, s * 0.9]))]),
      many(4, (i) => { const a = i * 0.6; return part(sph(0.1 - i * 0.012, 8), i % 2 ? "#a8561a" : "#f0a84a", [0, 0.3 + Math.sin(a) * 0.32, -0.24 - Math.cos(a) * 0.12]); }), part(cone(0.07, 0.18, 6), "#c86bf0", [0, 0.68, -0.12, 1.4]),
    ),
  },
  /* Người Đá Rêu: đá tảng phủ rêu, thắt lưng thổ cẩm. */
  "tay-bac": {
    make() {
      const R = "#9aa3ad"; const D = "#6f7985"; const M = "#5fae3e";
      const weave = paint("tho-cam", 256, 64, (x) => { x.fillStyle = "#20244a"; x.fillRect(0, 0, 256, 64); ["#ff5a5a", "#ffd23f", "#4fd0a0", "#ff8fc0"].forEach((c, i) => { for (let k = 0; k < 2; k++) { const X = (i + k * 4) * 32 + 16; x.beginPath(); x.moveTo(X, 10); x.lineTo(X + 14, 32); x.lineTo(X, 54); x.lineTo(X - 14, 32); x.closePath(); x.fillStyle = c; x.fill(); x.fillStyle = "#fff"; x.fillRect(X - 3, 29, 6, 6); } }); line(x, [[0, 3], [256, 3]], "#ff5a5a", 6); line(x, [[0, 61], [256, 61]], "#ff5a5a", 6); });
      const rock = (r, c, at, s = 1) => part(new THREE.IcosahedronGeometry(r, 1), c, [...at, s]);
      const body = limb([
        rock(1, R, [0, 1.35, 0, 0.2, 0.4, 0], [1.12, 0.85, 0.85]), rock(0.62, R, [0, 0.72, 0, 0, 0.8, 0], [1.1, 0.7, 0.95]), part(cyl(0.72, 0.68, 0.26, 20), "#fff", [0, 0.78, 0.02], { map: weave }),
        part(sph(1, 12), M, [0, 2.02, -0.12, 0, 0, 0, [1.0, 0.26, 0.72]]), many(5, (i) => part(sph(0.17, 8), M, [(i - 2) * 0.4, 1.86 - Math.abs(i - 2) * 0.07, 0.5 - Math.abs(i - 2) * 0.12, 0, 0, 0, [1, 0.8 + (i % 2) * 0.7, 0.6]])), line3([[-0.5, 1.45, 0.82], [-0.32, 1.25, 0.86], [-0.42, 1.08, 0.82]]), line3([[0.55, 1.6, 0.76], [0.42, 1.42, 0.84]]),
      ]);
      const head = limb([
        rock(0.62, R, [0, 0, 0, 0.3, 0.2, 0], [1.1, 0.92, 0.95]), both((s) => [part(box(0.32, 0.2, 0.1, 0.04), INK, [s * 0.27, 0.03, 0.54, -0.1]), part(box(0.22, 0.12, 0.1, 0.03), "#6bffd0", [s * 0.27, 0.03, 0.58, -0.1], glow), part(box(0.5, 0.2, 0.3, 0.06), D, [s * 0.28, 0.24, 0.48, 0, 0, s * 0.35])]), part(box(0.62, 0.2, 0.2, 0.05), D, [0, -0.3, 0.5]), many(4, (i) => part(box(0.1, 0.12, 0.08, 0.02), "#dfe6ee", [(i - 1.5) * 0.14, -0.2, 0.6], flat)),
        part(sph(1, 10), M, [0, 0.5, -0.08, 0, 0, 0, [0.58, 0.2, 0.5]]), part(cyl(0.06, 0.08, 0.35, 7), "#7a4a2a", [0.12, 0.75, -0.05, 0, 0, -0.12]), part(sph(0.27, 10), "#3f8f35", [0.16, 1.05, -0.05]), part(sph(0.18, 10), "#58b045", [-0.04, 0.95, 0.03]), part(sph(0.06, 8), "#ff5a7a", [0.26, 1.1, 0.2], flat),
      ], 0, 2.12, 0.42);
      const arm = (s) => limb([rock(0.42, R, [s * 0.12, -0.1, 0, 0, s, 0]), part(sph(0.3, 10), M, [s * 0.12, 0.24, -0.05, 0, 0, 0, [1.1, 0.5, 1]]), rock(0.33, D, [s * 0.28, -0.6, 0.12, 0.5, 0, 0]), rock(0.5, R, [s * 0.3, -1.02, 0.3, 0.2, s * 0.6, 0]), many(3, (i) => part(box(0.17, 0.2, 0.16, 0.05), D, [s * 0.3 + (i - 1) * 0.22, -1.12, 0.74]))], s * 1.12, 1.62, 0.05);
      const leg = (s) => limb([rock(0.4, D, [0, 0, 0, 0, s, 0], [1, 1.1, 1]), part(box(0.66, 0.3, 0.76, 0.1), R, [0, -0.22, 0.1])], s * 0.48, 0.38, 0);
      const arms = [arm(-1), arm(1)]; const legs = [leg(-1), leg(1)];
      return { root: G(legs, body, arms, head), body, head, arms, legs };
    },
    pose(o, b, T) {
      const air = b.act === "nhay"; const s = b.act === "di" ? Math.sin(T * 7) : 0;
      o.arms.forEach((a, i) => { a.rotation.x = air ? -2.5 : b.act === "dam" ? -2.6 + b.k * 3 : b.act === "nghi" ? 0.25 + Math.sin(T * 5) * 0.05 : (i ? s : -s) * 0.5; });
      o.legs.forEach((l, i) => { l.rotation.x = (i ? -s : s) * 0.4; }); o.head.rotation.z = Math.sin(T * 2) * 0.05; o.head.position.y = 2.12 - (b.act === "nghi" ? 0.12 : 0); o.body.position.y = Math.sin(T * 3) * 0.02;
    },
  },
};
/** Vết nứt trên đá. */
function line3(pts) { return pts.slice(1).map((p, i) => { const q = pts[i]; const dx = p[0] - q[0]; const dy = p[1] - q[1]; return part(box(0.05, Math.hypot(dx, dy) + 0.04, 0.06, 0.01), "#4a525e", [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, 0, 0, -Math.atan2(dx, dy)], flat); }); }

export { BOSS };
