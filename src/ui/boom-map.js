/*
 * Các bản đồ của Đặt Boom: sàn, gạch, tường và cảnh vật chung quanh. Tên và kiểu xếp tường ở MAPS trong ../game/boom-config.js, hai bên cùng khóa.
 *
 * Mỗi bản đồ: sky màu nền xa, shade màu bóng dưới chân, sun và air ánh sáng, rail màu bệ và lan can, tile vẽ một ô sàn,
 * blocks 3 loại gạch và 2 loại tường, around cảnh chung quanh, sea mặt nước hoặc mặt đất.
 * Để người chơi nhìn là biết: tường luôn là vật nặng bằng đá hoặc kim loại, gạch luôn là đồ nhẹ dễ vỡ.
 */
import * as THREE from "three";
import { INK, G, bowl, box, cone, cyl, disc, dome, geo, line, part, slab, sph, tex, toon, tor } from "./boom-hinh.js";

/* ── Đồ dùng chung ── */
const crate = (draw, c) => toon({ map: tex(128, 128, (x) => { x.scale(0.5, 0.5); x.fillStyle = c; x.fillRect(0, 0, 256, 256); draw(x); }) });
const luck = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647; // ngẫu nhiên nhưng lần nào cũng ra một cảnh
/** Rải vật quanh bàn đấu theo lưới, chừa bàn ra. f(x, z, R) trả về các khối. */
function scatter(seed, hw, hh, dx, dz, gapX, gapZ, f) {
  const R = luck(seed); const out = [];
  for (let i = -10; i <= 10; i++) for (let j = -9; j <= 9; j++) { const x = i * dx + (R() - 0.5) * dx * 0.5; const z = j * dz + (R() - 0.5) * dz * 0.4; if (Math.abs(x) > hw + 10 || Math.abs(z) > hh + 9 || (Math.abs(x) < hw + gapX && Math.abs(z) < hh + gapZ)) continue; out.push(f(x, z, R)); }
  return out;
}
const at = (x, y, z, ry, s, ...a) => { const g = G(...a); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); return g; };
const pick = (R, list) => list[Math.floor(R() * list.length)];
/** Mặt nước hoặc mặt đất trải rộng quanh bàn. */
const plain = (y, px, rep, draw) => { const t = tex(px, px, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); const m = new THREE.Mesh(new THREE.PlaneGeometry(110, 110).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t })); m.position.y = y; return m; };
const square = (x, c, px, edge) => { x.fillStyle = c; x.fillRect(0, 0, px, px); if (edge) { x.strokeStyle = edge; x.lineWidth = 3; x.strokeRect(0, 0, px, px); } };
const gable = (w, d, h) => geo(`mai${w},${d},${h}`, () => { const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [0, h]].map((p) => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g; });
const palm = (x, y, z, s, R) => at(x, y, z, R() * 6, s,
  [0, 1, 2, 3].map((i) => part(cyl(0.13 - i * 0.012, 0.16 - i * 0.012, 0.75, 8), i % 2 ? "#a9743f" : "#bb8449", [i * i * 0.05, 0.35 + i * 0.68, 0, 0, 0, -0.08 * i])),
  [0, 1, 2, 3, 4, 5, 6].map((i) => { const a = i * 0.898; return part(sph(1, 8), i % 2 ? "#2fae5c" : "#1f8f4c", [0.5 + Math.cos(a) * 0.72, 2.72, Math.sin(a) * 0.72, 0, -a, -0.36, [0.85, 0.09, 0.27]]); }),
  [[0.62, 0.1], [0.4, 0.16], [0.5, -0.16]].map(([a, b]) => part(sph(0.14, 8), "#7a4a22", [a, 2.52, b])));
const boat = (x, y, z, ry, s, c, load, roof) => at(x, y, z, ry, s,
  part(sph(1, 10), c, [0, 0.12, 0, 0, 0, 0, [1.7, 0.42, 0.58]]), part(sph(1, 10), "#5a3517", [0, 0.3, 0, 0, 0, 0, [1.45, 0.3, 0.42]], { bare: true }),
  load && [-0.75, -0.45, -0.15].flatMap((a) => [-0.16, 0.16].map((b) => part(sph(0.18, 6), load, [a, 0.6, b]))),
  roof && part(geo("mui", () => new THREE.CylinderGeometry(0.5, 0.5, 1.05, 12, 1, false, 0, Math.PI)), roof, [0.6, 0.45, 0, 0, 0, Math.PI / 2]));

