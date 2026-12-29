/*
 * Các bản đồ của Đặt Boom: sàn, vật cứng, đồ vỡ được, bom, vật phẩm và cảnh chung quanh. Tên và chỗ đặt vật cứng ở MAPS trong ../game/boom-config.js, cùng khóa.
 *
 * Mỗi bản đồ: sky màu nền xa, shade màu bóng dưới chân, sun và air ánh sáng, bits màu mảnh vỡ, bricks các loại đồ vỡ được, walls dựng từng vật cứng
 * (gốc ở giữa vật, dưới sàn), bomb quả bom, show vật chỉ hiện lúc có đặc sản (nếu cần), items sáu vật phẩm.
 * Phần nhìn chung quanh: skin màu nào phủ chất liệu gì (boom-chat.js), floor vẽ mặt sàn theo đơn vị ô với gốc ở giữa bàn, ground vẽ mặt đất hoặc mặt nước
 * chung quanh nằm ở độ cao gy, water chỗ nào là nước, edge sàn kê và lan can, around cảnh vật, lamps đèn màu (nhiều nhất 6), cloud bóng mây, ray nắng chéo.
 *
 * Giữ cho gọn mắt: hoa văn sàn nhạt hơn mọi vật đặt trên nó, mỗi bản đồ một vật lớn làm điểm nhấn, chung quanh mỗi món đặt có chỗ chứ không rải kín.
 * Vật cứng luôn trông nặng, đồ vỡ được luôn nhỏ và nhẹ. Vật cao quá 1,6 ô sẽ che mất ô phía sau.
 */
import * as THREE from "three";
import { INK, G, bolt, bowl, box, cap, cone, cyl, dome, drill, ext, flame, geo, part, poly, shield, slab, sph, tor } from "./boom-hinh.js";
import { D, any, tint, wavy } from "./bit-ve.js";

