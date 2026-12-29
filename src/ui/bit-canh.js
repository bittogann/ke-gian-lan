/*
 * Khung cảnh 2.5D của BitParty. Người chơi, áo, bom lấy nguyên từ Đặt Boom nên món đã mua mang sang dùng được ngay; sân chơi ở bit-san.js.
 * Nằm chung tệp đóng gói với khung cảnh Đặt Boom, chỉ tải khi vào trận.
 */
import * as THREE from "three";
import { MATS, G, compile, crew, cyl, ext, part, solid, sph, star, tex, toon } from "./boom-hinh.js";
import { Pool, base, decal, heat, puff, spark } from "./boom-canh.js";
import { MAPS } from "./boom-map.js";
import { hero } from "./boom-nguoi.js";
import { move } from "./boom-dong.js";
import { BOMBS } from "./boom-bom.js";
import { DISGUISE, GAMES, HEX } from "../game/bit-config.js";
import { HUE, STAGES } from "./bit-san.js";
import { obstacles } from "./bit-vat.js";
import { D, T, land, seeded, setFinish, tint } from "./bit-ve.js";
import { LAMPS, U, earth, grain, light, tufts, veil } from "./bit-sang.js";
import { Backdrop } from "./bit-nen.js";

setFinish(grain);

const TILT = Math.sin(54 * (Math.PI / 180));
const SIZE = 1.14; // người to như trong Đặt Boom
const hash = (i) => { let x = (i + 11) * 2654435761; x = (x ^ (x >>> 15)) * 2246822519; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; };
const SHARP = 1.5; // máy yếu mấy cũng không vẽ thưa hơn chừng này điểm ảnh, để hình không bao giờ bị mờ
const flat = { bare: true };

/** Da zombie: phủ xanh lên đúng nhân vật người đó đang dùng, giữ nguyên quần áo và hình dáng. */
const SICK = new THREE.Color("#b4ff62"); const sickMats = new Map();
function infect(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.material instanceof THREE.ShaderMaterial) return;
    const c = o.geometry.attributes.color;
    if (c) { o.geometry = o.geometry.clone(); const a = o.geometry.attributes.color; const q = new THREE.Color(); for (let i = 0; i < a.count; i++) { q.fromBufferAttribute(a, i); const l = 0.75 + 0.55 * (q.r * 0.3 + q.g * 0.59 + q.b * 0.11); q.lerp(new THREE.Color(SICK.r * l, SICK.g * l, SICK.b * l), 0.7); a.setXYZ(i, q.r, q.g, q.b); } a.needsUpdate = true; } else {
      if (!sickMats.has(o.material)) { const m = o.material.clone(); m.userData = {}; m.color.set("#c6ff86"); sickMats.set(o.material, m); }
      o.material = sickMats.get(o.material);
    }
  });
}

/* Thứ bay lơ lửng trong không khí: cánh hoa, lá, đom đóm, bụi nắng, bong bóng. Mỗi loại: hình, và chỗ đứng theo thời gian. */
const petal = (c) => () => compile(G(part(sph(1, 8), c, [0, 0, 0, 0, 0, 0, [0.13, 0.02, 0.08]], { bare: true })));
const spot = (c, r) => () => [{ geo: new THREE.SphereGeometry(r, 8, 6), mat: new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), order: 5 }];
const drift = (i, T) => { const v = 0.35 + hash(i) * 0.4; const y = 5 - ((T * v + hash(i + 50) * 5) % 5); return [-13 + ((hash(i + 9) * 26 + T * 0.5 + Math.sin(T + i) * 0.5) % 26), y, -7 + hash(i + 77) * 13, 1, T * 1.3 + i, Math.sin(T * 2 + i) * 0.9, i]; };
const float = (i, T) => [-12 + hash(i) * 24 + Math.sin(T * 0.5 + i * 2) * 0.8, 0.5 + hash(i + 5) * 2 + Math.sin(T * 0.8 + i) * 0.4, -6.5 + hash(i + 31) * 12.5 + Math.cos(T * 0.4 + i) * 0.6, 0.5 + 0.5 * Math.sin(T * 2.2 + i * 3)];
const FLY = { dao: [petal("#ff9fbe"), drift], la: [petal("#c9b23f"), drift], sen: [petal("#ffd3e2"), drift], giay: [petal("#ffd23f"), drift], dom: [spot("#d8ff7a", 0.06), float], bui: [spot("#ffe9b0", 0.035), float] };

