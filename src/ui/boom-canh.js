/*
 * Khung cảnh 2.5D của Đặt Boom, dựng bằng three.js. Mọi hình đều dựng bằng code, không có tệp ảnh hay mô hình.
 * Đóng gói riêng thành public/boom-….js và chỉ tải khi vào trận, để các game khác không phải tải nặng thêm.
 *
 * Để chạy nhẹ trên điện thoại: mỗi loại vật được gộp thành vài mảnh (compile), rồi vẽ mọi bản sao trong một lần (Pool).
 * Sàn, vật cứng, gạch và cảnh chung quanh đứng yên nên chỉ tô màu thật một lần rồi chụp lại (bit-nen.js); gạch vỡ chỗ nào thì chụp lại đúng chỗ đó.
 * Bóng đổ chỉ tính lại khi có gạch vỡ; người, bom và đồ dùng bóng vẽ sẵn. Máy chậm thì giảm độ nét, nhưng không bao giờ tới mức bị mờ.
 */
import * as THREE from "three";
import { INK, geo, box, sph, cyl, cone, cap, tor, dome, patch, ext, star, tex, disc, line, toon, MATS, part, G, tidy, compile, crew, solid } from "./boom-hinh.js";
import { BURN, TALL, WARN, WIDE, sec, things } from "../game/boom-config.js";
import { ringOf, ringsAt } from "../game/boom-luat.js";
import { MAPS } from "./boom-map.js";
import { SHIRTS, hero } from "./boom-nguoi.js";
import { move } from "./boom-dong.js";
import { BOMBS } from "./boom-bom.js";
import { BOSS } from "./boom-trum.js";
import { forge } from "./boom-chat.js";
import { D, land } from "./bit-ve.js";
import { LAMPS, U, earth, light, veil } from "./bit-sang.js";
import { PAN, Panorama } from "./bit-nen.js";

const TILT = Math.sin(57.5 * (Math.PI / 180)); // máy quay nhìn chéo từ trên xuống
const SHARP = 1.5; // máy yếu mấy cũng không vẽ thưa hơn chừng này điểm ảnh
const SHAKE = 16; // khi trùm giáng đòn, khung hình rung nhiều nhất chừng này điểm
const CELL = 30; // trên màn hình nhỏ, một ô không bao giờ bé hơn chừng này điểm ảnh

const _m = new THREE.Matrix4(); const _p = new THREE.Vector3(); const _q = new THREE.Quaternion(); const _s = new THREE.Vector3(); const _e = new THREE.Euler();
/** Nhiều bản sao của một vật, vẽ gọn trong vài lần gọi. */
class Pool {
  constructor(scene, parts, max, { cast, receive } = {}) {
    this.max = max; this.n = 0;
    this.meshes = parts.map(({ geo: g, mat, order }) => {
      const m = new THREE.InstancedMesh(g, mat, max);
      m.frustumCulled = false; m.renderOrder = order; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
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
  end() { this.meshes.forEach((m) => { m.count = this.n; m.visible = this.n > 0; if (!this.n) return; const a = m.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 16); a.needsUpdate = true; }); }
}

/** Tia lửa ở đầu ngòi. */
const spark = () => G(part(ext("tia", star, 0.03, 0.012), "#ffb31a", [0, 0, 0], { basic: true }), part(sph(0.06, 8), "#ffffff", [0, 0, 0.05], { basic: true, bare: true }));
const chip = (c) => G(part(box(0.16, 0.13, 0.12, 0.03), c, [0, 0, 0]));
/** Khối lửa: viền chung nằm dưới, ba lớp cam, vàng, trắng chồng lên nhau. */
const puff = (g, color, order, ink) => { const c = tidy(g); return [...(ink ? [{ geo: c, mat: MATS.union, order: 1 }] : []), { geo: c, mat: new THREE.MeshBasicMaterial({ color }), order }]; };

/** Bóng nhốt người: màng trong suốt, viền đen quay về phía máy quay, hai vệt sáng. */
const LEAN = -57.5 * (Math.PI / 180);
const bubble = () => [
  { geo: new THREE.SphereGeometry(0.8, 20, 14), mat: new THREE.MeshBasicMaterial({ color: "#8fdcff", transparent: true, opacity: 0.4, depthWrite: false }), order: 5 },
  ...compile(G(part(tor(0.8, 0.035), INK, [0, 0, 0, LEAN], { basic: true, bare: true }), part(sph(0.13, 10), "#ffffff", [-0.36, 0.62, 0.2, LEAN, 0, 0.7, [1, 0.6, 0.3]], { basic: true, bare: true }), part(sph(0.06, 8), "#ffffff", [-0.52, 0.42, 0.34], { basic: true, bare: true }))).map((p) => ({ ...p, order: 6 })),
];
/** Hình phẳng nằm sát sàn, dùng để báo trước. */
const decal = (g, color, opacity = 0.6) => [{ geo: g, mat: new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), order: 0 }];
const square = () => new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2);
const arrow = () => new THREE.ShapeGeometry(new THREE.Shape([[-0.3, -0.4], [0.1, -0.4], [0.45, 0], [0.1, 0.4], [-0.3, 0.4], [0.05, 0]].map((p) => new THREE.Vector2(...p)))).rotateX(-Math.PI / 2);
const TURN = [0, Math.PI / 2, 0, -Math.PI / 2, Math.PI]; // mũi tên quay theo hướng 1 đến 4
const WAY = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]];

const hash = (i) => { let x = (i + 11) * 2654435761; x = (x ^ (x >>> 15)) * 2246822519; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; };

/** Mỗi ô dùng loại đồ vỡ nào: cân bốn góc như bàn đấu, và không giống ô bên trái hay ô phía trên. */
function kinds(n) {
  const out = [];
  for (let r = 0; r <= TALL >> 1; r++) for (let c = 0; c <= WIDE >> 1; c++) {
    const list = [...Array(n).keys()].filter((k) => k !== out[r * WIDE + c - 1] && (!r || k !== out[(r - 1) * WIDE + c]));
    const k = list[Math.floor(hash(r * 37 + c * 5) * list.length)];
    for (const [x, y] of [[c, r], [WIDE - 1 - c, r], [c, TALL - 1 - r], [WIDE - 1 - c, TALL - 1 - r]]) out[y * WIDE + x] = k;
  }
  return out;
}