/* ── Đồ dùng chung ── */
const at = (x, y, z, ry, s, ...a) => { const g = G(...a); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); return g; };
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
/** Mảnh có chỉ thẳng chất liệu. */
const mk = (k, g, c, p, o = {}) => part(g, c, p, { ...o, k });
const both = (f) => [-1, 1].map(f);
/** Màu của những món bản đồ nào cũng có. */
const SKIN = { "#3fa34d": "la", "#57bd5e": "la", "#a9743f": "vo", "#bb8449": "vo", "#2fae5c": "la", "#1f8f4c": "la", "#8a5a34": "vo", "#7a5230": "vo", "#5a3517": "go", "#c98a4b": "van", "#8a4a26": "go" };
/** Vẽ gọn trong một ô chữ nhật; f nhận nửa rộng, nửa cao, gốc ở giữa ô đó. */
const zone = (x, l, t, w, h, f) => { x.save(); x.beginPath(); x.rect(l, t, w, h); x.clip(); x.translate(l + w / 2, t + h / 2); f(w / 2, h / 2); x.restore(); };
/** Hạt sạn li ti của mặt nhựa, mặt đất. */
const grit = (x, r, a, b, n, [hi, lo] = ["rgba(255,255,255,.16)", "rgba(10,12,30,.2)"]) => { for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? hi : lo; const s = any(r, 0.02, 0.055); x.fillRect(any(r, -a, a), any(r, -b, b), s, s); } };
const bar = (x, c, l, t, w, h) => { x.fillStyle = c; x.fillRect(l, t, w, h); };
/** Mặt nước nhìn từ trên: loang sâu nông, vài vệt gợn dài. */
const pool = (x, r, w, h, c, deep, n = 60) => { D.fill(x, w, h, c); x.globalAlpha = 0.5; for (let i = 0; i < 46; i++) D.blob(x, any(r, -w, w), any(r, -h, h), any(r, 1.6, 5), any(r, 0.8, 2.2), r, i % 3 ? tint(c, i % 2 ? 0.12 : -0.08) : deep); for (let i = 0; i < n; i++) { const X = any(r, -w, w); const Y = any(r, -h, h); const l = any(r, 0.6, 1.8); wavy(x, X, Y, X + l, Y, 0.1, tint(c, 0.4), 0.05); } x.globalAlpha = 1; };
/** Bệ đỡ và lan can quanh bàn. Người bị loại đứng trên lan can nên chỗ đặt không đổi. */
const deck = (hw, hh, [side, sk], [rail, rk], post) => { const w = hw * 2; const h = hh * 2; return [mk(sk, box(w + 0.9, 3, h + 0.9, 0.1), side, [0, -1.53, 0]), both((k) => mk(rk, box(0.3, 0.5, h + 1, 0.08), rail, [k * (hw + 0.2), 0.2, 0])), both((k) => mk(rk, box(w + 0.7, 0.5, 0.3, 0.08), rail, [0, k > 0 ? 0.02 : 0.2, k * (hh + 0.2) + (k > 0 ? 0.12 : 0)])), post && both((k) => both((q) => mk(post[1], box(0.52, 0.66, 0.52, 0.08), post[0], [k * (hw + 0.2), q > 0 ? 0.12 : 0.3, q * (hh + 0.22)])))]; };
/** Khoảng cách tới bệ bàn, dùng để vẽ bọt nước vỗ quanh. */
const SHORE = "length(max(abs(p)-vec2(10.95,7.95),0.))";
const isles = (list) => list.reduce((s, [x, z, r]) => `min(${s},length(p-vec2(${x.toFixed(2)},${z.toFixed(2)}))-${r.toFixed(2)})`, SHORE);
/** Dây đèn hoặc cờ võng giữa hai điểm: f dựng món thứ i tại [x, y, z]. */
const swag = ([x0, y0, z0], [x1, y1, z1], n, dip, f) => [many(n + 1, (i) => { const p = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * dip, z0 + (z1 - z0) * t]; const a = p(i / (n + 1)); const b = p((i + 1) / (n + 1)); const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return part(cyl(0.014, 0.014, 1, 4), "#2a2438", [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 0, 0, Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2, [1, L, 1]], { bare: true }); }), many(n, (i) => { const t = (i + 1) / (n + 1); return f(i, [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * dip, z0 + (z1 - z0) * t]); })];
const tree = (x, y, z, s, k = "la", c = "#4fae4a") => at(x, y, z, x + z, s, mk("vo", cyl(0.12, 0.22, 1.2, 8), "#8a5a34", [0, 0.6, 0]), [[0, 1.6, 0, 0.72], [-0.52, 1.42, 0.16, 0.5], [0.52, 1.44, 0.14, 0.52], [0.08, 1.38, 0.5, 0.48], [-0.12, 2, -0.06, 0.46]].map(([a, b, d, r], i) => mk(k, sph(1, 11), i > 3 ? tint(c, 0.12) : c, [a, b, d, 0, i, 0, [r, r * 0.86, r]])));
/** Mái ngói hai tấm dốc, thấy rõ từng hàng ngói. */
const tiled = (w, d, h, y, c = "#b5563a", k = "ngoi") => { const L = Math.hypot(d / 2, h) + 0.14; const a = Math.atan2(h, d / 2); return [both((q) => mk(k, slab(w, 0.12, L), c, [0, y + h / 2, (q * d) / 4, q * a])), mk(k, cyl(0.1, 0.1, w + 0.1, 8), tint(c, -0.2), [0, y + h + 0.05, 0, 0, 0, Math.PI / 2])]; };
/** Nhà phố mặt quay về phía người xem. o.top: ngoi mái ngói, san sân thượng có bồn nước, vuon sân thượng trồng cây. */
const house = (x, y, z, w, t, wall, o = {}) => { const d = o.d || 2.2; const f = d / 2; const win = o.win || "#ffe08a"; const n = Math.max(1, Math.round(t / 1.25)); const H = t / n; const wet = o.shut || "#2f7d74"; return at(x, y, z, o.turn || 0, 1,
  mk(o.k || "voi", slab(w, t, d), wall, [0, t / 2, 0]),
  many(n, (j) => j ? [both((k) => [part(slab(w * 0.17, H * 0.5, 0.05), win, [k * w * 0.24, H * (j + 0.5), f + 0.02], lit), both((q) => mk("go", slab(w * 0.09, H * 0.54, 0.07), wet, [k * w * 0.24 + q * w * 0.135, H * (j + 0.5), f + 0.04]))]), mk("tang", slab(w + 0.1, 0.1, d + 0.12), tint(wall, 0.35), [0, H * j, 0])] : [mk("van", slab(w * 0.24, H * 0.72, 0.07), "#7a4a2a", [-w * 0.26, H * 0.36, f + 0.03]), part(slab(w * 0.34, H * 0.44, 0.05), win, [w * 0.18, H * 0.48, f + 0.02], lit)]),
  o.awn && mk(o.awn, box(w * 0.92, 0.09, 0.8, 0.02), "#ffffff", [0, H * 0.96, f + 0.34, 0.32]),
  o.top === "ngoi" || !o.top ? tiled(w + 0.36, d + 0.5, 0.8, t - 0.02, o.roof || "#b5563a") : [mk("tang", slab(w + 0.16, 0.22, d + 0.16), tint(wall, 0.4), [0, t + 0.06, 0]), mk("da", slab(w - 0.16, 0.06, d - 0.16), "#c9b8a4", [0, t + 0.17, 0], { bare: true }), o.top === "san" ? [mk("ton", cyl(0.42, 0.42, 0.7, 16), "#c9d6e6", [w * 0.22, t + 0.52, -d * 0.16]), mk("thep", box(0.6, 0.4, 0.5, 0.05), "#aab6c8", [-w * 0.24, t + 0.36, 0.1])] : [[-0.26, 0.02, 0.28].map((q, i) => mk(i === 1 ? "hoahong" : "la", sph(0.32, 10), i === 1 ? "#ff7ab8" : "#4fae4a", [q * w, t + 0.52, (i % 2) * 0.3 - 0.1])), mk("van", box(w * 0.8, 0.24, 0.5, 0.04), "#a9683a", [0, t + 0.28, 0.02])]]); };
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
  sky: "#2b1f55", shade: "#0f1430", sun: ["#ffd9ae", 2.15], air: ["#d2c8ff", 1.35], bits: ["#ff8a1f", "#ffffff"],
  skin: { ...SKIN, "#ffb31f": "vay", "#ff9812": "vay", "#4a4f80": "da", "#8f9bd6": "tang", "#565f94": "thep", "#ff7a1f": "soccam", "#f4f0ff": "hoalam", "#ff6fb0": "hoahong", "#a9b2d6": "da", "#5b4632": "dat", "#ff5a2a": "nhua", "#f3f0ff": "go", "#8a7fb0": "da" },
  gy: -1.5, cloud: 0, ray: 0.3, slab: { bump: 2.6, gloss: 0.16 }, water: { wet: "1.-smoothstep(12.9,13.,p.x)*step(-8.2,p.y)", foam: `min(${SHORE},99.)`, lace: 0.35, surf: 0.4, bump: 2, gloss: 0.3, shine: 40 },
  lamps: (hw, hh, boss) => [...[-8, 8].flatMap((x) => [-5, 5].map((z) => [x, 1.2, z, 4, "#ffb347", 3.4])), ...(boss ? [[-4, 1.2, 0, 3.8, "#ffb347", 3.2], [4, 1.2, 0, 3.8, "#ffb347", 3.2]] : [[0, 1.2, -3, 3.8, "#ffb347", 3.2], [0, 1.2, 3, 3.8, "#ffb347", 3.2]])],
  floor(x, r, a, b) { // mặt cầu nhựa có vạch, hai lối đi bộ lát gạch, dải giữa lát đá cho rồng nằm
    const c = "#8d95c0"; D.fill(x, a, b, c); D.mottle(x, r, a, b, c, 80, 0.25, 0.09, 1.3); grit(x, r, a, b, 2600);
    x.globalAlpha = 0.16; for (const Y of [-5.2, -4, -2, 2, 4, 5.2]) bar(x, "#262b4a", -a, Y - 0.16, a * 2, 0.32); x.globalAlpha = 1;
    for (const Y of [-2.5, 2.5]) for (let i = 0; i < 11; i++) bar(x, "#e9ecff", -a + i * 2 + 0.05, Y - 0.06, 0.9, 0.12);
    for (let i = 0; i < 5; i++) D.crack(x, any(r, -a, a), any(r, -6, 6), 1.6, r, "rgba(35,38,70,.5)", 0.035);
    for (const k of [-1, 1]) { zone(x, -a, k < 0 ? -b : b - 1, a * 2, 1, (w, h) => D.tiles(x, r, w, h, 0.5, ["#c5b3c9", "#b6a6c4", "#d2bfc9"], { joint: "#83779a", gap: 0.045 })); bar(x, "#4a4f7a", -a, k * (b - 1) - 0.09, a * 2, 0.18); for (let X = -a; X < a; X += 1) bar(x, "#ffd05a", X, k * (b - 1) - 0.09, 0.5, 0.18); }
    zone(x, -a, -0.5, a * 2, 1, (w, h) => D.tiles(x, r, w, h, 0.5, ["#8b84b4", "#7f79aa", "#9690bd"], { joint: "#575486", gap: 0.05, long: 2, off: 0.5 })); for (const Y of [-0.54, 0.46]) bar(x, "#ffcf5a", -a, Y, a * 2, 0.08);
  },
  /** Sông Hàn soi trời hoàng hôn: phía xa cam hồng, gần lại thì tím rồi xanh thẫm, đèn phố hắt xuống thành vệt. */
  ground(x, r, a, b, hw, hh) {
    const g = x.createLinearGradient(0, -hh - 5, 0, hh + 4); for (const [k, c] of [[0, "#ff9a62"], [0.2, "#ee7290"], [0.48, "#8f5cb8"], [0.78, "#4c55a6"], [1, "#35468f"]]) g.addColorStop(k, c); x.fillStyle = g; x.fillRect(-a, -b, a * 2, b * 2);
    x.globalAlpha = 0.28; for (let i = 0; i < 60; i++) D.blob(x, any(r, -20, 20), any(r, -14, 14), any(r, 1, 3.4), any(r, 0.3, 0.8), r, ["#ffd0a0", "#3a3f8a", "#d08ad8"][i % 3]); x.globalAlpha = 1;
    [-15.6, -12, -6, 0.6, 6.2, 11.4, 15.8].forEach((X, i) => { const c = ["#ffd98a", "#8fe0ff", "#ffa8dc"][i % 3]; for (let k = 0; k < 16; k++) { x.globalAlpha = 0.75 * (1 - k / 17); bar(x, c, X - any(r, 0.35, 0.9), -hh - 2.6 + k * 0.42, any(r, 0.7, 1.7), 0.09); } }); x.globalAlpha = 1;
    zone(x, 12.95, -8.2, 24, 40, (w, h) => D.tiles(x, r, w, h, 0.8, ["#a994b8", "#9a86ad", "#b8a2bf"], { joint: "#6b5c88", gap: 0.06 }));
  },
  edge: (hw, hh) => [deck(hw, hh, ["#5a5f96", "da"], ["#8f9bd6", "thep"], ["#c9b7dc", "tang"]), both((k) => both((q) => part(sph(0.17, 10), "#ffe9a0", [k * (hw + 0.2), q > 0 ? 0.6 : 0.78, q * (hh + 0.22)], { basic: true })))],
  around(hw, hh) {
    const ship = (x, z, ry, s) => at(x, -1.4, z, ry, s, mk("van", sph(1, 14), "#f3e6e0", [0, 0.2, 0, 0, 0, 0, [2, 0.45, 0.62]]), mk("go", sph(1, 14), "#c9455a", [0, 0.06, 0, 0, 0, 0, [2.03, 0.36, 0.65]]), part(slab(2.4, 0.36, 0.8), "#ffd98a", [0, 0.62, 0], { basic: true }), many(6, (i) => mk("go", slab(0.08, 0.38, 0.84), "#8a4a5a", [-1 + i * 0.4, 0.62, 0])), mk("go", slab(2.5, 0.1, 0.94), "#ffffff", [0, 0.85, 0]), part(slab(1.6, 0.3, 0.64), "#ff9ad0", [-0.1, 1.04, 0], { basic: true }), many(4, (i) => mk("go", slab(0.08, 0.32, 0.68), "#8a4a5a", [-0.74 + i * 0.43, 1.04, 0])), mk("ngoi", slab(1.8, 0.1, 0.8), "#4f7ad0", [-0.1, 1.24, 0]));
    const tower = (x, z, w, t, c, win) => at(x, -4.6, z, 0, 1, mk("thep", slab(w, t, w), c, [0, t / 2, 0]), many(3, (i) => [-0.28, 0, 0.28].map((q, k) => (i + k) % 4 !== 3 && part(slab(w * 0.2, 0.26, 0.05), win, [q * w, t - 0.7 - i * 0.72, w / 2 + 0.03], lit))), mk("tang", slab(w + 0.12, 0.16, w + 0.12), tint(c, 0.3), [0, t, 0]));
    const wheel = at(hw + 4.2, -1.5, -1.9, 0, 0.82, part(tor(1.9, 0.07), "#e9edff", [0, 2.4, 0]), part(tor(1.55, 0.04), "#ff9ad0", [0, 2.4, 0], { basic: true, bare: true }), many(4, (i) => mk("thep", box(3.8, 0.05, 0.05, 0.01), "#aab4e8", [0, 2.4, 0, 0, 0, i * 0.785])), many(8, (i) => part(sph(0.24, 9), ["#ff5a7a", "#ffd23f", "#5ad8ff", "#8fe07a"][i % 4], [Math.sin(i * 0.785 + 0.39) * 1.95, 2.4 + Math.cos(i * 0.785 + 0.39) * 1.95, 0.08], { basic: true })), both((k) => mk("thep", box(0.14, 2.7, 0.14, 0.03), "#6a74b0", [k * 0.55, 1.2, -0.16, 0, 0, k * 0.42])), part(sph(0.24, 10), "#fff3c0", [0, 2.4, 0.12], { basic: true }));
    const quay = (X) => [mk("da", slab(0.5, 1, 40), "#7a6ea6", [X, -1.62, 13]), [-6, 2.6, 5.4].map((z, i) => tree(X + 1.9, -1.5, z, 0.95 + (i % 2) * 0.2, i === 1 ? "hoahong" : "la", ["#3f9a68", "#ff8fc0", "#37906a"][i])), [-4.4, 1.6, 6.6].map((z) => [mk("thep", cyl(0.05, 0.07, 1.4, 7), "#565f94", [X + 0.7, -0.8, z]), part(sph(0.2, 10), "#ffe9a0", [X + 0.7, 0, z], { basic: true })]), at(X + 1.5, -1.5, 0.6, -0.4, 1, both((k) => mk("go", box(0.12, 0.4, 0.5, 0.02), "#6b4a5a", [k * 0.5, 0.2, 0])), mk("van", box(1.3, 0.1, 0.5, 0.02), "#c98a6b", [0, 0.44, 0]))];
    return [ship(-hw - 3.2, -0.4, 1.25, 1), ship(-hw - 4.6, 5.2, 0.4, 0.75), ship(-hw - 5, -5, 0.2, 0.7), wheel, quay(hw + 2.7), [-14.6, -10.6, -4.4, 1.8, 6.4, 11, 15.2].map((X, i) => tower(X, -hh - 4 - (i % 3) * 0.7, 2 + (i % 2) * 0.6, 4.6 + ((i * 7) % 4) * 0.6, ["#5a4f9e", "#3f5fb8", "#7a4f9f"][i % 3], ["#ffd98a", "#7fe0ff", "#ff9ad0"][i % 3]))];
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
      if (c > 16) return G(scales(6, (t) => [-0.75 + t * 1.3, 0.16 + Math.sin(t * 2.4) * 0.62, 0.9 - t * 1.6]), part(cone(0.26, 0.6, 4), GOLD[2], [0.76, 0.72, 0, 0, 0, -0.7])); // đuôi
      const n = w * 3 + 1; const top = w > 3 ? 1.35 : 1;
      return G(scales(n, (t) => [(t - 0.5) * (w - 0.45), 0.12 + Math.sin(t * Math.PI) * top, Math.cos(t * Math.PI) * 1.1]), part(slab(w - 0.2, 0.16, 0.7), "#4a4f80", [0, 0.08, 0]), many(w * 2 - 1, (i) => part(cyl(0.035, 0.035, top * 0.8, 6), "#e9edff", [(i - w + 1) * 0.4, top * 0.45, 0], { bare: true })));
    },
    quay: ({ c }) => { const k = c < 10 ? "socdo" : "socxanh"; return G(mk("van", box(1.76, 0.62, 0.72, 0.05), "#c98a6b", [0, 0.31, 0.02]), mk("tang", box(1.86, 0.1, 0.84, 0.03), "#e9e2f2", [0, 0.66, 0.02]), both((q) => mk("thep", cyl(0.045, 0.045, 0.7, 7), "#e8ecff", [q * 0.8, 0.95, -0.2])), many(3, (i) => part(cyl(0.1, 0.08, 0.2, 10), ["#ffd23f", "#ff6fa0", "#5ad8ff"][i], [-0.45 + i * 0.45, 0.8, 0.14])), mk(k, box(1.96, 0.1, 0.92, 0.03), "#ffffff", [0, 1.28, 0, 0.16])); },
    tim: () => G(mk("da", cyl(0.42, 0.46, 0.26, 14), "#8f9bd6", [0, 0.13, 0]), mk("tron", ext("tim-cau", () => { const q = new THREE.Shape(); q.moveTo(0, -0.42); q.bezierCurveTo(-0.78, 0.12, -0.42, 0.62, 0, 0.26); q.bezierCurveTo(0.42, 0.62, 0.78, 0.12, 0, -0.42); return q; }, 0.2, 0.06), "#ff4d6d", [0, 0.72, 0, -0.25]), part(sph(0.06, 7), "#ffffff", [-0.2, 0.92, 0.1], lit)),
    cot: () => G(mk("da", box(0.84, 0.3, 0.84, 0.06), "#8a84b0", [0, 0.15, 0]), mk("tang", box(0.44, 1.05, 0.44, 0.06), "#d8cfe6", [0, 0.78, 0]), mk("ngoi", cone(0.44, 0.3, 4), "#ffb31f", [0, 1.44, 0, 0, Math.PI / 4]), both((q) => part(box(0.06, 0.5, 0.46, 0.01), "#ffd98a", [q * 0.12, 0.82, 0.01], lit))),
    den: () => G(part(cyl(0.34, 0.4, 0.3, 14), "#8f9bd6", [0, 0.15, 0]), part(cyl(0.08, 0.1, 0.8, 10), "#565f94", [0, 0.7, 0]), part(sph(0.24, 12), "#ffe9a0", [0, 1.18, 0], { basic: true })),
    xe: ({ c, r }) => { const col = (c < 10) === (r < 7) ? "#f3f5ff" : "#2f9be0"; return G(part(box(1.7, 0.42, 0.76, 0.12), col, [0, 0.38, 0]), part(box(0.95, 0.36, 0.66, 0.12), "#26335e", [-0.06, 0.72, 0]), part(box(0.8, 0.06, 0.6, 0.02), col, [-0.06, 0.91, 0]), [-0.52, 0.52].flatMap((x) => [-0.34, 0.34].map((z) => part(cyl(0.18, 0.18, 0.14, 14), "#20243d", [x, 0.2, z, Math.PI / 2]))), [-0.24, 0.24].map((z) => part(sph(0.08, 8), "#ffe9a0", [0.84, 0.42, z], lit))); },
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
};

