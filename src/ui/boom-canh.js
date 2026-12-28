/*
 * Khung cảnh 2.5D của Đặt Boom, dựng bằng three.js. Mọi hình đều dựng bằng code, không có tệp ảnh hay mô hình.
 * Đóng gói riêng thành public/boom-….js và chỉ tải khi vào trận, để các game khác không phải tải nặng thêm.
 *
 * Để chạy nhẹ trên điện thoại: mỗi loại vật được gộp thành vài mảnh (compile), rồi vẽ mọi bản sao trong một lần (Pool).
 * Bóng đổ chỉ tính lại khi có gạch vỡ; người, bom và đồ dùng bóng tròn vẽ sẵn. Máy chậm thì tự giảm độ nét.
 */
import * as THREE from "three";
import { INK, geo, box, sph, cyl, cone, cap, tor, dome, patch, ext, bolt, flame, shield, drill, star, tex, disc, line, toon, MATS, part, G, tidy, compile, solid } from "./boom-hinh.js";
import { MAPS } from "./boom-map.js";

const TILT = Math.sin(57.5 * (Math.PI / 180)); // máy quay nhìn chéo từ trên xuống
const CELL = 30; // trên màn hình nhỏ, một ô không bao giờ bé hơn chừng này điểm ảnh
const SKIN = { a: "#fdc79b", b: "#b9713f", c: "#e0a06c", d: "#7c4a2d" };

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

const _m = new THREE.Matrix4(); const _p = new THREE.Vector3(); const _q = new THREE.Quaternion(); const _s = new THREE.Vector3(); const _e = new THREE.Euler();
/** Nhiều bản sao của một vật, vẽ gọn trong vài lần gọi. */
class Pool {
  constructor(scene, parts, max, { cast, receive } = {}) {
    this.max = max; this.n = 0;
    this.meshes = parts.map(({ geo: g, mat, order }) => {
      const m = new THREE.InstancedMesh(g, mat, max);
      m.frustumCulled = false; m.renderOrder = order; m.count = 0;
      m.castShadow = !!cast && !(mat instanceof THREE.ShaderMaterial); m.receiveShadow = !!receive && m.castShadow;
      scene.add(m); return m;
    });
  }
  begin() { this.n = 0; return this; }
  add(x, y, z, s = 1, ry = 0, rx = 0, rz = 0) {
    if (this.n >= this.max) return;
    if (Array.isArray(s)) _s.set(...s); else _s.setScalar(s);
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s);
    this.meshes.forEach((m) => m.setMatrixAt(this.n, _m)); this.n++;
  }
  end() { this.meshes.forEach((m) => { m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = true; }); }
}