/* ── Sân thượng ── */
const roof = {
  sky: "#143a78", shade: "#12305f", sun: ["#fff", 2.5], air: ["#dbe8ff", 1.05], rail: ["#5b8fd0", "#dce9fc"],
  tile(x, c, r, k, px) { square(x, (r + c) % 2 ? "#a9d0fb" : "#bfdefe", px, "#5f97d8"); if (k < 0.16) line(x, [[22, 30], [38, 44], [34, 58]], "#6da3df", 4); },
  blocks() {
    const card = [crate((x) => { x.fillStyle = "#cf9450"; x.fillRect(0, 190, 256, 66); x.fillStyle = "#f5d9a4"; x.fillRect(100, 0, 56, 96); line(x, [[100, 0], [100, 96], [156, 96], [156, 0]], INK, 6); for (const X of [178, 212]) { line(x, [[X, 214], [X, 160], [X - 12, 174]], INK, 9); line(x, [[X, 160], [X + 12, 174]], INK, 9); } }, "#e0a763"),
      crate((x) => { x.fillStyle = "#f9e3b6"; x.fillRect(100, 0, 56, 256); line(x, [[100, 0], [100, 256]], INK, 6); line(x, [[156, 0], [156, 256]], INK, 6); line(x, [[0, 128], [100, 128]], INK, 6); line(x, [[156, 128], [256, 128]], INK, 6); }, "#edbb7a")];
    const beer = [crate((x) => { for (const [f, w, h, dx, dy] of [[INK, 42, 72, 24, 40], ["#c96a00", 28, 47, 31, 58]]) { x.fillStyle = f; for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) x.fillRect(dx + i * 54, dy + r * 100, w, h); } }, "#ff9d1c"), crate(() => {}, "#7a3f00")];
    const ac = [crate((x) => { for (let i = 0; i < 5; i++) line(x, [[30, 66 + i * 34], [226, 66 + i * 34]], "#8ea3c4", 12); }, "#dbe6f7"),
      crate((x) => { disc(x, 128, 128, 98, "#9fb3d1", INK, 10); x.fillStyle = "#31456b"; for (let i = 0; i < 5; i++) { x.save(); x.translate(128, 128); x.rotate(i * 1.257); x.beginPath(); x.ellipse(0, -50, 22, 42, 0.35, 0, 7); x.fill(); x.restore(); } disc(x, 128, 128, 22, "#eef4ff", INK, 8); for (const r of [54, 78]) disc(x, 128, 128, r, null, "rgba(10,13,24,.55)", 4); }, "#eef4ff")];
    const nine = [-0.25, 0, 0.25].flatMap((x) => [-0.25, 0, 0.25].map((z) => [x, z]));
    const plank = "#ffffff";
    return {
      bricks: [
        G(part(box(0.86, 0.74, 0.86, 0.05), plank, [0, 0.37, 0], { map: card })),
        G(part(box(0.86, 0.56, 0.86), plank, [0, 0.28, 0], { map: beer }), nine.map(([x, z], i) => part(cyl(0.095, 0.105, 0.2, 8), i % 4 ? "#38c172" : "#4b93e6", [x, 0.62, z]))),
        G(part(box(0.88, 0.42, 0.88, 0.07), "#f4f8ff", [0, 0.21, 0]), part(box(0.72, 0.06, 0.72, 0.02), "#6b4423", [0, 0.41, 0], { bare: true }), [[-0.22, -0.2, 0.22], [0.2, -0.22, 0.25], [0, 0.04, 0.29], [-0.24, 0.24, 0.2], [0.25, 0.22, 0.22]].map(([x, z, r], i) => part(sph(1, 10), i % 2 ? "#2fbf71" : "#1f9d5b", [x, 0.52 + r * 0.5, z, 0, 0, 0, r])), [[0.06, 0.9, 0.2], [-0.2, 0.74, 0.38], [0.3, 0.8, 0.34]].map((a) => part(sph(0.07, 6), "#ff5a4d", a))),
      ],
      walls: [
        G([-0.24, 0.24].flatMap((x) => [-0.24, 0.24].map((z) => part(box(0.12, 0.2, 0.12, 0.02), "#7d8daa", [x, 0.1, z]))), part(cyl(0.41, 0.41, 0.72, 24), "#1f6fe0", [0, 0.54, 0]), [0.32, 0.54, 0.76].map((y) => part(cyl(0.435, 0.435, 0.07, 24), "#3e8df5", [0, y, 0])), part(bowl("nap", [[0.41, 0], [0.36, 0.06], [0.2, 0.14], [0, 0.16]]), "#4b9bff", [0, 0.9, 0]), part(cyl(0.15, 0.15, 0.1, 16), "#0b4bab", [0, 1.08, 0])),
        G(part(box(0.92, 0.88, 0.92, 0.07), plank, [0, 0.44, 0], { map: ac })),
      ],
    };
  },
  around: (hw, hh) => scatter(7, hw, hh, 3.9, 3.7, 2.9, 2.6, (x, z, R) => {
    const t = 3 + R() * 2.5; const bw = 2.6 + R() * 0.7; const d = 2.4 + R() * 0.6; const top = -8 + t;
    return [part(slab(bw, t, d), pick(R, ["#1c4a94", "#235aae", "#173f82", "#2a66bd", "#153873"]), [x, top - t / 2, z]), part(slab(bw * 0.84, 0.1, d * 0.84), "#3a78c8", [x, top + 0.02, z]),
      R() > 0.35 && part(cyl(0.36, 0.36, 0.7, 14), "#a9c8f0", [x + 0.5, top + 0.4, z - 0.3]), R() > 0.4 && part(slab(0.9, 0.6, 0.8), pick(R, ["#b87a2c", "#a9c0e0", "#2b8a62"]), [x - 0.6, top + 0.3, z + 0.3])];
  }),
};