/* ── Sài Gòn: ngã tư quanh chợ Bến Thành ── */
/** Shipper đi xe máy, đầu xe hướng về trục z dương. */
const shipper = () => at(0, 0, 0, 0, 1.15, [-0.42, 0.42].map((z) => [part(cyl(0.2, 0.2, 0.12, 16), "#20242e", [0, 0.2, z, 0, 0, Math.PI / 2]), part(cyl(0.09, 0.09, 0.14, 10), "#dfe6ee", [0, 0.2, z, 0, 0, Math.PI / 2], { bare: true })]),
  part(box(0.26, 0.24, 0.8, 0.08), "#ef4444", [0, 0.42, 0]), part(box(0.24, 0.42, 0.12, 0.05), "#ef4444", [0, 0.6, 0.36, -0.3]), part(cyl(0.03, 0.03, 0.62, 6), "#20242e", [0, 0.84, 0.36, 0, 0, Math.PI / 2]), part(sph(0.08, 8), "#fff3b0", [0, 0.66, 0.46]),
  part(cap(0.17, 0.24), "#22b365", [0, 0.84, -0.02]), [-1, 1].map((k) => part(cap(0.06, 0.24), "#22b365", [k * 0.22, 0.88, 0.16, 1.2])), part(sph(0.2, 12), "#fdc79b", [0, 1.18, 0.03]), part(dome(0.24, 1.6), "#22b365", [0, 1.2, 0, -0.1]), part(box(0.56, 0.5, 0.42, 0.05), "#22b365", [0, 0.8, -0.48]), part(box(0.58, 0.1, 0.44, 0.03), "#ffffff", [0, 0.86, -0.48], { bare: true }));
