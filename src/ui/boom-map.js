/*
 * Các bản đồ của Đặt Boom: sàn, vật cứng, đồ vỡ được, bom, vật phẩm và cảnh chung quanh. Tên và chỗ đặt vật cứng ở MAPS trong ../game/boom-config.js, cùng khóa.
 *
 * Mỗi bản đồ: sky màu nền xa, shade màu bóng dưới chân, sun và air ánh sáng, rail màu bệ và lan can, bits màu mảnh vỡ,
 * tile vẽ một ô sàn, floor vẽ nét lớn đè lên cả sàn, bricks các loại đồ vỡ được, walls dựng từng vật cứng (gốc ở giữa vật, dưới sàn),
 * bomb quả bom, show vật chỉ hiện lúc có đặc sản (nếu cần), items sáu vật phẩm, around cảnh chung quanh, sea mặt nước hoặc mặt đất.
 *
 * Giữ cho gọn mắt: sàn ít nét, mỗi bản đồ một vật lớn làm điểm nhấn, chung quanh chỉ vài vật đặt có chỗ chứ không rải kín.
 * Vật cứng luôn trông nặng, đồ vỡ được luôn nhỏ và nhẹ. Vật cao quá 1,6 ô sẽ che mất ô phía sau.
 */
import * as THREE from "three";
import { INK, G, bolt, bowl, box, cap, cone, cyl, disc, dome, drill, ext, flame, geo, line, part, poly, shield, slab, sph, tex, tor } from "./boom-hinh.js";