/** Bong bóng sơn dưới chân và vệt nước bắn. */
const splat = (c) => decal(new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), c, 1);

/** Đồ vật di chuyển được mà phần lớn thời gian đứng yên. */
const STILL = { tron: DISGUISE, ghe: ["ghe", "ghe2"], dua: ["rom"] };

class BitScene {
  constructor(canvas) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.shadowMap.autoUpdate = false;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cam = new THREE.PerspectiveCamera(11, 1, 1, 220); this.time = 0; this.slow = 0; this.seen = 0;
  }
  /** key: tên trò, who: mỗi người { look, hat, nv, ao, bom }, màu lấy theo ghế. */
  load(key, who) {
    this.clear(); this.mark = "";
    const S = this.stage = STAGES[key]; const scene = this.scene = new THREE.Scene(); this.key = key; this.who = who;
    this.gl.setClearColor(S.sky, 1);
    const pool = (parts, n, o) => new Pool(scene, parts, n, o);
    this.pools = {
      shade: pool(decal(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), S.shade, 0.42), 120),
      ring: pool(decal(new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2), "#ffffff", 0.95), 2),
      dust: pool(puff(sph(1, 12), "#ffffff", 2, true), 80), star: pool(compile(G(part(ext("tia", star, 0.03, 0.012), "#ffe14d", [0, 0, 0], { basic: true }))), 40), spark: pool(compile(spark()), 4),
    };
    const add = (o) => { scene.add(o); return o; };
    this.fixed = add(solid(compile(G(S.still(), GAMES[key] && obstacles(GAMES[key])))));
    this.fixed.traverse((o) => { if (o.isMesh && o.material !== MATS.ink) o.castShadow = o.receiveShadow = true; });
    const [aw, ah] = S.area || [30, 21]; const soil = land(aw, ah, S.px || 56, (x, r, w, h) => { S.ground(x, r, w, h); this.contact(x, GAMES[key], S); });
    this.sea = add(new THREE.Mesh(new THREE.PlaneGeometry(aw, ah, aw * 2, ah * 2).rotateX(-Math.PI / 2), earth(soil, S.floor))); this.sea.position.y = S.gy || 0; this.sea.receiveShadow = true;
    this.back = new Backdrop(scene, this.sea, S); this.bank = {}; // vật di chuyển: mỗi loại dựng một lần, lúc cần mới dựng
    this[key]?.(S, add, pool);
    const sun = this.sun = new THREE.DirectionalLight(...S.sun); sun.position.set(-6, 13, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 10, bottom: -10, far: 50 }); sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0006;
    sun.shadow.radius = 5; add(sun); add(new THREE.HemisphereLight(S.air[0], S.shade, S.air[1] * 1.12)); this.gl.shadowMap.needsUpdate = true;
    const lamps = S.lamps || []; U.uN.value = lamps.length; for (let i = 0; i < LAMPS; i++) { const [x, y, z, reach, c, k] = lamps[i] || [0, -99, 0, 1, "#000000", 0]; U.uLamp.value[i].set(x, y, z, reach); U.uGlow.value[i].set(c).multiplyScalar(k); }
    U.uRim.value.set(S.sun[0]); U.uFoot.value.set(S.shade).lerp(new THREE.Color("#ffffff"), 0.42); U.uCloud.value = S.cloud ?? 0; U.uYard.value.set(1e3, 1e3, 0); this.veil = add(veil(S.sun[0], S.shade, S.ray ?? 0.2));
    if (S.fly) { const [k, n] = S.fly; this.flyers = pool(FLY[k][0](), n, {}); this.fly = [FLY[k][1], n]; } else this.fly = null;
    if (S.grass) { const [n, cols] = S.grass; add(tufts(Array.from({ length: n }, (_, i) => { const e = i % 5; const u = hash(i) * 2 - 1; const v = hash(i + 200); return [...(e < 2 ? [u * 12, -6.05 - v * 1.6] : e === 2 ? [u * 11, 5.7 + v * 0.6] : [(e === 3 ? 1 : -1) * (9.9 + v * 2.2), u * 6]), 0.9 + hash(i + 90) * 0.6]; }), cols)); }
    light(scene); this.back.add(this.fixed); if (this.top) this.back.add(this.top); this.wedges?.forEach((w) => w.a.meshes.forEach((m) => this.back.join(m)));
    // Sàn gạch: chỉ mặt trên của viên còn lành, vì viên bên cạnh rơi thì lộ ra cạnh bên.
    this.tilePools?.forEach((p) => p.meshes.forEach((m) => m.material.map && !m.material.bumpMap && this.back.join(m)));
    this.heroes = who.map((x, i) => this.person(x, i)); crew(this.heroes.map((o) => o.root)); Object.keys(S.things || {}).forEach((k) => this.thing(k)); this.cold = true;
    if (this.area) this.resize(...this.area);
  }
  person(x, i) { const o = hero({ ...x, color: x.color || HUE[i] }); this.scene.add(o.root); o.base = base(x.color || HUE[i]); o.base.scale.setScalar(1.08); o.root.add(o.base); light(o.root); o.walk = i * 1.7; return o; }
  /** Nhóm vẽ cho một loại vật di chuyển. */
  thing(k) { return (this.bank[k] = this.bank[k] || new Pool(this.scene, compile(G(this.stage.things[k]())), 60, { cast: STILL[this.key]?.includes(k) }), this.bank[k].meshes.forEach(light), this.bank[k]); }

  /** Bóng tiếp đất: chân vật cản và chân tường tối mềm dần ra ngoài, vẽ sẵn vào mặt đất. */
  contact(x, g, S) {
    if (!g) return; const c = S.shade; const soft = (X, Z, a, b) => { x.save(); x.translate(X + 0.16, Z + 0.1); x.scale(a, b); D.glow(x, 0, 0, 1, c, 0.85); x.restore(); };
    g.round?.forEach(([X, Z, q]) => soft(X, Z, q * 1.9, q * 1.6)); g.boxes?.forEach(([X, Z, a, b]) => soft(X, Z, a * 1.35 + 0.55, b * 1.35 + 0.55));
    if (S.wall) { const n = S.wall; const lay = (x0, y0, x1, y1, rx, ry, rw, rh) => { const q = x.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, `${c}b0`); q.addColorStop(1, `${c}00`); x.fillStyle = q; x.fillRect(rx, ry, rw, rh); }; const [a, b] = n; lay(0, -b, 0, -b + 1.5, -a, -b, a * 2, 1.5); lay(-a, 0, -a + 1.7, 0, -a, -b, 1.7, b * 3); lay(a, 0, a - 0.8, 0, a - 0.8, -b, 0.8, b * 3); }
  }

  /* Chuẩn bị riêng cho từng trò */
  huc(S, add, pool) {
    const { r, rings, n } = S.drum; const core = r - rings[0] - rings[1];
    const top = add(new THREE.Mesh(new THREE.CircleGeometry(core, 72).rotateX(-Math.PI / 2), toon({ map: land(core * 2, core * 2, 150, (x) => S.face(x, core)) }))); top.position.y = 0.002; top.receiveShadow = true; this.top = top;
    let out = r;
    this.wedges = rings.map((w, k) => { const r0 = out - w; const mid = out - w / 2; const r1 = out; out = r0;
      return { mid, a: pool(compile(S.drumPiece(w, r0, r1, k)), n, { cast: true, receive: true }), hot: pool(compile(S.drumPiece(w, r0, r1, k, true)), n) }; });
  }
  sap(S, add, pool) {
    this.tiles = S.hexes(); const g = new THREE.CylinderGeometry(HEX.r * 0.965, HEX.r * 0.965, 0.03, 6); g.clearGroups();
    // Mặt trên có hoa văn gạch bông, thân gạch là đất nung.
    const skin = (k, mood, side) => compile(G(T(cyl(HEX.r * 0.96, HEX.r * 0.88, 0.46, 6), "tang", side, [0, -0.24, 0], 2, 0.5), part(g, "#fff", [0, 0, 0], { bare: true, map: toon({ map: tex(256, 256, (x) => S.hexSkin(k, mood)(x, seeded(k * 9 + mood + 3))) }) })));
    this.tilePools = [0, 1, 2, 3].map((k) => pool(skin(k, 0, "#b5704a"), 160, { receive: true })); this.crackPools = [1, 2].map((m) => pool(skin(0, m, "#c9502c"), 160, { receive: true }));
  }
  bom(S, add, pool) {
    const kit = {};
    this.bombs = this.who.map(({ bom }) => { const k = BOMBS[bom] ? bom : ""; if (!kit[k]) { const f = compile(k ? BOMBS[k]() : MAPS["hoi-an"].bomb()); kit[k] = [pool(f, 2), pool(heat(f), 2)]; } return kit[k]; });
    this.pools.alarm = pool(decal(new THREE.RingGeometry(0.86, 1, 36).rotateX(-Math.PI / 2), "#ffe14d", 0.95), 3);
  }
  mua(S, add, pool) { this.pools.mark = pool(decal(new THREE.RingGeometry(0.82, 1, 32).rotateX(-Math.PI / 2), "#e02222", 0.9), 40); this.pools.dark = pool(decal(new THREE.CircleGeometry(0.82, 28).rotateX(-Math.PI / 2), "#2a1206", 0.42), 40); }
  tron(S, add, pool) { // tia đèn pin: ba lớp quạt chồng nhau, càng gần càng sáng
    this.pools.beam = pool([5.2, 4, 2.6].flatMap((q) => decal(new THREE.CircleGeometry(q, 24, -0.42, 0.84).rotateX(-Math.PI / 2), "#fff2a0", 0.26)), 2);
  }
  zombie(S, add, pool) { this.pools.slime = pool(splat("#9ff05a"), 60); this.pools.goo = pool(puff(sph(1, 10), "#a6f25e", 2, true), 40); }
  xu(S, add, pool) {
    this.pools.coin = pool(compile(S.coin()), 160);
    this.pools.disc = pool(compile(G(part(cyl(0.2, 0.2, 0.085, 14), "#ffc21a", [0, 0, 0]), part(cyl(0.13, 0.13, 0.015, 12), "#ffe58a", [0, 0.046, 0], flat))), 260);
  }
  to(S, add, pool) {
    const { cell, w, h } = S.PAINT; const px = this.px = 48; const c = document.createElement("canvas"); c.width = w * px; c.height = h * px; this.ink = c.getContext("2d", { willReadFrequently: true }); this.wall = new Int8Array(w * h).fill(-1);
    const t = this.sheet = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w * cell, h * cell).rotateX(-Math.PI / 2), toon({ map: t }))); m.position.y = 0.012; m.receiveShadow = true;
    this.pools.drops = HUE.map((q) => pool(puff(sph(1, 9), q, 2, true), 24));
    this.repaint(new Int8Array(w * h).fill(-1), true);
  }
  /** Vẽ lại mặt sàn: ô cùng màu dính liền nhau, mép tròn như vũng sơn. */
  repaint(own, force) {
    const { PAINT: { w, h } } = this.stage; const { ink: x, px, wall } = this;
    const spots = []; own.forEach((v, i) => { if (v !== wall[i]) spots.push([i % w, Math.floor(i / w)]); }); if (!force && !spots.length) return;
    wall.set(own); this.paper = this.paper || this.sheetOf(w, h, px);
    // Chỉ vẽ lại quanh những ô vừa đổi màu, và chỉ gửi mấy mảnh đó sang bộ vẽ; nhiều quá thì làm lại cả tấm.
    const held = this.gl.properties.get(this.sheet).__webglTexture;
    if (force || !held || spots.length > 14) { this.brush(own, 0, 0, w, h); this.sheet.needsUpdate = true; return; }
    const { state } = this.gl; const A = this.gl.getContext(); state.bindTexture(A.TEXTURE_2D, held); state.pixelStorei(A.UNPACK_FLIP_Y_WEBGL, false); state.pixelStorei(A.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); state.pixelStorei(A.UNPACK_ALIGNMENT, 4);
    for (const [c, r] of spots) {
      const a = Math.max(0, c - 1.25) * px; const b = Math.max(0, r - 1.25) * px; const W = Math.min(w, c + 2.25) * px - a; const H = Math.min(h, r + 2.25) * px - b;
      x.save(); x.beginPath(); x.rect(a, b, W, H); x.clip(); this.brush(own, Math.max(0, c - 3), Math.max(0, r - 3), Math.min(w, c + 4), Math.min(h, r + 4)); x.restore();
      const { data } = x.getImageData(a, b, W, H); const up = new Uint8Array(data.length); const row = W * 4; for (let y = 0; y < H; y++) up.set(data.subarray(y * row, (y + 1) * row), (H - 1 - y) * row); // ảnh trong bộ vẽ nằm ngược từ dưới lên
      A.texSubImage2D(A.TEXTURE_2D, 0, a, h * px - b - H, W, H, A.RGBA, A.UNSIGNED_BYTE, up);
    }
    A.generateMipmap(A.TEXTURE_2D); state.unbindTexture();
  }
  /** Vẽ các ô từ cột c0, hàng r0 tới trước cột c1, hàng r1. */
  brush(own, c0, r0, c1, r1) {
    const { PAINT: { w, h } } = this.stage; const { ink: x, px } = this; const get = (c, r) => (c < 0 || r < 0 || c >= w || r >= h ? -1 : own[r * w + c]);
    x.drawImage(this.paper, c0 * px, r0 * px, (c1 - c0) * px, (r1 - r0) * px, c0 * px, r0 * px, (c1 - c0) * px, (r1 - r0) * px);
    // Mép ngoài đậm hơn một chút, rồi lớp sơn chính, rồi vệt bóng.
    HUE.forEach((hue, k) => { const cells = []; for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) if (get(c, r) === k) cells.push([c, r]); if (!cells.length) return; const dark = `#${new THREE.Color(hue).lerp(new THREE.Color("#0a0d18"), 0.35).getHexString()}`;
      for (const [col, g] of [[dark, 9], [hue, 2]]) { x.fillStyle = col;
        for (const [c, r] of cells) { const R = px * 0.46; const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => (get(c + a, r) === k || get(c, r + b) === k ? 0 : R));
          x.beginPath(); x.roundRect(c * px - g, r * px - g, px + g * 2, px + g * 2, q); x.fill(); } }
      // Vệt cọ và bong bóng sơn.
      const pale = [tint(hue, 0.16), tint(hue, -0.13)];
      for (const [c, r] of cells) { for (let q = 0; q < 4; q++) { const a = hash(r * 97 + c * 13 + q * 5); const b = hash(r * 31 + c * 71 + q * 11); x.strokeStyle = pale[q % 2 ? 0 : 1]; x.lineWidth = 2 + a * 3; x.beginPath(); x.moveTo((c + a * 0.6) * px, (r + b) * px); x.lineTo((c + a * 0.6 + 0.5) * px, (r + b) * px - 4); x.stroke(); } if (hash(r * 41 + c) > 0.86) { x.fillStyle = "rgba(255,255,255,.4)"; x.beginPath(); x.ellipse((c + 0.4) * px, (r + 0.4) * px, px * 0.2, px * 0.09, -0.5, 0, 7); x.fill(); } } });
  }

  /** Tấm vải vẽ còn trắng: sợi dệt ngang dọc, vài vết bút chì. */
  sheetOf(w, h, px) { return tex(w * px, h * px, (x) => { x.fillStyle = "#f6efdf"; x.fillRect(0, 0, w * px, h * px); for (let i = 0; i < w * px; i += 6) { x.fillStyle = i % 12 ? "rgba(150,125,85,.14)" : "rgba(255,255,255,.6)"; x.fillRect(i, 0, 2, h * px); } for (let i = 0; i < h * px; i += 6) { x.fillStyle = i % 12 ? "rgba(150,125,85,.14)" : "rgba(255,255,255,.6)"; x.fillRect(0, i, w * px, 2); } for (let i = 0; i < 40; i++) { const X = hash(i) * w * px; const Y = hash(i + 90) * h * px; x.strokeStyle = "rgba(110,110,130,.35)"; x.lineWidth = 2; x.beginPath(); if (i % 3) { x.moveTo(X, Y); x.quadraticCurveTo(X + 30, Y - 30, X + 70, Y + 8); } else x.arc(X, Y, 18, 0, 5); x.stroke(); } }).image; }

  resize(vw, vh, [l, t, r, b]) { this.area = [vw, vh, [l, t, r, b]]; this.gl.setPixelRatio(this.dpr); this.gl.setSize(vw, vh, false); this.back?.drop(); if (this.scene) this.look(); }
  look() {
    const [vw, vh, [l, t, r, b]] = this.area; const { cam } = this; const [w, h] = this.stage.size || [22.6, 13.2]; const mid = this.stage.mid ?? 0.55;
    const ppu = Math.min((r - l) / w, (b - t) / (h * TILT + 0.55)); const dist = vh / 2 / (Math.tan((cam.fov * Math.PI) / 360) * ppu);
    cam.aspect = vw / vh; cam.far = dist + 70; cam.near = Math.max(1, dist - 40);
    cam.position.set(0, 0.15 + TILT * dist, -mid + Math.sqrt(1 - TILT * TILT) * dist); cam.lookAt(0, 0.15, -mid);
    cam.setViewOffset(vw, vh, vw / 2 - (l + r) / 2, vh / 2 - (t + b) / 2, vw, vh); cam.updateMatrixWorld();
  }
  /** Điểm trên màn hình của một chỗ trên sân. */
  at(x, z, y = 0) { const [vw, vh] = this.area; const p = new THREE.Vector3(x, y, z).project(this.cam); return [((p.x + 1) / 2) * vw, ((1 - p.y) / 2) * vh]; }

  /**
   * Một khung hình. f.ps: [{ x, z, y, a: hướng nhìn (0 là về phía người xem), act: tư thế (ACT của boom-dong.js), one: [động tác một lần, 0..1], walk, sick, load: số xu đang vác, me, hide }].
   * Từng trò: f.wedges (huc) và f.tiles (sap): mức hỏng từng mảnh; f.hold, f.fuse (bom); f.coins, f.homes (xu); f.own (to). f.dust, f.stars, f.drops: hiệu ứng.
   */
  draw(f, dt) {
    if (!this.scene) return;
    const T = (this.time += dt); U.uT.value = T; const { pools: P } = this;
    const all = [...Object.values(P).flat(), ...(this.wedges || []).flatMap((w) => [w.a, w.hot]), ...(this.tilePools || []), ...(this.crackPools || []), ...new Set((this.bombs || []).flat())];
    all.forEach((p) => p.begin());
    if (f.wedges) { const whole = f.wedges.map((w) => w.map((v) => (v > 0 ? 1 : 0)).join("")).join(); if (whole !== this.whole) { this.whole = whole; this.back.drop(); } }
    if (f.wedges) this.wedges.forEach((w, k) => f.wedges[k].forEach((v, i) => { // v: 0 lành, tới 1 là đang rung, quá 1 là đang rơi, 9 là mất hẳn
      if (v >= 9) return; const a = (i / this.stage.drum.n) * Math.PI * 2; const fall = Math.max(0, v - 1); const j = v > 0 && v <= 1 ? Math.sin(T * 40 + i) * 0.03 : 0;
      (v > 0 ? w.hot : w.a).add(Math.cos(a) * (w.mid + fall * 0.5), j - fall * fall * 1.7, -Math.sin(a) * (w.mid + fall * 0.5), 1, a, 0, 0 - fall * 0.7); }));
    if (f.tiles) f.tiles.forEach((v, i) => { if (v >= 9) return; const [x, z] = this.tiles[i]; const fall = Math.max(0, v - 2); const j = v > 0 && v <= 2 ? Math.sin(T * 44 + i * 2) * 0.035 : 0;
      (v > 0 ? this.crackPools[v > 1 ? 1 : 0] : this.tilePools[(Math.round(x / 0.6235) + Math.round(z / 0.54) + 80) % 4]).add(x + j, v > 0 ? -0.05 - fall * fall * 2.2 : 0, z, 1 - fall * 0.12, 0, fall * 0.5, fall * 0.35); });
    if (f.own) this.repaint(f.own);
    if (this.fly) { this.flyers.begin(); for (let i = 0; i < this.fly[1]; i++) this.flyers.add(...this.fly[0](i, T)); this.flyers.end(); }
    Object.values(this.bank).forEach((p) => p.begin());
    // Đồ đứng yên thì đổ bóng thật như cảnh nền; bóng chỉ vẽ lại khi có món vừa đổi chỗ, để máy yếu vẫn mượt.
    const cast = STILL[this.key]; if (cast && f.things) { const mark = f.things.filter((q) => cast.includes(q[0])).map((q) => `${q[0]}${q[1].toFixed(1)}${q[3].toFixed(1)}`).join(); if (mark !== this.mark) { this.mark = mark; this.gl.shadowMap.needsUpdate = true; this.back.drop(); } }
    f.things?.forEach(([k, x, y, z, s = 1, ry = 0, rx = 0, rz = 0, sh = 0.42]) => { this.thing(k).add(x, y, z, s, ry, rx, rz); if (sh && y > -0.3) P.shade.add(x + 0.05, 0.014, z, sh * (Array.isArray(s) ? 1 : s) * (1 + y * 0.12)); });
    f.marks?.forEach(([x, z, q]) => { P.dark.add(x, 0.016, z, q); P.mark.add(x, 0.02, z, q + 0.12 + Math.sin(T * 12) * 0.03); }); f.beam?.forEach(([x, z, a]) => P.beam.add(x, 0.03, z, 1, a));
    f.coins?.forEach(([x, z, y = 0], i) => { P.coin.add(x, 0.3 + y + Math.sin(T * 4 + i) * 0.04, z, 1, Math.sin(T * 2 + i * 1.3) * 0.7); P.shade.add(x + 0.04, 0.012, z, 0.18); });
    f.homes?.forEach((n, i) => { const [x, z] = this.stage.homes[i]; for (let k = 0; k < Math.min(n, 30); k++) { const s = k % 5; const lay = Math.floor(k / 5); P.disc.add(x + [-0.42, 0, 0.42, -0.21, 0.21][s] , 0.1 + lay * 0.085, z + [-0.12, -0.2, -0.12, 0.22, 0.22][s], 1); } });
    f.dust?.forEach(([x, y, z, s]) => P.dust.add(x, y, z, s));
    f.goo?.forEach(([x, y, z, s]) => P.goo.add(x, y, z, s)); f.slime?.forEach(([x, z, s]) => P.slime.add(x, 0.013, z, s));
    f.stars?.forEach(([x, y, z, s]) => P.star.add(x, y, z, s, 0, -0.9, T * 5 + x));
    f.drops?.forEach(([k, x, y, z, s]) => P.drops[k].add(x, y, z, s));
    f.ps.forEach((p, i) => {
      const o = this.heroes[i]; if (!o) return;
      o.root.visible = !p.hide; if (p.hide) return;
      if (p.sick && !o.sick) { infect(o.root); light(o.root); o.sick = true; }
      const y = p.y || 0; o.root.position.set(p.x, y, p.z); o.root.scale.setScalar((p.s || 1) * SIZE);
      const v = dt > 0 && o.at ? Math.min(9, Math.hypot(p.x - o.at[0], p.z - o.at[1]) / dt) : 0; o.at = [p.x, p.z]; o.v = (o.v || 0) + (v - (o.v || 0)) * Math.min(1, dt * 8);
      const a = Math.atan2(Math.sin(p.a || 0), Math.cos(p.a || 0)); move(o, p, dt, T, i, Math.sign(a) * Math.min(Math.abs(a) * 0.85, 2.3), o.v);
      const up = o.spin.position.y + y;
      o.base.visible = y === 0; if (y > -0.2) { const q = 0.42 / (1 + Math.max(0, y) * 0.4); P.shade.add(p.x + 0.26 + y * 0.35, 0.014, p.z - 0.16 - y * 0.3, [q * 1.65, 1, q], 0.5); }
      if (p.me && y === 0) P.ring.add(p.x, 0.02, p.z, 0.56 + Math.sin(T * 5) * 0.02);
      for (let k = 0; k < Math.min(p.load || 0, 12); k++) P.disc.add(p.x + Math.sin(k * 0.9 + T * 3) * 0.018 * k, up + 1.72 + k * 0.1, p.z - 0.12 + 0.02 * k * 0, 1.25);
      if (f.hold === i) {
        const red = f.fuse < 0.45 && Math.sin(T * 30) > 0; const k = 1.2 + Math.sin(T * 14) * 0.06; const Y = up + 1.86; const [mine, hot] = this.bombs[i];
        (red || f.red ? hot : mine).add(p.x, Y, p.z - 0.06, k, 0, 0.2); P.spark.add(p.x + 0.39 * k, Y + 0.95 * k, p.z, 1.5 + Math.sin(T * 40) * 0.25, 0, -0.9, T * 9);
        for (const q of [0, 0.5]) P.alarm.add(p.x, 0.02, p.z, 0.7 + ((T * 1.4 + q) % 1) * 0.7);
      }
    });
    all.forEach((p) => p.end()); Object.values(this.bank).forEach((p) => p.end());
    if (this.cold) this.warm(); this.back.ready(this.gl, this.cam); this.gl.render(this.scene, this.cam);
    if (++this.seen > 40) this.slow += dt > 0.03 ? 1 : -0.6; // máy chậm thì giảm độ nét từng nấc
    this.slow = Math.max(0, this.slow);
    if (this.slow > 40 && this.dpr > SHARP && this.area) { this.dpr = Math.max(SHARP, this.dpr * 0.8); this.slow = 0; this.seen = 0; this.resize(...this.area); }
  }
  /** Khung đầu của sân: vẽ thử mọi thứ có thể xuất hiện (thu nhỏ bằng 0 nên không thấy), để giữa trận không món nào phải nạp vào máy rồi làm khựng hình. */
  warm() {
    this.cold = false; const shown = []; const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.scene.traverse((o) => { if (o.isInstancedMesh && !o.visible) { o.setMatrixAt(0, zero); o.count = 1; o.visible = true; o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.needsUpdate = true; shown.push(o); } });
    this.gl.render(this.scene, this.cam);
    if (STILL[this.key]) { this.gl.shadowMap.needsUpdate = true; this.gl.render(this.scene, this.cam); } // bóng đổ vẽ lại giữa trận dùng chương trình khác lần đầu, nạp luôn
    shown.forEach((o) => { o.visible = false; o.count = 0; });
  }
  clear() {
    if (!this.scene) return;
    this.back.dispose(); this.back = this.top = null;
    this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.isMesh) o.geometry.dispose(); if (o.isSkinnedMesh) o.skeleton.dispose(); });
    if (this.sea) { this.sea.material.map.dispose(); this.sea.material.dispose(); this.sea = null; } this.paper = null; this.bank = {};
    this.sheet?.dispose(); this.sheet = null; this.wedges = this.tilePools = this.crackPools = this.bombs = null; this.veil.geometry.dispose(); this.veil.material.dispose(); this.sun.shadow.dispose?.(); this.scene = null;
  }
  dispose() { this.clear(); this.gl.dispose(); this.gl.forceContextLoss(); }
}

window.KGL_BOOM.BitScene = BitScene;
export { BitScene };