const saigon = {
  show: shipper,
  sky: "#5a86c9", shade: "#33415f", sun: ["#fff6e6", 2.45], air: ["#e8efff", 1.05], bits: ["#ff5a5a", "#ffd84d"],
  skin: { ...SKIN, "#ffd98c": "voi", "#ffe7ad": "voi", "#e0673f": "ngoi", "#7a4326": "van", "#8b93a8": "tang", "#aab2c4": "da", "#6f7c99": "thep", "#19b5a5": "thep", "#e0703a": "dat", "#35a85a": "la", "#4cc26e": "la", "#a9b6d0": "ton", "#ffd23f": "van" },
  gy: -1, cloud: 0.16, ray: 0.22, slab: { bump: 2.4, gloss: 0.12 }, water: { bump: 3, gloss: 0.12 },
  floor(x, r, a, b) { // vỉa hè lát gạch, hai con đường gặp nhau ở chợ
    D.tiles(x, r, a, b, 0.5, ["#e3d3bb", "#d8c6ac", "#ebdcc6"], { joint: "#a8967e", gap: 0.04, moss: 0.01, cracks: 0.03 });
    const c = "#7f879c"; const road = (l, t, w, h) => zone(x, l, t, w, h, (p, q) => { D.fill(x, p, q, c); D.mottle(x, r, p, q, c, 40, 0.4, 0.09, 1.1); grit(x, r, p, q, w * h * 14); });
    for (const [l, t, w, h] of [[-2.5, -b, 5, b * 2], [-a, -2.5, a * 2, 5]]) bar(x, "#5b6377", l - 0.12, t - 0.12, w + 0.24, h + 0.24); road(-2.5, -b, 5, b * 2); road(-a, -2.5, a * 2, 5);
    for (let i = 0; i < 5; i++) { for (const Y of [-4.35, 3.55]) bar(x, "#f1f3f8", -2.36 + i, Y, 0.62, 0.8); for (const X of [-4.35, 3.55]) bar(x, "#f1f3f8", X, -2.32 + i, 0.8, 0.62); }
    for (const X of [-9.9, -8.1, -6.3, 5.4, 7.2, 9]) bar(x, "#ffcf4a", X, -0.06, 0.95, 0.12); for (const Y of [-7.2, -5.6, 4.7, 6.3]) bar(x, "#ffcf4a", -0.06, Y, 0.12, 0.95);
    D.rosette(x, 0, 0, 2.3, ["#c9744a", "#f3dcae", "#b8603f", "#ffcf5a"]);
  },
  ground(x, r, a, b, hw, hh) { // phố dưới chân: hè gạch và một vòng đường
    D.tiles(x, r, a, b, 0.7, ["#d2bfa6", "#c6b299", "#dccbb4"], { joint: "#94826c", gap: 0.05 });
    const c = "#6f778c"; const w = hw + 2.7; const h = hh + 2.5; bar(x, "#e4e0d8", -w - 0.2, -h - 0.2, w * 2 + 0.4, h * 2 + 0.4); zone(x, -w, -h, w * 2, h * 2, (p, q) => { D.fill(x, p, q, c); D.mottle(x, r, p, q, c, 90, 0.4, 0.09, 1.4); grit(x, r, p, q, 3200); });
    x.strokeStyle = "#ffcf4a"; x.lineWidth = 0.11; x.setLineDash([0.9, 0.8]); x.strokeRect(-hw - 1.6, -hh - 1.5, hw * 2 + 3.2, hh * 2 + 3); x.setLineDash([]);
  },
  edge: (hw, hh) => [deck(hw, hh, ["#a8a4a4", "da"], ["#d8d2c8", "tang"], ["#c9744a", "gach"])],
  around(hw, hh) {
    const y = -1; const L = -hw - 4.6; const R = hw + 4.7;
    const bikes = (x, z, ry, s = 0.85) => { const g = shipper(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); return g; };
    const taxi = (x, z, ry, c) => at(x, y, z, ry, 0.95, mk("tron", box(1.7, 0.42, 0.8, 0.12), c, [0, 0.4, 0]), part(box(0.95, 0.36, 0.7, 0.12), "#26335e", [-0.06, 0.74, 0]), mk("tron", box(0.8, 0.06, 0.62, 0.02), c, [-0.06, 0.93, 0]), part(box(0.24, 0.12, 0.3, 0.03), "#fff3b0", [-0.06, 1.02, 0], { basic: true }), [-0.52, 0.52].flatMap((q) => both((k) => part(cyl(0.18, 0.18, 0.14, 14), "#20243d", [q, 0.2, k * 0.36, Math.PI / 2]))));
    const cart = (x, z) => at(x, y, z, 0, 1, mk("thep", box(1.1, 0.5, 0.6, 0.05), "#dfe6ee", [0, 0.45, 0]), mk("socdo", box(1.14, 0.18, 0.64, 0.03), "#ffffff", [0, 0.3, 0]), both((k) => [part(cyl(0.17, 0.17, 0.66, 12), "#3a4258", [k * 0.34, 0.17, 0, Math.PI / 2]), mk("thep", cyl(0.03, 0.03, 0.9, 6), "#e8ecff", [k * 0.48, 1.05, -0.2])]), mk("soccam", box(1.4, 0.08, 0.95, 0.03), "#ffffff", [0, 1.5, 0.05, 0.2]));
    return [house(L, y, -4.7, 3, 3, "#f0a96a", { awn: "socdo", top: "san" }), house(L - 0.2, y, -0.4, 3.2, 2.5, "#7fb8d8", { awn: "soccam", roof: "#b5563a" }), house(L, y, 4, 3, 2.7, "#f7d06a", { awn: "socxanh", top: "vuon", shut: "#3f8f5a" }),
      house(R, y, -4.8, 3.1, 2.6, "#8fc9a0", { awn: "soctim", top: "vuon", shut: "#c9704a" }), house(R + 0.2, y, -0.5, 3.2, 3, "#f2ddb8", { awn: "socdo", top: "san", shut: "#4a6fb0" }), house(R, y, 3.9, 3, 2.4, "#e88f8f", { awn: "socxanh", roof: "#a84a3a" }),
      [[-14.4, 2.8, "#c7dfa0", "", "soctim"], [-10.6, 3.4, "#8fb0e0", "san", "socxanh"], [-6.9, 2.7, "#ffd98c", "", "socdo"], [-3.2, 3.2, "#e79a86", "vuon", "soccam"], [0.6, 2.6, "#a9d3c0", "", "soctim"], [4.3, 3.3, "#f0c26a", "san", "socdo"], [8, 2.7, "#c7b3e0", "", "socxanh"], [11.8, 3.2, "#f5b98a", "vuon", "soccam"], [15.6, 2.7, "#8fc9d8", "", "socdo"]].map(([X, t, c, top, awn], i) => house(X, y, -hh - 4.1, 3.3, t, c, { top: top || "ngoi", awn, d: 2, roof: i % 2 ? "#8f4a5a" : "#b5563a" })),
      bikes(-hw - 1.7, 1.6, Math.PI), bikes(-5.6, -hh - 1.4, Math.PI / 2, 0.8), taxi(3.4, -hh - 1.45, 0, "#22b365"), taxi(hw + 1.65, 2.8, Math.PI / 2, "#f3f5ff"), bikes(hw + 1.8, -3, 0), cart(R - 1.2, 6.6), tree(L + 1.5, y, 2, 0.85), tree(R - 1.7, y, 1.7, 0.85), tree(L + 1.4, y, -2.6, 0.8, "hoado", "#ff6a5a")];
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
    buyt: ({ c }) => { const col = c < 10 ? "#18a86b" : "#f2a51f"; return G(part(box(2.8, 0.82, 0.82, 0.12), col, [0, 0.58, 0]), part(box(2.6, 0.32, 0.85, 0.04), "#2b3d63", [0, 0.72, 0], { bare: true }), many(4, (i) => part(slab(0.08, 0.34, 0.87), col, [-0.84 + i * 0.56, 0.72, 0], { bare: true })), part(box(1.3, 0.1, 0.5, 0.03), "#ffffff", [0, 1.03, 0]), [-0.85, 0.85].flatMap((x) => [-0.36, 0.36].map((z) => part(cyl(0.2, 0.2, 0.14, 14), "#20243d", [x, 0.2, z, Math.PI / 2])))); },
    den: () => G(part(box(0.7, 0.24, 0.7, 0.06), "#8b93a8", [0, 0.12, 0]), part(cyl(0.07, 0.07, 0.6, 8), "#4a5470", [0, 0.5, 0]), part(box(0.38, 0.84, 0.32, 0.08), "#36405c", [0, 1.05, 0]), ["#ff4d4d", "#ffd23f", "#38d17a"].map((q, i) => part(sph(0.1, 10), q, [0, 1.3 - i * 0.25, 0.14], lit))),
    cay: () => G(part(box(0.88, 0.34, 0.88, 0.08), "#aab2c4", [0, 0.17, 0]), part(cyl(0.09, 0.12, 0.4, 8), "#8a5a34", [0, 0.5, 0]), leafy(0, 0.98, 0, 0.46)),
    xich: ({ c }) => { const col = c < 10 ? "#2f8fd8" : "#e0457f"; return at(0, 0, 0, c < 10 ? 0 : Math.PI, 1, both((q) => part(tor(0.27, 0.05), "#20242e", [0.36, 0.3, q * 0.34])), part(tor(0.27, 0.05), "#20242e", [-0.66, 0.3, 0]), mk("tron", box(0.74, 0.34, 0.6, 0.08), col, [0.36, 0.5, 0]), mk("nhua", box(0.16, 0.5, 0.56, 0.06), col, [0.04, 0.8, 0]), mk("thocam", box(0.46, 0.1, 0.46, 0.03), "#ffffff", [0.4, 0.71, 0]), mk("soccam", box(0.84, 0.08, 0.72, 0.03), "#ffffff", [0.24, 1.2, 0, 0, 0, -0.08]), part(cyl(0.035, 0.035, 0.7, 6), "#aab6c8", [-0.34, 0.5, 0, 0, 0, 1.2]), mk("go", box(0.24, 0.09, 0.18, 0.03), "#5a3517", [-0.6, 0.78, 0]), part(cyl(0.03, 0.03, 0.5, 6), "#aab6c8", [-0.62, 0.52, 0])); },
    bao: () => G(mk("thep", box(0.86, 0.8, 0.7, 0.05), "#3f8fc9", [0, 0.4, 0]), part(box(0.66, 0.4, 0.04, 0.01), "#fff6d8", [0, 0.46, 0.36]), many(3, (i) => part(box(0.16, 0.26, 0.03, 0.005), ["#ff5a5a", "#ffd23f", "#2fbf71"][i], [-0.2 + i * 0.2, 0.46, 0.39], { bare: true })), mk("socdo", box(1, 0.1, 0.92, 0.03), "#ffffff", [0, 0.88, 0.06, 0.14])),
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
};

/* ── Hội An: chùa Cầu và phố vàng bên sông Hoài lúc lên đèn ── */
const TILE = "#a5523a";
const lamp = (x, y, z, s, c) => at(x, y, z, 0, s, part(sph(0.3, 12), c, [0, 0, 0, 0, 0, 0, [1, 0.85, 1]], { basic: true }), [0.25, -0.25].map((a) => part(cyl(0.14, 0.14, 0.08, 10), "#ffd84d", [0, a, 0])), part(cyl(0.03, 0.05, 0.2, 6), "#ff4d4d", [0, -0.38, 0]));
const hoian = {
  sky: "#2c2350", shade: "#4a2a1e", sun: ["#ffe2b0", 2.1], air: ["#e6d2ff", 1.1], bits: ["#ff4d4d", "#ffd84d"],
  skin: { ...SKIN, "#a5523a": "ngoi", "#c2473a": "van", "#b7a48f": "da", "#6e5a4c": "da", "#f7bd3e": "voi", "#ffd163": "voi", "#2f7d74": "go", "#c96f52": "ngoi", "#9c93a6": "tang", "#b5adc0": "tang", "#8a8196": "ngoi", "#a79c94": "da", "#c9beb4": "tang", "#7a4a22": "go", "#e0457f": "thocam", "#7d5bd6": "lua", "#f4f8ff": "hoalam", "#b9783f": "dat", "#3f9a4a": "la", "#54b05c": "la", "#ff5aa5": "hoahong", "#ff7ac0": "hoahong", "#ff9ad2": "hoahong", "#7a4a2c": "go", "#4a2a18": "go" },
  gy: -1.4, cloud: 0, ray: 0.26, slab: { bump: 3, gloss: 0.14 }, water: { wet: "smoothstep(-12.1,-12.2,p.x)", foam: "max(-12.15-p.x,0.)", lace: 0.6, surf: 0.6, bump: 3, gloss: 0.2 },
  lamps: (hw, hh, boss) => [...(boss ? [[-8, -5], [8, -5], [-8, 5], [8, 5]] : [[-9, -3], [9, -3], [-9, 3], [9, 3]]).map(([x, z]) => [x, 0.9, z, 3.8, "#ffa63d", 3]), [-5.4, 0.8, -hh - 0.6, 4.4, "#ff7a5a", 2.4], [5.4, 0.8, -hh - 0.6, 4.4, "#ffb347", 2.4]],
  floor(x, r, a, b) { // gạch nung cũ, viền đá quanh sân
    D.tiles(x, r, a, b, 0.5, ["#c7a68a", "#b99879", "#d3b498", "#bf9d82"], { long: 2, off: 0.5, joint: "#83654f", gap: 0.05, moss: 0.03, cracks: 0.06 });
    for (const [l, t, w, h] of [[-a, -b, a * 2, 1], [-a, b - 1, a * 2, 1], [-a, -b, 1, b * 2], [a - 1, -b, 1, b * 2]]) zone(x, l, t, w, h, (p, q) => D.tiles(x, r, p, q, 1, ["#aeb0b0", "#a2a4a8", "#bcbdb8"], { joint: "#73716f", gap: 0.06, moss: 0.05 }));
    x.strokeStyle = "#8a4a34"; x.lineWidth = 0.09; x.strokeRect(-a + 1.05, -b + 1.05, a * 2 - 2.1, b * 2 - 2.1);
    D.leaves(x, r, a, b, 26, ["#ff8fc0", "#ffb0d4", "#ffd98a"]);
  },
  ground(x, r, a, b, hw, hh) {
    D.tiles(x, r, a, b, 0.46, ["#b98f70", "#ab8264", "#c69c7e"], { long: 2, off: 0.5, joint: "#80553c", gap: 0.05, moss: 0.03 });
    zone(x, -a, -b, a - 12.15, b * 2, (w, h) => { pool(x, r, w, h, "#3f6fae", "#2a4a86"); [["#ffb52e", -4.6], ["#ff6a5a", -1.6], ["#ffd98a", 1.6], ["#ff8fd0", 4.8]].forEach(([c, z]) => { for (let k = 0; k < 9; k++) { x.globalAlpha = 0.6 * (1 - k / 10); bar(x, c, w - 1.2 - (k % 3) * 0.3, z + k * 0.24, any(r, 0.5, 1), 0.08); } }); x.globalAlpha = 1; });
    for (const [X, Z, c] of [[13.4, -2.6, "#ffb347"], [13.4, 2.2, "#ff9a5a"], [-5, -9.2, "#ffb347"], [6, -9.2, "#ff9a5a"]]) D.glow(x, X, Z, 2.4, c, 0.4);
  },
  edge: (hw, hh) => [deck(hw, hh, ["#a88468", "da"], ["#c9a184", "tang"], ["#b5563a", "gach"])],
  around(hw, hh) {
    const y = -1.4; const COL = ["#ff4d4d", "#ffb52e", "#ff7ac0", "#3fd0b6"]; const R = hw + 4.5;
    const skiff = (x, z, ry) => at(x, -1.4, z, ry, 1.05, boatHull(1.5, 0.5, 0.42, "#7a4a2c", "#4a2a18"), mk("dan", arch(0.4, 0.9), "#d9b06a", [0.1, 0.34, 0, 0, 0, Math.PI / 2]), lamp(1.05, 0.9, 0, 0.8, "#ffb52e"), lamp(-0.95, 0.85, 0, 0.7, "#ff6a5a"));
    const w1 = { win: "#ffe08a" };
    return [mk("da", slab(0.5, 0.8, 40), "#9c7f6c", [-hw - 1.4, -1.32, 0]), skiff(-hw - 3.2, 0.6, 1.2), skiff(-hw - 5, -4.2, 0.5), skiff(-hw - 4.4, 5.4, 1.9), // sông Hoài bên trái, phố bên phải
      house(R, y, -4.8, 3.6, 2.3, "#f0a93a", w1), house(R + 0.1, y, -0.4, 3.6, 2.5, "#ffc95a", { ...w1, shut: "#7a4a2a" }), house(R, y, 4, 3.6, 2.2, "#e8963a", { ...w1, shut: "#3f7f9a" }),
      [[-10.6, "#ffc95a"], [-6.3, "#f0a93a"], [-2, "#f7bd3e"], [2.3, "#e8a04a"], [6.6, "#ffd163"], [10.9, "#f0a93a"], [15.2, "#ffc95a"]].map(([X, c], i) => house(X, y, -hh - 3.3, 3.7, 2.2 + (i % 2) * 0.3, c, { ...w1, shut: ["#2f7d74", "#7a4a2a"][i % 2] })),
      both((k) => [mk("go", cyl(0.06, 0.08, 2.4, 7), "#7a4a2c", [k * (hw + 0.4), -0.2, -hh - 0.9]), mk("go", cyl(0.06, 0.08, 2.4, 7), "#7a4a2c", [0, -0.2, -hh - 0.9])]), both((k) => swag([0, 1.05, -hh - 0.9], [k * (hw + 0.4), 1.05, -hh - 0.9], 5, 0.4, (i, [X, Y, Z]) => lamp(X, Y - 0.32, Z, 0.8, COL[(i + (k > 0 ? 2 : 0)) % 4]))),
      [[0, 1.2, 0], [-1.6, 3.4, 1], [-2.6, -1.8, 2], [-0.4, -5.4, 0]].map(([a, z, i]) => at(-hw - 2.6 + a, -1.36, z, a, 1, many(6, (q) => part(sph(1, 7), ["#ffb0d4", "#fff0c2", "#8fe0ff"][i], [Math.sin(q * 1.047) * 0.17, 0.05, Math.cos(q * 1.047) * 0.17, Math.cos(q * 1.047) * 0.9, 0, -Math.sin(q * 1.047) * 0.9, [0.08, 0.19, 0.08]])), part(sph(0.09, 8), "#fff3a0", [0, 0.12, 0], lit))), // hoa đăng thả sông
      tree(R - 2.3, y, -2.5, 0.8, "hoahong", "#ff7ab8"), tree(R - 2.2, y, 6.4, 0.85), at(R - 2.4, y, 1.8, 0, 0.9, mk("dat", bowl("chum-ph", [[0.26, 0], [0.45, 0.3], [0.4, 0.66], [0.28, 0.8]]), "#8a4f2c", [0, 0, 0]), leafy(0, 1, 0, 0.36))];
  },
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
    nha: ({ c, r }) => { const wall = ["#f7bd3e", "#ffd163"][(c + r) % 2]; return G(part(box(2.84, 0.74, 0.82, 0.04), wall, [0, 0.37, 0]), [-0.95, 0, 0.95].map((x) => [part(box(0.4, 0.5, 0.05, 0.02), "#2f7d74", [x, 0.3, 0.42]), part(box(0.03, 0.46, 0.06, 0.005), "#1f5a53", [x, 0.3, 0.43], { bare: true })]), mk("ngoi", roof(3, 1.04, 0.5), r === 4 || r === 10 ? "#6f8a8f" : TILE, [0, 0.74, 0]), part(box(3, 0.09, 0.14, 0.03), "#c96f52", [0, 1.24, 0])); },
    tru: () => G(part(box(0.86, 0.22, 0.86, 0.05), "#9c93a6", [0, 0.11, 0]), part(cyl(0.18, 0.24, 0.34, 8), "#b5adc0", [0, 0.38, 0]), part(box(0.5, 0.32, 0.5, 0.04), "#ffe08a", [0, 0.68, 0], { basic: true }), [-0.2, 0.2].flatMap((x) => [-0.2, 0.2].map((z) => part(box(0.1, 0.34, 0.1, 0.02), "#b5adc0", [x, 0.68, z]))), part(cone(0.56, 0.32, 4), "#8a8196", [0, 1, 0, 0, Math.PI / 4])),
    sap: ({ c }) => G(mk("van", box(1.74, 0.5, 0.66, 0.05), "#a9683a", [0, 0.25, 0]), both((q) => mk("go", cyl(0.05, 0.06, 1.25, 7), "#7a4a22", [q * 0.8, 0.75, -0.12])), mk("go", box(1.86, 0.09, 0.09, 0.02), "#7a4a22", [0, 1.36, -0.12]), many(4, (i) => lamp(-0.6 + i * 0.4, 0.94, 0.02, 0.62, ["#ff4d4d", "#ffb52e", "#3fd0b6", "#ff7ac0"][(i + (c < 10 ? 0 : 2)) % 4])), mk("thocam", box(1.5, 0.05, 0.5, 0.02), "#ffffff", [0, 0.53, 0.04])),
    giay: () => G(mk("da", box(0.8, 0.36, 0.8, 0.07), "#a79c94", [0, 0.18, 0]), mk("vo", cyl(0.09, 0.14, 0.5, 8), "#8a5a34", [0, 0.56, 0]), [[0, 1.05, 0, 0.42], [-0.26, 0.9, 0.12, 0.28], [0.27, 0.92, 0.1, 0.28]].map(([a, b, d, q], i) => mk("la", sph(1, 11), i ? "#b886f0" : "#9a5be0", [a, b, d, 0, i, 0, [q, q * 0.82, q]]))),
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
};

/* ── Cửu Long: bè gỗ giữa chợ nổi ── */
const fruit = (list, r = 0.17) => list.map(([x, y, z, c]) => part(sph(r, 8), c, [x, y, z]));
const mekong = {
  sky: "#2b8f7a", shade: "#4a2c10", sun: ["#fff6e0", 2.5], air: ["#e6fff4", 1.05], bits: ["#c98a4b", "#8fd14a"],
  skin: { ...SKIN, "#c98544": "van", "#8a5423": "go", "#a5512a": "dat", "#e8c07a": "rom", "#6b8f3a": "vo", "#5f8fa8": "tang", "#2f7f9e": "go", "#e2c07c": "dan", "#b98f4a": "rom", "#8a5a28": "go", "#b0602c": "go", "#8a4a1e": "go", "#c9954b": "dan", "#8a6a4c": "vo", "#d9b98c": "go", "#f0d9a4": "rom", "#1f8a99": "ton", "#4fc0c9": "thep", "#c2453a": "go", "#2b7a9b": "go", "#ff9ac4": "tron" },
  gy: -1.3, cloud: 0.2, ray: 0.2, slab: { bump: 3, gloss: 0.08 }, water: { wet: "1.", foam: isles([[-15.1, -4.8, 1.5], [14.3, 3.4, 1.5], [6, -10.7, 1.5]]), lace: 0.75, surf: 0.7, bump: 2, gloss: 0.3, shine: 40 },
  floor(x, r, a, b) { D.boards(x, r, a, b, 0.5, "#d39a5e"); x.globalAlpha = 0.3; for (let i = 0; i < 16; i++) D.blob(x, any(r, -a, a), any(r, -b, b), any(r, 0.5, 1.5), any(r, 0.25, 0.6), r, i % 2 ? "#8f5a30" : "#f0c78e"); x.globalAlpha = 1; for (const X of [-5.5, 5.5]) { bar(x, "rgba(70,36,12,.28)", X - 0.05, -b, 0.1, b * 2); for (let Y = -b + 0.25; Y < b; Y += 0.5) { x.beginPath(); x.arc(X, Y, 0.05, 0, 7); x.fillStyle = "#5f3a1c"; x.fill(); } } },
  ground(x, r, a, b) { pool(x, r, a, b, "#46a688", "#2c7f74"); x.globalAlpha = 0.5; for (let i = 0; i < 40; i++) { const X = any(r, -19, 19); const Y = any(r, -12, 12); D.blob(x, X, Y, 0.16, 0.1, r, "#8fd06a"); } x.globalAlpha = 1; },
  edge: (hw, hh) => [deck(hw, hh, ["#8a5a30", "van"], ["#b9793f", "go"], ["#7a4a22", "vo"]), [-8, -4, 0, 4, 8].map((q) => mk("vo", cyl(0.2, 0.22, 1.6, 10), "#7a5230", [q, -0.85, hh + 0.62])), both((k) => [-4, 0, 4].map((q) => mk("vo", cyl(0.2, 0.22, 1.6, 10), "#7a5230", [k * (hw + 0.6), -0.85, q])))], // bè kê trên cọc gỗ
  around(hw, hh) {
    const y = -1.3;
    const hut = (x, z, c) => at(x, -1.35, z, 0, 1, posts([-1, 1], [-0.7, 0.7], 1.3, 0.3, "#5a3517", 0.09), mk("van", slab(2.7, 0.14, 2.3), "#b9793f", [0, 0.9, 0.1]), mk("van", slab(2, 0.9, 1.4), c, [0, 1.4, -0.1]), part(slab(0.5, 0.6, 0.06), "#5a3517", [0.4, 1.25, 0.62]), part(slab(0.5, 0.36, 0.06), "#ffe08a", [-0.45, 1.45, 0.62], lit), tiled(2.6, 2.1, 0.75, 1.8, "#c9a154", "rom"), both((k) => mk("go", cyl(0.04, 0.04, 0.5, 6), "#7a4a22", [k * 1.25, 1.2, 1.15])), mk("go", box(2.6, 0.06, 0.06, 0.01), "#7a4a22", [0, 1.42, 1.15]), mk("go", box(0.4, 1, 0.08, 0.02), "#8a5a34", [-0.9, 0.4, 1.35, 0.35]));
    const sampan = (x, z, ry, c, load) => at(x, y, z, ry, 1.15, boatHull(1.6, 0.52, 0.45, c), fruit([[-0.5, 0.5, -0.15, load], [-0.5, 0.5, 0.17, load], [-0.15, 0.54, 0, load], [-0.8, 0.5, 0, load]], 0.2), mk("dan", arch(0.44, 0.9), "#e2c07c", [0.6, 0.4, 0, 0, 0, Math.PI / 2]), mk("go", cyl(0.03, 0.03, 1.5, 6), "#8a5a28", [-1.25, 1, 0]), part(sph(0.15, 8), load, [-1.25, 1.75, 0]));
    const pads = (x, z) => [[0, 0, 0.55], [0.9, 0.5, 0.4], [-0.5, 0.85, 0.36], [0.5, 1.2, 0.3]].map(([a, b, r], i) => [mk("la", cyl(r, r, 0.05, 16), i % 2 ? "#4dbb5f" : "#63cf72", [x + a, y + 0.03, z + b]), i < 2 && many(7, (q) => part(sph(1, 7), q % 2 ? "#ff9ac4" : "#ffc2dc", [x + a + Math.sin(q * 0.9) * 0.13 * (1 - i * 0.3), y + 0.24, z + b + Math.cos(q * 0.9) * 0.13 * (1 - i * 0.3), Math.cos(q * 0.9) * 0.55, 0, -Math.sin(q * 0.9) * 0.55, [0.09, 0.24, 0.09]]))]);
    const bank = (x, z, a, b) => [mk("dat", sph(1, 16), "#8f6a3a", [x, y - 0.05, z, 0, 0, 0, [a, 0.34, b]]), mk("la", sph(1, 16), "#6cb84e", [x, y + 0.06, z, 0, 0, 0, [a * 0.86, 0.34, b * 0.84]])];
    return [sampan(-hw - 2.7, -1, 1.35, "#c2453a", "#ffd23f"), pads(-hw - 2.8, 3), hut(-hw - 4.6, -4.8, "#7cc7d6"), bank(-hw - 5.6, 5.6, 2, 1.4), palm(-hw - 5.6, y + 0.2, 5.2, 1.15, 1),
      hut(hw + 3.8, 3.4, "#f2cf8a"), sampan(hw + 2.8, -2.2, -1.2, "#2b7a9b", "#8fd14a"), pads(hw + 2.6, 6), bank(hw + 5.4, -5.2, 2, 1.7), palm(hw + 5.2, y + 0.2, -5.4, 1.2, 4),
      sampan(-3.6, -hh - 2.2, 0.1, "#b0602c", "#ff9a1f"), bank(1.5, -hh - 4, 2.4, 1.2), palm(1, y + 0.2, -hh - 4, 1.1, 2), mk("la", sph(1, 11), "#4fae4a", [2.6, y + 0.6, -hh - 3.7, 0, 0, 0, [0.7, 0.55, 0.6]]), hut(6, -hh - 3.2, "#f0a68a"), bank(-hw - 0.2, -hh - 4.2, 2.4, 1.3), palm(-hw, y + 0.2, -hh - 4.4, 1.2, 0)];
  },
  bricks: () => [
    G(part(box(0.84, 0.36, 0.72, 0.04), "#c98544", [0, 0.18, 0]), part(box(0.86, 0.06, 0.74, 0.01), "#8a5423", [0, 0.2, 0], { bare: true }), fruit([[-0.23, 0.42, -0.14, "#ff9a1f"], [0.02, 0.43, -0.14, "#ffb52e"], [0.26, 0.42, -0.12, "#ff9a1f"], [-0.12, 0.44, 0.13, "#ffb52e"], [0.15, 0.44, 0.13, "#ff9a1f"]])), // thùng cam
    G(part(bowl("chum", [[0.24, 0], [0.38, 0.2], [0.4, 0.4], [0.27, 0.6], [0.26, 0.67]]), "#a5512a", [0, 0, 0]), part(tor(0.395, 0.03), "#d98a4d", [0, 0.38, 0, Math.PI / 2], { bare: true }), part(cyl(0.29, 0.31, 0.07, 16), "#e4573d", [0, 0.7, 0]), part(sph(0.08, 8), "#ffd23f", [0, 0.77, 0])),
    G(part(cyl(0.05, 0.07, 0.3, 8), "#6b8f3a", [0, 0.74, 0]), many(10, (i) => { const a = i * 1.257; const low = i > 4; return part(cap(0.075, 0.24), low ? "#ffd23f" : "#ffe15e", [Math.sin(a) * (low ? 0.26 : 0.2), low ? 0.22 : 0.5, Math.cos(a) * (low ? 0.26 : 0.2), -Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45]); })), // buồng chuối
    G(part(cyl(0.4, 0.32, 0.26, 16), "#5f8fa8", [0, 0.13, 0]), part(cyl(0.35, 0.35, 0.02, 16), "#3f6f55", [0, 0.26, 0], { bare: true }), [[-0.18, 0.1], [0.2, 0.08]].map(([x, z]) => part(cyl(0.18, 0.14, 0.05, 12), "#4fbf62", [x, 0.34, z])), many(6, (i) => part(sph(1, 7), i % 2 ? "#ff9ac4" : "#ff7fb2", [Math.sin(i * 1.047) * 0.13, 0.56, Math.cos(i * 1.047) * 0.13 - 0.04, Math.cos(i * 1.047) * 0.5, 0, -Math.sin(i * 1.047) * 0.5, [0.08, 0.2, 0.08]])), part(sph(0.07, 6), "#ffd84d", [0, 0.6, -0.04])), // chậu sen
  ],
  walls: {
    ghe: () => G(boatHull(2.45, 0.48, 0.56, "#2f7f9e", "#5a3517"), part(sph(0.1, 8), "#ffffff", [-2.05, 0.4, 0.26]), part(sph(0.05, 6), INK, [-2.08, 0.42, 0.34], { bare: true }), // mắt ghe
      part(arch(0.5, 1.9), "#e2c07c", [0.7, 0.42, 0, 0, 0, Math.PI / 2]), [0, 0.7, 1.4].map((x) => part(geo("nep", () => new THREE.CylinderGeometry(0.52, 0.52, 0.08, 14, 1, false, 0, Math.PI)), "#b98f4a", [x, 0.42, 0, 0, 0, Math.PI / 2], { bare: true })),
      fruit([[-1.5, 0.62, -0.12, "#8fd14a"], [-1.5, 0.62, 0.16, "#7cc23d"], [-1.15, 0.66, 0, "#8fd14a"], [-0.8, 0.66, -0.14, "#ff9a1f"], [-0.8, 0.66, 0.16, "#ffb52e"], [-1.15, 0.9, 0.02, "#7cc23d"]], 0.22), part(cyl(0.035, 0.045, 1.2, 6), "#8a5a28", [-1.75, 0.9, 0]), fruit([[-1.75, 1.5, 0, "#ffd23f"]], 0.15)), // cây bẹo treo trái
    xuong: ({ c }) => G(boatHull(1.42, 0.42, 0.44, c < 10 ? "#b0602c" : "#8a4a1e"), part(box(0.9, 0.2, 0.42, 0.05), "#c9954b", [0.35, 0.5, 0]), fruit((c < 10 ? ["#ec3f7f", "#ff5f98"] : ["#7d4bb5", "#9a63d6"]).flatMap((q, i) => [[0.12 + i * 0.44, 0.68, 0.06, q], [0.3 + i * 0.3, 0.68, -0.1, q]])), part(cyl(0.03, 0.03, 1.5, 6), "#e8c07a", [-0.45, 0.62, 0.1, 0, 0.25, Math.PI / 2])),
    coc: () => G(part(cyl(0.3, 0.36, 0.95, 12), "#6a5442", [0, 0.47, 0]), part(cyl(0.3, 0.3, 0.03, 12), "#b99a72", [0, 0.96, 0]), [0.46, 0.6].map((y) => part(tor(0.33, 0.055), "#f0d9a4", [0, y, 0, Math.PI / 2]))),
    be: () => G(mk("dan", box(1.7, 0.44, 0.76, 0.05), "#d9b06a", [0, 0.24, 0]), both((q) => both((e) => mk("vo", cyl(0.08, 0.09, 0.74, 8), "#7a9a3f", [q * 0.8, 0.37, e * 0.34]))), both((q) => mk("vo", cyl(0.06, 0.06, 1.8, 8), "#9aba52", [0, 0.52, q * 0.34, 0, 0, Math.PI / 2])), part(box(1.46, 0.05, 0.54, 0.01), "#2f9aa8", [0, 0.46, 0], { bare: true }), [[-0.42, 0.5], [0.1, 2.4], [0.5, 4]].map(([x, a]) => at(x, 0.52, 0, a, 0.9, part(sph(1, 9), "#ff8a3d", [0, 0, 0, 0, 0, 0, [0.19, 0.08, 0.09]]), part(cone(0.07, 0.13, 4), "#ff6a2a", [-0.21, 0, 0, 0, 0, -1.57])))),
    mieu: () => G(mk("go", box(0.2, 0.5, 0.2, 0.03), "#7a4a22", [0, 0.25, 0]), mk("van", box(0.8, 0.1, 0.72, 0.03), "#b9793f", [0, 0.52, 0]), mk("van", box(0.56, 0.42, 0.44, 0.03), "#d8553a", [0, 0.78, -0.02]), part(box(0.28, 0.24, 0.04, 0.01), "#ffe08a", [0, 0.76, 0.22], lit), tiled(0.92, 0.8, 0.3, 0.98, "#d8553a")),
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
};

/* ── Hạ Long: bến gỗ trắng giữa những hòn đảo đá ── */
const STONE = ["#7f8fa8", "#95a4bb", "#6d7c96"];
/** Hòn đảo đá vôi: mấy khối đá dựng đứng, cây xanh phủ đỉnh. */
const isle = (r, h, seed = 0) => [many(4, (i) => { const a = i * 1.7 + seed; const q = i ? r * 0.42 : 0; const t = h * (i ? 0.62 + ((i + seed) % 3) * 0.1 : 1); return [part(cyl(r * (i ? 0.36 : 0.44), r * (i ? 0.52 : 0.66), t, 7), STONE[(i + seed) % 3], [Math.cos(a) * q, t / 2, Math.sin(a) * q, 0, a]), part(sph(1, 8), i % 2 ? "#3f9f58" : "#55b866", [Math.cos(a) * q, t, Math.sin(a) * q, 0, 0, 0, [r * (i ? 0.4 : 0.5), r * 0.26, r * (i ? 0.4 : 0.5)]])]; })];
const sail = (k, w, h, c, p) => part(ext(`buom${k}`, () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(w * 0.7, h * 0.05, w, h * 0.22); s.quadraticCurveTo(w * 1.02, h * 0.7, w * 0.2, h); s.quadraticCurveTo(-w * 0.12, h * 0.5, 0, 0); return s; }, 0.05, 0.02), c, p);
const halong = {
  sky: "#2aa7b8", shade: "#3a6a78", sun: ["#fffdf0", 2.5], air: ["#e2fbff", 1.1], bits: ["#ff8a5c", "#c98a4b"],
  skin: { ...SKIN, "#b5692f": "van", "#c97c3b": "van", "#f3d9c4": "tang", "#e3bd78": "dan", "#b98a45": "dan", "#d08a48": "van", "#dd9c57": "van", "#a5672f": "go", "#e9f6f2": "tang", "#7f8fa8": "tang", "#95a4bb": "tang", "#6d7c96": "tang", "#3f9f58": "la", "#55b866": "la" },
  gy: -1.5, cloud: 0.18, ray: 0.2, slab: { bump: 2.6, gloss: 0.14 }, water: { wet: "1.", foam: isles([[-14.4, -3.8, 2], [-16.2, 4.6, 1.6], [15.2, 3.8, 2.1], [16.4, -5, 1.7], [-5.4, -11.2, 2], [2.6, -10.8, 1.5], [7.8, -11.8, 2.2]]), lace: 0.75, surf: 0.7, bump: 2, gloss: 0.4, shine: 50 },
  floor(x, r, a, b) { // bến ván bạc màu nắng, nẹp xanh hai bên
    D.boards(x, r, a, b, 0.5, "#cfdcd6"); x.globalAlpha = 0.3; for (let i = 0; i < 18; i++) D.blob(x, any(r, -a, a), any(r, -b, b), any(r, 0.5, 1.4), any(r, 0.2, 0.5), r, i % 2 ? "#8fc4c6" : "#f7fffb"); x.globalAlpha = 1;
    for (const X of [-a + 0.5, a - 0.5]) zone(x, X - 0.5, -b, 1, b * 2, (w, h) => { x.rotate(Math.PI / 2); D.boards(x, r, h, w, 0.5, "#8fc7cc"); });
  },
  ground(x, r, a, b) { pool(x, r, a, b, "#3cc3cf", "#1f93b4"); x.globalAlpha = 0.45; for (const [X, Y, q] of [[-14.4, -3.8, 3.4], [-16, 4.6, 2.9], [15.2, 3.8, 3.5], [-5.4, -11.2, 3.4], [2.6, -10.8, 2.8], [7.8, -11.8, 3.6]]) D.blob(x, X, Y, q, q * 0.8, r, "#8ff0dc"); D.blob(x, 0, 0, 13, 9.6, r, "#7fe6dc"); x.globalAlpha = 1; },
  edge: (hw, hh) => [deck(hw, hh, ["#7fa3a8", "van"], ["#f2fbff", "go"], ["#4c9fb3", "go"]), [-8, -4, 0, 4, 8].map((q) => mk("vo", cyl(0.2, 0.22, 1.6, 10), "#8a9a94", [q, -0.95, hh + 0.62])), both((k) => at(k * (hw + 0.56), -0.2, 2.4 * k, 0, 1, mk("socdo", tor(0.32, 0.12), "#ffffff", [0, 0, 0, 0, Math.PI / 2])))],
  around(hw, hh) {
    const island = (x, z, r, h, k) => at(x, -1.7, z, k, 1, isle(r, h, k), mk("tang", cyl(r * 0.92, r * 1.02, 0.34, 14), "#d8cfae", [0, 0.2, 0]));
    const junk = (x, z, ry, s) => at(x, -1.5, z, ry, s, boatHull(1.7, 0.6, 0.6, "#8a4a26", "#c98a4b"), mk("van", slab(1.1, 0.4, 0.6), "#c97c3b", [-0.7, 0.7, 0]), many(3, (i) => part(slab(0.18, 0.18, 0.62), "#ffe08a", [-1.02 + i * 0.32, 0.72, 0], lit)), mk("ngoi", slab(1.24, 0.09, 0.74), "#a5523a", [-0.7, 0.94, 0]), [[0.75, 0.8, "#e0523a"], [-0.05, 1.05, "#f07a4a"]].map(([a, q, c], i) => [mk("go", cyl(0.05, 0.05, 2.2 * q, 6), "#5a3517", [a - 0.3, 1.2 * q, 0]), sail(`to${i}`, 1.1 * q, 1.8 * q, c, [a + 0.2, 1.5 * q, 0.05]), many(3, (n) => part(cyl(0.02, 0.02, 0.95 * q, 5), "#8a3a24", [a + 0.22, (1 + n * 0.45) * q, 0.12, 0, 0, Math.PI / 2 - 0.1], { bare: true }))]));
    const buoy = (x, z, c) => [part(sph(0.26, 10), c, [x, -1.4, z]), part(cyl(0.03, 0.03, 0.6, 5), "#5a3517", [x, -1, z]), part(ext("co-phao", poly([[0, 0.14], [0.34, 0], [0, -0.14]]), 0.03, 0.01), "#ffffff", [x + 0.18, -0.78, z])];
    return [island(-hw - 3.9, -3.8, 1.9, 3.2, 0), island(-hw - 5.7, 4.6, 1.5, 2.4, 1), junk(-hw - 2.8, 1.4, 0.5, 0.95), island(hw + 4.7, 3.8, 2, 2.9, 2), junk(hw + 3.2, -1.6, -0.4, 1.05), island(hw + 5.9, -5, 1.6, 3.2, 1),
      island(-5.4, -hh - 3.7, 1.9, 2.8, 1), island(2.6, -hh - 3.3, 1.4, 2.1, 2), island(7.8, -hh - 4.3, 2.1, 3.3, 0), buoy(-hw - 2.2, 5.4, "#ff6a5a"), buoy(hw + 2.2, 6, "#ffd23f")];
  },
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
    nui: ({ c, r }) => at(0, 0, 0, (c < 10 ? 0 : 2) + (r < 7 ? 0 : 1), 1, isle(1, 1.2, (c < 10 ? 0 : 1) + (r < 7 ? 0 : 1))),
    da: () => G(rock(0, 0.36, 0, [0.46, 0.55, 0.44], STONE[1], 0.5), rock(0.22, 0.2, 0.22, [0.25, 0.26, 0.24], STONE[0], 1.4), part(sph(1, 8), "#55b866", [-0.04, 0.86, -0.02, 0, 0, 0, [0.26, 0.12, 0.24]])),
    hai: () => G(mk("tang", cyl(0.42, 0.47, 0.3, 12), "#95a4bb", [0, 0.15, 0]), many(3, (i) => mk("tang", cyl(0.29 - i * 0.045, 0.33 - i * 0.045, 0.3, 14), i % 2 ? "#ef4f4f" : "#f6fbff", [0, 0.45 + i * 0.3, 0])), part(cyl(0.15, 0.15, 0.2, 10), "#fff0a0", [0, 1.28, 0], { basic: true }), mk("ngoi", cone(0.24, 0.22, 10), "#ef4f4f", [0, 1.48, 0])),
    neo: () => G(mk("da", box(0.86, 0.3, 0.7, 0.06), "#8fa3b0", [0, 0.15, 0]), at(0, 0.78, 0, 0, 1, mk("thep", box(0.12, 0.8, 0.12, 0.03), "#4a6076", [0, 0, 0]), part(tor(0.11, 0.04), "#4a6076", [0, 0.48, 0]), mk("thep", box(0.5, 0.1, 0.1, 0.03), "#4a6076", [0, 0.24, 0]), part(tor(0.32, 0.065, Math.PI), "#4a6076", [0, -0.08, 0, 0, 0, Math.PI]), both((q) => part(cone(0.11, 0.2, 5), "#4a6076", [q * 0.32, -0.02, 0]))), part(tor(0.26, 0.05), "#e3bd78", [0.12, 0.33, 0.12, Math.PI / 2])),
    buom: ({ w }) => at(0, 0, 0, 0, w > 2 ? 1.25 : 1, boatHull(0.95, 0.4, 0.42, "#8a4a26", "#c98a4b"), part(cyl(0.035, 0.04, 1.2, 6), "#5a3517", [-0.1, 0.9, 0]), sail("a", 0.62, 1, "#e0523a", [0.18, 0.95, 0.04]), sail("b", 0.4, 0.7, "#f07a4a", [-0.42, 0.8, 0.04])),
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
};

/* ── Mũi Né: đồi cát và đá đỏ Suối Tiên ── */
const RED = ["#cf7350", "#b85c44", "#e08c66"];
const strata = (w, h, d, n = 3) => many(n, (i) => part(box(w * (1 - i * 0.13), h / n + 0.03, d * (1 - i * 0.12), 0.09), RED[i % 3], [(i % 2) * 0.05, (h / n) * (i + 0.5), 0, 0, i * 0.06]));
const cactus = (s, c = "#3f9a5a") => at(0, 0, 0, 0.3, s, part(cap(0.17, 0.62), c, [0, 0.5, 0]), [[-1, 0.42, 0.22], [1, 0.58, 0.16]].map(([k, y, t]) => [part(cap(0.09, 0.12), c, [k * 0.24, y, 0, 0, 0, Math.PI / 2]), part(cap(0.09, t), c, [k * 0.35, y + 0.15, 0])]), part(sph(0.09, 8), "#ff6fa8", [0, 1.02, 0]));
const muine = {
  sky: "#f0b45e", shade: "#8a4a1e", sun: ["#fff3d0", 2.55], air: ["#ffeedd", 1.05], bits: ["#5fb5e8", "#e3bd78"],
  skin: { ...SKIN, "#cf7350": "lop", "#b85c44": "lop", "#e08c66": "lop", "#3f9a5a": "long", "#b98a6a": "tang", "#2f7fc4": "dan", "#2a9a94": "dan", "#7a4a22": "dan", "#f3e2b8": "rom", "#6f86a8": "dat", "#e9c27a": "dan", "#d4a558": "dan", "#f0cf7a": "rom", "#c99a4e": "rom", "#b5823a": "rom", "#dcb566": "rom" },
  gy: -1.5, cloud: 0.16, ray: 0.3, slab: { bump: 2, gloss: 0.03 }, water: { wet: "smoothstep(0.,.5,p.x-13.3-sin(p.y*.55)*.45-sin(p.y*1.3)*.15)", foam: "max(p.x-13.3-sin(p.y*.55)*.45-sin(p.y*1.3)*.15,0.)", lace: 0.8, bump: 3.4, gloss: 0.12 },
  floor(x, r, a, b) { // cát có gợn gió từng cụm, vài vỏ sò
    const c = "#f4d29c"; D.fill(x, a, b, c); D.mottle(x, r, a, b, c, 70, 0.5, 0.08, 1.8); grit(x, r, a, b, 5200, ["rgba(255,250,230,.4)", "rgba(150,92,40,.26)"]); x.lineCap = "round";
    for (let i = 0; i < 34; i++) { const X = any(r, -a, a); const Y = any(r, -b, b); const l = any(r, 0.8, 1.9); for (let k = 0; k < 4; k++) { const t = l * (1 - Math.abs(k - 1.4) * 0.22); for (const [d, q, w] of [[0, "rgba(186,120,58,.3)", 0.06], [-0.055, "rgba(255,247,222,.55)", 0.05]]) wavy(x, X - t / 2 + k * 0.1, Y + k * 0.19 + d, X + t / 2 + k * 0.1, Y + k * 0.19 + d, 0.1, q, w); } }
    for (const [X, Y, c] of [[-5.3, -2.7, "#fff0dc"], [6.2, 1.7, "#ffb8a4"], [-1.8, 5.2, "#fff0dc"], [3.4, -5.3, "#ffc8a8"]]) for (let k = 0; k < 5; k++) { const q = -1.1 + k * 0.55; x.beginPath(); x.ellipse(X + Math.sin(q) * 0.13, Y - Math.cos(q) * 0.13, 0.05, 0.15, q, 0, 7); x.fillStyle = k % 2 ? tint(c, -0.16) : c; x.fill(); }
  },
  ground(x, r, a, b) {
    const q = "#f0c385"; D.fill(x, a, b, q); D.mottle(x, r, a, b, q, 160, 0.5, 0.08, 2.4); grit(x, r, a, b, 9000, ["rgba(255,250,230,.4)", "rgba(150,92,40,.26)"]); const shore = (d) => { x.beginPath(); x.moveTo(a, -b); for (let Y = -b; Y <= b; Y += 0.25) x.lineTo(13.3 + d + Math.sin(Y * 0.55) * 0.45 + Math.sin(Y * 1.3) * 0.15, Y); x.lineTo(a, b); x.closePath(); };
    for (const [d, c] of [[-0.9, "#dba062"], [-0.35, "#c98d52"], [0.1, "#8fe6e0"], [0.9, "#56cfdc"], [2, "#33b0d2"], [3.6, "#2394c4"]]) { shore(d); x.fillStyle = c; x.fill(); }
    for (let i = 0; i < 26; i++) { const Y = -b + i * 1.7; x.beginPath(); x.moveTo(-a, Y); for (let X = -a; X < -11; X += 1) x.lineTo(X, Y + Math.sin(X * 0.5 + i) * 0.4); x.strokeStyle = "rgba(190,120,60,.28)"; x.lineWidth = 0.12; x.stroke(); }
    x.strokeStyle = "rgba(150,90,45,.4)"; x.lineWidth = 0.16; for (const d of [-0.38, 0.38]) { x.beginPath(); x.moveTo(-12.2 + d, 10); x.bezierCurveTo(-13.4 + d, 5, -12.4 + d, 4, -13.4 + d, 2); x.stroke(); } // vết bánh xe
  },
  edge: (hw, hh) => [deck(hw, hh, ["#b8694a", "lop"], ["#d9a878", "tang"], ["#c98a5e", "tang"])],
  around(hw, hh) {
    const y = -1.5; const dune = (x, z, a, b, h, c, ry = 0) => mk("cat", sph(1, 22), c, [x, y - 0.3, z, 0, ry, 0, [a, h, b]]);
    const jeep = at(-hw - 3.1, y + 0.3, 1.7, 0.9, 0.95, mk("thep", box(1.9, 0.42, 0.95, 0.1), "#3f9a94", [0, 0.45, 0]), part(box(0.6, 0.1, 0.8, 0.03), "#3a2a20", [-0.2, 0.7, 0]), part(box(0.06, 0.4, 0.85, 0.02), "#cfe8f0", [0.3, 0.85, 0, 0, 0, 0.3]), mk("thep", tor(0.42, 0.05, Math.PI), "#2f6f6a", [-0.5, 0.65, 0, 0, Math.PI / 2]), [-0.6, 0.62].flatMap((x) => both((k) => part(cyl(0.25, 0.25, 0.18, 12), "#2b2b38", [x, 0.25, k * 0.48, Math.PI / 2]))));
    const coracle = (x, z, c) => at(x, y, z, x, 1, mk("dan", sph(1, 16), c, [0, 0.2, 0, 0, 0, 0, [0.8, 0.42, 0.8]]), mk("dan", cyl(0.64, 0.58, 0.12, 16), "#7a4a22", [0, 0.57, 0], { bare: true }), mk("rom", tor(0.7, 0.08), "#f3e2b8", [0, 0.52, 0, Math.PI / 2]), mk("go", cyl(0.03, 0.03, 1.3, 6), "#8a5a34", [0.1, 0.62, 0, 0, 0.5, Math.PI / 2]));
    const parasol = (x, z, k) => at(x, y, z, 0, 1, mk("go", cyl(0.05, 0.05, 1.5, 7), "#f3e2b8", [0, 0.75, 0]), mk(k, cone(0.95, 0.42, 14), "#ffffff", [0, 1.55, 0]), mk("van", box(1.1, 0.1, 0.42, 0.03), "#e9c27a", [0.7, 0.22, 0.5, 0, 0.3]), mk("socdo", box(0.8, 0.05, 0.4, 0.02), "#ffffff", [0.62, 0.3, 0.52, 0, 0.3]));
    return [dune(-hw - 6, -3.4, 4.6, 3.2, 2.3, "#f3b468", 0.3), dune(-hw - 5.4, 5.4, 4, 2.6, 1.4, "#ffcb84", -0.2), jeep, dune(-4, -hh - 5, 6.4, 3.2, 1.9, "#ffcb84", 0.1), dune(4.6, -hh - 5.2, 5.2, 2.8, 1.5, "#f3b468", -0.15), at(-hw - 3, y, -0.9, 0, 0.9, rock(0.12, 0.12, 0.14, [0.5, 0.3, 0.4], "#b98a6a"), cactus(1.1)), at(-hw - 2.2, y, 6.2, 0, 0.8, cactus(1)),
      palm(hw + 2, y, -5, 1.15, 2.4), palm(hw + 1.6, y, 5.8, 1, 0.4), parasol(hw + 1.6, -1.4, "socdo"), parasol(hw + 1.5, 2.2, "socxanh"), coracle(hw + 4.8, -2.6, "#2f7fc4"), coracle(hw + 5.6, 1.6, "#2a9a94"), at(-0.6, y, -hh - 2.2, 0.2, 1, strata(1.6, 1.3, 0.9)), at(1, y, -hh - 2.4, -0.2, 1, strata(1, 0.9, 0.8, 2)), at(7, y, -hh - 2.6, 0.1, 1.1, strata(1.4, 1.5, 0.9, 4))];
  },
  bricks: () => [
    G(part(box(0.84, 0.34, 0.7, 0.05), "#2f9be0", [0, 0.17, 0]), part(box(0.7, 0.04, 0.56, 0.02), "#eaf7ff", [0, 0.34, 0], { bare: true }), [[-0.16, 0], [0.08, 0.02], [0.3, -0.02]].map(([x, z], i) => at(x, 0.42, z, 1.3 + i * 0.12, 0.95, part(sph(1, 10), i % 2 ? "#ff9a6a" : "#c9d8e8", [0, 0, 0, 0, 0, 0, [0.26, 0.1, 0.1]]), part(cone(0.09, 0.14, 4), i % 2 ? "#f07a4a" : "#9fb4cc", [-0.28, 0, 0, 0, 0, -1.57])))), // khay cá
    G(part(bowl("mam", [[0.2, 0], [0.33, 0.16], [0.35, 0.44], [0.2, 0.62], [0.2, 0.7]]), "#6f86a8", [0, 0, 0]), part(cyl(0.24, 0.22, 0.1, 14), "#e05a4a", [0, 0.72, 0]), part(tor(0.21, 0.035), "#f3e2b8", [0, 0.64, 0, Math.PI / 2])), // hũ mắm
    G(part(cyl(0.4, 0.4, 0.14, 18), "#e9c27a", [0, 0.07, 0]), part(cyl(0.34, 0.36, 0.14, 18), "#d4a558", [0.02, 0.21, 0]), part(cone(0.4, 0.36, 20), "#f0cf7a", [0, 0.45, 0]), part(tor(0.25, 0.02), "#c2903a", [0, 0.41, 0, Math.PI / 2], { bare: true })), // nón và nia
    G(many(6, (i) => part(tor(0.27, 0.035), i % 2 ? "#c99a4e" : "#b5823a", [0, 0.34, 0, i * 0.52, i * 1.05, 0])), part(sph(0.22, 8), "#dcb566", [0, 0.34, 0])), // cỏ lăn
  ],
  walls: {
    vom: () => G(at(-0.95, 0, 0.1, 0.1, 1, strata(0.96, 1.15, 1.7, 4)), at(0.95, 0, -0.1, -0.12, 1, strata(0.92, 0.95, 1.9, 4)), part(box(2.5, 0.42, 1.2, 0.16), RED[2], [0, 1.2, -0.1, 0, 0, -0.08]), part(box(1.6, 0.2, 0.86, 0.09), RED[0], [-0.25, 1.46, -0.1, 0, 0, -0.08]), part(box(1.2, 0.5, 1.3, 0.12), RED[1], [0, 0.25, -0.5]), rock(-0.2, 0.18, 1.12, [0.36, 0.26, 0.3], RED[2])),
    mom: ({ c }) => at(0, 0, 0, c < 10 ? 0 : Math.PI, 1, at(-0.3, 0, 0, 0.1, 1, strata(1.2, 1, 0.82)), at(0.58, 0, 0.04, -0.15, 1, strata(0.72, 0.55, 0.74, 2))),
    thap: () => at(0, 0, 0, 0.2, 1, mk("lop", cyl(0.36, 0.46, 0.42, 8), RED[1], [0, 0.21, 0]), mk("lop", cyl(0.25, 0.34, 0.42, 8), RED[2], [0.03, 0.62, 0]), mk("lop", cone(0.25, 0.5, 8), RED[0], [0.05, 1.07, 0]), rock(-0.3, 0.12, 0.28, [0.2, 0.16, 0.18], RED[2])),
    thuyen: ({ r }) => G(mk("van", sph(1, 14), r < 7 ? "#3b8fc9" : "#e0654a", [0, 0.16, 0, 0, 0, 0, [1.42, 0.56, 0.44]]), mk("go", box(2.5, 0.09, 0.12, 0.03), "#f6e6c4", [0, 0.72, 0]), many(3, (i) => mk("go", geo(`dai${i}`, () => new THREE.TorusGeometry(0.46 - Math.abs(i - 1) * 0.07, 0.04, 6, 14, Math.PI)), "#f6e6c4", [(i - 1) * 0.72, 0.2, 0, 0, Math.PI / 2])), mk("vo", cyl(0.09, 0.09, 0.9, 8), "#8a5a34", [-1.0, 0.09, 0.02, Math.PI / 2]), mk("vo", cyl(0.09, 0.09, 0.9, 8), "#8a5a34", [1.0, 0.09, 0.02, Math.PI / 2])),
    cay: () => G(rock(0.12, 0.12, 0.14, [0.36, 0.2, 0.32], "#b98a6a"), cactus(1)),
    thung: ({ r }) => G(part(sph(1, 16), r % 2 ? "#2f7fc4" : "#2a9a94", [0, 0.3, 0, 0, 0, 0, [0.46, 0.34, 0.46]]), part(cyl(0.38, 0.34, 0.1, 18), "#7a4a22", [0, 0.61, 0], { bare: true }), part(tor(0.42, 0.055), "#f3e2b8", [0, 0.56, 0, Math.PI / 2]), part(box(0.8, 0.05, 0.16, 0.02), "#c98a4b", [0, 0.6, 0, 0, 0.6])), // thúng chai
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
};

/* ── Tây Bắc: nhà sàn giữa rừng, ruộng bậc thang phía xa ── */
const pine = (x, y, z, s) => at(x, y, z, 0, s, part(cyl(0.14, 0.18, 0.7, 8), "#7a5230", [0, 0.35, 0]), [[0.85, 0.9, 0.95], [0.66, 0.8, 1.5], [0.44, 0.7, 2]].map(([r, h, q], i) => part(cone(r, h, 9), i % 2 ? "#2f8a56" : "#24774a", [0, q, 0])));
const THATCH = "#c9a154";
const taybac = {
  sky: "#3f8f6a", shade: "#24452c", sun: ["#fff6da", 2.45], air: ["#e2ffee", 1.05], bits: ["#c98a4b", "#8fd14a"],
  skin: { ...SKIN, "#6b4426": "go", "#b07a45": "van", "#8f5a30": "van", "#c9a154": "rom", "#a9823a": "rom", "#a47f3a": "rom", "#24774a": "la", "#2f8a56": "la", "#8d97a3": "tang", "#a5afba": "tang", "#5fae4c": "la", "#e2bf88": "go", "#a5693a": "vo", "#b97a48": "vo", "#f0cf98": "go", "#c98f4a": "dan", "#8f5f2c": "dan", "#5f4a3a": "dat" },
  gy: -1.5, cloud: 0.24, ray: 0.26, slab: { bump: 4, gloss: 0.03 }, water: { wet: "smoothstep(1.,.92,length((p-vec2(-13.8,3.6))/vec2(1.7,2.5)))", bump: 4, gloss: 0.08 },
  floor(x, r, a, b) { // bãi cỏ với một lối mòn và hoa rừng
    D.grass(x, r, a, b, "#8cc05c", 1100);
    for (const s of [1, -1]) D.trail(x, r, [[-s * a, -s * (b - 0.8)], [-s * 7.4, -s * (b - 0.6)], [-s * 6.4, -s * 2.6], [-s * 3.4, -s * 2.7], [0, 0.1]], 0.95, "#d3b37a", "#9a8a4e"); x.save(); D.stones(x, r, a, b, 26, "#b9a98a"); x.restore();
    D.flowers(x, r, a, b, 34, ["#ffffff", "#ffe1ee", "#ffd23f"]);
  },
  ground(x, r, a, b) {
    D.grass(x, r, a, b, "#6fae50", 5200); D.trail(x, r, [[11.2, 0], [13, 0.6], [14.4, -0.8], [17, -0.2], [22, -1]], 1, "#c9a872", "#8a7a44"); D.patch(x, r, -13.8, 3.6, 1.8, 2.6, "#7fc9c0", "#6b5a34");
    for (let i = 0; i < 9; i++) for (let k = 0; k < 9; k++) { const X = -15.1 + i * 0.33; const Y = 1.6 + k * 0.5; if (Math.hypot((X + 13.8) / 1.5, (Y - 3.6) / 2.3) < 0.92) for (const d of [-0.08, 0, 0.08]) wavy(x, X, Y, X + d, Y - 0.2, d * 0.4, "#5aa83f", 0.045); } // ruộng nước mới cấy
    D.flowers(x, r, a, b, 160, ["#ffffff", "#ffd23f", "#ff9fc4"]);
  },
  edge: (hw, hh) => [deck(hw, hh, ["#7a5a38", "dat"], ["#8a6238", "vo"], ["#9a7044", "vo"]), [[-hw - 0.5, 4.4, 0.5], [hw + 0.5, -2.6, 0.55], [4.6, hh + 0.6, 0.5], [-3, hh + 0.62, 0.42]].map(([x, z, r]) => mk("la", sph(1, 10), "#5fae4c", [x, -0.5, z, 0, x, 0, [r, r * 0.8, r * 0.7]]))],
  around(hw, hh) {
    const y = -1.5; const terrace = (x, z, r, n, turn = 0) => many(n, (i) => { const R = r - i * 0.72; const p = [x + i * 0.3 * Math.cos(turn), y + i * 0.42, z - i * 0.24]; return [mk("dat", cyl(R, R + 0.1, 0.42, 26), "#a57c44", [p[0], p[1] + 0.1, p[2], 0, 0, 0, [1.25, 1, 0.9]]), mk("rom", cyl(R - 0.12, R - 0.12, 0.08, 26), i % 2 ? "#f0d95a" : "#9bd65a", [p[0], p[1] + 0.33, p[2], 0, 0, 0, [1.25, 1, 0.9]], { bare: true })]; }); // ruộng bậc thang
    const hut = (x, z, s, ry) => at(x, y, z, ry, s, posts([-0.9, 0.9], [-0.6, 0.6], 0.8, 0.4, "#6b4426", 0.09), mk("van", slab(2.3, 0.12, 1.8), "#b07a45", [0, 0.8, 0]), mk("van", slab(1.8, 0.7, 1.2), "#8f5a30", [0, 1.2, -0.05]), part(slab(0.42, 0.36, 0.05), "#ffe08a", [0.4, 1.22, 0.57], lit), tiled(2.4, 2, 0.8, 1.5, "#c9a154", "rom"), many(4, (i) => mk("go", box(0.5, 0.07, 0.12, 0.01), "#8a5a34", [-0.5, 0.16 + i * 0.18, 1.4 - i * 0.14])));
    const buffalo = at(hw + 2.8, y, 1.7, 0.5, 0.95, mk("long", sph(1, 14), "#7487a3", [0, 0.72, 0, 0, 0, 0, [0.78, 0.42, 0.46]]), mk("long", sph(1, 12), "#7487a3", [-0.86, 0.92, 0, 0, 0, 0.2, [0.36, 0.3, 0.29]]), both((k) => [mk("go", cone(0.09, 0.46, 8), "#f0dfb8", [-0.8, 1.2, k * 0.36, k * 1.05]), part(sph(0.05, 7), INK, [-1.06, 1.04, k * 0.16], { bare: true }), both((q) => mk("long", cyl(0.11, 0.09, 0.5, 8), "#62748f", [q * 0.45, 0.25, k * 0.24]))]));
    return [terrace(-hw - 5, -3.6, 3.2, 5, 2.6), pine(-hw - 2, y, 0.2, 1.15), pine(-hw - 5.6, y, 5.6, 1.5), at(-hw - 1.9, y, 6.4, 0, 1, rock(0, 0.3, 0, [0.7, 0.5, 0.6], "#8d97a3")),
      terrace(hw + 5.4, 5, 2.8, 4, 0.4), buffalo, pine(hw + 2.4, y, -4.2, 1.35), pine(hw + 6, y, -5.4, 1.6), hut(hw + 4.6, -2.6, 0.95, -0.2),
      [[-7.4, 3.4, "#5fb58a"], [0.4, 4, "#6cc09a"], [8, 3.6, "#54a880"]].map(([x, h, c], i) => mk("la", cone(4.6, h, 9), c, [x, y + h / 2 - 0.6, -hh - 6, 0, i])), pine(-3.4, y, -hh - 2.2, 1.1), hut(0.6, -hh - 2.6, 0.9, 0.12), pine(4.6, y, -hh - 2, 1.2), tree(7.4, y, -hh - 2.4, 1, "hoahong", "#ffb0d0"), tree(-6.4, y, -hh - 2.4, 0.95, "hoahong", "#ffd0e4")];
  },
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
    da: ({ c }) => at(0, 0, 0, c < 10 ? 0 : Math.PI, 1, rock(-0.38, 0.38, 0, [0.58, 0.6, 0.45], "#8d97a3", 0.5), rock(0.5, 0.26, 0.04, [0.46, 0.42, 0.42], "#a5afba", 1.3), part(sph(1, 9), "#5fae4c", [-0.42, 0.86, -0.02, 0, 0, 0, [0.38, 0.16, 0.32]]), part(sph(0.05, 6), "#ffffff", [-0.3, 1.02, 0.1], { bare: true })),
    rom: () => G(mk("rom", cyl(0.42, 0.47, 0.5, 14), "#e8bb4c", [0, 0.25, 0]), mk("rom", dome(0.45, 1.57), "#f0c95c", [0, 0.48, 0, 0, 0, 0, [1, 1.35, 1]]), mk("go", cyl(0.04, 0.04, 0.4, 6), "#7a5230", [0, 1.2, 0]), part(tor(0.44, 0.035), "#a9743f", [0, 0.48, 0, Math.PI / 2])),
    coi: () => G(mk("vo", cyl(0.26, 0.3, 0.42, 12), "#7a5230", [-1.05, 0.21, 0]), part(cyl(0.18, 0.18, 0.03, 12), "#fff2dc", [-1.05, 0.43, 0], { bare: true }), mk("go", box(2.1, 0.17, 0.2, 0.04), "#a5693a", [-0.12, 0.66, 0, 0, 0, 0.1]), mk("go", cyl(0.07, 0.07, 0.5, 7), "#7a5230", [-1.02, 0.6, 0]), both((q) => mk("go", box(0.12, 0.72, 0.12, 0.03), "#6b4426", [0.1, 0.36, q * 0.26])), many(6, (i) => mk("van", box(0.1, 0.98, 0.34, 0.02), "#b07a45", [1.0, 0.62, 0, 0, 0, i * 0.524])), part(tor(0.45, 0.045), "#6b4426", [1.0, 0.62, 0.2]), part(tor(0.45, 0.045), "#6b4426", [1.0, 0.62, -0.2])),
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
};

export const MAPS = { "cau-rong": dragon, "sai-gon": saigon, "hoi-an": hoian, "cuu-long": mekong, "ha-long": halong, "mui-ne": muine, "tay-bac": taybac };