/* ── Đồ dùng chung ── */
const at = (x, y, z, ry, s, ...a) => { const g = G(...a); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); return g; };
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const square = (x, c, px, edge) => { x.fillStyle = c; x.fillRect(0, 0, px, px); if (edge) { x.strokeStyle = edge; x.lineWidth = 2; x.strokeRect(0, 0, px, px); } };
/** Mặt nước hoặc mặt đất trải rộng quanh bàn. */
const plain = (y, px, rep, draw) => { const t = tex(px, px, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); const m = new THREE.Mesh(new THREE.PlaneGeometry(110, 110).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t })); m.position.y = y; return m; };
const waves = (y, base, crest, list = [[30, 60, 80], [150, 180, 70]]) => () => plain(y, 256, 11, (x) => { x.fillStyle = base; x.fillRect(0, 0, 256, 256); for (const [a, b, w] of list) { x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + w / 4, b - 12, a + w / 2, b); x.quadraticCurveTo(a + (w * 3) / 4, b + 12, a + w, b); x.strokeStyle = crest; x.lineWidth = 6; x.stroke(); } });
/** Mái hai dốc, đỉnh chạy dọc theo chiều w. */
const roof = (w, d, h) => geo(`mai${w},${d},${h}`, () => { const s = new THREE.Shape([[-d / 2, 0], [d / 2, 0], [0, h]].map((p) => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return g; });
const rock = (x, y, z, [a, b, c], col, turn = 0) => part(sph(1, 7), col, [x, y, z, 0.15, turn, 0.1, [a, b, c]]);
const leafy = (x, y, z, r, c = "#3fa34d", c2 = "#57bd5e") => [part(sph(1, 9), c, [x, y, z, 0, 0, 0, [r, r * 0.8, r]]), part(sph(1, 8), c2, [x - r * 0.25, y + r * 0.42, z + r * 0.2, 0, 0, 0, [r * 0.62, r * 0.5, r * 0.62]], { bare: true })];
const palm = (x, y, z, s, turn = 0) => at(x, y, z, turn, s,
  many(4, (i) => part(cyl(0.13 - i * 0.012, 0.16 - i * 0.012, 0.75, 8), i % 2 ? "#a9743f" : "#bb8449", [i * i * 0.05, 0.35 + i * 0.68, 0, 0, 0, -0.08 * i])),
  many(7, (i) => { const a = i * 0.898; return part(sph(1, 8), i % 2 ? "#2fae5c" : "#1f8f4c", [0.5 + Math.cos(a) * 0.72, 2.72, Math.sin(a) * 0.72, 0, -a, -0.36, [0.85, 0.09, 0.27]]); }));
/** Thân thuyền dài 2 * a, rộng 2 * b, dọc theo trục x. */
const boatHull = (a, b, h, c, inside = "#5a3517") => [part(sph(1, 12), c, [0, h * 0.3, 0, 0, 0, 0, [a, h, b]]), part(sph(1, 12), inside, [0, h * 0.72, 0, 0, 0, 0, [a * 0.86, h * 0.72, b * 0.74]], { bare: true })];
const arch = (r, d) => geo(`vom${r},${d}`, () => new THREE.CylinderGeometry(r, r, d, 14, 1, false, 0, Math.PI));
const posts = (xs, zs, h, y, c, r = 0.07) => xs.flatMap((x) => zs.map((z) => part(cyl(r, r, h, 8), c, [x, y, z])));
/** Ngòi của mọi quả bom nằm cùng một chỗ, vì tia lửa cháy ở đầu ngòi. */
const wick = (c = "#4b93e6") => [part(cyl(0.11, 0.12, 0.12, 14), c, [0.1, 0.73, 0.02, 0, 0, -0.25]), part(tor(0.15, 0.03, 2.2), "#c9a06a", [0.26, 0.8, 0.02, 0, 0, 0.75])];
const shine = part(sph(0.09, 10), "#ffffff", [-0.15, 0.56, 0.235, 0, 0, 0.6, [1, 0.6, 0.4]], { bare: true, basic: true });
const lit = { basic: true, bare: true };

/* Vật phẩm: đế trắng với vòng màu theo tác dụng, bản đồ nào cũng cùng màu nên nhìn màu là biết công dụng. */
const RING = { bomb: "#1f6fe0", fire: "#ff6a1f", speed: "#ffcf2e", shield: "#18b87c", kick: "#a855f7", pierce: "#ef4444" };
const tokens = (list) => Object.fromEntries(Object.entries(list).map(([k, a]) => { const g = G(a); g.position.y = 0.5; g.rotation.x = -0.5; g.scale.setScalar(1.12); return [k, G(part(cyl(0.36, 0.4, 0.07), "#ffffff", [0, 0.05, 0]), part(cyl(0.29, 0.29, 0.02), RING[k], [0, 0.09, 0], lit), g)]; }));
const flat = (k, pts, c, p = [0, 0, 0], o) => part(ext(`vp-${k}`, typeof pts === "function" ? pts : poly(pts), 0.12), c, p, o);
const plus = [part(box(0.2, 0.07, 0.05, 0.015), "#ffffff", [0.17, -0.16, 0.24], lit), part(box(0.07, 0.2, 0.05, 0.015), "#ffffff", [0.17, -0.16, 0.24], lit)]; // dấu cộng: thêm được một quả bom
const chili = [flat("ot", [[-0.02, 0.2], [0.16, 0.14], [0.17, -0.06], [0.02, -0.26], [-0.22, -0.32], [-0.06, -0.14], [-0.08, 0.06]], "#f23b1d"), part(cyl(0.03, 0.05, 0.16, 6), "#2f9e4f", [0.06, 0.26, 0, 0, 0, -0.4])];
const fire = (y = 0, s = 1) => [flat("lua", flame, "#ff6a1f", [0, y, 0, 0, 0, 0, s]), flat("lua", flame, "#ffe14d", [0, y - 0.07 * s, 0.04, 0, 0, 0, [0.52 * s, 0.52 * s, 1]], { bare: true })];
const board = (c, c2) => [part(sph(1, 12), c, [0, 0, 0, 0, 0, -0.5, [0.15, 0.36, 0.07]]), part(box(0.05, 0.56, 0.05, 0.02), c2, [0, 0, 0.06, 0, 0, -0.5], { bare: true })];
const boot = (c, sole = "#ffffff") => [part(box(0.2, 0.36, 0.2, 0.06), c, [-0.08, 0.06, 0]), part(box(0.42, 0.18, 0.22, 0.08), c, [0.04, -0.17, 0]), part(box(0.46, 0.06, 0.24, 0.02), sole, [0.04, -0.28, 0])];
const spear = (c, c2) => [part(cyl(0.035, 0.035, 0.56, 8), c2, [0.03, -0.05, 0, 0, 0, -0.6]), flat("mui", [[0, 0.17], [0.12, -0.08], [0, -0.03], [-0.12, -0.08]], c, [0.21, 0.22, 0, 0, 0, -0.6])];

/* ── Cầu Rồng: hoàng hôn trên sông Hàn, con rồng vàng nằm giữa mặt cầu ── */
const GOLD = ["#ffb31f", "#ff9812", "#ffcf4a"];
const scales = (n, f) => many(n, (i) => { const [x, y, a] = f(i / (n - 1)); return [part(box(0.46, 0.38, 0.74, 0.1), GOLD[i % 2], [x, y, 0, 0, 0, a]), part(cone(0.13, 0.32, 5), GOLD[2], [x - Math.sin(a) * 0.24, y + Math.cos(a) * 0.26, 0, 0, 0, a + 0.5])]; });
const dragon = {
  sky: "#2b1f55", shade: "#0f1430", sun: ["#ffd9ae", 2.3], air: ["#c9c2ff", 1.15], rail: ["#3a3f6b", "#8f9bd6"], bits: ["#ff8a1f", "#ffffff"],
  tile(x, c, r, k, px) { square(x, (r + c) % 2 ? "#6f789f" : "#7781a9", px); },
  floor(x, w, h, px) {
    x.fillStyle = "#a9b2d6"; x.fillRect(0, 0, w, px); x.fillRect(0, h - px, w, px); // hai lối đi bộ
    x.fillStyle = "#ffd76a"; x.fillRect(0, px - 5, w, 7); x.fillRect(0, h - px - 2, w, 7);
    x.fillStyle = "#e8ecff"; for (const r of [3.5, 9.5]) for (let i = 0; i < 9; i++) x.fillRect((i * 2 + 0.05) * px, r * px - 5, px * 0.9, 9);
  },
  bricks: () => [
    G([-0.3, 0.3].map((x) => part(box(0.1, 0.62, 0.3, 0.02), "#e9edf8", [x, 0.31, 0])), [0.28, 0.54].map((y) => [part(box(0.84, 0.17, 0.12, 0.03), "#ff7a1f", [0, y, 0.12]), [-0.2, 0.2].map((x) => part(box(0.15, 0.17, 0.02, 0.005), "#ffffff", [x, y, 0.185], { bare: true }))])),
    G(part(box(0.62, 0.08, 0.62, 0.03), "#ff5a2a", [0, 0.05, 0]), part(cone(0.27, 0.78, 16), "#ff6a2f", [0, 0.44, 0]), part(cyl(0.125, 0.185, 0.17, 16), "#ffffff", [0, 0.44, 0], { bare: true })),
    G(part(cyl(0.36, 0.28, 0.34, 16), "#f4f0ff", [0, 0.17, 0]), leafy(0, 0.5, 0, 0.36), [[-0.18, 0.12], [0.16, 0.2], [0.02, -0.12]].map(([x, z]) => part(sph(0.09, 8), "#ff6fb0", [x, 0.78, z]))),
    G(part(box(0.72, 0.52, 0.72, 0.05), "#d8263c", [0, 0.26, 0]), part(box(0.17, 0.54, 0.74, 0.02), "#ffcf4a", [0, 0.27, 0], { bare: true }), part(box(0.74, 0.54, 0.17, 0.02), "#ffcf4a", [0, 0.27, 0], { bare: true }), [-1, 1].map((k) => part(sph(0.13, 8), "#ffcf4a", [k * 0.13, 0.62, 0, 0, 0, k * 0.5, [1.2, 0.7, 0.7]]))),
  ],
  walls: {
    rong({ c, w }) {
      if (c === 1) return at(0, 0, 0, 0, 1.22, // đầu rồng quay ra ngoài
        scales(4, (t) => [0.75 - t * 0.7, 0.2 + t * 0.55, -0.7]), part(box(0.86, 0.6, 0.74, 0.16), GOLD[0], [-0.38, 0.86, 0, 0, 0, 0.1]), part(box(0.5, 0.26, 0.6, 0.1), GOLD[1], [-0.78, 0.62, 0]),
        [-1, 1].map((k) => [part(sph(0.13, 10), "#ffffff", [-0.52, 1.1, k * 0.3]), part(sph(0.06, 8), INK, [-0.6, 1.14, k * 0.37], { bare: true }), part(cone(0.09, 0.5, 8), "#fff0c2", [-0.02, 1.26, k * 0.24, 0, 0, -0.9])]),
        many(5, (i) => part(cone(0.13, 0.42, 5), GOLD[2], [0.1, 0.86 + Math.sin(i * 1.25) * 0.28, Math.cos(i * 1.25) * 0.36, 0, 0, -1.2])));
      if (c + w > 14) return G(scales(6, (t) => [-0.75 + t * 1.3, 0.16 + Math.sin(t * 2.4) * 0.62, 0.9 - t * 1.6]), part(cone(0.26, 0.6, 4), GOLD[2], [0.76, 0.72, 0, 0, 0, -0.7])); // đuôi
      const n = w * 3 + 1; const top = w > 2 ? 1.3 : 0.95;
      return G(scales(n, (t) => [(t - 0.5) * (w - 0.45), 0.12 + Math.sin(t * Math.PI) * top, Math.cos(t * Math.PI) * 1.1]), part(slab(w - 0.2, 0.16, 0.7), "#4a4f80", [0, 0.08, 0]), many(w * 2 - 1, (i) => part(cyl(0.035, 0.035, top * 0.8, 6), "#e9edff", [(i - w + 1) * 0.4, top * 0.45, 0], { bare: true })));
    },
    den: () => G(part(cyl(0.34, 0.4, 0.3, 14), "#8f9bd6", [0, 0.15, 0]), part(cyl(0.08, 0.1, 0.8, 10), "#565f94", [0, 0.7, 0]), part(sph(0.24, 12), "#ffe9a0", [0, 1.18, 0], { basic: true }), part(cyl(0.1, 0.16, 0.1, 10), "#565f94", [0, 1.42, 0])),
    xe: ({ c, r }) => { const col = (c < 8) === (r < 6) ? "#f3f5ff" : "#2f9be0"; return G(part(box(1.7, 0.42, 0.76, 0.12), col, [0, 0.38, 0]), part(box(0.95, 0.36, 0.66, 0.12), "#26335e", [-0.06, 0.72, 0]), part(box(0.8, 0.06, 0.6, 0.02), col, [-0.06, 0.91, 0]), [-0.52, 0.52].flatMap((x) => [-0.34, 0.34].map((z) => part(cyl(0.18, 0.18, 0.14, 14), "#20243d", [x, 0.2, z, Math.PI / 2]))), [-0.24, 0.24].map((z) => part(sph(0.08, 8), "#ffe9a0", [0.84, 0.42, z], lit))); },
    bon: () => G(part(box(1.86, 0.42, 0.86, 0.08), "#a9b2d6", [0, 0.21, 0]), part(box(1.66, 0.06, 0.66, 0.02), "#5b4632", [0, 0.42, 0], { bare: true }), leafy(-0.5, 0.66, 0, 0.36), leafy(0.5, 0.66, 0, 0.36), part(sph(1, 9), "#ff6fb0", [0, 0.6, 0, 0, 0, 0, [0.28, 0.26, 0.3]])),
  },
  bomb: () => G(part(sph(0.36, 18), "#ff5b1f", [0, 0.37, 0]), [0.5, -0.5].map((a) => part(tor(0.355, 0.035), "#ffcf4a", [0, 0.37, 0, Math.PI / 2 + a, a * 0.6])), many(3, (i) => part(cone(0.09, 0.22, 6), "#ffcf4a", [-0.34 + i * 0.03, 0.5 - i * 0.16, -0.05 + i * 0.05, 0, 0, 1.1 + i * 0.35])), shine, wick("#ffcf4a")),
  items: () => tokens({
    bomb: [part(sph(0.23), "#3b9bff", [0, 0, 0]), part(tor(0.26, 0.035), "#ffcf4a", [0, 0, 0, 1.1, 0.3]), plus],
    fire: fire(), speed: board("#ffcf2e", "#ffffff"),
    shield: [flat("khien", shield, "#18b87c"), many(3, (i) => part(sph(0.08, 8), "#8ff0c4", [(i - 1) * 0.12, i % 2 ? -0.06 : 0.06, 0.08, 0, 0, 0, [1, 1, 0.5]], { bare: true }))],
    kick: [part(sph(0.17, 10), "#a855f7", [0, 0.1, 0]), [-0.6, 0, 0.6].map((a) => part(cone(0.075, 0.36, 8), "#ffffff", [Math.sin(a) * 0.22, -0.14, 0.03, 0, 0, Math.PI + a]))],
    pierce: [part(cone(0.15, 0.62, 12), "#ef4444", [0, 0.02, 0, 0, 0, -0.35]), [-0.08, 0.06].map((y, i) => part(tor(0.115 - i * 0.03, 0.025), "#ffcf4a", [y * 0.4, y, 0, Math.PI / 2, 0.35], { bare: true }))],
  }),
  around(hw, hh) {
    const ship = (x, z, ry, s) => at(x, -1.4, z, ry, s, part(sph(1, 12), "#f3f0ff", [0, 0.2, 0, 0, 0, 0, [2, 0.45, 0.62]]), part(slab(2.4, 0.4, 0.8), "#ffd98a", [0, 0.62, 0], { basic: true }), part(slab(2.5, 0.1, 0.9), "#ffffff", [0, 0.86, 0]), part(slab(1.7, 0.32, 0.66), "#ff9ad0", [-0.1, 1.05, 0], { basic: true }), part(slab(1.8, 0.09, 0.76), "#ffffff", [-0.1, 1.24, 0]));
    const bank = [-3.4, -1.4, 0.8].map((q, i) => [part(cyl(0.12, 0.16, 0.7, 8), "#7a5230", [0, -0.9, q * 1.5]), leafy(0, -0.2, q * 1.5, 0.72, ["#2f7f5a", "#3a9466", "#2a7352"][i], "#5fbf74")]);
    const quay = (x, z) => at(x, 0, z, 0, 1, part(slab(2.6, 0.6, 9.5), "#8a7fb0", [0, -1.5, 0]), bank, [-4, -1, 2.2].map((q) => part(sph(0.26, 10), "#ff4d5e", [-0.8, -0.75, q], { basic: true })), [-2.6, 0.6, 3.6].map((q) => [part(cyl(0.04, 0.05, 1.3, 6), "#4a4f80", [0.9, -0.6, q]), part(sph(0.15, 8), "#ffe9a0", [0.9, 0.1, q], { basic: true })]));
    const tower = (x, z, w, t, c, win) => [part(slab(w, t, w), c, [x, t / 2 - 5, z]), many(3, (i) => part(slab(w * 0.7, 0.16, 0.05), win, [x, t - 5.5 - i * 0.7, z + w / 2 + 0.03], lit))];
    return [ship(-hw - 3.2, -0.6, 1.25, 1), ship(-hw - 5, 4.8, 0.4, 0.75), ship(-hw - 4.8, -5, 0.2, 0.7), quay(hw + 4.2, 1.4), ship(hw + 2.6, -4.8, -0.7, 0.8),
      [-hw - 5, -hw - 1.4, -4.5, 0.5, 5.4, hw + 2, hw + 6].map((x, i) => tower(x, -hh - 4 - (i % 3), 1.7 + (i % 2) * 0.7, 4.2 + ((i * 7) % 4) * 0.5, ["#4a3f86", "#2f4fa8", "#6a3f8f"][i % 3], ["#ffd98a", "#7fe0ff", "#ff9ad0"][i % 3]))];
  },
  /** Sông Hàn soi trời hoàng hôn: phía xa cam hồng, gần lại thì tím rồi xanh thẫm, đèn phố hắt xuống thành vệt. */
  sea: (hh) => plain(-1.5, 1024, 1, (x) => {
    const row = (z) => 512 + (z / 110) * 1024;
    const g = x.createLinearGradient(0, row(-hh - 5), 0, row(hh + 5));
    for (const [k, c] of [[0, "#ff9a5a"], [0.22, "#f0708a"], [0.5, "#8a55b0"], [0.8, "#40478f"], [1, "#2c3a7a"]]) g.addColorStop(k, c);
    x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
    const c = ["#ffd08a", "#ffb0c8", "#8fa4ff"];
    for (let i = 0; i < 90; i++) { x.globalAlpha = 0.5; const X = 330 + ((i * 97) % 370); const Y = row(-hh - 6) + ((i * 61) % 190); x.fillStyle = c[i % 3]; x.beginPath(); x.ellipse(X, Y, 5 + (i % 4) * 2, 0.9, 0, 0, 7); x.fill(); }
    x.globalAlpha = 1;
  }),
};

/* ── Sài Gòn: ngã tư quanh chợ Bến Thành ── */
/** Shipper đi xe máy, đầu xe hướng về trục z dương. */
const shipper = () => at(0, 0, 0, 0, 1.15, [-0.42, 0.42].map((z) => [part(cyl(0.2, 0.2, 0.12, 16), "#20242e", [0, 0.2, z, 0, 0, Math.PI / 2]), part(cyl(0.09, 0.09, 0.14, 10), "#dfe6ee", [0, 0.2, z, 0, 0, Math.PI / 2], { bare: true })]),
  part(box(0.26, 0.24, 0.8, 0.08), "#ef4444", [0, 0.42, 0]), part(box(0.24, 0.42, 0.12, 0.05), "#ef4444", [0, 0.6, 0.36, -0.3]), part(cyl(0.03, 0.03, 0.62, 6), "#20242e", [0, 0.84, 0.36, 0, 0, Math.PI / 2]), part(sph(0.08, 8), "#fff3b0", [0, 0.66, 0.46]),
  part(cap(0.17, 0.24), "#22b365", [0, 0.84, -0.02]), [-1, 1].map((k) => part(cap(0.06, 0.24), "#22b365", [k * 0.22, 0.88, 0.16, 1.2])), part(sph(0.2, 12), "#fdc79b", [0, 1.18, 0.03]), part(dome(0.24, 1.6), "#22b365", [0, 1.2, 0, -0.1]), part(box(0.56, 0.5, 0.42, 0.05), "#22b365", [0, 0.8, -0.48]), part(box(0.58, 0.1, 0.44, 0.03), "#ffffff", [0, 0.86, -0.48], { bare: true }));
const saigon = {
  show: shipper,
  sky: "#5a86c9", shade: "#33415f", sun: ["#fff6e6", 2.45], air: ["#e8efff", 1.05], rail: ["#8b93a8", "#d8dde9"], bits: ["#ff5a5a", "#ffd84d"],
  tile(x, c, r, k, px) { square(x, (r + c) % 2 ? "#dfe3ea" : "#e8ebf1", px); },
  floor(x, w, h, px) {
    const road = "#8a93a6"; x.fillStyle = road; x.fillRect(6 * px, 0, 5 * px, h); x.fillRect(0, 4 * px, w, 5 * px); // hai con đường gặp nhau ở chợ
    x.fillStyle = "#f7f8fb";
    for (let i = 0; i < 5; i++) { for (const y of [2.1, 10.1]) x.fillRect((6.15 + i) * px, y * px, px * 0.6, px * 0.8); for (const X of [4.1, 12.1]) x.fillRect(X * px, (4.2 + i) * px, px * 0.8, px * 0.6); } // vạch qua đường
    x.fillStyle = "#ffd76a"; for (const X of [0.4, 2.2, 14, 15.8]) x.fillRect(X * px, 6.45 * px, px * 0.9, 9);
  },
  bricks: () => [
    G([0, 1, 2].map((i) => part(box(0.5, 0.08, 0.5, 0.03), i % 2 ? "#ff6b6b" : "#f23d3d", [0, 0.36 + i * 0.15, 0])), [-0.2, 0.2].flatMap((x) => [-0.2, 0.2].map((z) => part(box(0.08, 0.34, 0.08, 0.02), "#d92f2f", [x * 1.1, 0.17, z * 1.1])))), // ghế nhựa xếp chồng
    G(part(box(0.84, 0.4, 0.6, 0.05), "#ffd23f", [0, 0.36, 0]), [-0.26, 0.26].map((x) => part(cyl(0.14, 0.14, 0.66, 12), "#3a4258", [x, 0.14, 0, Math.PI / 2])), [-0.24, 0, 0.24].map((x) => part(cap(0.09, 0.2), "#d98a3d", [x, 0.62, 0, Math.PI / 2])), part(box(0.6, 0.12, 0.02, 0.005), "#ef4444", [0, 0.38, 0.31], { bare: true })), // xe bánh mì
    G(part(box(0.66, 0.6, 0.66, 0.06), "#19b5a5", [0, 0.3, 0]), part(box(0.7, 0.08, 0.7, 0.03), "#0f9486", [0, 0.6, 0]), part(cyl(0.16, 0.16, 0.02, 16), "#ffffff", [0, 0.3, 0.335, Math.PI / 2], { bare: true })), // thùng giao hàng
    G(part(cyl(0.3, 0.24, 0.3, 14), "#e0703a", [0, 0.15, 0]), many(5, (i) => part(sph(1, 7), i % 2 ? "#35a85a" : "#4cc26e", [Math.sin(i * 1.257) * 0.18, 0.52, Math.cos(i * 1.257) * 0.18, Math.cos(i * 1.257) * 0.5, 0, -Math.sin(i * 1.257) * 0.5, [0.12, 0.34, 0.12]]))),
  ],
  walls: {
    cho() { // cổng chợ với tháp đồng hồ
      return G(part(box(2.9, 0.7, 2.7, 0.06), "#ffd98c", [0, 0.35, 0]), part(roof(2.96, 1.4, 0.5), "#e0673f", [0, 0.7, -0.68]), part(roof(2.96, 1.4, 0.5), "#e0673f", [0, 0.7, 0.68]),
        part(box(1.02, 1.5, 1, 0.05), "#ffe7ad", [0, 0.75, 0.86]), part(cone(0.66, 0.46, 4), "#e0673f", [0, 1.72, 0.7, 0, Math.PI / 4]),
        at(0, 1.2, 1.37, 0, 1, part(cyl(0.36, 0.36, 0.08, 20), "#ffffff", [0, 0, 0.06, 0.95]), part(box(0.05, 0.05, 0.24, 0.01), INK, [0, 0.12, 0.05, 0.95], { bare: true }), part(box(0.2, 0.05, 0.05, 0.01), INK, [0.07, 0.05, 0.13, 0.95], { bare: true })),
        part(box(0.56, 0.6, 0.06, 0.02), "#7a4326", [0, 0.32, 1.37]), [-0.68, 0.68].map((z) => part(box(3, 0.1, 0.14, 0.03), "#ffe7ad", [0, 1.21, z])), [-1.1, 1.1].flatMap((x) => [-0.68, 0.68].map((z) => part(box(0.42, 0.3, 0.42, 0.04), "#ffd98c", [x, 1.22, z]))), [-0.98, 0.98].map((x) => part(box(0.5, 0.4, 0.06, 0.02), "#7a4326", [x, 0.3, 1.36])));
    },
    buyt: ({ c }) => { const col = c < 8 ? "#18a86b" : "#f2a51f"; return G(part(box(2.8, 0.82, 0.82, 0.12), col, [0, 0.58, 0]), part(box(2.6, 0.32, 0.85, 0.04), "#2b3d63", [0, 0.72, 0], { bare: true }), many(4, (i) => part(slab(0.08, 0.34, 0.87), col, [-0.84 + i * 0.56, 0.72, 0], { bare: true })), part(box(1.3, 0.1, 0.5, 0.03), "#ffffff", [0, 1.03, 0]), [-0.85, 0.85].flatMap((x) => [-0.36, 0.36].map((z) => part(cyl(0.2, 0.2, 0.14, 14), "#20243d", [x, 0.2, z, Math.PI / 2])))); },
    den: () => G(part(box(0.7, 0.24, 0.7, 0.06), "#8b93a8", [0, 0.12, 0]), part(cyl(0.07, 0.07, 0.6, 8), "#4a5470", [0, 0.5, 0]), part(box(0.38, 0.84, 0.32, 0.08), "#36405c", [0, 1.05, 0]), ["#ff4d4d", "#ffd23f", "#38d17a"].map((q, i) => part(sph(0.1, 10), q, [0, 1.3 - i * 0.25, 0.14], lit))),
    cay: () => G(part(box(0.88, 0.34, 0.88, 0.08), "#aab2c4", [0, 0.17, 0]), part(cyl(0.09, 0.12, 0.4, 8), "#8a5a34", [0, 0.5, 0]), leafy(0, 0.98, 0, 0.46)),
    tram: () => G(part(box(0.9, 0.86, 0.72, 0.08), "#6f7c99", [0, 0.43, 0]), part(box(0.66, 0.44, 0.04, 0.02), "#a9b6d0", [0, 0.48, 0.36]), part(ext("vp-dien", bolt, 0.12), "#ffd23f", [0, 0.48, 0.42, 0, 0, 0, 0.7])),
  },
  bomb: () => G(part(cyl(0.33, 0.25, 0.44, 18), "#6b3d1c", [0, 0.26, 0]), part(cyl(0.345, 0.33, 0.14, 18), "#e9c48e", [0, 0.54, 0]), [[-0.13, 0.08, 0.3], [0.1, 0.12, 0.8], [-0.02, -0.14, 0]].map(([x, z, a]) => part(box(0.17, 0.17, 0.17, 0.03), "#dff4ff", [x, 0.64, z, 0.3, a, 0.2])), part(cyl(0.035, 0.035, 0.5, 8), "#ff5a5a", [-0.2, 0.8, -0.05, 0, 0, 0.3]), wick()),
  items: () => tokens({
    bomb: [part(cyl(0.2, 0.15, 0.36, 14), "#8a5426", [0, -0.04, 0]), part(cyl(0.21, 0.205, 0.09, 14), "#f3e2c4", [0, 0.17, 0]), part(cyl(0.025, 0.025, 0.3, 6), "#3b8bff", [0.05, 0.32, 0, 0, 0, -0.3]), plus],
    fire: chili,
    speed: [part(box(0.42, 0.14, 0.14, 0.05), "#ffcf2e", [0, -0.04, 0]), part(box(0.2, 0.09, 0.15, 0.03), "#3a4258", [-0.1, 0.07, 0]), part(box(0.07, 0.34, 0.1, 0.03), "#ffcf2e", [0.2, 0.06, 0, 0, 0, 0.25]), [-0.19, 0.22].map((x) => part(tor(0.09, 0.04), "#2b3048", [x, -0.17, 0]))],
    shield: [part(dome(0.27, 1.65), "#18b87c", [0, -0.06, 0]), part(cyl(0.29, 0.29, 0.05), "#0f8f5f", [0, -0.09, 0.05]), part(box(0.07, 0.03, 0.4, 0.01), "#ffffff", [0, 0.2, 0.02], { bare: true })],
    kick: [part(box(0.24, 0.1, 0.5, 0.05), "#b57bff", [0, -0.08, 0, 0.5, 0.5]), part(tor(0.13, 0.045, Math.PI), "#7c3aed", [0.03, -0.04, 0.06, -0.2, 0.5])],
    pierce: [part(ext("vp-khoan", drill), "#ef4444", [0, 0, 0]), [-0.12, 0].map((y) => part(box(0.22, 0.04, 0.2, 0.01), "#ffd0d0", [0, y, 0, 0, 0, 0.3], { bare: true }))],
  }),
  around(hw, hh) {
    const block = (x, z, w, t, d, c, top, win) => [part(slab(w, t, d), c, [x, t / 2 - 6, z]), part(slab(w * 0.86, 0.1, d * 0.86), top, [x, t - 5.96, z]), win && many(3, (i) => part(slab(w * 0.74, 0.2, 0.05), win, [x, t - 6.6 - i * 0.75, z + d / 2 + 0.03], lit))];
    return [ // mỗi tòa nhà một dáng, không xếp thành lưới
      block(-hw - 3.6, -4.6, 3.4, 5.2, 3, "#e8906a", "#f7c3a4", "#ffe9a0"), part(cyl(0.5, 0.5, 0.8, 14), "#8fb4e8", [-hw - 3.2, -0.35, -4.8]),
      block(-hw - 4.2, 0.4, 3, 4.4, 4, "#4f7ad0", "#8fb0ee", "#cfe6ff"), block(-hw - 3.4, 5.4, 3.6, 4.8, 3, "#f2c14e", "#ffe19a", "#7a4a22"),
      block(hw + 3.6, -4.8, 3.2, 5, 3.2, "#49a88f", "#8bd6c2", "#e0fff6"), part(box(1.8, 0.7, 0.14, 0.04), "#ff5a8a", [hw + 3.6, -0.5, -3.6]),
      part(cyl(1.5, 1.7, 5.6, 20), "#7fa8e8", [hw + 4, -3.2, 0.2]), part(cyl(1.05, 1.45, 1, 20), "#b9d2fb", [hw + 4, 0.1, 0.2]), part(cyl(1.5, 1.5, 0.14, 20), "#ffffff", [hw + 2.9, -0.7, 0.3]), // tòa tháp có sân bay trực thăng
      block(hw + 3.8, 5.4, 3.4, 4.4, 3.2, "#d8748f", "#f3b3c4", "#fff0c2"),
      [-6, -1.6, 3.4, 7.6].map((x, i) => block(x, -hh - 3.4, 3.4, 4 + (i % 2), 2.6, ["#6f8fd8", "#e8a15a", "#5aa7a0", "#b98ad0"][i], ["#a9c0f3", "#ffd0a0", "#a0d8d2", "#dcbcec"][i]))];
  },
  sea: () => plain(-5.6, 64, 1, (x) => { x.fillStyle = "#5b6b8c"; x.fillRect(0, 0, 64, 64); }),
};

/* ── Hội An: chùa Cầu và phố vàng bên sông Hoài lúc lên đèn ── */
const TILE = "#a5523a";
const lamp = (x, y, z, s, c) => at(x, y, z, 0, s, part(sph(0.3, 12), c, [0, 0, 0, 0, 0, 0, [1, 0.85, 1]], { basic: true }), [0.25, -0.25].map((a) => part(cyl(0.14, 0.14, 0.08, 10), "#ffd84d", [0, a, 0])), part(cyl(0.03, 0.05, 0.2, 6), "#ff4d4d", [0, -0.38, 0]));
const hoian = {
  sky: "#2c2350", shade: "#4a2a1e", sun: ["#ffe2b0", 2.4], air: ["#e6d2ff", 1.1], rail: ["#8a5a3c", "#d99f6a"], bits: ["#ff4d4d", "#ffd84d"],
  tile(x, c, r, k, px) { square(x, (r + c) % 2 ? "#e6c79c" : "#edd2aa", px); if ((r * 5 + c * 3) % 11 === 0) { x.strokeStyle = "#d3ae7c"; x.lineWidth = 4; x.strokeRect(22, 30, 52, 34); } },
  floor(x, w, h, px) { x.strokeStyle = "#c98f5c"; x.lineWidth = 10; x.strokeRect(px, px, w - 2 * px, h - 2 * px); },
  bricks: () => [
    G(part(cyl(0.24, 0.28, 0.1, 12), "#7a4a22", [0, 0.05, 0]), part(cyl(0.29, 0.29, 0.56, 14), "#35b3a4", [0, 0.4, 0]), [0.12, 0.68].map((y) => part(cyl(0.31, 0.31, 0.07, 14), "#ffd84d", [0, y, 0])), part(cyl(0.12, 0.16, 0.1, 10), "#7a4a22", [0, 0.76, 0])), // đèn ống bằng lụa xanh, khác hẳn quả bom đèn lồng đỏ
    G([["#e0457f", 0.12, 0], ["#2aa6b8", 0.12, 0.27], ["#ffc23d", 0.12, -0.27], ["#7d5bd6", 0.35, 0.13], ["#3fb56b", 0.35, -0.13]].map(([c, y, z]) => [part(cyl(0.13, 0.13, 0.76, 12), c, [0, y + 0.02, z, 0, 0, Math.PI / 2]), part(cyl(0.05, 0.05, 0.78, 8), "#fff0d0", [0, y + 0.02, z, 0, 0, Math.PI / 2], { bare: true })])), // cuộn lụa
    G(part(bowl("binh", [[0.2, 0], [0.36, 0.2], [0.36, 0.38], [0.15, 0.62], [0.14, 0.7], [0.22, 0.78]]), "#f4f8ff", [0, 0, 0]), [0.18, 0.42].map((y) => part(tor(0.355, 0.03), "#2c62d8", [0, y, 0, Math.PI / 2], { bare: true })), many(5, (i) => part(sph(0.07, 6), "#2c62d8", [Math.cos(i * 1.257) * 0.35, 0.3, Math.sin(i * 1.257) * 0.35], { bare: true }))), // bình gốm
    G(part(cyl(0.34, 0.26, 0.3, 14), "#b9783f", [0, 0.15, 0]), leafy(0, 0.44, 0, 0.34, "#3f9a4a", "#54b05c"), [[-0.17, 0.1, "#ff5aa5"], [0.17, 0.14, "#ff7ac0"], [0, -0.14, "#ff5aa5"], [0.02, 0.28, "#ff9ad2"]].map(([x, z, c]) => part(sph(0.12, 8), c, [x, 0.68, z]))), // hoa giấy
  ],
  walls: {
    chua: () => G(part(box(4.9, 0.3, 0.9, 0.08), "#b7a48f", [0, 0.15, 0]), many(3, (i) => part(cyl(0.28, 0.28, 0.92, 14), "#6e5a4c", [(i - 1) * 1.5, 0.02, 0, Math.PI / 2])),
      part(box(4.6, 0.62, 0.7, 0.05), "#c2473a", [0, 0.6, 0]), many(5, (i) => part(box(0.5, 0.36, 0.74, 0.03), "#ffe08a", [(i - 2) * 0.86, 0.6, 0], lit)),
      part(roof(4.9, 1.06, 0.42), TILE, [0, 0.9, 0]), part(box(1.5, 0.34, 0.6, 0.04), "#c2473a", [0, 1.24, 0]), part(roof(1.9, 0.98, 0.4), TILE, [0, 1.4, 0]), [-2.42, 2.42].map((x) => part(cone(0.12, 0.34, 6), "#ffd84d", [x, 1.36, 0, 0, 0, x > 0 ? -0.5 : 0.5]))),
    nha: ({ c, r }) => { const wall = ["#f7bd3e", "#ffd163"][(c + r) % 2]; return G(part(box(2.84, 0.74, 0.82, 0.04), wall, [0, 0.37, 0]), [-0.95, 0, 0.95].map((x) => [part(box(0.4, 0.5, 0.05, 0.02), "#2f7d74", [x, 0.3, 0.42]), part(box(0.03, 0.46, 0.06, 0.005), "#1f5a53", [x, 0.3, 0.43], { bare: true })]), part(roof(3, 1.04, 0.5), TILE, [0, 0.74, 0]), part(box(3, 0.09, 0.14, 0.03), "#c96f52", [0, 1.24, 0])); },
    tru: () => G(part(box(0.86, 0.22, 0.86, 0.05), "#9c93a6", [0, 0.11, 0]), part(cyl(0.18, 0.24, 0.34, 8), "#b5adc0", [0, 0.38, 0]), part(box(0.5, 0.32, 0.5, 0.04), "#ffe08a", [0, 0.68, 0], { basic: true }), [-0.2, 0.2].flatMap((x) => [-0.2, 0.2].map((z) => part(box(0.1, 0.34, 0.1, 0.02), "#b5adc0", [x, 0.68, z]))), part(cone(0.56, 0.32, 4), "#8a8196", [0, 1, 0, 0, Math.PI / 4])),
    gieng: () => G(part(cyl(0.44, 0.46, 0.5, 16), "#a79c94", [0, 0.25, 0]), part(tor(0.38, 0.09), "#c9beb4", [0, 0.52, 0, Math.PI / 2]), part(cyl(0.32, 0.32, 0.02, 16), "#2a6f9a", [0, 0.48, 0], { bare: true })),
  },
  bomb: () => G(part(sph(0.37, 16), "#f5333f", [0, 0.38, 0, 0, 0, 0, [1, 0.9, 1]]), many(3, (i) => part(tor(0.375, 0.02), "#ffb52e", [0, 0.38, 0, 0, i * 1.047, 0, [1, 0.9, 1]], { bare: true })), part(cyl(0.17, 0.17, 0.08, 12), "#ffd84d", [0, 0.05, 0]), shine, wick("#ffd84d")),
  items: () => tokens({
    bomb: [many(5, (i) => part(sph(1, 8), i % 2 ? "#5aa9ff" : "#2f7ff0", [Math.sin((i - 2) * 0.55) * 0.24, -0.12 + Math.cos((i - 2) * 0.55) * 0.12, 0, 0, 0, -(i - 2) * 0.55, [0.09, 0.2, 0.09]])), part(sph(0.08, 8), "#ffe08a", [0, 0.16, 0.08], lit), plus],
    fire: [part(cyl(0.11, 0.12, 0.28, 12), "#fff3dc", [0, -0.16, 0]), fire(0.17, 0.62)],
    speed: [flat("quat", () => { const s = new THREE.Shape(); s.moveTo(0, -0.24); s.absarc(0, -0.24, 0.5, 0.5, Math.PI - 0.5, false); s.lineTo(0, -0.24); return s; }, "#ffcf2e"), [-0.5, 0, 0.5].map((a) => part(box(0.03, 0.4, 0.03, 0.01), "#c9572e", [Math.sin(a) * 0.2, -0.03 + Math.cos(a) * 0.02, 0.08, 0, 0, -a], { bare: true }))],
    shield: [part(cone(0.36, 0.34, 20), "#f0cf7a", [0, 0.02, 0, 0.25]), part(tor(0.27, 0.03), "#18b87c", [0, -0.05, 0.03, Math.PI / 2 + 0.25], { bare: true }), part(tor(0.34, 0.035), "#18b87c", [0, -0.14, 0.04, Math.PI / 2 + 0.25])],
    kick: [part(box(0.22, 0.09, 0.5, 0.04), "#a855f7", [0, 0, 0, 0.5, 0.6]), [-0.13, 0.13].map((z) => part(box(0.2, 0.13, 0.12, 0.02), "#7c3aed", [z * 0.55, -0.12 - z * 0.5, z * 0.8, 0.5, 0.6])), part(tor(0.12, 0.04, Math.PI), "#ffd84d", [0.04, 0.02, 0.08, -0.2, 0.6])],
    pierce: spear("#ef4444", "#c9a14a"),
  }),
  around(hw, hh) {
    const house = (x, z, w, c, t = 0) => [part(slab(w, 3, 2.4), c, [x, -1.4 + t, z]), part(roof(w + 0.4, 2.9, 0.9), TILE, [x, 0.1 + t, z]), [-0.28, 0.28].map((k) => part(slab(0.44, 0.6, 0.06), "#ffe08a", [x + k * w, -0.5 + t, z + 1.22], lit))];
    const skiff = (x, z, ry) => at(x, -1.5, z, ry, 1, boatHull(1.5, 0.5, 0.42, "#7a4a2c", "#4a2a18"), lamp(0.9, 0.95, 0, 0.8, "#ffb52e"), lamp(-0.8, 0.9, 0, 0.7, "#ff6a5a"));
    const COL = ["#ff4d4d", "#ffb52e", "#ff7ac0", "#3fd0b6"];
    return [part(slab(12, 0.3, 40), "#c98f5c", [hw + 7.3, -1.55, 0]), part(slab(40, 0.3, 8), "#c98f5c", [20 - hw, -1.56, -hh - 5.3]), skiff(-hw - 2.6, 1.4, 1.2), skiff(-hw - 4.6, -3.2, 0.5), skiff(-hw - 4.2, 5, 1.9), // sông Hoài bên trái, phố bên phải
      house(hw + 3.4, -4.6, 3.4, "#f0a93a"), house(hw + 3.6, 0, 3.6, "#ffc95a", -0.3), house(hw + 3.4, 4.8, 3.4, "#e8963a", -0.6),
      [-6.4, -2, 2.6, 7].map((x, i) => house(x, -hh - 3, 3.8, ["#f0a93a", "#ffc95a", "#e8b04a", "#f7bd3e"][i], -0.4)),
      many(7, (i) => lamp(-6.6 + i * 2.2, 0.75 - Math.sin((i / 6) * Math.PI) * 0.3, -hh - 1, 0.85, COL[i % 4])),
      [[-0.1, 0], [-1.3, 1.1], [-3.4, 2], [-5.6, 0.6]].map(([a, b], i) => part(sph(1, 7), ["#ffd98a", "#ff9ad2", "#8fe0ff", "#ffd98a"][i], [-hw - 1.9 + a, -1.45, -hh + 2 + i * 2.6 + b, 0, 0, 0, [0.2, 0.12, 0.2]], { basic: true }))]; // hoa đăng thả sông
  },
  sea: waves(-1.6, "#35588f", "#5f86c4"),
};

/* ── Cửu Long: bè gỗ giữa chợ nổi ── */
const fruit = (list, r = 0.17) => list.map(([x, y, z, c]) => part(sph(r, 8), c, [x, y, z]));
const mekong = {
  sky: "#2b8f7a", shade: "#4a2c10", sun: ["#fff6e0", 2.5], air: ["#e6fff4", 1.05], rail: ["#7a4a22", "#c98a4b"], bits: ["#c98a4b", "#8fd14a"],
  tile(x, c, r, k, px) { x.fillStyle = c % 2 ? "#dcab6c" : "#e4b578"; x.fillRect(0, 0, px, px); x.fillStyle = "#c18d4f"; x.fillRect(0, 0, 3, px); if ((r + c * 2) % 5 === 0) x.fillRect(0, 0, px, 3); },
  bricks: () => [
    G(part(box(0.84, 0.36, 0.72, 0.04), "#c98544", [0, 0.18, 0]), part(box(0.86, 0.06, 0.74, 0.01), "#8a5423", [0, 0.2, 0], { bare: true }), fruit([[-0.23, 0.42, -0.14, "#ff9a1f"], [0.02, 0.43, -0.14, "#ffb52e"], [0.26, 0.42, -0.12, "#ff9a1f"], [-0.12, 0.44, 0.13, "#ffb52e"], [0.15, 0.44, 0.13, "#ff9a1f"]])), // thùng cam
    G(part(bowl("chum", [[0.24, 0], [0.38, 0.2], [0.4, 0.4], [0.27, 0.6], [0.26, 0.67]]), "#a5512a", [0, 0, 0]), part(tor(0.395, 0.03), "#d98a4d", [0, 0.38, 0, Math.PI / 2], { bare: true }), part(cyl(0.29, 0.31, 0.07, 16), "#e8c07a", [0, 0.7, 0])),
    G(part(cyl(0.05, 0.07, 0.3, 8), "#6b8f3a", [0, 0.74, 0]), many(10, (i) => { const a = i * 1.257; const low = i > 4; return part(cap(0.075, 0.24), low ? "#ffd23f" : "#ffe15e", [Math.sin(a) * (low ? 0.26 : 0.2), low ? 0.22 : 0.5, Math.cos(a) * (low ? 0.26 : 0.2), -Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45]); })), // buồng chuối
    G(part(cyl(0.4, 0.32, 0.26, 16), "#5f8fa8", [0, 0.13, 0]), part(cyl(0.35, 0.35, 0.02, 16), "#3f6f55", [0, 0.26, 0], { bare: true }), [[-0.18, 0.1], [0.2, 0.08]].map(([x, z]) => part(cyl(0.18, 0.14, 0.05, 12), "#4fbf62", [x, 0.34, z])), many(6, (i) => part(sph(1, 7), i % 2 ? "#ff9ac4" : "#ff7fb2", [Math.sin(i * 1.047) * 0.13, 0.56, Math.cos(i * 1.047) * 0.13 - 0.04, Math.cos(i * 1.047) * 0.5, 0, -Math.sin(i * 1.047) * 0.5, [0.08, 0.2, 0.08]])), part(sph(0.07, 6), "#ffd84d", [0, 0.6, -0.04])), // chậu sen
  ],
  walls: {
    ghe: () => G(boatHull(2.45, 0.48, 0.56, "#2f7f9e", "#5a3517"), part(sph(0.1, 8), "#ffffff", [-2.05, 0.4, 0.26]), part(sph(0.05, 6), INK, [-2.08, 0.42, 0.34], { bare: true }), // mắt ghe
      part(arch(0.5, 1.9), "#e2c07c", [0.7, 0.42, 0, 0, 0, Math.PI / 2]), [0, 0.7, 1.4].map((x) => part(geo("nep", () => new THREE.CylinderGeometry(0.52, 0.52, 0.08, 14, 1, false, 0, Math.PI)), "#b98f4a", [x, 0.42, 0, 0, 0, Math.PI / 2], { bare: true })),
      fruit([[-1.5, 0.62, -0.12, "#8fd14a"], [-1.5, 0.62, 0.16, "#7cc23d"], [-1.15, 0.66, 0, "#8fd14a"], [-0.8, 0.66, -0.14, "#ff9a1f"], [-0.8, 0.66, 0.16, "#ffb52e"], [-1.15, 0.9, 0.02, "#7cc23d"]], 0.22), part(cyl(0.035, 0.045, 1.2, 6), "#8a5a28", [-1.75, 0.9, 0]), fruit([[-1.75, 1.5, 0, "#ffd23f"]], 0.15)), // cây bẹo treo trái
    xuong: ({ c }) => G(boatHull(1.42, 0.42, 0.44, c < 8 ? "#b0602c" : "#8a4a1e"), part(box(0.9, 0.2, 0.42, 0.05), "#c9954b", [0.35, 0.5, 0]), fruit((c < 8 ? ["#ec3f7f", "#ff5f98"] : ["#7d4bb5", "#9a63d6"]).flatMap((q, i) => [[0.12 + i * 0.44, 0.68, 0.06, q], [0.3 + i * 0.3, 0.68, -0.1, q]])), part(cyl(0.03, 0.03, 1.5, 6), "#e8c07a", [-0.45, 0.62, 0.1, 0, 0.25, Math.PI / 2])),
    coc: () => G(part(cyl(0.3, 0.36, 0.95, 12), "#8a6a4c", [0, 0.47, 0]), part(cyl(0.3, 0.3, 0.03, 12), "#d9b98c", [0, 0.96, 0]), [0.46, 0.6].map((y) => part(tor(0.33, 0.055), "#f0d9a4", [0, y, 0, Math.PI / 2]))),
    lu: () => G(part(cyl(0.43, 0.43, 0.94, 18), "#1f8a99", [0, 0.47, 0]), [0.3, 0.64].map((y) => part(cyl(0.455, 0.455, 0.07, 18), "#4fc0c9", [0, y, 0])), part(cyl(0.36, 0.36, 0.03, 18), "#156975", [0, 0.95, 0], { bare: true })),
  },
  bomb: () => G(part(sph(0.32, 14), "#8aa82a", [0, 0.37, 0, 0, 0, 0, [1, 1.05, 1]]), many(34, (i) => { const y = 1 - (i + 0.5) / 17; const a = i * 2.4; const q = Math.sqrt(1 - y * y); const v = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q); const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v)); return part(cone(0.075, 0.13, 5), i % 2 ? "#a9c93c" : "#97b832", [v.x * 0.36, 0.37 + v.y * 0.37, v.z * 0.36, e.x, e.y, e.z], { bare: i % 2 === 0 }); }), wick("#6b4a22")),
  items: () => tokens({
    bomb: [part(sph(0.23, 12), "#6fbf4a", [0, -0.02, 0]), part(cyl(0.13, 0.15, 0.06, 12), "#fff6e0", [0, 0.2, 0]), part(cyl(0.025, 0.025, 0.3, 6), "#3b8bff", [0.05, 0.32, 0, 0, 0, -0.3]), plus],
    fire: chili,
    speed: [part(cyl(0.035, 0.035, 0.5, 8), "#c98a3d", [0.08, 0.1, 0, 0, 0, -0.7]), part(sph(1, 10), "#ffcf2e", [-0.17, -0.12, 0, 0, 0, -0.7, [0.11, 0.2, 0.05]])],
    shield: [part(cyl(0.3, 0.3, 0.06, 20), "#2fbf6a", [0, 0, 0, 1.1]), many(6, (i) => part(box(0.02, 0.02, 0.25, 0.005), "#b6f5cc", [Math.sin(i * 1.047) * 0.14, 0.03 - Math.cos(i * 1.047) * 0.13, 0.05 + Math.cos(i * 1.047) * 0.06, 1.1, 0, -i * 1.047, 1], { bare: true }))],
    kick: [part(sph(0.2, 12), "#a855f7", [0, -0.06, 0, 0, 0, 0, [1.15, 0.75, 0.8]]), [-1, 1].map((k) => [part(sph(0.1, 8), "#c084fc", [k * 0.24, 0.12, 0.04]), part(cone(0.05, 0.16, 6), "#c084fc", [k * 0.2, 0.25, 0.04, 0, 0, -k * 0.3]), part(sph(0.045, 6), "#ffffff", [k * 0.08, 0.1, 0.12])])],
    pierce: spear("#ef4444", "#b98f4a"),
  }),
  around(hw, hh) {
    const hut = (x, z, c) => at(x, -1.35, z, 0, 1, posts([-1, 1], [-0.7, 0.7], 1.3, 0.3, "#5a3517"), part(slab(2.6, 0.14, 2), "#c98a4b", [0, 0.9, 0]), part(slab(2, 0.9, 1.4), c, [0, 1.4, -0.1]), part(slab(0.5, 0.6, 0.06), "#5a3517", [0.3, 1.25, 0.62]), part(roof(2.7, 2.1, 0.8), "#b98f4a", [0, 1.8, -0.1]));
    const sampan = (x, z, ry, c, load) => at(x, -1.35, z, ry, 1.15, boatHull(1.6, 0.52, 0.45, c), fruit([[-0.5, 0.55, -0.15, load], [-0.5, 0.55, 0.17, load], [-0.15, 0.58, 0, load]], 0.2), part(arch(0.44, 0.9), "#e2c07c", [0.6, 0.4, 0, 0, 0, Math.PI / 2]));
    const pads = (x, z) => [[0, 0, 0.5], [0.8, 0.5, 0.38], [-0.4, 0.8, 0.32]].map(([a, b, r], i) => [part(cyl(r, r, 0.05, 14), i % 2 ? "#4dbb5f" : "#63cf72", [x + a, -1.28, z + b]), !i && part(sph(0.16, 8), "#ff9ac4", [x, -1.12, z, 0, 0, 0, [1, 0.8, 1]])]);
    return [sampan(-hw - 2.7, -1.2, 1.35, "#c2453a", "#ffd23f"), pads(-hw - 2.6, 3), hut(-hw - 4.6, -4.8, "#7cc7d6"), palm(-hw - 5, -1.4, 4.6, 1.2, 1),
      hut(hw + 3.8, 3.4, "#f2cf8a"), sampan(hw + 2.8, -2.4, -1.2, "#2b7a9b", "#8fd14a"), pads(hw + 2.8, 0.6), palm(hw + 5.2, -1.4, -4.4, 1.2, 4),
      sampan(-3.6, -hh - 2.4, 0.1, "#b0602c", "#ff9a1f"), palm(1.6, -1.4, -hh - 3.6, 1.1, 2), hut(6, -hh - 3.2, "#f0a68a"), palm(-hw + 0.5, -1.4, -hh - 4, 1.2, 0)];
  },
  sea: waves(-1.3, "#3aa58a", "#6fcfae"),
};