/* ── Cảnh ── */
/** Bản chớp đỏ của một quả bom, dùng lúc sắp nổ. */
const HOT = new Map();
const heat = (parts) => parts.map((p) => {
  if (!p.mat.emissive) return p;
  if (!HOT.has(p.mat)) { const m = p.mat.clone(); m.emissive.set("#c0261a"); HOT.set(p.mat, m); }
  return { ...p, mat: HOT.get(p.mat) };
});
/** Đĩa màu dưới chân: nhìn là biết ai với ai, dù mặc gì. */
const base = (color) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.36, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false })); m.position.y = 0.016; m.renderOrder = 1; return m; };

class BoomScene {
  constructor(canvas) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.shadowMap.autoUpdate = false;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cam = new THREE.PerspectiveCamera(11, 1, 1, 200);
    this.kits = {}; this.slow = 0; this.seen = 0; this.time = 0;
  }
  /** Dựng bàn mới. world: { w, h, grid, key, boss: có trùm không }, who: mỗi người một { look, hat, color, nv, ao, bom }. */
  load(world, who) {
    this.clear();
    const scene = this.scene = new THREE.Scene();
    const { w, h, grid } = world;
    const map = MAPS[world.map];
    Object.assign(this, { w, h, world: world.map });
    this.gl.setClearColor(map.sky, 1);
    const parts = this.parts = this.parts || {
      spark: compile(spark()),
      red: puff(sph(1, 9), "#ff5a12", 2, true), tip: puff(cone(1, 2.1, 8), "#ff5a12", 2, true), gold: puff(sph(1, 8), "#ffb21a", 3), pale: puff(sph(1, 8), "#fff3b0", 4), smoke: puff(sph(1, 12), "#e9f2ff", 2, true),
      shade: [{ geo: new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ color: "#12305f", transparent: true, opacity: 0.38, depthWrite: false }), order: 0 }],
      bubble: bubble(), hot: decal(square(), "#ff2d1a"), sprout: decal(square(), "#fff04a"), ember: decal(square(), "#7a1206", 0.82), arrow: decal(arrow(), "#ffffff", 0.7),
      spot: [...decal(new THREE.RingGeometry(0.3, 0.44, 28).rotateX(-Math.PI / 2), "#ffffff", 0.95), ...decal(new THREE.CircleGeometry(0.14, 16).rotateX(-Math.PI / 2), "#ffffff", 0.95)],
      crest: puff(sph(1, 12), "#3fc3e8", 2, true), ink: puff(sph(1, 12), "#7a3fc4", 2, true),
      wave: decal(new THREE.RingGeometry(0.86, 1, 36).rotateX(-Math.PI / 2), "#ffffff", 0.85), rage: decal(new THREE.RingGeometry(0.8, 1, 36).rotateX(-Math.PI / 2), "#ff2d1a", 0.8),
      ring: [{ geo: new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ color: "#ffcf2e", transparent: true, opacity: 0.95, depthWrite: false }), order: 0 }],
    };
    // Đồ vỡ được, bom, vật phẩm và mảnh vỡ của bản đồ này.
    const kit = this.kits[world.map] = this.kits[world.map] || {
      bricks: map.bricks().map((g) => forge(g, map.skin)), bomb: compile(map.bomb()), bits: map.bits.map((c) => compile(chip(c))),
      show: map.show && compile(map.show()),
      items: Object.fromEntries(Object.entries(map.items()).map(([k, g]) => [k, compile(g)])),
    };
    parts.shade[0].mat.color.set(map.shade);
    const n = w * h;
    this.pools = {
      bricks: kit.bricks.map((p) => new Pool(scene, p, n, { cast: true, receive: true })),
      bomb: new Pool(scene, kit.bomb, 80), hot: new Pool(scene, heat(kit.bomb), 80), spark: new Pool(scene, parts.spark, 80), bit: new Pool(scene, kit.bits[0], 90), bit2: new Pool(scene, kit.bits[1], 60),
      items: Object.fromEntries(Object.entries(kit.items).map(([k, p]) => [k, new Pool(scene, p, 60)])),
      red: new Pool(scene, parts.red, n * 5), tip: new Pool(scene, parts.tip, 200), gold: new Pool(scene, parts.gold, n * 4), pale: new Pool(scene, parts.pale, n), smoke: new Pool(scene, parts.smoke, 240), ink: new Pool(scene, parts.ink, 240), wave: new Pool(scene, parts.wave, 4), rage: new Pool(scene, parts.rage, 2), crest: new Pool(scene, parts.crest, 40),
      bubble: new Pool(scene, parts.bubble, 4), hot2: new Pool(scene, parts.hot, n), sprout: new Pool(scene, parts.sprout, 20), ember: new Pool(scene, parts.ember, n), arrow: new Pool(scene, parts.arrow, 60), spot: new Pool(scene, parts.spot, 6), ...(kit.show && { show: new Pool(scene, kit.show, 2) }),
      shade: new Pool(scene, parts.shade, 200), ring: new Pool(scene, parts.ring, 2),
    };
    // Bom mua riêng: mỗi kiểu một nhóm, hai người cùng kiểu thì dùng chung.
    this.skins = who.map(({ bom }) => {
      if (!BOMBS[bom]) return null;
      const form = this.kits[bom] = this.kits[bom] || compile(BOMBS[bom]());
      this.pools[bom] = this.pools[bom] || new Pool(scene, form, 80); this.pools[`${bom}!`] = this.pools[`${bom}!`] || new Pool(scene, heat(form), 80);
      return [this.pools[bom], this.pools[`${bom}!`]];
    });
    this.area2 = map.land || [64, 44]; const [aw, ah] = this.area2;
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(aw, ah, aw * 1.5, ah * 1.5).rotateX(-Math.PI / 2), earth(land(aw, ah, 32, (x, r, a, b) => map.ground(x, r, a, b, w / 2, h / 2)), map.water)); this.sea.position.y = map.gy; this.sea.receiveShadow = true; scene.add(this.sea);
    this.back = new Panorama(scene, this.sea, { floor: map.water || {} }); this.dirty = [];
    this.floor(map, world);
    this.town(map, world.map, world.boss);
    const sun = new THREE.DirectionalLight(...map.sun); sun.position.set(-6, 13, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -w / 2 - 5, right: w / 2 + 5, top: h / 2 + 3, bottom: -h / 2 - 3, far: 50 }); sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0006;
    sun.shadow.radius = 4; scene.add(sun, new THREE.HemisphereLight(map.air[0], map.shade, map.air[1] * 1.12));
    this.sun = sun;
    const lamps = map.lamps ? map.lamps(w / 2, h / 2, world.boss) : []; U.uN.value = lamps.length; for (let i = 0; i < LAMPS; i++) { const [x, y, z, reach, c, k] = lamps[i] || [0, -99, 0, 1, "#000000", 0]; U.uLamp.value[i].set(x, y, z, reach); U.uGlow.value[i].set(c).multiplyScalar(k); }
    U.uRim.value.set(map.sun[0]); U.uFoot.value.set(map.shade).lerp(new THREE.Color("#ffffff"), 0.42); U.uCloud.value = map.cloud ?? 0; U.uYard.value.set(w / 2, h / 2, map.gy); this.veil = veil(map.sun[0], map.shade, map.ray ?? 0.2); scene.add(this.veil);
    this.heroes = who.map((x) => { const o = hero(x); scene.add(o.root); o.base = base(x.color); o.root.add(o.base); o.turn = 0; o.walk = Math.random() * 6; o.fall = 0; return o; }); crew(this.heroes.map((o) => o.root));
    this.blasts = []; this.bits = []; this.puffs = [];
    this.rings = [...Array(n).keys()].map((i) => ringOf({ w, h }, i));
    this.kind = kinds(kit.bricks.length);
    this.wall = null; this.blocks(grid);
    this.foe = world.boss ? this.lair(world.map) : null; this.shake = 0; this.boss = !!world.boss;
    light(scene); for (const o of [this.ground, this.hard, this.around]) this.back.add(o); this.pools.bricks.forEach((p) => p.meshes.forEach((m) => this.back.join(m))); this.cold = true;
    if (this.area) this.resize(...this.area);
  }
  X(c) { return c - (this.w - 1) / 2; }
  Z(r) { return r - (this.h - 1) / 2; }
  blocks(grid) {
    const { bricks } = this.pools;
    bricks.forEach((p) => p.begin());
    grid.forEach((v, i) => { if (v === 2) bricks[this.kind[i]].add(this.X(i % this.w), 0, this.Z(Math.floor(i / this.w)), 1, (hash(i + 500) - 0.5) * 0.12); });
    bricks.forEach((p) => p.end());
    this.gl.shadowMap.needsUpdate = true;
    if (this.wall) grid.forEach((v, i) => { if ((v === 2) !== (this.wall[i] === 2)) this.dirty.push(i); });
    this.wall = [...grid];
  }
  /** Mặt sàn trong bàn, vẽ theo đơn vị ô, gốc ở giữa. Chân vật cứng và chân lan can tối mềm dần. */
  floor(map, world) {
    const { w, h, scene } = this;
    const t = land(w, h, 96, (x, r, a, b) => {
      map.floor(x, r, a, b);
      // Ô đậm ô nhạt rất nhẹ, để lúc nào cũng đếm được ô.
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { x.fillStyle = (i + j) % 2 ? "rgba(255,255,255,.075)" : "rgba(10,14,40,.06)"; x.fillRect(i - a, j - b, 1, 1); }
      for (const q of things(world.map, world.boss)) { x.save(); x.translate(q.c + q.w / 2 - a + 0.14, q.r + q.h / 2 - b + 0.1); x.scale(q.w * 0.62 + 0.3, q.h * 0.62 + 0.3); D.glow(x, 0, 0, 1, map.shade, 0.8); x.restore(); }
      const lay = (x0, y0, x1, y1, q) => { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, `${map.shade}99`); g.addColorStop(1, `${map.shade}00`); x.fillStyle = g; x.fillRect(...q); };
      lay(0, -b, 0, -b + 0.7, [-a, -b, w, 0.7]); lay(-a, 0, -a + 0.9, 0, [-a, -b, 0.9, h]); lay(a, 0, a - 0.35, 0, [a - 0.35, -b, 0.35, h]);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), earth(t, { bump: 3, gloss: 0.1, ...map.slab, still: true })); m.receiveShadow = true; this.ground = m; scene.add(m);
  }
  /** Vật cứng trên bàn, rồi sàn kê, lan can và cảnh vật chung quanh. Không thứ nào đổi trong hiệp nên gộp lại cho nhẹ. */
  town(map, world, boss) {
    const { w, h, scene } = this; const hw = w / 2; const hh = h / 2;
    const hard = things(world, boss).map((t) => { const g = map.walls[t.k](t); const o = G(g); o.position.set(this.X(t.c + (t.w - 1) / 2), 0, this.Z(t.r + (t.h - 1) / 2)); return o; });
    this.hard = solid(forge(G(hard), map.skin)); this.around = solid(forge(G(map.edge(hw, hh), map.around(hw, hh)), map.skin));
    for (const g of [this.hard, this.around]) { g.traverse((o) => { if (o.isMesh && !(o.material instanceof THREE.ShaderMaterial)) o.castShadow = o.receiveShadow = true; }); scene.add(g); }
  }
  /** Màn hình rộng vw x vh; phần trống để đặt bàn đấu là khung [trái, trên, phải, dưới]. */
  resize(vw, vh, [l, t, r, b]) {
    this.area = [vw, vh, [l, t, r, b]];
    this.gl.setPixelRatio(this.dpr); this.gl.setSize(vw, vh, false);
    this.eye = null; this.mark = "";
    if (this.scene) this.look(null, 0);
  }
  /**
   * Cả bàn vừa màn hình với ô đủ to thì đứng yên; không thì phóng to và đi theo người chơi. me: chỗ của mình, null là xem toàn cảnh.
   * Máy quay luôn đứng một chỗ; đi theo người chơi chỉ là dời khung nhìn trên một tấm hình lớn, tròn từng điểm ảnh, để nền đã chụp vẫn khớp.
   */
  look(me, dt) {
    const [vw, vh, [l, t, r, b]] = this.area; const { cam, dpr } = this;
    const fit = Math.min((r - l) / (this.w + 1.15), (b - t) / (this.h * TILT + 1.45));
    this.roam = !!me && fit < CELL;
    const ppu = this.roam ? CELL : fit;
    // Không cho nhìn quá mép bàn.
    const room = (half, wide) => Math.max(0, half - wide); const hold = (v, k) => Math.max(-k, Math.min(k, v));
    const far = [room(this.w / 2 + 0.6, (r - l) / 2 / ppu), room(this.h / 2 + 0.85, (b - t) / 2 / ppu / TILT)];
    const x = this.roam ? hold(this.X(me.x), far[0]) : 0; const z = this.roam ? hold(this.Z(me.y), far[1]) : 0;
    const e = this.eye || (this.eye = { x, z, ppu }); const k = dt ? 1 - Math.exp(-dt * 7) : 0;
    e.x += (x - e.x) * k; e.z += (z - e.z) * k; e.ppu += (ppu - e.ppu) * k; if (Math.abs(ppu - e.ppu) < 0.04) e.ppu = ppu;
    const mark = [e.ppu, vw, vh, l, t, r, b, dpr, this.roam && e.ppu === ppu].join();
    const aim = (X, Y, w = vw, h = vh) => { cam.setViewOffset(vw, vh, X, Y, w, h); cam.updateMatrixWorld(); };
    const spot = (X, Z) => { _p.set(X, 0.15, Z).project(cam); return [((_p.x + 1) / 2) * vw - (l + r) / 2, ((1 - _p.y) / 2) * vh - (t + b) / 2]; };
    if (mark !== this.mark) { // cỡ hình đổi: đặt lại máy quay và đo tấm hình cần chụp
      this.mark = mark; this.back.drop();
      const dist = vh / 2 / (Math.tan((cam.fov * Math.PI) / 360) * e.ppu);
      cam.aspect = vw / vh; cam.far = dist + 60; cam.near = Math.max(1, dist - 40); cam.position.set(0, 0.15 + TILT * dist, Math.sqrt(1 - TILT * TILT) * dist); cam.lookAt(0, 0.15, 0);
      aim(0, 0); const pts = this.roam ? [-1, 1].flatMap((i) => [-1, 1].map((j) => spot(far[0] * i, far[1] * j))) : [spot(e.x, e.z)]; const pad = this.boss ? SHAKE : 0; const px = (v, f) => f(v * dpr);
      const xs = pts.map((q) => q[0]); const ys = pts.map((q) => q[1]); const x0 = px(Math.min(...xs) - pad, Math.floor); const y0 = px(Math.min(...ys) - pad, Math.floor); const { x: cw, y: ch } = this.gl.getDrawingBufferSize(new THREE.Vector2());
      this.wide = [x0, y0, px(Math.max(...xs) + pad, Math.ceil) - x0 + cw, px(Math.max(...ys) + pad, Math.ceil) - y0 + ch, cw, ch];
      this.back.frame(this.wide[2], this.wide[3], (X, Y, w, h) => aim((X + x0) / dpr, (Y + y0) / dpr, w && w / dpr, h && h / dpr));
    }
    aim(0, 0); let [ox, oy] = spot(e.x, e.z); const T = this.time;
    if (this.shake > 0) { ox += Math.sin(T * 70) * this.shake * 0.35 * e.ppu; oy += Math.cos(T * 57) * this.shake * 0.3 * e.ppu; }
    const [x0, y0, W, H, cw, ch] = this.wide; const X = Math.max(0, Math.min(W - cw, Math.round(ox * dpr) - x0)); const Y = Math.max(0, Math.min(H - ch, Math.round(oy * dpr) - y0));
    this.pan = [X, Y]; PAN.value.set(X, H - ch - Y); aim((X + x0) / dpr, (Y + y0) / dpr);
  }
  /** Gạch vừa vỡ hoặc vừa mọc: chụp lại phần nền quanh đó, tính cả bóng đổ. */
  mend() {
    const list = this.dirty; this.dirty = []; if (!list.length || !this.back.on) return;
    const { dpr, w } = this; const [X, Y] = this.pan; let [l, t, r, b] = [1e9, 1e9, -1e9, -1e9];
    for (const i of list) for (const [dx, dy, y] of [[-0.8, -1.1, 0], [1.7, -1.1, 0], [-0.8, 0.8, 0], [1.7, 0.8, 0], [-0.7, -0.7, 1.4], [0.8, -0.7, 1.4]]) { const [x, q] = this.at((i % w) + dx, Math.floor(i / w) + dy, y); l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, q); b = Math.max(b, q); }
    this.back.redo(this.gl, this.cam, [l * dpr + X, t * dpr + Y, r * dpr + X, b * dpr + Y]);
    const [x0, y0] = this.wide; const [vw, vh] = this.area; this.cam.setViewOffset(vw, vh, (X + x0) / dpr, (Y + y0) / dpr, vw, vh); this.cam.updateMatrixWorld();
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
    for (let k = 0; k < 6; k++) { const a = Math.random() * 6.3; const v = 1 + Math.random() * 2.4; this.bits.push({ x, y: 0.5, z, vx: Math.cos(a) * v, vy: 3 + Math.random() * 3, vz: Math.sin(a) * v, r: Math.random() * 6, s: 0.8 + Math.random() * 0.7, other: k % 3 === 0, age: 0 }); }
    if (this.bits.length > 140) this.bits.splice(0, this.bits.length - 140);
  }
  poof(x, z, n = 6, ink = false) { for (let k = 0; k < n; k++) { const a = (k / n) * 6.3; this.puffs.push({ x: this.X(x), z: this.Z(z), dx: Math.cos(a), dz: Math.sin(a), age: 0, ink }); } }
  /** Trùm giáng đòn xuống các ô này. */
  slam(cells, fx) { this.shake = Math.max(this.shake, fx === "rung" ? 0.4 : 0.25); cells.forEach((i) => this.poof(i % this.w, Math.floor(i / this.w), fx === "dam" ? 3 : 4, fx === "muc" || fx === "doc")); }

  /** Một khung hình. f: { ps: [{ x, y, face, alive, walk, blink, me }], bombs: [{ x, y, fuse 1→0 }], items: [[ô, loại]] }. dt tính bằng giây. */
  draw(f, dt) {
    if (!this.scene) return;
    const { pools: P } = this; const T = (this.time += dt); U.uT.value = T; if (this.shake > 0) this.shake = Math.max(0, this.shake - dt); if (this.cold) this.eye = null; // vào hiệp là đứng đúng chỗ ngay
    this.look(f.ps.find((p) => p.me && p.alive) || null, dt);
    const { bricks, items, ...rest } = P; const all = [...Object.values(rest), ...Object.values(items)];
    all.forEach((p) => p.begin());
    if (f.boss && this.foe) this.fight(f.boss, f.beat, T, dt); else this.inferno(f.left ?? Infinity, T);
    if (f.sp) this.show(f.sp, f.beat, T);
    if (f.aim >= 0) P.spot.add(this.X(f.aim % this.w), 0.025, this.Z(Math.floor(f.aim / this.w)), 1 + Math.sin(T * 7) * 0.1);
    f.fly?.forEach((b) => {
      const x = this.X(b.i % this.w); const z = this.Z(Math.floor(b.i / this.w)); const x0 = this.X(b.from.x); const z0 = this.Z(b.from.y);
      P.spot.add(x, 0.024, z, 0.9); (this.skins[b.seat]?.[0] || P.bomb).add(x0 + (x - x0) * b.k, 0.9 * (1 - b.k) + Math.sin(b.k * Math.PI) * 2, z0 + (z - z0) * b.k, 0.95, 0, b.k * 6);
    });
    f.items.forEach(([i, k]) => { const x = this.X(i % this.w); const z = this.Z(Math.floor(i / this.w)); P.items[k]?.add(x, 0.06 + Math.sin(T * 3.4 + i) * 0.05, z, 1); P.shade.add(x + 0.06, 0.012, z, 0.42); });
    f.bombs.forEach((b) => {
      const x = this.X(b.x); const z = this.Z(b.y);
      const rush = b.fuse < 0.3 ? 26 : 9; const k = 1 + Math.sin(T * rush + b.x) * 0.07;
      const red = b.fuse < 0.3 && Math.sin(T * 30) > 0; const mine = this.skins[b.seat];
      (mine ? mine[red ? 1 : 0] : red ? P.hot : P.bomb).add(x, 0, z, [k, 2 - k, k]);
      P.spark.add(x + 0.39 * k, 0.9 * (2 - k), z + 0.05, 0.8 + Math.sin(T * 40 + b.y) * 0.25, 0, -0.9, T * 9); P.shade.add(x + 0.08, 0.012, z, 0.44);
    });
    f.ps.forEach((p, i) => {
      const o = this.heroes[i];
      if (!o) return;
      if (!p.alive) { const was = o.fall; o.fall += dt; if (o.fall > 0.9) { if (p.out) this.outsider(o, p, T, dt, was <= 0.9, i, f.fly?.find((b) => b.seat === i)); else o.root.visible = false; return; } } else o.fall = 0;
      o.root.scale.setScalar(1.14); o.base.visible = p.alive;
      o.root.visible = p.alive ? !p.blink || Math.sin(T * 34) > -0.2 : true;
      o.root.position.set(this.X(p.x), 0, this.Z(p.y));
      const want = [0, Math.PI, Math.PI / 2, 0, -Math.PI / 2][p.face] * 0.82 + (p.face === 1 ? 0.35 : 0); // hơi quay về phía người xem để luôn thấy mặt
      o.turn += Math.atan2(Math.sin(want - o.turn), Math.cos(want - o.turn)) * Math.min(1, dt * 16);
      const mine = f.bombs.filter((b) => b.seat === i).length; if (mine > (o.laid || 0)) o.put = T; o.laid = mine; // vừa đặt bom: cúi xuống đặt
      const put = (T - (o.put ?? -9)) / 0.26; move(o, { walk: p.walk, act: p.trap ? "bong" : "", one: put < 1 && !p.trap ? ["dat", put] : null, calm: !p.alive }, dt, T, i, o.turn);
      if (p.trap) { // lơ lửng trong bóng, sắp hết giờ thì bóng rung mạnh
        const late = p.trap.left < 30; const y = 0.62 + Math.sin(T * 3 + i) * 0.06; const k = 1 + Math.sin(T * (late ? 24 : 5) + i) * (late ? 0.07 : 0.03);
        o.spin.position.y = y - 0.42;
        P.bubble.add(o.root.position.x, y + 0.24, o.root.position.z, [k, 2 - k, k]);
      }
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
    this.bits.forEach((q) => { q.vy -= 14 * dt; q.x += q.vx * dt; q.z += q.vz * dt; q.y = Math.max(0.08, q.y + q.vy * dt); (q.other ? P.bit2 : P.bit).add(q.x, q.y, q.z, q.s * Math.min(1, (0.8 - q.age) * 5), q.r + q.age * 6, q.r + q.age * 8); });
    this.puffs = this.puffs.filter((q) => (q.age += dt) < 0.45);
    this.puffs.forEach((q) => { const k = q.age / 0.45; (q.ink ? P.ink : P.smoke).add(q.x + q.dx * k * 0.7, 0.3 + k * 0.4, q.z + q.dz * k * 0.7, 0.2 * Math.sin(Math.PI * Math.min(1, k + 0.25))); });
    all.forEach((p) => p.end());
    if (this.cold) { this.look(f.ps.find((p) => p.me && p.alive) || null, 0); this.warm(); this.back.wait = 1; return; } // nạp ở khung này, chụp phông ở khung sau: chữ trên màn hình kịp hiện ở giữa
    this.mend(); this.back.ready(this.gl, this.cam); this.look(f.ps.find((p) => p.me && p.alive) || null, 0); this.gl.render(this.scene, this.cam);
    // Máy không theo kịp thì giảm độ nét từng nấc. Bỏ qua vài khung đầu vì lúc đó máy còn đang nạp hình.
    if (++this.seen > 40) this.slow += dt > 0.03 ? 1 : -0.6;
    this.slow = Math.max(0, this.slow);
    if (this.slow > 40 && this.dpr > SHARP && this.area) { this.dpr = Math.max(SHARP, this.dpr * 0.8); this.slow = 0; this.seen = 0; this.resize(...this.area); }
  }
  /** Khung đầu của hiệp: vẽ thử mọi thứ có thể xuất hiện (thu nhỏ bằng 0 nên không thấy), để giữa trận không món nào phải nạp rồi làm khựng hình. */
  warm() {
    this.cold = false; const shown = []; const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.scene.traverse((o) => { if (o.isInstancedMesh && !o.visible) { o.setMatrixAt(0, zero); o.count = 1; o.visible = true; o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.needsUpdate = true; shown.push(o); } });
    const { gl } = this; gl.setScissor(0, 0, 1, 1); gl.setScissorTest(true); gl.render(this.scene, this.cam); gl.setScissorTest(false); // chỉ tô một điểm: cần nạp đủ chứ không cần nhìn
    shown.forEach((o) => { o.visible = false; o.count = 0; });
  }
  /** Tường lửa: vòng đã cháy thì lửa ngập sàn, vòng sắp cháy thì nhấp nháy đỏ. */
  inferno(left, T) {
    const { pools: P, w } = this;
    if (left > BURN[0] + WARN) return;
    const on = ringsAt(left); const next = BURN[on] !== undefined && left <= BURN[on] + WARN ? on : -1;
    P.hot2.meshes[0].material.opacity = 0.65 + Math.sin(T * 16) * 0.25;
    this.rings.forEach((r, i) => {
      if (r >= on && r !== next) return;
      const x = this.X(i % w); const z = this.Z(Math.floor(i / w));
      if (r === next) { P.hot2.add(x, 0.02, z); return; }
      P.ember.add(x, 0.018, z, 1.07);
      const front = r === on - 1; const s = front ? 1 : 0.62; const q = hash(i) * 6;
      for (const k of front ? [0, 1] : [0]) { const a = q + k * 3.1; const h = 1.25 + Math.sin(T * 9 + q + k * 2) * 0.3; const X = x + (front ? Math.cos(a) * 0.22 : 0); const Z = z + (front ? Math.sin(a) * 0.16 : 0); P.red.add(X, 0.2 * s, Z, [0.3 * s, 0.34 * s * h, 0.3 * s]); P.tip.add(X, 0.5 * s * h, Z, [0.2 * s, 0.24 * s * h, 0.2 * s]); P.gold.add(X, 0.26 * s, Z + 0.13 * s, [0.17 * s, 0.24 * s * h, 0.17 * s]); }
    });
  }
  /** Dựng trùm của bản đồ này cùng những thứ đi theo nó. */
  lair(k) {
    const { scene } = this; const add = (o) => { scene.add(o); return o; };
    const o = BOSS[k].make(); add(o.root); o.loose?.forEach(add);
    if (BOSS[k].kid) this.pools.kid = new Pool(scene, this.kits.kid = this.kits.kid || compile(BOSS[k].kid()), 8);
    return { o, k, turn: 0, fall: 0, punch: 0, arms: [], fakes: k === "hoi-an" ? [1, 2, 3].map(() => { const x = BOSS[k].make(); x.fire.visible = false; add(x.root); return x; }) : [] };
  }
  /** Trùm trong một khung hình. b lấy từ foe() ở boom-may.js, beat: nhịp hiện tại của máy chủ. */
  fight(b, beat, T, dt) {
    const { pools: P, w, foe: F } = this; const { o, k } = F; const art = BOSS[k];
    // Ô sắp trúng đòn: nền đỏ nhấp nháy, ô đậm lớn dần, đầy ô là tới lúc giáng.
    P.hot2.meshes[0].material.opacity = 0.5 + Math.sin(T * 14) * 0.15;
    b.marks.forEach((m) => { const wait = m.at - beat; const full = Math.max(0.1, Math.min(1, 1 - wait / sec(1.2))); m.cells.forEach((i) => { const x = this.X(i % w); const z = this.Z(Math.floor(i / w)); P.hot2.add(x, 0.021, z); P.ember.add(x, 0.024, z, 0.9 * full); if (m.fx === "da") P.shade.add(x, 0.03, z, 0.4 * full); }); if (k === "hoi-an" && m.fx === "lua" && wait < 26) for (let i = 0; i < m.cells.length; i++) { const c = m.cells[i]; const near = m.cells.filter((q) => Math.abs((q % w) - (c % w)) + Math.abs(Math.floor(q / w) - Math.floor(c / w)) === 1).length; if (near > 2) P.bomb.add(this.X(c % w), Math.max(0, wait) * 0.2, this.Z(Math.floor(c / w)), 1.1); } });
    const dead = b.hp <= 0; if (dead) F.fall += dt; F.punch = Math.max(0, F.punch - dt * 5);
    const X = this.X(b.x); const Z = this.Z(b.y); const { root } = o;
    const want = b.soft && !o.loose ? 0 : [0, Math.PI, Math.PI / 2, 0, -Math.PI / 2][b.d] * 0.85 + (b.d === 1 ? 0.3 : 0); // lúc mệt thì quay mặt ra cho thấy
    F.turn += Math.atan2(Math.sin(want - F.turn), Math.cos(want - F.turn)) * Math.min(1, dt * 10);
    root.position.set(X, 0, Z); root.rotation.set(0, F.turn, 0);
    art.pose(o, { act: dead ? "nghi" : b.act, k: b.k }, T);
    const low = b.act === "lan" || b.act === "rinh";
    root.visible = !low && F.fall < 1.3;
    if (b.act === "nhay") root.position.y += Math.sin(b.k * Math.PI) * 3.2;
    if (k !== "hoi-an") root.scale.setScalar(1); // Đèn Lồng Ma tự co giãn lúc biến mất và hiện ra
    if (F.punch) root.scale.set(1 + F.punch * 0.16, 1 - F.punch * 0.18, 1 + F.punch * 0.16);
    if (dead) { const q = Math.min(1, F.fall / 1.2); root.rotation.z = Math.sin(F.fall * 22) * 0.12; root.position.y -= q * q * 1.6; root.scale.setScalar(1 - q * 0.45); if (F.fall < 1.2 && Math.random() < dt * 14) this.poof(b.x + (Math.random() - 0.5) * 2.4, b.y + (Math.random() - 0.5) * 2, 5); }
    if (F.fall < 1.2) P.shade.add(X + 0.1, 0.013, Z + 0.05, b.act === "nhay" ? 1.5 - Math.sin(b.k * Math.PI) * 0.5 : 1.45);
    if (low) for (const q of [0, 0.5]) P.wave.add(X, 0.03, Z, 0.6 + (((T * 1.2 + q) % 1) * 1.0));
    if (b.mad && !dead && !b.away) P.rage.add(X, 0.028, Z, 1.6 + Math.sin(T * 9) * 0.08);
    if (b.soft && !dead) for (let i = 0; i < 5; i++) { const a = T * 3 + i * 1.257; P.spark.add(X + Math.cos(a) * 0.95, 2.7, Z + Math.sin(a) * 0.6, 1.7, 0, -0.9, T * 4); }
    // Khúc thân nối đuôi nhau, mỗi khúc quay về khúc trước nó.
    o.loose?.forEach((g, i) => {
      const n = b.segs.length; const p = b.segs[Math.min(i, n - 1)]; g.visible = !!p && root.visible && F.fall < 1.2 - i * 0.12;
      if (!p) return;
      const before = i && i < n ? b.segs[i - 1] : i ? b.segs[n - 2] : b; const dx = before.x - p.x; const dy = before.y - p.y; const far = Math.hypot(dx, dy) || 1; const back = i >= n ? 0.55 : 0;
      g.position.set(this.X(p.x - (dx / far) * back), Math.abs(Math.sin(T * 5 - i * 0.8)) * 0.06, this.Z(p.y - (dy / far) * back)); g.rotation.y = Math.atan2(dx, dy);
      P.shade.add(g.position.x + 0.06, 0.013, g.position.z, 0.6);
    });
    F.fakes.forEach((x, i) => { const p = b.fakes[i]; x.root.visible = !!p; if (p) { x.root.position.set(this.X(p[0]), 0, this.Z(p[1])); art.pose(x, { act: b.act, k: b.k }, T + i); P.shade.add(this.X(p[0]), 0.013, this.Z(p[1]), 1.2); } });
    F.arms.forEach((a) => { a.visible = false; });
    b.arms.forEach((a) => {
      let g = F.arms.find((x) => !x.visible && x.long === a.n);
      if (!g) { g = art.arm(a.n); light(g); g.long = a.n; F.arms.push(g); this.scene.add(g); }
      const [dx, dy] = WAY[a.d]; const age = sec(2.2) - a.left; g.visible = true;
      g.position.set(this.X(a.c) - dx * 0.4, 0, this.Z(a.r) - dy * 0.4); g.rotation.set(0, [0, Math.PI, Math.PI / 2, 0, -Math.PI / 2][a.d], 0, "YXZ");
      g.rotation.x = -Math.max(0, 1 - age / 3, 1 - a.left / 6) * 0.9; g.rotation.y += Math.sin(T * 4 + a.c) * 0.015;
    });
    b.kids.forEach((q) => { const x = this.X(q.x); const z = this.Z(q.y); P.kid.add(x, Math.abs(Math.sin(T * 14 + q.n)) * 0.05, z, 1.5, [0, Math.PI, Math.PI / 2, 0, -Math.PI / 2][q.d]); P.shade.add(x, 0.013, z, 0.36); });
  }
  /** Đặc sản của bản đồ. sp: { at, end, a } như ở boom-dac-san.js, beat: nhịp hiện tại. */
  show({ at, end, a }, beat, T) {
    const { pools: P, w, h, world } = this; const wait = at - beat; const k = Math.min(1, -wait / (end - at)); const blink = 0.7 + Math.sin(T * 14) * 0.25;
    const put = (pool, i) => pool.add(this.X(i % w), 0.021, this.Z(Math.floor(i / w)));
    if (wait > 0 && (world === "cau-rong" || world === "hoi-an")) {
      P.hot2.meshes[0].material.opacity = blink; a.forEach((i) => put(P.hot2, i));
      if (world === "hoi-an" && wait < 26) a.forEach((i) => P.bomb.add(this.X(i % w) + Math.sin(T * 3 + i) * 0.1, wait * 0.2, this.Z(Math.floor(i / w)), 1.1));
    } else if (wait > 0 && world === "tay-bac") { P.sprout.meshes[0].material.opacity = blink; a.forEach((i) => put(P.sprout, i)); }
    else if (world === "cuu-long") { // mũi tên trôi theo dòng nước
      P.arrow.meshes[0].material.opacity = wait > 0 ? blink : 0.75; const [dx, dy] = WAY[a]; const go = wait > 0 ? 0 : T * 2.4;
      for (let r = 1; r < h; r += 2) for (let c = 1 + (r % 4 === 1 ? 0 : 1.5); c < w; c += 3) P.arrow.add(this.X((((c + dx * go) % w) + w) % w - 0.5), 0.03, this.Z((((r + dy * go) % h) + h) % h - 0.5), 1, TURN[a]);
    } else if (world === "ha-long") {
      const side = a === 2 ? 1 : -1; const x = side * (-w / 2 - 1.2 + (wait > 0 ? 0.5 - Math.min(0.5, wait / 40) : k * (w + 2.4)));
      const big = wait > 0 ? 0.5 + 0.3 * (1 - wait / WARN) : Math.min(1, (1 - k) * 8);
      for (let r = 0; r < h; r++) { const z = this.Z(r); const y = Math.sin(T * 7 + r) * 0.08; P.crest.add(x, 0.25 * big, z, [0.62 * big, (0.72 + y) * big, 0.62]); P.smoke.add(x + side * 0.28 * big, (0.72 + y) * big, z, 0.3 * big); P.smoke.add(x - side * 0.5 * big, 0.12, z + 0.4, 0.2 * big); }
    } else if (world === "sai-gon" && wait <= 0) [1, -1].forEach((s, i) => P.show.add(this.X(a[i] % w), Math.abs(Math.sin(T * 20)) * 0.05, s * (k * (h + 3) - h / 2 - 1.5), 1, s > 0 ? 0 : Math.PI));
  }
  /** Người đã bị loại, đứng trên lan can quanh bàn. */
  outsider(o, p, T, dt, fresh, i, shot) {
    const { x, y, d } = p.out;
    if (fresh) this.poof(x, y, 6);
    const moved = Math.abs(o.root.position.x - this.X(x)) + Math.abs(o.root.position.z - this.Z(y)) > 0.004;
    o.root.visible = true; o.root.scale.setScalar(d === 3 ? 0.85 : 0.92); o.root.position.set(this.X(x), d === 1 ? 0.27 : d === 3 ? -0.35 : 0.45, this.Z(y)); // mép trên thì ló nửa người sau lan can, để đầu không bị màn hình cắt mất
    o.turn = [0, 0.35, 0.6, 0, -0.6][d]; move(o, { walk: moved, act: moved || shot ? "" : "votay", one: shot && shot.k < 0.7 ? ["nem", 0.3 + shot.k] : null }, dt, T, i, o.turn);
    if (p.me) this.pools.ring.add(o.root.position.x, o.root.position.y + 0.03, o.root.position.z, 0.42);
  }
  /** Bỏ thứ riêng của bàn cũ; hình khối dùng chung thì giữ lại cho hiệp sau. */
  clear() {
    if (!this.scene) return;
    this.back.dispose(); this.veil.geometry.dispose(); this.veil.material.dispose();
    this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    this.ground.geometry.dispose(); this.ground.material.map.dispose(); this.ground.material.dispose();
    this.sun.shadow.dispose?.();
    [...(this.heroes || []).map((x) => x.root), this.around, this.hard, ...(this.foe ? [this.foe.o.root, ...(this.foe.o.loose || []), ...this.foe.fakes.map((x) => x.root), ...this.foe.arms] : [])].forEach((g) => g.traverse((o) => { o.geometry?.dispose(); o.skeleton?.dispose(); }));
    if (this.sea) { this.sea.geometry.dispose(); this.sea.material.map.dispose(); this.sea.material.dispose(); this.sea = null; }
    this.scene = null;
  }
  dispose() { this.clear(); this.gl.dispose(); this.gl.forceContextLoss(); }
}

/* ── Ảnh chân dung ── */
let studio = null; let rest = 0;
/**
 * Chụp một món hoặc một người, trả về ảnh PNG nền trong. who như ở hero(); bom: chụp quả bom thay vì người, boss: chụp trùm. near: chỉ lấy đầu và vai, body: lấy gần thân cho rõ áo.
 * Dùng chung một khung vẽ nhỏ, nghỉ vài giây thì trả lại bộ nhớ cho máy.
 */
function snap({ boss, act, bom, near, body, turn = 0.35, ...who }, px = 240) {
  if (!studio) { const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); gl.setClearColor(0, 0); studio = { gl, cam: new THREE.PerspectiveCamera(11, 1, 1, 60) }; }
  const { gl, cam } = studio; const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight("#fff8ea", 2.5); sun.position.set(-4, 7, 7); scene.add(sun, new THREE.AmbientLight("#ffffff", 1.25));
  let o;
  if (boss) { const b = BOSS[boss].make(); b.root.rotation.y = turn; b.loose?.forEach((x, i) => { x.position.set(-0.5 - Math.sin(i * 0.8 + 0.4) * 0.9, 0, -0.9 - i * 0.62); x.rotation.y = Math.cos(i * 0.8 + 0.4) * 0.8; }); BOSS[boss].pose(b, { act: act || "", k: 0.4 }, 0.3); o = G(b.root, b.loose || []); } else if (bom) { o = G(solid(compile(BOMBS[bom]())), solid(compile(spark()))); o.children[1].position.set(0.39, 0.9, 0.05); o.children[1].scale.setScalar(0.95); o.children[1].rotation.x = -0.5; } else { const h = hero(who); h.spin.rotation.y = body && SHIRTS[who.ao]?.back ? 0.85 : turn; // đồ sau lưng thì xoay nghiêng cho thấy
    h.al.rotation.x = 0.5; h.ar.rotation.x = -0.5; h.l.rotation.x = -0.35; h.r.rotation.x = 0.35; o = h.root; }
  scene.add(o); o.updateMatrixWorld(true);
  const tall = boss || bom || near || body ? 0 : new THREE.Box3().setFromObject(o).max.y; // tai dài, mũ cao thì lùi ra cho đủ
  const [y, size] = boss ? (BOSS[boss].frame || [1.25, 4.2]) : bom ? [0.5, 1.3] : near ? [1.18, 1.5] : body ? (SHIRTS[who.ao]?.back ? [0.82, 1.95] : [0.72, 1.6]) : [Math.max(0.92, tall * 0.51), Math.max(2.15, tall * 1.2)];
  const far = size / 2 / Math.tan((5.5 * Math.PI) / 180); const up = 0.5;
  cam.position.set(0, y + Math.sin(up) * far, Math.cos(up) * far); cam.lookAt(0, y, 0); cam.updateMatrixWorld();
  gl.setPixelRatio(1); gl.setSize(px, px, false); gl.render(scene, cam);
  const url = gl.domElement.toDataURL("image/png");
  scene.traverse((m) => { m.geometry?.dispose(); m.skeleton?.dispose(); });
  clearTimeout(rest); rest = setTimeout(() => { studio?.gl.dispose(); studio?.gl.forceContextLoss(); studio = null; }, 5000);
  return url;
}

window.KGL_BOOM = { BoomScene, snap };
export { Pool, base, bubble, decal, heat, puff, snap, spark };