/* ── Chợ nổi ── */
const market = {
  sky: "#1a8f96", shade: "#4a2c10", sun: ["#fff6e0", 2.5], air: ["#e6f5ff", 1.05], rail: ["#7a4a22", "#c98a4b"],
  tile(x, c, r, k, px) {
    x.fillStyle = (r + c) % 2 ? "#e2b374" : "#d6a363"; x.fillRect(0, 0, px, px);
    for (let i = 0; i < 3; i++) { x.fillStyle = "#a87238"; x.fillRect(0, i * 32, px, 3); disc(x, i === 1 ? 84 : 10, i * 32 + 17, 3, "#8a5a28"); }
    if (k < 0.25) line(x, [[24, 48 + k * 40], [62, 50 + k * 40]], "#bb8445", 4);
    x.fillStyle = "#a87238"; x.fillRect((r % 2) * 48, 0, 3, px);
  },
  blocks() {
    const slats = [crate((x) => { for (let i = 0; i < 3; i++) { x.fillStyle = i % 2 ? "#c98544" : "#dd9c57"; x.fillRect(0, 12 + i * 82, 256, 66); line(x, [[0, 12 + i * 82], [256, 12 + i * 82]], INK, 6); line(x, [[0, 78 + i * 82], [256, 78 + i * 82]], INK, 6); } for (const X of [30, 226]) line(x, [[X, 0], [X, 256]], "#8a5423", 22); }, "#5a3517"), crate(() => {}, "#5a3517")];
    const five = [[-0.22, -0.2], [0.2, -0.22], [0, 0.02], [-0.22, 0.24], [0.23, 0.22]];
    return {
      bricks: [
        G(part(box(0.86, 0.56, 0.86, 0.04), "#fff", [0, 0.28, 0], { map: slats }), five.map(([x, z], i) => [part(sph(0.21, 8), i % 2 ? "#ff9a1f" : "#ffb52e", [x, 0.62 + (i === 2 ? 0.1 : 0), z]), i === 2 && part(cone(0.07, 0.16, 6), "#2f9e4f", [x, 0.95, z, 0, 0, 0.4])])),
        G(part(cyl(0.43, 0.33, 0.46, 16), "#e8c07a", [0, 0.23, 0]), part(cyl(0.415, 0.39, 0.09, 16), "#b9853f", [0, 0.24, 0], { bare: true }), part(tor(0.42, 0.05), "#c9954b", [0, 0.47, 0, Math.PI / 2]), five.map(([x, z], i) => [part(sph(0.18, 8), "#ec3f7f", [x * 0.85, 0.56 + (i === 2 ? 0.1 : 0), z * 0.85]), part(cone(0.06, 0.16, 6), "#6fce5a", [x * 0.85, 0.76 + (i === 2 ? 0.1 : 0), z * 0.85, 0.3, 0, 0.3])])),
        G(part(bowl("chum", [[0.24, 0], [0.4, 0.22], [0.42, 0.42], [0.28, 0.64], [0.27, 0.72]]), "#a5512a", [0, 0, 0]), part(tor(0.415, 0.03), "#d98a4d", [0, 0.4, 0, Math.PI / 2], { bare: true }), part(cyl(0.3, 0.32, 0.07, 16), "#e8c07a", [0, 0.75, 0]), part(sph(0.08, 8), "#b9853f", [0, 0.82, 0])),
      ],
      walls: [
        G(part(cyl(0.43, 0.43, 0.94, 20), "#1f8a99", [0, 0.47, 0]), [0.1, 0.36, 0.62, 0.88].map((y) => part(cyl(0.455, 0.455, 0.07, 20), "#4fc0c9", [0, y, 0])), part(cyl(0.36, 0.36, 0.03, 20), "#156975", [0, 0.95, 0], { bare: true }), part(cyl(0.09, 0.09, 0.06, 10), "#dff6f7", [0.16, 0.98, 0.08])),
        G(part(box(0.92, 0.3, 0.92, 0.06), "#8b9bb0", [0, 0.15, 0]), part(cyl(0.33, 0.38, 0.8, 14), "#a9b8ca", [0, 0.6, 0]), [0.55, 0.7].map((y) => part(tor(0.36, 0.06), "#f0d9a4", [0, y, 0, Math.PI / 2])), part(cyl(0.44, 0.44, 0.16, 14), "#8b9bb0", [0, 1.02, 0])),
      ],
    };
  },
  around: (hw, hh) => scatter(11, hw, hh, 3.9, 3.1, 2.3, 2.1, (x, z, R) => {
    const k = R(); const y = -1.35;
    if (k < 0.62) return boat(x, y, z, Math.PI / 2 + (R() - 0.5) * 0.9 + (R() > 0.5 ? Math.PI : 0), 1.15, pick(R, ["#b0602c", "#2b7a9b", "#8a4a1e", "#c2453a"]), pick(R, ["#ff9a1f", "#ec3f7f", "#8fd14a", "#ffd84d", null]), R() > 0.35 && pick(R, ["#e8c07a", "#d6a363"]));
    if (k < 0.84) return [0, 1, 2, 3].map((i) => { const a = x + (R() - 0.5) * 2.6; const b = z + (R() - 0.5) * 2; return [part(cyl(0.42, 0.42, 0.05, 12), i % 2 ? "#3fae5a" : "#57c46d", [a, y + 0.05, b]), i === 0 && [0, 1, 2, 3, 4].map((q) => part(sph(1, 6), "#ff9ac4", [a + Math.cos(q * 1.257) * 0.13, y + 0.2, b + Math.sin(q * 1.257) * 0.13, 0, 0, 0, [0.11, 0.18, 0.11]]))]; });
    return z < hh ? at(x, y, z, 0, 1, [-0.9, 0.9].flatMap((a) => [-0.7, 0.7].map((b) => part(slab(0.14, 1.2, 0.14), "#5a3517", [a, 0.3, b]))), part(slab(2.3, 0.14, 1.9), "#c98a4b", [0, 0.9, 0]), part(slab(1.7, 0.9, 1.3), pick(R, ["#f2cf8a", "#7cc7d6", "#f0a68a"]), [0, 1.4, -0.1]), part(gable(2.3, 1.8, 0.8), pick(R, ["#b0522c", "#8a5a28"]), [0, 1.85, -0.1])) : null;
  }),
  sea: () => plain(-1.3, 256, 14, (x) => { x.fillStyle = "#27a7a8"; x.fillRect(0, 0, 256, 256); for (const [a, b, w] of [[30, 40, 70], [150, 90, 60], [60, 150, 50], [170, 205, 60], [20, 225, 40]]) { x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + w / 4, b - 12, a + w / 2, b); x.quadraticCurveTo(a + (w * 3) / 4, b + 12, a + w, b); x.strokeStyle = "#5fd0cb"; x.lineWidth = 6; x.stroke(); } }),
};