/* ── Hạ Long: bến gỗ trắng giữa những hòn đảo đá ── */
const STONE = ["#7f8fa8", "#95a4bb", "#6d7c96"];
/** Hòn đảo đá vôi: mấy khối đá dựng đứng, cây xanh phủ đỉnh. */
const isle = (r, h, seed = 0) => [many(4, (i) => { const a = i * 1.7 + seed; const q = i ? r * 0.42 : 0; const t = h * (i ? 0.62 + ((i + seed) % 3) * 0.1 : 1); return [part(cyl(r * (i ? 0.36 : 0.44), r * (i ? 0.52 : 0.66), t, 7), STONE[(i + seed) % 3], [Math.cos(a) * q, t / 2, Math.sin(a) * q, 0, a]), part(sph(1, 8), i % 2 ? "#3f9f58" : "#55b866", [Math.cos(a) * q, t, Math.sin(a) * q, 0, 0, 0, [r * (i ? 0.4 : 0.5), r * 0.26, r * (i ? 0.4 : 0.5)]])]; })];
const sail = (k, w, h, c, p) => part(ext(`buom${k}`, () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(w * 0.7, h * 0.05, w, h * 0.22); s.quadraticCurveTo(w * 1.02, h * 0.7, w * 0.2, h); s.quadraticCurveTo(-w * 0.12, h * 0.5, 0, 0); return s; }, 0.05, 0.02), c, p);
const halong = {
  sky: "#2aa7b8", shade: "#3a6a78", sun: ["#fffdf0", 2.5], air: ["#e2fbff", 1.1], rail: ["#4c8fa3", "#f2fbff"], bits: ["#ff8a5c", "#c98a4b"],
  tile(x, c, r, k, px) { square(x, (r + c) % 2 ? "#c9ecea" : "#d6f3f0", px); },
  floor(x, w, h, px) { for (const [a, b] of [[4, 1.5], [12.4, 4.4], [2.6, 8.6], [10.6, 11.4], [15, 9]]) { x.beginPath(); x.moveTo(a * px, b * px); x.quadraticCurveTo((a + 0.3) * px, (b - 0.2) * px, (a + 0.6) * px, b * px); x.quadraticCurveTo((a + 0.9) * px, (b + 0.2) * px, (a + 1.2) * px, b * px); x.strokeStyle = "#a5dcd9"; x.lineWidth = 6; x.stroke(); } },
  bricks: () => [
    G(part(box(0.8, 0.36, 0.58, 0.05), "#b5692f", [0, 0.18, 0]), part(cyl(0.29, 0.29, 0.8, 14), "#c97c3b", [0, 0.36, 0, 0, 0, Math.PI / 2]), [-0.28, 0.28].map((x) => part(cyl(0.3, 0.3, 0.09, 14), "#ffcf4a", [x, 0.36, 0, 0, 0, Math.PI / 2], { bare: true })), part(box(0.15, 0.17, 0.06, 0.02), "#ffcf4a", [0, 0.36, 0.3])), // rương
    G(many(5, (i) => { const a = (i - 2) * 0.42; return [part(cap(0.085, 0.42), i % 2 ? "#ff7a5c" : "#ff9270", [Math.sin(a) * 0.3, 0.34, (i % 2) * 0.14 - 0.05, 0, 0, -a]), part(sph(0.12, 8), i % 2 ? "#ff7a5c" : "#ff9270", [Math.sin(a) * 0.48, 0.6 + Math.cos(a) * 0.08, (i % 2) * 0.14 - 0.05])]; }), part(cyl(0.3, 0.36, 0.12, 10), "#f3d9c4", [0, 0.06, 0])), // san hô
    G(part(cyl(0.4, 0.34, 0.3, 16), "#e3bd78", [0, 0.15, 0]), part(tor(0.39, 0.045), "#b98a45", [0, 0.31, 0, Math.PI / 2]), [[-0.13, 0.06, 0.5], [0.13, -0.08, 2.4]].map(([x, z, a]) => at(x, 0.42, z, a, 1, part(sph(1, 10), "#5fb5e8", [0, 0, 0, 0, 0, 0, [0.26, 0.12, 0.11]]), part(cone(0.1, 0.16, 4), "#3f94cc", [-0.28, 0, 0, 0, 0, -1.57])))), // rổ cá
    G(part(cyl(0.35, 0.35, 0.7, 16), "#d08a48", [0, 0.35, 0]), part(cyl(0.385, 0.385, 0.22, 16), "#dd9c57", [0, 0.35, 0]), [0.14, 0.56].map((y) => part(cyl(0.385, 0.375, 0.06, 16), "#5b7a94", [0, y, 0], { bare: true })), part(cyl(0.29, 0.29, 0.02, 16), "#a5672f", [0, 0.71, 0], { bare: true })),
  ],
  walls: {
    hon: () => G(part(cyl(1.44, 1.48, 0.18, 14), "#e9f6f2", [0, 0.09, 0]), // hòn Trống Mái: hai tảng đá chụm đầu
      [[-0.55, -0.25, 0.72, 1.5, 0.18], [0.6, 0.1, 0.66, 1.25, -0.2]].map(([x, z, r, t, a], i) => [part(cyl(r * 0.62, r, t, 8), STONE[i], [x, t / 2, z, 0, i, -a]), part(sph(1, 9), STONE[1 - i], [x + a * 1.6, t * 1.02, z, 0, 0, -a * 2, [r * 0.86, r * 0.5, r * 0.7]]), part(sph(1, 9), i ? "#55b866" : "#3f9f58", [x + a * 1.6, t * 1.02 + r * 0.38, z, 0, 0, -a, [r * 0.62, r * 0.26, r * 0.52]])]),
      rock(-0.2, 0.3, 0.95, [0.42, 0.34, 0.34], STONE[2]), rock(1.05, 0.22, -0.8, [0.36, 0.3, 0.34], STONE[1], 1), rock(0.7, 0.2, 0.98, [0.28, 0.24, 0.26], STONE[0], 2)),
    nui: ({ c, r }) => at(0, 0, 0, (c < 8 ? 0 : 2) + (r < 6 ? 0 : 1), 1, isle(1, 1.2, (c < 8 ? 0 : 1) + (r < 6 ? 0 : 1))),
    da: () => G(rock(0, 0.36, 0, [0.46, 0.55, 0.44], STONE[1], 0.5), rock(0.22, 0.2, 0.22, [0.25, 0.26, 0.24], STONE[0], 1.4), part(sph(1, 8), "#55b866", [-0.04, 0.86, -0.02, 0, 0, 0, [0.26, 0.12, 0.24]])),
    buom: () => G(boatHull(0.95, 0.4, 0.42, "#8a4a26", "#c98a4b"), part(cyl(0.035, 0.04, 1.2, 6), "#5a3517", [-0.1, 0.9, 0]), sail("a", 0.62, 1, "#e0523a", [0.18, 0.95, 0.04]), sail("b", 0.4, 0.7, "#f07a4a", [-0.42, 0.8, 0.04])),
  },
  bomb: () => G(part(sph(0.35, 16), "#ffc93c", [0, 0.38, 0]), part(sph(0.33, 14), "#fff6dc", [0, 0.32, 0.05]), [-1, 1].map((k) => [part(sph(0.095, 10), "#ffffff", [k * 0.17, 0.5, 0.27]), part(sph(0.05, 8), INK, [k * 0.17, 0.51, 0.345], { bare: true }), part(sph(1, 8), "#ff9a2e", [k * 0.4, 0.38, 0, 0, 0, k * 0.5, [0.13, 0.08, 0.05]])]), part(tor(0.05, 0.022), "#e0703a", [0, 0.36, 0.385]), many(9, (i) => { const a = i * 0.698; return part(cone(0.045, 0.14, 5), "#ff9a2e", [Math.sin(a) * 0.34, 0.6 - (i % 2) * 0.12, Math.cos(a) * 0.2 - 0.14, -0.6, 0, -Math.sin(a) * 0.9]); }), wick()),
  items: () => tokens({
    bomb: [[-1, 1].map((k) => part(dome(0.26, 1.5), k > 0 ? "#8ec5ff" : "#5aa3f0", [0, k * 0.04 - 0.05, -0.04, k > 0 ? -0.5 : Math.PI - 0.1])), part(sph(0.1, 10), "#ffffff", [-0.03, 0, 0.18]), plus],
    fire: [many(3, (i) => part(cap(0.06, 0.32), "#ff6a1f", [(i - 1) * 0.13, 0.02, 0, 0, 0, -(i - 1) * 0.5])), [[-0.26, 0.2], [0.02, 0.28], [0.27, 0.2]].map(([x, y]) => part(sph(0.085, 8), "#ffb02e", [x, y, 0])), part(cyl(0.12, 0.16, 0.08, 10), "#ffe0c2", [0, -0.22, 0])],
    speed: [sail("c", 0.36, 0.52, "#ffcf2e", [0.05, 0.05, 0]), part(cyl(0.025, 0.025, 0.6, 6), "#8a5a28", [-0.16, 0.04, 0]), part(sph(1, 10), "#b0602c", [0, -0.26, 0, 0, 0, 0, [0.28, 0.08, 0.1]])],
    shield: [part(dome(0.27, 1.6), "#18b87c", [0, -0.08, 0, 0.3]), [[0, 0.16], [-0.14, 0.04], [0.14, 0.04]].map(([x, y]) => part(sph(0.075, 6), "#8ff0c4", [x, y, 0.17, 0, 0, 0, [1, 1, 0.5]], { bare: true })), part(sph(0.1, 8), "#7fd66a", [0.28, -0.06, 0.06]), part(sph(0.07, 6), "#7fd66a", [-0.24, -0.16, 0.1])],
    kick: [part(sph(0.2, 12), "#a855f7", [0, 0.1, 0, 0, 0, 0, [1, 1.05, 1]]), many(5, (i) => part(cap(0.055, 0.14), "#c084fc", [(i - 2) * 0.12, -0.17, 0.05, 0, 0, (i - 2) * 0.3])), [-0.08, 0.08].map((x) => [part(sph(0.055, 8), "#ffffff", [x, 0.12, 0.18]), part(sph(0.028, 6), INK, [x, 0.12, 0.23], { bare: true })])],
    pierce: [part(sph(1, 10), "#ef4444", [-0.08, -0.08, 0, 0, 0, 0.7, [0.22, 0.12, 0.1]]), part(cone(0.045, 0.4, 8), "#ffe0e0", [0.2, 0.19, 0, 0, 0, -0.87]), part(cone(0.1, 0.16, 4), "#c22f2f", [-0.27, -0.25, 0, 0, 0, -0.87]), part(sph(0.03, 6), "#ffffff", [0.02, 0.04, 0.1], { bare: true })],
  }),
  around(hw, hh) {
    const island = (x, z, r, h, k) => at(x, -1.7, z, k, 1, isle(r, h, k), part(cyl(r * 1.05, r * 1.1, 0.1, 14), "#d6f5f0", [0, 0.18, 0], { bare: true }));
    const junk = (x, z, ry, s) => at(x, -1.5, z, ry, s, boatHull(1.7, 0.6, 0.6, "#8a4a26", "#c98a4b"), part(slab(1.1, 0.4, 0.6), "#c97c3b", [-0.7, 0.7, 0]), [[0.75, 0.8, "#e0523a"], [-0.05, 1.05, "#f07a4a"]].map(([a, q, c], i) => [part(cyl(0.05, 0.05, 2.2 * q, 6), "#5a3517", [a - 0.3, 1.2 * q, 0]), sail(`to${i}`, 1.1 * q, 1.8 * q, c, [a + 0.2, 1.5 * q, 0.05])]));
    return [island(-hw - 3.6, -3.6, 2, 3.4, 0), island(-hw - 5.6, 4.4, 1.5, 2.4, 1), junk(-hw - 2.9, 1.6, 0.5, 0.95), island(hw + 4.4, 3.6, 2.1, 3, 2), junk(hw + 3.2, -1.6, -0.4, 1.05), island(hw + 6, -5, 1.6, 3.4, 1),
      island(-5.4, -hh - 4, 1.9, 3, 1), island(2.6, -hh - 3.4, 1.4, 2.2, 2), island(7.4, -hh - 4.8, 2.2, 3.6, 0)];
  },
  sea: waves(-1.5, "#2fb9c4", "#8be4e4"),
};