/* ── Nhân vật ── */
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
const straw = () => { const t = tex(256, 128, (x) => { x.fillStyle = "#f0cf7a"; x.fillRect(0, 0, 256, 128); for (let i = 0; i < 9; i++) line(x, [[0, 13 + i * 13.5], [256, 13 + i * 13.5]], "#c2903a", 3); }); return toon({ map: t }); };
const faces = {}; let strawMat; let jacketMat;
/** who: { look: một dòng của AVATARS, hat: đội nón lá, color: màu áo }. */
function hero(who) {
  const { look, hat, color } = who;
  const skin = SKIN[look.skin];
  const hairColor = look.hc;
  const key = `${look.beard ? 1 : 0}${look.glasses ? 1 : 0}${look.hc}`;
  faces[key] = faces[key] || toon({ map: face(look.beard, look.glasses, look.hair === "hood" ? "#33180a" : hairColor), transparent: true, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -2 });
  strawMat = strawMat || straw();
  jacketMat = jacketMat || toon({ map: jacket(), transparent: true, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -2 });
  const hair = [
    [-1, 1].map((s) => part(sph(0.085, 10), skin, [s * 0.4, -0.04, 0])),
    hat ? [part(dome(0.42), hairColor, [0, 0, -0.05, -0.5]), part(cone(0.56, 0.4, 24), "#f0cf7a", [0, 0.36, -0.05, -0.14], { map: strawMat })] : hairs[look.hair](hairColor, look.cap),
    look.band && !hat && [part(tor(0.425, 0.042, Math.PI), look.band, [0, 0.03, -0.02, -0.2]), part(sph(0.08, 10), look.band, [0.3, 0.34, 0])],
  ];
  const head = G(part(sph(0.38, 20), skin, [0, 0, 0, 0, 0, 0, [1.06, 0.97, 0.97]]), part(patch(0.387, 0.92, 0.82, 1.62), "#fff", [0, 0, 0, 0, 0, 0, [1.06, 0.97, 0.97]], { map: faces[key], decal: true }), hair);
  head.position.set(0, 0.93, 0.02); head.rotation.x = -0.42;
  const trunk = G(part(sph(0.27), color, [0, 0.42, 0, 0, 0, 0, [1, 1.02, 0.82]]), part(patch(0.274, 0.8, 0.55, 1.6), "#fff", [0, 0.42, 0, 0, 0, 0, [1, 1.02, 0.82]], { map: jacketMat, decal: true }), head);
  const limb = (g, x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); p.add(solid(compile(g, { sticker: true }))); return p; };
  const leg = (s) => limb(G(part(cap(0.085, 0.1), "#26406e", [0, -0.1, 0]), part(box(0.19, 0.13, 0.29), "#ffffff", [0.005 * s, -0.2, 0.05])), s * 0.12, 0.27);
  const arm = (s) => limb(G(part(cap(0.075, 0.15), color, [s * 0.05, -0.1, 0, 0, 0, s * 0.5]), part(sph(0.095, 12), skin, [s * 0.12, -0.22, 0.02])), s * 0.23, 0.55);
  const bits = { body: solid(compile(trunk, { sticker: true })), l: leg(-1), r: leg(1), al: arm(-1), ar: arm(1) };
  const spin = G(...Object.values(bits)); // xoay theo hướng đi
  const root = G(spin); root.scale.setScalar(1.14);
  spin.rotation.order = "YXZ";
  return { root, spin, ...bits };
}

/* ── Vật trên bàn ── */
function props() {
  const ring = (c) => [part(cyl(0.36, 0.4, 0.07), "#ffffff", [0, 0.05, 0]), part(cyl(0.29, 0.29, 0.02), c, [0, 0.09, 0], { bare: true, basic: true })];
  const token = (c, ...a) => { const g = G(...a); g.position.y = 0.5; g.rotation.x = -0.5; g.scale.setScalar(1.12); return G(ring(c), g); };
  return {
    bomb: G(part(sph(0.36, 20), "#20293f", [0, 0.37, 0]), part(sph(0.09, 10), "#8fb4e8", [-0.15, 0.55, 0.235, 0, 0, 0.6, [1, 0.6, 0.4]], { bare: true, basic: true }), part(cyl(0.12, 0.13, 0.12, 14), "#4b93e6", [0.1, 0.73, 0.02, 0, 0, -0.25]), part(tor(0.15, 0.03, 2.2), "#c9a06a", [0.26, 0.8, 0.02, 0, 0, 0.75])),
    spark: G(part(ext("tia", star, 0.03, 0.012), "#ffb31a", [0, 0, 0], { basic: true }), part(sph(0.06, 8), "#ffffff", [0, 0, 0.05], { basic: true, bare: true })),
    items: {
      bomb: token("#1f6fe0", part(sph(0.22), "#3b8bff", [0, 0, 0]), part(cyl(0.07, 0.08, 0.09, 10), "#dce9fc", [0.07, 0.22, 0, 0, 0, -0.25]), part(box(0.2, 0.07, 0.05, 0.015), "#ffffff", [0, 0, 0.24], { basic: true, bare: true }), part(box(0.07, 0.2, 0.05, 0.015), "#ffffff", [0, 0, 0.24], { basic: true, bare: true })),
      fire: token("#ff6a1f", part(ext("lua", flame), "#ff6a1f", [0, 0, 0]), part(ext("lua", flame), "#ffe14d", [0, -0.07, 0.04, 0, 0, 0, [0.52, 0.52, 1]], { bare: true })),
      speed: token("#ffcf2e", part(ext("set", bolt), "#ffcf2e", [0, 0, 0])),
      shield: token("#18b87c", part(ext("khien", shield), "#18b87c", [0, 0, 0]), part(ext("khien", shield), "#eafff6", [0, 0, 0.04, 0, 0, 0, [0.5, 0.5, 1]], { bare: true })),
      kick: token("#a855f7", part(box(0.2, 0.36, 0.2, 0.06), "#a855f7", [-0.08, 0.06, 0]), part(box(0.42, 0.18, 0.22, 0.08), "#a855f7", [0.04, -0.17, 0]), part(box(0.46, 0.06, 0.24, 0.02), "#ffffff", [0.04, -0.28, 0])),
      pierce: token("#ef4444", part(ext("mui", drill), "#ef4444", [0, 0, 0])),
    },
    bit: G(part(box(0.17, 0.13, 0.12, 0.03), "#d99a55", [0, 0, 0])),
    bitBlue: G(part(box(0.15, 0.13, 0.12, 0.03), "#4b93e6", [0, 0, 0])),
  };
}
/** Khối lửa: viền chung nằm dưới, ba lớp cam, vàng, trắng chồng lên nhau. */
const puff = (g, color, order, ink) => { const c = tidy(g); return [...(ink ? [{ geo: c, mat: MATS.union, order: 1 }] : []), { geo: c, mat: new THREE.MeshBasicMaterial({ color }), order }]; };