/* ── Phố đèn lồng ── */
const LAMPS = ["#ff4d4d", "#ffb52e", "#ff7ac0", "#7d6bff", "#3fd0b6"];
const lamp = (x, y, z, s, c) => at(x, y, z, 0, s, part(sph(0.3, 12), c, [0, 0, 0, 0, 0, 0, [1, 0.85, 1]], { basic: true }), [0.25, -0.25].map((a) => part(cyl(0.14, 0.14, 0.08, 10), "#ffd84d", [0, a, 0])), part(cyl(0.03, 0.05, 0.2, 6), "#ff4d4d", [0, -0.38, 0]));
const lantern = {
  sky: "#1c1440", shade: "#1d1238", sun: ["#ffe6c2", 2.05], air: ["#cdbdff", 1.25], rail: ["#4a2f6b", "#8d6bb8"],
  tile(x, c, r, k, px) {
    square(x, (r + c) % 2 ? "#b9a3d8" : "#c9b5e4", px, "#8468ad");
    x.strokeStyle = "#a48ac8"; x.lineWidth = 3; x.strokeRect(12, 12, px - 24, px - 24);
    if (k < 0.2) disc(x, 48, 48, 11, "#ffd9a0"); else if (k < 0.3) line(x, [[30, 60], [48, 40], [66, 58]], "#9b80c2", 4);
  },
  blocks() {
    const silk = [crate((x) => { x.fillStyle = "#ffd84d"; x.fillRect(0, 104, 256, 40); line(x, [[0, 104], [256, 104]], INK, 6); line(x, [[0, 144], [256, 144]], INK, 6); disc(x, 128, 124, 34, "#ffd84d", INK, 7); disc(x, 128, 124, 12, "#e0457f"); }, "#e0457f"), crate((x) => { x.fillStyle = "#ffd84d"; x.fillRect(108, 0, 40, 256); x.fillRect(0, 108, 256, 40); for (const v of [108, 148]) { line(x, [[v, 0], [v, 256]], INK, 6); line(x, [[0, v], [256, v]], INK, 6); } }, "#f0659a")];
    const tiles = [0, 1, 2].map((i) => part(cyl(0.4 - i * 0.1, 0.68 - i * 0.14, 0.17, 4), i % 2 ? "#3d4a86" : "#5163a8", [0, 0.74 + i * 0.14, 0, 0, Math.PI / 4, 0]));
    const yellow = [crate((x) => { x.fillStyle = "#7a4a22"; x.fillRect(80, 66, 96, 190); x.fillStyle = "#ffe9a8"; x.fillRect(94, 80, 30, 80); x.fillRect(132, 80, 30, 80); x.strokeStyle = INK; x.lineWidth = 7; x.strokeRect(80, 66, 96, 194); }, "#f7bd3e"), crate(() => {}, "#d99a22")];
    return {
      bricks: [
        G(part(cyl(0.2, 0.26, 0.12, 12), "#7a4a22", [0, 0.06, 0]), part(sph(0.42, 14), "#ff4242", [0, 0.48, 0, 0, 0, 0, [1, 0.86, 1]]), [0, 1, 2, 3].map((i) => part(tor(0.42, 0.018), "#ffb52e", [0, 0.48, 0, 0, i * 0.785, 0, [1, 0.86, 1]], { bare: true })), part(cyl(0.19, 0.19, 0.1, 12), "#ffd84d", [0, 0.86, 0])),
        G(part(box(0.84, 0.72, 0.84, 0.05), "#fff", [0, 0.36, 0], { map: silk })),
        G(part(bowl("binh", [[0.2, 0], [0.38, 0.2], [0.38, 0.4], [0.16, 0.66], [0.15, 0.76], [0.24, 0.86]]), "#f4f8ff", [0, 0, 0]), [0.2, 0.42].map((y) => part(tor(0.375, 0.035), "#2c62d8", [0, y, 0, Math.PI / 2], { bare: true })), [0, 1, 2, 3, 4, 5].map((i) => part(sph(0.07, 6), "#2c62d8", [Math.cos(i * 1.047) * 0.37, 0.31, Math.sin(i * 1.047) * 0.37], { bare: true })), [[-0.1, 1, 0.3], [0.12, 1.04, -0.25], [0.02, 1.1, 0]].map(([x, y, a]) => part(sph(0.12, 8), a ? "#ff9ac4" : "#ffd84d", [x, y, 0]))),
      ],
      walls: [
        G(part(box(0.9, 0.68, 0.9, 0.04), "#fff", [0, 0.34, 0], { map: yellow }), tiles),
        G(part(box(0.92, 0.22, 0.92, 0.05), "#8e8aa8", [0, 0.11, 0]), part(cyl(0.2, 0.26, 0.4, 8), "#a9a5c4", [0, 0.4, 0]), part(box(0.56, 0.34, 0.56, 0.04), "#c4c0dc", [0, 0.72, 0]), part(box(0.6, 0.18, 0.3, 0.02), "#ffd84d", [0, 0.72, 0], { basic: true, bare: true }), part(box(0.3, 0.18, 0.6, 0.02), "#ffd84d", [0, 0.72, 0], { basic: true, bare: true }), part(cyl(0.16, 0.56, 0.24, 4), "#8e8aa8", [0, 1, 0, 0, Math.PI / 4, 0])),
      ],
    };
  },
  around(hw, hh) {
    const R = luck(5); const out = [];
    // Dây đèn lồng dọc hai bên và phía sau.
    for (const k of [-1, 1]) for (let i = 0; i <= 4; i++) { const z = -hh + (i * hh * 2) / 4; out.push(part(cyl(0.07, 0.09, 2, 8), "#5b3a80", [k * (hw + 0.75), 0.6, z]), lamp(k * (hw + 0.75), 1.45, z + 0.12, 1, LAMPS[(i + (k > 0 ? 2 : 0)) % 5])); }
    for (let x = -hw + 0.8, i = 0; x < hw; x += 1.7, i++) out.push(lamp(x, 0.95 + Math.sin(i * 1.9) * 0.12, -hh - 1.05, 0.95, LAMPS[i % 5]));
    return [out, scatter(23, hw, hh, 4.3, 4.6, 3.2, 3.4, (x, z) => {
      const low = z > hh ? -5 : -3.4; const w = 3 + R() * 0.6; const t = 2 + R() * 0.8; const top = low + t;
      return [part(slab(w, t + 3, 2.6), pick(R, ["#e8a838", "#d98f2e", "#f0b94e", "#c97a3a"]), [x, top - (t + 3) / 2, z]), part(gable(w + 0.5, 3, 1.1), pick(R, ["#5d2f45", "#6e3a4a", "#4c2a4f"]), [x, top, z]),
        [-0.8, 0.8].map((a) => part(slab(0.5, 0.7, 0.06), "#ffe08a", [x + a, top - 0.9, z + 1.33], { basic: true })), lamp(x, top - 0.45, z + 1.6, 0.9, pick(R, LAMPS))];
    })];
  },
};