/* ── Mũi Né: đồi cát và đá đỏ Suối Tiên ── */
const RED = ["#a8503c", "#8f4034", "#bf6548"];
const strata = (w, h, d, n = 3) => many(n, (i) => part(box(w * (1 - i * 0.13), h / n + 0.03, d * (1 - i * 0.12), 0.09), RED[i % 3], [(i % 2) * 0.05, (h / n) * (i + 0.5), 0, 0, i * 0.06]));
const cactus = (s, c = "#3f9a5a") => at(0, 0, 0, 0.3, s, part(cap(0.17, 0.62), c, [0, 0.5, 0]), [[-1, 0.42, 0.22], [1, 0.58, 0.16]].map(([k, y, t]) => [part(cap(0.09, 0.12), c, [k * 0.24, y, 0, 0, 0, Math.PI / 2]), part(cap(0.09, t), c, [k * 0.35, y + 0.15, 0])]), part(sph(0.09, 8), "#ff6fa8", [0, 1.02, 0]));
const muine = {
  sky: "#f0b45e", shade: "#8a4a1e", sun: ["#fff3d0", 2.55], air: ["#ffeedd", 1.05], rail: ["#c27a3c", "#ffd08a"], bits: ["#5fb5e8", "#e3bd78"],
  tile(x, c, r, k, px) { square(x, (r + c) % 2 ? "#f6bd72" : "#fac680", px); },
  floor(x, w, h, px) { for (let i = 0; i < 6; i++) { x.beginPath(); for (let a = 0; a <= 40; a++) { const X = (a / 40) * w; const Y = (i * 2.3 + 0.7) * px + Math.sin(a * 0.42 + i * 1.3) * px * 0.34; if (a) x.lineTo(X, Y); else x.moveTo(X, Y); } x.strokeStyle = "#e9a656"; x.lineWidth = 6; x.stroke(); } }, // gợn cát
  bricks: () => [
    G(part(box(0.84, 0.34, 0.7, 0.05), "#2f9be0", [0, 0.17, 0]), part(box(0.7, 0.04, 0.56, 0.02), "#eaf7ff", [0, 0.34, 0], { bare: true }), [[-0.16, 0], [0.08, 0.02], [0.3, -0.02]].map(([x, z], i) => at(x, 0.42, z, 1.3 + i * 0.12, 0.95, part(sph(1, 10), i % 2 ? "#ff9a6a" : "#c9d8e8", [0, 0, 0, 0, 0, 0, [0.26, 0.1, 0.1]]), part(cone(0.09, 0.14, 4), i % 2 ? "#f07a4a" : "#9fb4cc", [-0.28, 0, 0, 0, 0, -1.57])))), // khay cá
    G(part(bowl("mam", [[0.2, 0], [0.33, 0.16], [0.35, 0.44], [0.2, 0.62], [0.2, 0.7]]), "#6f86a8", [0, 0, 0]), part(cyl(0.24, 0.22, 0.1, 14), "#e05a4a", [0, 0.72, 0]), part(tor(0.21, 0.035), "#f3e2b8", [0, 0.64, 0, Math.PI / 2])), // hũ mắm
    G(part(cyl(0.4, 0.4, 0.14, 18), "#e9c27a", [0, 0.07, 0]), part(cyl(0.34, 0.36, 0.14, 18), "#d4a558", [0.02, 0.21, 0]), part(cone(0.4, 0.36, 20), "#f0cf7a", [0, 0.45, 0]), part(tor(0.25, 0.02), "#c2903a", [0, 0.41, 0, Math.PI / 2], { bare: true })), // nón và nia
    G(many(6, (i) => part(tor(0.27, 0.035), i % 2 ? "#c99a4e" : "#b5823a", [0, 0.34, 0, i * 0.52, i * 1.05, 0])), part(sph(0.22, 8), "#dcb566", [0, 0.34, 0])), // cỏ lăn
  ],
  walls: {
    vom: () => G(at(-0.95, 0, 0.1, 0.1, 1, strata(0.96, 1.15, 1.7, 4)), at(0.95, 0, -0.1, -0.12, 1, strata(0.92, 0.95, 1.9, 4)), part(box(2.5, 0.42, 1.2, 0.16), RED[2], [0, 1.2, -0.1, 0, 0, -0.08]), part(box(1.6, 0.2, 0.86, 0.09), RED[0], [-0.25, 1.46, -0.1, 0, 0, -0.08]), part(box(1.2, 0.5, 1.3, 0.12), RED[1], [0, 0.25, -0.5]), rock(-0.2, 0.18, 1.12, [0.36, 0.26, 0.3], RED[2])),
    mom: ({ c }) => at(0, 0, 0, c < 8 ? 0 : Math.PI, 1, at(-0.3, 0, 0, 0.1, 1, strata(1.2, 1, 0.82)), at(0.58, 0, 0.04, -0.15, 1, strata(0.72, 0.55, 0.74, 2))),
    cay: () => G(rock(0.12, 0.12, 0.14, [0.36, 0.2, 0.32], "#b98a6a"), cactus(1)),
    thung: ({ r }) => G(part(sph(1, 16), r % 2 ? "#2f7fc4" : "#2a9a94", [0, 0.3, 0, 0, 0, 0, [0.46, 0.34, 0.46]]), part(cyl(0.38, 0.3, 0.06, 18), "#7a4a22", [0, 0.56, 0], { bare: true }), part(tor(0.42, 0.055), "#f3e2b8", [0, 0.56, 0, Math.PI / 2]), part(box(0.8, 0.05, 0.16, 0.02), "#c98a4b", [0, 0.6, 0, 0, 0.6])), // thúng chai
  },
  bomb: () => G(part(sph(0.34, 14), "#ee2f7f", [0, 0.38, 0, 0, 0, 0, [1, 1.08, 1]]), many(11, (i) => { const y = i % 3; const a = i * 2.1; return part(cone(0.085, 0.26, 5), y ? "#8fdc5a" : "#ff86b5", [Math.sin(a) * 0.33, 0.24 + y * 0.17, Math.cos(a) * 0.33, Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55]); }), wick("#6fbf4a")),
  items: () => tokens({
    bomb: [part(sph(0.2, 12), "#3b8bff", [0, -0.12, 0]), part(sph(0.12, 10), "#6fb0ff", [0, 0.13, 0]), part(cyl(0.05, 0.06, 0.1, 8), "#8a5a28", [0, 0.27, 0]), plus],
    fire: [many(8, (i) => part(cone(0.07, 0.16, 4), "#ff6a1f", [Math.sin(i * 0.785) * 0.28, Math.cos(i * 0.785) * 0.28, 0, 0, 0, -i * 0.785])), part(cyl(0.19, 0.19, 0.1, 18), "#ffd23f", [0, 0, 0, Math.PI / 2])],
    speed: board("#ffcf2e", "#e0703a"),
    shield: [at(0, -0.36, 0, 0, 0.66, cactus(1, "#18b87c"))],
    kick: boot("#a855f7", "#f3e2b8"),
    pierce: many(4, (i) => part(cone(0.2 - i * 0.045, 0.2, 10), i % 2 ? "#ff8a8a" : "#ef4444", [i * 0.055 - 0.06, -0.2 + i * 0.14, 0, 0, 0, -0.38])),
  }),
  around(hw, hh) {
    const dune = (x, z, a, b, h, c, ry = 0) => part(sph(1, 16), c, [x, -1.9, z, 0, ry, 0, [a, h, b]]);
    const jeep = at(-hw - 3, -0.72, 2.2, 0.9, 0.95, part(box(1.9, 0.42, 0.95, 0.1), "#3f9a94", [0, 0.45, 0]), part(box(0.6, 0.1, 0.8, 0.03), "#3a2a20", [-0.2, 0.7, 0]), part(box(0.06, 0.4, 0.85, 0.02), "#cfe8f0", [0.3, 0.85, 0, 0, 0, 0.3]), [-0.6, 0.62].flatMap((x) => [-0.48, 0.48].map((z) => part(cyl(0.25, 0.25, 0.18, 12), "#2b2b38", [x, 0.25, z, Math.PI / 2]))));
    return [dune(-hw - 5, -3.2, 5, 3.4, 2.5, "#f3b062", 0.3), dune(-hw - 3.6, 4.4, 4.4, 3.2, 1.6, "#ffcc85", -0.2), jeep, dune(-3, -hh - 5.4, 7, 3.6, 2.3, "#ffcf8c", 0.1), dune(6, -hh - 5, 5.6, 3, 1.7, "#f3b062", -0.15),
      palm(hw + 2.4, -1.6, -4.4, 1.15, 2.4), palm(hw + 2, -1.6, 5.4, 1, 0.4), [[hw + 4.8, -1, "#2f7fc4"], [hw + 5.8, 2.4, "#2a9a94"]].map(([x, z, c]) => [part(sph(1, 14), c, [x, -1.35, z, 0, 0, 0, [0.8, 0.42, 0.8]]), part(cyl(0.62, 0.5, 0.06, 16), "#7a4a22", [x, -1, z], { bare: true }), part(tor(0.68, 0.08), "#f3e2b8", [x, -1, z, Math.PI / 2])])];
  },
  /** Cát chung quanh, bên phải là biển với một dải bọt sóng. */
  sea: (hh, hw) => plain(-1.6, 1024, 1, (x) => {
    const shore = 1024 * (0.5 + (hw + 3) / 110); // vị trí mép nước trên tấm vẽ
    x.fillStyle = "#f9c077"; x.fillRect(0, 0, 1024, 1024);
    for (const [d, c] of [[-7, "#e2a255"], [0, "#ffffff"], [6, "#4fc6dc"], [36, "#2ba6cc"]]) { x.beginPath(); x.moveTo(1024, 0); for (let i = 0; i <= 1024; i += 8) x.lineTo(shore + d + Math.sin(i * 0.12) * 3.5, i); x.lineTo(1024, 1024); x.fillStyle = c; x.fill(); }
  }),
};