const hash = (i) => { let x = (i + 11) * 2654435761; x = (x ^ (x >>> 15)) * 2246822519; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; };

/* ── Cảnh ── */
class BoomScene {
  constructor(canvas) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.shadowMap.autoUpdate = false;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cam = new THREE.PerspectiveCamera(11, 1, 1, 200);
    this.lib = null; this.kits = {}; this.slow = 0; this.seen = 0; this.time = 0;
  }
  /** Dựng bàn mới. world: { w, h, grid, key }, who: mỗi người một { look, hat, color }. */
  load(world, who) {
    this.clear();
    const scene = this.scene = new THREE.Scene();
    const { w, h, grid } = world;
    const map = MAPS[world.map] || MAPS["san-thuong"];
    Object.assign(this, { w, h });
    this.gl.setClearColor(map.sky, 1);
    const lib = this.lib = this.lib || props();
    const parts = this.parts = this.parts || {
      bomb: compile(lib.bomb), spark: compile(lib.spark), bit: compile(lib.bit), bitBlue: compile(lib.bitBlue),
      items: Object.fromEntries(Object.entries(lib.items).map(([k, g]) => [k, compile(g)])),
      red: puff(sph(1, 9), "#ff5a12", 2, true), tip: puff(cone(1, 2.1, 8), "#ff5a12", 2, true), gold: puff(sph(1, 8), "#ffb21a", 3), pale: puff(sph(1, 8), "#fff3b0", 4), smoke: puff(sph(1, 12), "#e9f2ff", 2, true),
      shade: [{ geo: new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ color: "#12305f", transparent: true, opacity: 0.38, depthWrite: false }), order: 0 }],
      ring: [{ geo: new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ color: "#ffcf2e", transparent: true, opacity: 0.95, depthWrite: false }), order: 0 }],
    };
    const kit = this.kits[world.map] = this.kits[world.map] || Object.fromEntries(Object.entries(map.blocks()).map(([k, l]) => [k, l.map((g) => compile(g))])); // gạch và tường của bản đồ này
    parts.shade[0].mat.color.set(map.shade);
    const n = w * h;
    this.pools = {
      bricks: kit.bricks.map((p) => new Pool(scene, p, n, { cast: true, receive: true })), walls: kit.walls.map((p) => new Pool(scene, p, n, { cast: true, receive: true })),
      bomb: new Pool(scene, parts.bomb, 80), hot: new Pool(scene, parts.bomb.map((p) => (p.mat === MATS.toon ? { ...p, mat: this.hotMat = this.hotMat || toon({ vertexColors: true, emissive: "#c0261a" }) } : p)), 80), spark: new Pool(scene, parts.spark, 80), bit: new Pool(scene, parts.bit, 90), bitBlue: new Pool(scene, parts.bitBlue, 60),
      items: Object.fromEntries(Object.entries(parts.items).map(([k, p]) => [k, new Pool(scene, p, 60)])),
      red: new Pool(scene, parts.red, n * 5), tip: new Pool(scene, parts.tip, 200), gold: new Pool(scene, parts.gold, n * 4), pale: new Pool(scene, parts.pale, n), smoke: new Pool(scene, parts.smoke, 60),
      shade: new Pool(scene, parts.shade, 200), ring: new Pool(scene, parts.ring, 2),
    };
    this.floor(map);
    this.town(map);
    const sun = new THREE.DirectionalLight(...map.sun); sun.position.set(-6, 13, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -w / 2 - 2, right: w / 2 + 2, top: h / 2 + 2, bottom: -h / 2 - 2, far: 40 }); sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0006;
    scene.add(sun, new THREE.AmbientLight(...map.air));
    this.sun = sun;
    this.heroes = who.map((x) => { const o = hero(x); scene.add(o.root); o.turn = 0; o.walk = Math.random() * 6; o.fall = 0; return o; });
    this.blasts = []; this.bits = []; this.puffs = [];
    this.blocks(grid);
    if (this.area) this.resize(...this.area);
  }
  X(c) { return c - (this.w - 1) / 2; }
  Z(r) { return r - (this.h - 1) / 2; }
  blocks(grid) {
    const { bricks, walls } = this.pools;
    [...bricks, ...walls].forEach((p) => p.begin());
    grid.forEach((v, i) => {
      if (!v) return;
      const x = this.X(i % this.w); const z = this.Z(Math.floor(i / this.w)); const k = hash(i);
      if (v === 2) bricks[Math.floor(k * 2.999)].add(x, 0, z, 1, (hash(i + 500) - 0.5) * 0.1);
      else walls[(Math.floor(i / this.w) + (i % this.w)) % 4 && k < 0.8 ? 0 : 1].add(x, 0, z);
    });
    [...bricks, ...walls].forEach((p) => p.end());
    this.gl.shadowMap.needsUpdate = true;
  }
  floor(map) {
    const { w, h, scene } = this; const px = 96;
    const t = tex(w * px, h * px, (x) => { for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { x.save(); x.translate(c * px, r * px); map.tile(x, c, r, hash(r * 31 + c), px); x.restore(); } });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), toon({ map: t })); m.receiveShadow = true; this.ground = m; scene.add(m);
  }
  /** Sàn kê, lan can và cảnh vật chung quanh, gộp hết thành một khối. */
  town(map) {
    const { w, h, scene } = this; const hw = w / 2; const hh = h / 2; const [side, top] = map.rail;
    const a = [part(box(w + 0.9, 3, h + 0.9, 0.1), side, [0, -1.53, 0])];
    for (const k of [-1, 1]) a.push(part(box(0.3, 0.5, h + 1, 0.08), top, [k * (hw + 0.2), 0.2, 0]), part(box(w + 0.7, 0.5, 0.3, 0.08), top, [0, k > 0 ? 0.02 : 0.2, k * (hh + 0.2) + (k > 0 ? 0.12 : 0)]));
    this.around = solid(compile(G(a, map.around(hw, hh))));
    scene.add(this.around);
    if (map.sea) { this.sea = map.sea(hh, hw); scene.add(this.sea); }
  }
  /** Màn hình rộng vw x vh; phần trống để đặt bàn đấu là khung [trái, trên, phải, dưới]. */
  resize(vw, vh, [l, t, r, b]) {
    this.area = [vw, vh, [l, t, r, b]];
    this.gl.setPixelRatio(this.dpr); this.gl.setSize(vw, vh, false);
    this.eye = null;
    if (this.scene) this.look(null, 0);
  }
  /** Cả bàn vừa màn hình với ô đủ to thì đứng yên; không thì phóng to và đi theo người chơi. me: chỗ của mình, null là xem toàn cảnh. */
  look(me, dt) {
    const [vw, vh, [l, t, r, b]] = this.area; const { cam } = this;
    const fit = Math.min((r - l) / (this.w + 1.15), (b - t) / (this.h * TILT + 1.45));
    this.roam = !!me && fit < CELL;
    const ppu = this.roam ? CELL : fit;
    // Không cho nhìn quá mép bàn.
    const hold = (v, half, room) => (half <= room ? 0 : Math.max(room - half, Math.min(half - room, v)));
    const x = this.roam ? hold(this.X(me.x), this.w / 2 + 0.6, (r - l) / 2 / ppu) : 0;
    const z = this.roam ? hold(this.Z(me.y), this.h / 2 + 0.85, (b - t) / 2 / ppu / TILT) : 0;
    const e = this.eye || (this.eye = { x, z, ppu }); const k = dt ? 1 - Math.exp(-dt * 7) : 0;
    e.x += (x - e.x) * k; e.z += (z - e.z) * k; e.ppu += (ppu - e.ppu) * k;
    const dist = vh / 2 / (Math.tan((cam.fov * Math.PI) / 360) * e.ppu);
    cam.aspect = vw / vh; cam.far = dist + 60; cam.near = Math.max(1, dist - 40);
    cam.position.set(e.x, 0.15 + TILT * dist, e.z + Math.sqrt(1 - TILT * TILT) * dist); cam.lookAt(e.x, 0.15, e.z);
    cam.setViewOffset(vw, vh, vw / 2 - (l + r) / 2, vh / 2 - (t + b) / 2, vw, vh);
    cam.updateMatrixWorld();
  }
  /** Điểm trên màn hình của một chỗ trên bàn, cao y ô. */
  at(c, r, y = 0) { const { area: [vw, vh] } = this; _p.set(this.X(c), y, this.Z(r)).project(this.cam); return [((_p.x + 1) / 2) * vw, ((1 - _p.y) / 2) * vh]; }

  /* Hiệu ứng */
  blast(cells) {
    const lit = new Set(cells); const { w } = this; const [mid] = cells; const n = cells.length;
    this.blasts.push({ age: 0, mid, cells: cells.map((i, k) => {
      const dx = Math.sign((i % w) - (mid % w)); const dz = Math.sign(Math.floor(i / w) - Math.floor(mid / w));
      return { x: this.X(i % w), z: this.Z(Math.floor(i / w)), dx, dz, far: Math.abs((i % w) - (mid % w)) + Math.abs(Math.floor(i / w) - Math.floor(mid / w)), end: k > 0 && !(lit.has(i + dx + dz * w) && (i % w) + dx >= 0 && (i % w) + dx < w), seed: hash(i + n) * 6 };
    }) });
  }
  crumble(i) {
    const x = this.X(i % this.w); const z = this.Z(Math.floor(i / this.w));
    for (let k = 0; k < 6; k++) { const a = Math.random() * 6.3; const v = 1 + Math.random() * 2.4; this.bits.push({ x, y: 0.5, z, vx: Math.cos(a) * v, vy: 3 + Math.random() * 3, vz: Math.sin(a) * v, r: Math.random() * 6, s: 0.8 + Math.random() * 0.7, blue: k % 3 === 0, age: 0 }); }
    if (this.bits.length > 140) this.bits.splice(0, this.bits.length - 140);
  }
  poof(x, z, n = 6) { for (let k = 0; k < n; k++) { const a = (k / n) * 6.3; this.puffs.push({ x: this.X(x), z: this.Z(z), dx: Math.cos(a), dz: Math.sin(a), age: 0 }); } }

  /** Một khung hình. f: { ps: [{ x, y, face, alive, walk, blink, me }], bombs: [{ x, y, fuse 1→0 }], items: [[ô, loại]] }. dt tính bằng giây. */
  draw(f, dt) {
    if (!this.scene) return;
    const { pools: P } = this; const T = (this.time += dt);
    this.look(f.ps.find((p) => p.me && p.alive) || null, dt);
    const all = [P.bomb, P.hot, P.spark, P.bit, P.bitBlue, P.red, P.tip, P.gold, P.pale, P.smoke, P.shade, P.ring, ...Object.values(P.items)];
    all.forEach((p) => p.begin());
    f.items.forEach(([i, k]) => { const x = this.X(i % this.w); const z = this.Z(Math.floor(i / this.w)); P.items[k]?.add(x, 0.06 + Math.sin(T * 3.4 + i) * 0.05, z, 1); P.shade.add(x + 0.06, 0.012, z, 0.42); });
    f.bombs.forEach((b) => {
      const x = this.X(b.x); const z = this.Z(b.y);
      const rush = b.fuse < 0.3 ? 26 : 9; const k = 1 + Math.sin(T * rush + b.x) * 0.07;
      (b.fuse < 0.3 && Math.sin(T * 30) > 0 ? P.hot : P.bomb).add(x, 0, z, [k, 2 - k, k]);
      P.spark.add(x + 0.39 * k, 0.9 * (2 - k), z + 0.05, 0.8 + Math.sin(T * 40 + b.y) * 0.25, 0, -0.9, T * 9); P.shade.add(x + 0.08, 0.012, z, 0.44);
    });
    f.ps.forEach((p, i) => {
      const o = this.heroes[i];
      if (!o) return;
      if (!p.alive) { o.fall += dt; if (o.fall > 0.9) { o.root.visible = false; return; } } else o.fall = 0;
      o.root.visible = p.alive ? !p.blink || Math.sin(T * 34) > -0.2 : true;
      o.root.position.set(this.X(p.x), 0, this.Z(p.y));
      const want = [0, Math.PI, Math.PI / 2, 0, -Math.PI / 2][p.face] * 0.82 + (p.face === 1 ? 0.35 : 0); // hơi quay về phía người xem để luôn thấy mặt
      o.turn += Math.atan2(Math.sin(want - o.turn), Math.cos(want - o.turn)) * Math.min(1, dt * 16);
      if (p.walk) o.walk += dt * 13;
      const s = p.walk ? Math.sin(o.walk) : 0;
      o.l.rotation.x = s * 0.85; o.r.rotation.x = -s * 0.85; o.al.rotation.x = -s * 0.9; o.ar.rotation.x = s * 0.9;
      o.spin.rotation.set(-0.1, o.turn, 0); o.spin.position.y = p.walk ? Math.abs(Math.cos(o.walk)) * 0.05 : Math.sin(T * 2.6 + i) * 0.012;
      if (!p.alive) { const k = Math.min(1, o.fall / 0.35); o.spin.rotation.set(-0.1 - k * 1.45, o.turn, 0); o.spin.position.y = Math.sin(k * Math.PI) * 0.5 + 0.12 * k; if (o.fall > 0.6) o.root.visible = Math.sin(T * 40) > 0; }
      P.shade.add(o.root.position.x + 0.05, 0.014, o.root.position.z, p.alive ? 0.36 : 0.5);
      if (p.me && p.alive) P.ring.add(o.root.position.x, 0.02, o.root.position.z, 0.46 + Math.sin(T * 5) * 0.02);
    });
    this.blasts = this.blasts.filter((b) => (b.age += dt) < 0.56);
    this.blasts.forEach((b) => b.cells.forEach((c) => {
      const t = b.age - c.far * 0.012;
      if (t < 0) return;
      const k = Math.min(1, t / 0.07) * (t > 0.36 ? Math.max(0, 1 - (t - 0.36) / 0.18) : 1);
      if (k <= 0.02) return;
      const mid = c.far === 0; const big = mid ? 1.4 : 1; const wob = (q) => 1 + Math.sin(T * 22 + c.seed + q) * 0.09;
      for (let q = 0; q < 4; q++) { const a = q * 1.571 + 0.785; const o = 0.23 * big; P.red.add(c.x + Math.cos(a) * o, 0.3, c.z + Math.sin(a) * o, 0.29 * big * k * wob(q)); }
      for (const q of mid ? [0, 1, 2, 3] : [0, 2]) { const a = q * 1.571 + 0.785; P.gold.add(c.x + Math.cos(a) * 0.13 * big, 0.48 * big, c.z + Math.sin(a) * 0.13 * big, 0.2 * big * k * wob(q + 5)); }
      if (!c.end || mid) P.pale.add(c.x, 0.64 * big, c.z, 0.16 * big * k * wob(9));
      if (!mid) P.red.add(c.x - c.dx * 0.5, 0.3, c.z - c.dz * 0.5, 0.29 * k);
      if (c.end) for (const [q, out] of [[0, 0.55], [0.26, 0.42], [-0.26, 0.42]]) P.tip.add(c.x + c.dx * out - c.dz * q, 0.3, c.z + c.dz * out + c.dx * q, [0.17 * k, 0.17 * k, 0.17 * k], 0, c.dz * 1.571, -c.dx * 1.571);
    }));
    this.bits = this.bits.filter((q) => (q.age += dt) < 0.8);
    this.bits.forEach((q) => { q.vy -= 14 * dt; q.x += q.vx * dt; q.z += q.vz * dt; q.y = Math.max(0.08, q.y + q.vy * dt); (q.blue ? P.bitBlue : P.bit).add(q.x, q.y, q.z, q.s * Math.min(1, (0.8 - q.age) * 5), q.r + q.age * 6, q.r + q.age * 8); });
    this.puffs = this.puffs.filter((q) => (q.age += dt) < 0.45);
    this.puffs.forEach((q) => { const k = q.age / 0.45; P.smoke.add(q.x + q.dx * k * 0.7, 0.3 + k * 0.4, q.z + q.dz * k * 0.7, 0.2 * Math.sin(Math.PI * Math.min(1, k + 0.25))); });
    all.forEach((p) => p.end());
    this.gl.render(this.scene, this.cam);
    // Máy không theo kịp thì giảm độ nét từng nấc. Bỏ qua vài khung đầu vì lúc đó máy còn đang nạp hình.
    if (++this.seen > 40) this.slow += dt > 0.03 ? 1 : -0.6;
    this.slow = Math.max(0, this.slow);
    if (this.slow > 40 && this.dpr > 0.9 && this.area) { this.dpr = Math.max(0.9, this.dpr * 0.8); this.slow = 0; this.seen = 0; this.resize(...this.area); }
  }
  /** Bỏ thứ riêng của bàn cũ; hình khối dùng chung thì giữ lại cho hiệp sau. */
  clear() {
    if (!this.scene) return;
    this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    this.ground.geometry.dispose(); this.ground.material.map.dispose(); this.ground.material.dispose();
    this.sun.shadow.dispose?.();
    [...(this.heroes || []).map((x) => x.root), this.around].forEach((g) => g.traverse((o) => o.geometry?.dispose()));
    if (this.sea) { this.sea.geometry.dispose(); this.sea.material.map.dispose(); this.sea.material.dispose(); this.sea = null; }
    this.scene = null;
  }
  dispose() { this.clear(); this.gl.dispose(); this.gl.forceContextLoss(); }
}

window.KGL_BOOM = { BoomScene };