/* ── Đồng quê ── */
const village = {
  sky: "#4f9a3f", shade: "#2c5a24", sun: ["#fff8dc", 2.5], air: ["#eaf7ff", 1.05], rail: ["#8a5a2e", "#e0b56e"],
  tile(x, c, r, k, px) {
    square(x, (r + c) % 2 ? "#a4db6c" : "#b4e57c", px, null);
    const g = (a, b, col) => { for (const d of [-7, 0, 7]) line(x, [[a + d * 0.4, b], [a + d, b - 13 - (d ? 0 : 4)]], col, 4); };
    if (k < 0.4) g(20 + k * 120, 40 + k * 90, "#7fbf4a");
    if (k > 0.86) { const [a, b] = [30 + (k - 0.86) * 260, 58]; for (let i = 0; i < 5; i++) disc(x, a + Math.cos(i * 1.257) * 7, b + Math.sin(i * 1.257) * 7, 5, k > 0.93 ? "#fff" : "#ffd0e6"); disc(x, a, b, 4, "#ffc22e"); }
  },
  blocks() {
    const straw = [crate((x) => { for (let i = 0; i < 26; i++) { const a = (i * 67) % 256; const b = (i * 43) % 256; line(x, [[a, b], [a + 26, b + ((i % 3) - 1) * 7]], i % 2 ? "#d99a1f" : "#ffe27a", 6); } for (const X of [66, 190]) { line(x, [[X, 0], [X, 256]], INK, 24); line(x, [[X, 0], [X, 256]], "#c2453a", 13); } }, "#f5c13d"), crate((x) => { for (let i = 0; i < 22; i++) { const a = (i * 71) % 256; const b = (i * 37) % 256; line(x, [[a, b], [a + 22, b + 8]], i % 2 ? "#e5a828" : "#ffeb9a", 6); } for (const X of [66, 190]) { line(x, [[X, 0], [X, 256]], INK, 24); line(x, [[X, 0], [X, 256]], "#c2453a", 13); } }, "#fbd35a")];
    const well = [crate((x) => { for (let r = 0; r < 4; r++) for (let i = -1; i < 4; i++) { x.fillStyle = (i + r) % 2 ? "#a9b3bd" : "#95a0ac"; x.fillRect(i * 72 + (r % 2) * 36 + 3, r * 64 + 3, 66, 58); } }, "#4b5560")];
    return {
      bricks: [
        G(part(box(0.88, 0.7, 0.86, 0.1), "#fff", [0, 0.35, 0], { map: straw })),
        G(part(cyl(0.43, 0.33, 0.4, 16), "#d9a55a", [0, 0.2, 0]), part(tor(0.42, 0.05), "#a8742f", [0, 0.41, 0, Math.PI / 2]), [[-0.18, -0.16], [0.2, -0.12], [-0.02, 0.2]].map(([x, z], i) => [part(sph(0.23, 10), "#8fdc5a", [x, 0.54, z]), part(sph(0.17, 8), "#c9f59a", [x, 0.65, z], { bare: true }), i === 2 && part(cone(0.09, 0.36, 8), "#ff8a2b", [0.24, 0.62, 0.22, 0.9, 0, -0.6])])),
        G([[-0.2, 0.22, -0.1, 0.24], [0.21, 0.21, -0.08, 0.22], [0.02, 0.23, 0.2, 0.25], [0.01, 0.55, 0.02, 0.23]].map(([x, y, z, r], i) => [[0, 1, 2, 3, 4, 5].map((q) => part(sph(1, 8), q % 2 ? "#ff8a2b" : "#ff9d42", [x + Math.cos(q * 1.047) * r * 0.42, y, z + Math.sin(q * 1.047) * r * 0.42, 0, 0, 0, [r * 0.62, r * 0.82, r * 0.62]])), part(cyl(0.03, 0.05, 0.12, 6), "#3f8f3a", [x, y + r * 0.85, z, 0.2, 0, i % 2 ? 0.3 : -0.3])])),
      ],
      walls: [
        G(part(cyl(0.45, 0.45, 0.62, 18), "#fff", [0, 0.31, 0], { map: well[0] }), part(tor(0.4, 0.09), "#c4ccd4", [0, 0.64, 0, Math.PI / 2]), part(cyl(0.34, 0.34, 0.02, 18), "#1d5f8f", [0, 0.6, 0], { bare: true }), [-0.4, 0.4].map((x) => part(slab(0.09, 0.62, 0.09), "#8a5a2e", [x, 0.92, 0])), part(cyl(0.06, 0.06, 0.9, 8), "#a8742f", [0, 1.2, 0, 0, 0, Math.PI / 2])),
        G(part(sph(1, 8), "#8d97a3", [0, 0.36, 0, 0.2, 0.5, 0, [0.47, 0.52, 0.45]]), part(sph(1, 7), "#a5afba", [0.2, 0.24, 0.22, 0, 0.3, 0.3, [0.26, 0.28, 0.24]]), part(dome(0.4, 1), "#57a844", [-0.03, 0.55, -0.04, 0.05, 0, 0.1]), part(sph(0.05, 6), "#fff", [0.1, 0.96, 0.1], { bare: true }), part(sph(0.05, 6), "#ffd0e6", [-0.14, 0.94, 0], { bare: true })),
      ],
    };
  },
  around: (hw, hh) => scatter(31, hw, hh, 4.3, 3.6, 2.7, 2.3, (x, z, R) => {
    const k = R(); const y = -1.5; const front = z > hh;
    if (k < 0.42) return at(x, y, z, 0, 1, part(slab(4, 0.25, 3.3), "#7a5a2e", [0, 0, 0]), part(slab(3.7, 0.1, 3), pick(R, ["#7ecb4d", "#94d957", "#e0c94a"]), [0, 0.12, 0], { bare: true }), [-1.4, -0.7, 0, 0.7, 1.4].flatMap((a) => [-1, 0, 1].map((b) => part(cone(0.16, 0.45, 5), "#4fa336", [a, 0.35, b]))));
    if (k < 0.62 && !front) return palm(x, y, z, 1.25, R);
    if (k < 0.74 && !front) return at(x, y, z, (R() - 0.5) * 0.5, 1, part(slab(2.3, 1.1, 1.7), "#f1dfb4", [0, 0.55, 0]), part(slab(0.5, 0.8, 0.06), "#7a4a22", [0.3, 0.4, 0.87]), part(gable(3, 2.4, 1.2), "#c99a44", [0, 1.05, 0]));
    if (k < 0.86) return at(x, y, z, 0, 1, part(cone(1, 1.5, 12), "#f0c04a", [0, 0.7, 0]), part(cone(0.6, 0.9, 12), "#fbd772", [0, 1.15, 0]), part(cyl(0.05, 0.05, 0.6, 6), "#7a4a22", [0, 1.7, 0]));
    return [0, 1, 2].map((i) => part(sph(1, 9), i % 2 ? "#3f9a3f" : "#57b44a", [x + (i - 1) * 0.75, y + 0.4, z + (i % 2) * 0.4, 0, 0, 0, [0.7, 0.6, 0.65]]));
  }),
  sea: () => plain(-1.55, 256, 16, (x) => { x.fillStyle = "#7cc452"; x.fillRect(0, 0, 256, 256); for (const [a, b] of [[40, 60], [170, 40], [110, 140], [210, 190], [50, 220]]) for (const d of [-9, 0, 9]) line(x, [[a + d * 0.4, b], [a + d, b - 20]], "#5da83a", 6); }),
};