/* ── Tây Bắc: nhà sàn giữa rừng, ruộng bậc thang phía xa ── */
const pine = (x, y, z, s) => at(x, y, z, 0, s, part(cyl(0.14, 0.18, 0.7, 8), "#7a5230", [0, 0.35, 0]), [[0.85, 0.9, 0.95], [0.66, 0.8, 1.5], [0.44, 0.7, 2]].map(([r, h, q], i) => part(cone(r, h, 9), i % 2 ? "#2f8a56" : "#24774a", [0, q, 0])));
const THATCH = "#c9a154";
const taybac = {
  sky: "#3f8f6a", shade: "#24452c", sun: ["#fff6da", 2.45], air: ["#e2ffee", 1.05], rail: ["#6b4a2c", "#a97a4a"], bits: ["#c98a4b", "#8fd14a"],
  tile(x, c, r, k, px) { square(x, (r + c) % 2 ? "#9ccb72" : "#a6d47c", px); if (k > 0.93) for (let i = 0; i < 5; i++) disc(x, 48 + Math.cos(i * 1.257) * 8, 48 + Math.sin(i * 1.257) * 8, 6, i ? "#ffffff" : "#ffe1ee"); }, // hoa ban rụng
  floor(x, w, h, px) { x.lineCap = "round"; for (const [c, q] of [["#c9ad74", 1.3], ["#d8bf88", 1.05]]) { for (const s of [1, -1]) { x.beginPath(); x.moveTo(w / 2 - s * w * 0.5, h / 2 - s * h * 0.5 + s * px * 0.5); x.bezierCurveTo(w / 2 - s * w * 0.2, h / 2 - s * h * 0.5, w / 2 - s * w * 0.34, h / 2 - s * px * 0.4, w / 2, h / 2 + px * 0.2); x.strokeStyle = c; x.lineWidth = px * q; x.stroke(); } } }, // đường mòn
  bricks: () => [
    G(many(6, (i) => { const [z, y] = [[-0.26, 0.13], [0, 0.13], [0.26, 0.13], [-0.13, 0.36], [0.13, 0.36], [0, 0.59]][i]; return [part(cyl(0.13, 0.13, 0.76, 10), i % 2 ? "#a5693a" : "#b97a48", [0, y, z, 0, 0, Math.PI / 2]), part(cyl(0.085, 0.085, 0.78, 10), "#f0cf98", [0, y, z, 0, 0, Math.PI / 2], { bare: true })]; })), // bó củi
    G(part(cyl(0.36, 0.24, 0.5, 14), "#c98f4a", [0, 0.25, 0]), part(tor(0.35, 0.045), "#8f5f2c", [0, 0.5, 0, Math.PI / 2]), many(5, (i) => { const a = i * 1.257; return [part(cap(0.085, 0.2), "#ffd23f", [Math.sin(a) * 0.17, 0.6, Math.cos(a) * 0.17, Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35]), part(cone(0.07, 0.2, 5), "#7cc24a", [Math.sin(a) * 0.3, 0.52, Math.cos(a) * 0.3, Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9])]; })), // gùi ngô
    G([[0, 0, 1], [0.24, 0.18, 0.62], [-0.24, 0.16, 0.5]].map(([x, z, s]) => at(x, 0, z, x * 4, s, part(cyl(0.11, 0.14, 0.44, 10), "#fff2dc", [0, 0.22, 0]), part(dome(0.34, 1.5), "#e8503a", [0, 0.4, 0]), [[0, 0.72, 0.1], [0.2, 0.58, 0.14], [-0.19, 0.58, 0.16]].map((p) => part(sph(0.06, 6), "#ffffff", p, { bare: true }))))), // nấm
    G(part(bowl("can", [[0.2, 0], [0.34, 0.18], [0.34, 0.38], [0.17, 0.56], [0.2, 0.64]]), "#5f4a3a", [0, 0, 0]), part(tor(0.34, 0.03), "#d98a4d", [0, 0.28, 0, Math.PI / 2], { bare: true }), [[-0.35, 0.02], [0.3, 0.06], [0.05, -0.3]].map(([a, z]) => part(cyl(0.022, 0.022, 0.56, 6), "#e8c07a", [a * 0.35, 0.84, z, z, 0, -a]))), // rượu cần
  ],
  walls: {
    san: () => G(posts([-2.1, -0.7, 0.7, 2.1], [-1, 1.05], 0.5, 0.25, "#6b4426", 0.12), part(box(4.9, 0.16, 2.8, 0.05), "#b07a45", [0, 0.54, 0]), part(box(4.1, 0.5, 1.8, 0.04), "#8f5a30", [0, 0.8, -0.3]), [-1.3, 0, 1.3].map((x) => part(box(0.54, 0.44, 0.06, 0.02), x ? "#ffe08a" : "#4a2a14", [x, 0.88, 0.62], { basic: !!x })),
      part(roof(4.9, 2.4, 0.62), THATCH, [0, 1.02, -0.3]), [[0.62, 0.32], [0.97, 0.14]].map(([z, y]) => part(box(4.92, 0.05, 0.1, 0.02), "#a9823a", [0, 1.02 + y, z - 0.3, 0.48], { bare: true })), [-0.7].map((z) => part(box(4.92, 0.05, 0.1, 0.02), "#a9823a", [0, 1.29, z - 0.3, -0.48], { bare: true })), part(box(5, 0.14, 0.24, 0.05), "#a47f3a", [0, 1.63, -0.3]), [-2.4, 2.4].flatMap((x) => [-1, 1].map((k) => part(box(0.1, 0.5, 0.1, 0.02), "#6b4426", [x, 1.78, -0.3 + k * 0.1, k * 0.6]))), many(5, (i) => part(slab(0.06, 0.26, 0.06), "#6b4426", [-2 + i, 0.72, 1.3])), part(slab(4.7, 0.06, 0.08), "#6b4426", [0, 0.86, 1.3]), part(slab(0.6, 0.08, 0.36), "#b07a45", [1.4, 0.28, 1.42])),
    cay: () => G(part(cyl(0.2, 0.32, 0.6, 9), "#7a5230", [0, 0.3, 0]), part(cone(0.62, 0.72, 10), "#24774a", [0, 0.82, 0]), part(cone(0.44, 0.62, 10), "#2f8a56", [0, 1.24, 0])),
    da: ({ c }) => at(0, 0, 0, c < 8 ? 0 : Math.PI, 1, rock(-0.38, 0.38, 0, [0.58, 0.6, 0.45], "#8d97a3", 0.5), rock(0.5, 0.26, 0.04, [0.46, 0.42, 0.42], "#a5afba", 1.3), part(sph(1, 9), "#5fae4c", [-0.42, 0.86, -0.02, 0, 0, 0, [0.38, 0.16, 0.32]]), part(sph(0.05, 6), "#ffffff", [-0.3, 1.02, 0.1], { bare: true })),
    goc: () => G(part(cyl(0.38, 0.46, 0.56, 12), "#7a5230", [0, 0.28, 0]), part(cyl(0.34, 0.34, 0.03, 12), "#e2bf88", [0, 0.57, 0]), part(tor(0.2, 0.018), "#b98a50", [0, 0.59, 0, Math.PI / 2], { bare: true }), part(sph(1, 7), "#5fae4c", [-0.3, 0.2, 0.3, 0, 0, 0, [0.22, 0.16, 0.16]])),
  },
  bomb: () => G(part(sph(0.34, 16), "#e0312f", [0, 0.4, 0]), [["#ffd23f", 0], ["#2f9be0", 1.047], ["#3fb56b", 2.094]].map(([c, a]) => part(tor(0.335, 0.045), c, [0, 0.4, 0, 0, a, 0])), ["#ffd23f", "#2f9be0", "#ff7ac0", "#3fb56b", "#ffffff"].map((c, i) => { const a = i * 1.257 + 0.5; return part(cone(0.07, 0.26, 6), c, [Math.sin(a) * 0.36, 0.13, Math.cos(a) * 0.36, Math.cos(a) * -0.4, 0, Math.sin(a) * 0.4]); }), shine, wick("#ffd23f")), // quả còn có tua
  items: () => tokens({
    bomb: [many(4, (i) => part(cone(0.24 - i * 0.045, 0.18, 9), i % 2 ? "#5a86c9" : "#3b6fc4", [0, -0.16 + i * 0.12, 0])), part(cyl(0.03, 0.03, 0.12, 6), "#7a5230", [0, 0.32, 0]), plus],
    fire: [part(cyl(0.05, 0.035, 0.34, 8), "#8a5a34", [0, -0.2, 0]), part(cyl(0.1, 0.07, 0.1, 10), "#5a3a22", [0, -0.02, 0]), fire(0.17, 0.68)],
    speed: [part(tor(0.2, 0.065, 4.4), "#ffcf2e", [0, 0, 0, 0, 0, -0.63]), [-0.17, 0, 0.17].map((x) => part(sph(0.028, 6), "#8a5a28", [x, x ? -0.1 : 0.2, 0.07], { bare: true }))].flat(),
    shield: [part(cyl(0.29, 0.29, 0.07, 20), "#18b87c", [0, 0, 0, Math.PI / 2]), [0.2, 0.11].map((r) => part(tor(r, 0.02), "#b6f5cc", [0, 0, 0.05], { bare: true })), part(sph(0.07, 8), "#ffd23f", [0, 0, 0.06])],
    kick: boot("#a855f7", "#5a3a22"),
    pierce: [spear("#ef4444", "#8a5a34"), [-1, 1].map((k) => part(box(0.05, 0.14, 0.03, 0.01), "#ffffff", [-0.13 + k * 0.05, -0.25 - k * 0.02, 0, 0, 0, -0.6 + k * 0.6]))],
  }),
  around(hw, hh) {
    const terrace = (x, z, r, n, turn = 0) => many(n, (i) => [part(cyl(r - i * 0.72, r - i * 0.72 + 0.12, 0.42, 18), i % 2 ? "#e3cf4e" : "#8ccf52", [x + i * 0.3 * Math.cos(turn), -1.4 + i * 0.42, z - i * 0.24, 0, 0, 0, [1.25, 1, 0.9]])]); // ruộng bậc thang
    return [terrace(-hw - 4.6, -2.6, 3.4, 5, 2.6), pine(-hw - 2.4, -1.5, 2.6, 1.2), pine(-hw - 4, -1.5, 4.4, 1.5), rock(-hw - 2.5, -1.2, 5.6, [0.8, 0.6, 0.7], "#8d97a3"),
      terrace(hw + 5, 3.4, 3.2, 4, 0.4), pine(hw + 2.6, -1.5, -3.8, 1.4), pine(hw + 4.6, -1.5, -5, 1.7), pine(hw + 4.4, -1.5, -1.8, 1.1),
      [[-6.4, 3.4, "#4a9a72"], [0.6, 4, "#5aa884"], [7.6, 3.6, "#3f8f6a"]].map(([x, h, c], i) => part(cone(4.6, h, 7), c, [x, -1.5 + h / 2 - 0.6, -hh - 6.4, 0, i])), pine(-3, -1.5, -hh - 2.4, 1.1), pine(4.4, -1.5, -hh - 2.2, 1.2)];
  },
  sea: () => plain(-1.55, 256, 10, (x) => { x.fillStyle = "#6fb45a"; x.fillRect(0, 0, 256, 256); for (const [a, b] of [[60, 80], [180, 200]]) for (const d of [-9, 0, 9]) line(x, [[a + d * 0.4, b], [a + d, b - 20]], "#5a9e4a", 6); }),
};

export const MAPS = { "cau-rong": dragon, "sai-gon": saigon, "hoi-an": hoian, "cuu-long": mekong, "ha-long": halong, "mui-ne": muine, "tay-bac": taybac };