/* ── Bãi biển ── */
const other = (c) => (c === "#ffb52e" ? "#2f8fe0" : "#ffb52e");
const beach = {
  sky: "#1f9fd6", shade: "#8a6a35", sun: ["#fffbe8", 2.5], air: ["#e8f6ff", 1.1], rail: ["#c99a56", "#fff3d6"],
  tile(x, c, r, k, px) {
    square(x, (r + c) % 2 ? "#ffe3a3" : "#ffecb8", px, null);
    x.beginPath(); x.moveTo(8, 30 + k * 24); x.quadraticCurveTo(30, 18 + k * 24, 50, 30 + k * 24); x.quadraticCurveTo(70, 42 + k * 24, 90, 30 + k * 24); x.strokeStyle = "#f2cd80"; x.lineWidth = 4; x.stroke();
    if (k > 0.9) { x.translate(50, 66); for (let i = 0; i < 5; i++) { x.rotate(1.257); line(x, [[0, 0], [0, -13]], "#ff8f6b", 8); } } else if (k > 0.8) { disc(x, 30, 72, 5, "#d9b06a"); disc(x, 62, 64, 4, "#d9b06a"); }
  },
  blocks() {
    const cool = [crate((x) => { for (let i = 0; i < 4; i++) { x.fillStyle = "#ff5a5a"; x.fillRect(i * 64, 0, 32, 256); } x.fillStyle = "#fff"; x.fillRect(0, 0, 256, 52); line(x, [[0, 52], [256, 52]], INK, 7); }, "#fff"), crate((x) => { x.strokeStyle = "#c9d6e6"; x.lineWidth = 12; x.strokeRect(38, 38, 180, 180); x.fillStyle = "#ff5a5a"; x.fillRect(86, 108, 84, 40); x.strokeStyle = INK; x.lineWidth = 7; x.strokeRect(86, 108, 84, 40); }, "#fff")];
    const sand = "#f0bd62";
    return {
      bricks: [
        G(part(box(0.84, 0.3, 0.84, 0.05), sand, [0, 0.15, 0]), [-0.27, 0.27].flatMap((x) => [-0.27, 0.27].map((z) => [part(cyl(0.15, 0.17, 0.42, 10), "#f7cd7c", [x, 0.42, z]), part(cone(0.17, 0.2, 10), sand, [x, 0.72, z])])), part(cyl(0.19, 0.22, 0.6, 12), "#f7cd7c", [0, 0.56, 0]), part(cyl(0.018, 0.018, 0.4, 5), "#7a4a22", [0, 1, 0]), part(slab(0.22, 0.14, 0.03), "#ff4d4d", [0.12, 1.12, 0])),
        G(part(box(0.86, 0.66, 0.8, 0.07), "#fff", [0, 0.33, 0], { map: cool })),
        G([[-0.2, 0.24, -0.14, "#8a5226"], [0.22, 0.23, -0.1, "#57b44a"], [0, 0.24, 0.22, "#a0622e"], [0.01, 0.58, 0.02, "#8a5226"]].map(([x, y, z, c]) => [part(sph(0.25, 12), c, [x, y, z]), [[-0.06, 0.05], [0.06, 0.05], [0, -0.05]].map(([a, b]) => part(sph(0.03, 5), "#3a1f0c", [x + a, y + 0.12 + b * 0.8, z + 0.21], { bare: true }))])),
      ],
      walls: [
        G(part(sph(1, 7), "#7f8bb0", [0, 0.36, 0, 0.3, 0.4, 0.1, [0.47, 0.6, 0.45]]), part(sph(1, 6), "#99a5c8", [0.22, 0.22, 0.2, 0, 0.9, 0.2, [0.26, 0.3, 0.26]]), part(sph(1, 6), "#6b769c", [-0.24, 0.2, 0.18, 0.2, 0.2, 0, [0.22, 0.26, 0.24]])),
        G(part(cyl(0.44, 0.46, 0.24, 18), "#2f6fd0", [0, 0.12, 0]), part(cyl(0.34, 0.44, 0.26, 18), "#f4f8ff", [0, 0.37, 0]), part(cyl(0.25, 0.34, 0.26, 18), "#2f6fd0", [0, 0.63, 0]), part(cyl(0.17, 0.25, 0.22, 18), "#f4f8ff", [0, 0.87, 0]), part(sph(0.13, 10), "#ffd84d", [0, 1.06, 0])),
      ],
    };
  },
  around: (hw, hh) => scatter(43, hw, hh, 3.8, 3.4, 2.4, 2.2, (x, z, R) => {
    const k = R(); const y = -1.5;
    if (x > hw + 1.4) return k < 0.6 ? boat(x + 0.6, y - 0.1, z, Math.PI / 2 + (R() - 0.5) * 0.8, 1.2, pick(R, ["#ff5a5a", "#ffb52e", "#fff"]), null, pick(R, ["#7cc7d6", null])) : null; // ngoài khơi
    if (k < 0.36 && z < hh) return palm(x, y, z, 1.3, R);
    if (k < 0.62) { const c = pick(R, ["#ff5a5a", "#2f8fe0", "#ffb52e", "#18b87c"]); return at(x, y, z, R() * 3, 1, part(cyl(0.05, 0.05, 1.7, 6), "#fff", [0, 0.85, 0]), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => part(geo("du", () => new THREE.ConeGeometry(1.25, 0.6, 3, 1, false, 0, Math.PI / 4)), i % 2 ? "#fff" : c, [0, 1.75, 0, 0, i * 0.785, 0])), part(slab(0.8, 0.1, 1.9), other(c), [1.35, 0.1, 0.2])); }
    if (k < 0.74) return part(sph(0.45, 14), pick(R, ["#ff7ac0", "#ffd84d", "#5fd0ff"]), [x, y + 0.45, z]);
    if (k < 0.86) return [part(sph(1, 7), "#99a5c8", [x, y + 0.2, z, 0.3, R() * 3, 0, [0.8, 0.6, 0.65]]), part(sph(1, 6), "#7f8bb0", [x + 0.8, y + 0.1, z + 0.3, 0, 0, 0, [0.45, 0.35, 0.4]])];
    return null;
  }),
  /** Cát quanh bàn, bên phải là biển với một dải bọt sóng. */
  sea: (hh, hw) => plain(-1.55, 1024, 1, (x) => {
    const shore = 1024 * (0.5 + (hw + 1.5) / 110); // vị trí mép nước trên tấm vẽ
    x.fillStyle = "#fbdc97"; x.fillRect(0, 0, 1024, 1024);
    for (const [d, c] of [[-7, "#e8c47c"], [0, "#ffffff"], [6, "#5fd0ee"], [34, "#2fb0e2"]]) { x.beginPath(); x.moveTo(1024, 0); for (let i = 0; i <= 1024; i += 8) x.lineTo(shore + d + Math.sin(i * 0.12) * 3.5, i); x.lineTo(1024, 1024); x.fillStyle = c; x.fill(); }
    for (let i = 0; i < 300; i++) disc(x, shore - 14 - ((i * 211) % 480), (i * 397) % 1024, 1.4, "#eac47a");
  }),
};

export const MAPS = { "san-thuong": roof, "cho-noi": market, "den-long": lantern, "dong-que": village, "bai-bien": beach };
