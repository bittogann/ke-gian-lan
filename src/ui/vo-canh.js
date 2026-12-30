/*
 * Khung cảnh 2.5D của Võ Đài Loạn Đả, nhìn ngang. Võ đài ở vo-san.js, đấu sĩ ở vo-si.js, thế đánh ở vo-the.js, hiệu ứng vẽ tay ở vo-hieu.js.
 * Nằm chung tệp đóng gói với khung cảnh của Đặt Boom và BitParty, chỉ tải khi vào trận.
 *
 * Để điện thoại chạy mượt mà hình không kém đi: máy quay đứng yên, nên cả võ đài chỉ vẽ thật một lần rồi chụp lại cả màu lẫn độ sâu (bake).
 * Mỗi khung chỉ trải tấm hình đó ra rồi vẽ thêm người, đồ vật, hiệu ứng; mỗi loại đồ vật, mỗi loại hiệu ứng là một lần vẽ dù có bao nhiêu cái.
 */
import * as THREE from "three";
import "./bit-canh.js";
import { G, compile, cone, crew, part } from "./boom-hinh.js";
import { T as skin } from "./bit-ve.js";
import { LAMPS, U, light } from "./bit-sang.js";
import { ARENAS, SCHOOLS, SHOTS, TRAP, WEAPONS, WKEYS } from "../game/vo-config.js";
import { SKIND } from "../game/vo-mang.js";
import { floorBelow } from "../game/vo-luat.js";
import { AT, GARB, LONG, fighter, flatten, pose, slipper, talisman } from "./vo-si.js";
import { POSE } from "./vo-the.js";
import { FX } from "./vo-hieu.js";
import { ITEMS, pan } from "./vo-do.js";
import { YARD } from "./vo-san.js";

const BIG = 1.18; const SHARP = 1.5; const PI = Math.PI; const TAU = PI * 2; const TILT = 8; // máy quay cúi 8 độ
const STAND = { gay: "gThu", vovi: "vThu", vat: "dThu", bua: "bThu", bep: "cThu", dep: "nThu", lan: "lThu", quat: "qThu" };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)); const ease = (k) => k * k * (3 - 2 * k); const any = (a, b) => a + Math.random() * (b - a);
const books = {}; const book = (key, name) => (books[`${key}|${name}`] = books[`${key}|${name}`] || flatten(POSE[name], key));

/* ── Vẽ nhiều bản trong một lần ── */
const _m = new THREE.Matrix4(); const _p = new THREE.Vector3(); const _q = new THREE.Quaternion(); const _s = new THREE.Vector3(); const _e = new THREE.Euler();
/** Đồ vật khối. */
class Stuff {
  constructor(scene, group, max, opt) { this.max = max; this.n = 0; this.meshes = compile(group, opt).map(({ geo, mat, order }) => { const m = new THREE.InstancedMesh(geo, mat, max); m.frustumCulled = false; m.renderOrder = order; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); light(m); scene.add(m); return m; }); }
  put(x, y, z, s = 1, rx = 0, ry = 0, rz = 0) { this.matrix(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), Array.isArray(s) ? _s.set(...s) : _s.setScalar(s))); }
  matrix(m) { if (this.n < this.max) { this.meshes.forEach((o) => o.setMatrixAt(this.n, m)); this.n++; } }
  end() { for (const m of this.meshes) { m.count = this.n; m.visible = this.n > 0; if (this.n) { const a = m.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 16); a.needsUpdate = true; } } this.n = 0; }
}
const CARD = new THREE.PlaneGeometry(1, 1);
/** Tấm hình phẳng, mỗi tấm có độ mờ riêng. */
class Cards {
  constructor(scene, m, order, max = 40) {
    this.max = max; this.n = 0; const g = CARD.clone(); this.a = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute("a", this.a);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: m.blending, uniforms: { map: { value: m.map } }, vertexShader: "attribute float a;varying vec2 v;varying float k;void main(){v=uv;k=a;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}", fragmentShader: "uniform sampler2D map;varying vec2 v;varying float k;void main(){vec4 c=texture2D(map,v);gl_FragColor=vec4(c.rgb,c.a*k);\n#include <colorspace_fragment>\n}" });
    const o = this.mesh = new THREE.InstancedMesh(g, mat, max); o.frustumCulled = false; o.renderOrder = order; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(o);
  }
  put(x, y, z, w, h, r, a) { if (this.n >= this.max || a < 0.01) return; _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, 0, r)), _s.set(w, h, 1)); this.mesh.setMatrixAt(this.n, _m); this.a.array[this.n++] = a; }
  end() { const { mesh: o, n } = this; o.count = n; o.visible = n > 0; if (n) { const i = o.instanceMatrix; i.clearUpdateRanges(); i.addUpdateRange(0, n * 16); i.needsUpdate = true; this.a.clearUpdateRanges(); this.a.addUpdateRange(0, n); this.a.needsUpdate = true; } this.n = 0; }
}
/** Hiệu ứng nào nằm trên hiệu ứng nào. */
const LAYER = { hao: 5, mo: 4, vong: 6, tran: 6, rong: 7, sen: 5, khoi: 19, vut: 8, gio: 9, chem: 20, lua: 21, no: 23, tia: 22, set: 24, canh: 25 };

/* ── Hiệu ứng của từng đòn ── d.f(hình, x, y, rộng, cao, xoay, z, đậm): chỗ tính từ chân người, phía trước là số dương. u: 0 đến 1 trong lúc ra đòn. */
const chem = (c, x, y, w, r, o, h = w) => (d, u) => d.f(FX.chem(c, o), x, y, w * (0.86 + u * 0.2), h * (0.86 + u * 0.2), r + (0.45 - u) * 1.1, 0.75);
const quay = (c, y, w, h) => (d, u) => { d.f(FX.chem(c, { sweep: 3.4 }), 0.1, y, w, h, 0.06, 0.9); d.f(FX.chem(c, { sweep: 3.4 }), 0.1, y + 0.05, w * 0.96, h * 0.9, 3.2, -0.7); };
const vut = (c, ...a) => (d) => d.arrow(c, ...a); const no = (c, x, y, w, n) => (d, u) => { const k = w * (0.6 + u * 0.7); d.f(FX.no(c, n), x, y, k, k, 0.3, 1); };
const bui = (x0, x1, n) => (d, u) => { for (let i = 0; i < n; i++) { const t = i / (n - 1); d.f(FX.khoi(), x0 + (x1 - x0) * t, 0.1 + u * 0.12, 0.36 + t * 0.4, 0, i, -0.6); } };
const dam = (c, x, w) => (d, u) => { d.f(FX.vong(c), x, 0.06, w * (0.5 + u * 0.6), w * 0.17 * (0.5 + u * 0.6), 0, 0.8); for (const s of [-1, 1]) d.f(FX.khoi("#ffe6d0", 4), x + s * w * (0.3 + u * 0.2), 0.16, 0.5, 0, s, 0.6); };
const both = (...a) => (d, u) => a.forEach((f) => f(d, u));
const MOVE = {
  gay: [vut("#5cf0a0", 0.2, 0.75, 2.0, 0.78, 0.6), quay("#2fe07f", 1.32, 3.5, 1.0), chem("#2fe07f", 0.45, 1.25, 2.6, 0.75), chem("#2fe07f", 0.35, 0.8, 2.6, -0.5), vut("#5cf0a0", -1.4, 0.35, 0.4, 0.95, 0.9)],
  vovi: [vut("#8fd8ff", 0, 0.92, 1.2, 0.95, 0.45), vut("#8fd8ff", -0.8, 0.85, 1.15, 0.9, 0.75), chem("#5ab8ff", 0.15, 1.05, 2.3, 0.7), vut("#8fd8ff", -0.3, 1.9, 0.25, 0.2, 0.85), vut("#5ab8ff", -1.9, 0.85, 0.8, 0.95, 1.15)],
  vat: [vut("#ffb36a", -0.1, 0.85, 1.25, 0.85, 0.8), both(vut("#ffb36a", -1.8, 0.6, 0.1, 0.62, 1.2), bui(-1.7, -0.7, 3)), chem("#ff9a4a", 0.35, 1.0, 2.3, 0.55), dam("#ff8a3a", 0, 3.2), vut("#ffb36a", 0.8, 1.6, -0.8, 1.5, 0.7)],
  bua: [chem("#c98aff", 0.5, 0.85, 2.1, 0.1), null, (d, u) => { d.f(FX.set("#d9a0ff", 5), 0.9, 1.45, 1.1, 2.9, 0, 0.8); d.f(FX.no("#e6b8ff", 13), 0.9, 0.14, 1.1, 0.5, 0, 0.9); }, vut("#c98aff", 0.15, 1.9, 0.3, 0.1, 0.6), null],
  bep: [chem("#ffb03a", 0.4, 0.85, 2.3, 0.1), both(vut("#ffc86a", -1.6, 0.65, 0.1, 0.68, 1.2), bui(-1.5, -0.7, 3)), chem("#ffb03a", 0.35, 1.1, 2.4, 0.8), chem("#ffb03a", 0.3, 0.7, 2.2, -0.6), null],
  dep: [chem("#5ff0e0", 0.4, 0.8, 2.1, 0.1), both(vut("#5ff0e0", -2.0, 0.55, 0.1, 0.58, 1.1), bui(-1.8, -0.9, 3)), chem("#5ff0e0", 0.1, 1.0, 2.4, 0.8), vut("#5ff0e0", -0.3, 1.9, 0.25, 0.2, 0.85), null],
  lan: [chem("#ffc21a", 0.5, 0.9, 1.9, 0.3), both(vut("#ff8a7a", -1.8, 0.7, 0.2, 0.7, 1.3), bui(-1.6, -0.7, 3)), vut("#ffc86a", -0.2, -0.3, 0.1, 1.1, 1.0), vut("#ffc86a", 0, 2.0, 0.1, 0.1, 1.1), (d, u, t) => { for (let i = 0; i < 4; i++) { const k = (u * 2.5 + i / 4) % 1; const s = 0.4 + k * 0.75; d.f(FX.lua("#ff5a1a"), 0.55 + k * 1.35, 0.95 + Math.sin(i * 2 + t) * 0.1, s, s * 1.3, -1.57, 0.9, 1 - k * 0.6); } }],
  quat: [chem("#ff9cc8", 0.4, 0.85, 2.2, 0.1), null, both(quay("#ff9cc8", 0.4, 1.9, 0.6), quay("#ff9cc8", 1.0, 2.4, 0.75)), both((d) => { for (const s of [-1, 1]) d.f(FX.gio("#ffd0e6"), s * 0.9, 0.5, s * 0.95, 0.75, s * 1.4, 0.5); }, quay("#ff9cc8", 0.3, 2.1, 0.6)), (d, u) => { d.f(FX.chem("#ffd76a"), 0.7, 0.9, 1.7, 1.7, 0.2 + u, 0.8); }],
};
const ARMS = { dep: null, chao: chem("#dfe6ee", 0.4, 0.85, 2.3, 0.1), dieu: null, sau: null, ghe: chem("#ff7a6a", 0.35, 1.1, 2.5, 0.8), non: chem("#ffe27a", 0.4, 0.95, 2.1, 0.1), choi: quay("#e0b04a", 0.75, 3.5, 1.0) };
/** Cầm vũ khí nhặt được trên tay: dời và xoay so với lòng bàn tay. [x, y, z, xoay x, xoay z, cỡ] */
const HELD = { dep: [0, 0.12, 0, -PI / 2, 0, 0.75], chao: [0, -0.1, 0, 0, 0, 0.72], dieu: [0, -0.05, 0, 0, 0, 0.8], sau: [0, 0.02, 0, 0, 0, 0.7], ghe: [0, 0.62, 0, PI, 0, 0.72], non: [0, -0.12, 0, 0, 0, 0.72], choi: [0, 0.95, 0, 0, PI, 0.85] };
/** Màu của từng phái trong hiệu ứng. */
const HUES = { gay: "#2fe07f", vovi: "#5ab8ff", vat: "#ff8a3a", bua: "#c98aff", bep: "#ffb03a", dep: "#5ff0e0", lan: "#ffc21a", quat: "#ff8fc0" };

const WALL = () => new THREE.ShaderMaterial({ uniforms: { shot: { value: null }, deep: { value: null } }, depthFunc: THREE.AlwaysDepth, vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: "uniform highp sampler2D shot,deep;void main(){ivec2 p=ivec2(gl_FragCoord.xy);float d=texelFetch(deep,p,0).r;gl_FragColor=vec4(texelFetch(shot,p,0).rgb,1.);gl_FragDepth=min(d,.99999);}" });

class VoScene {
  constructor(canvas) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.shadowMap.autoUpdate = false;
    this.dpr = Math.min(2, window.devicePixelRatio || 1); this.cam = new THREE.PerspectiveCamera(20, 2, 8, 220); this.slow = 0; this.seen = 0; this.time = 0;
  }
  /** Dựng võ đài, chưa có người. */
  stage(arena) {
    this.clear(); this.arena = arena; const scene = this.scene = new THREE.Scene(); this.A = ARENAS[arena]; this.look = { no: FX.no("#bfe6ff") }; this.live = [];
    const S = { scene, live: this.live, tilt: TILT, sun: (o) => this.sun(o) }; this.tick = YARD[arena](S); S.later?.(this.gl); this.sky = S.sky; this.fixed = scene.children.filter((o) => !this.live.includes(o) && !o.isLight);
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), WALL()); this.wall.frustumCulled = false; this.wall.renderOrder = -99; this.wall.visible = false; scene.add(this.wall); this.baked = false;
    this.cards = new Map(); this.bits = []; this.shots = new Map(); this.kit = {}; this.keys = []; this.men = []; this.cold = false;
    if (this.area) this.resize(...this.area);
  }
  /** Đưa người lên đài. who: mỗi người { look, nv, ao, color, school }. */
  cast(who) {
    this.men.forEach(({ o }) => { this.scene.remove(o.root); o.root.traverse((m) => { if (m.isMesh) m.geometry.dispose(); if (m.isSkinnedMesh) m.skeleton.dispose(); }); });
    this.keys = who.map((x) => x.school); this.men = who.map((x) => this.person(x)); crew(this.men.map((h) => h.o.root)); this.cold = true; this.bits = []; this.shots.clear();
  }
  sun({ c = "#fff3da", k = 2.7, at = [-5, 10, 8], sky = "#dff1ff", ground = "#8a7a90", amb = 1.5, rim, lamps = [] }) {
    const s = new THREE.DirectionalLight(c, k); s.position.set(...at); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); Object.assign(s.shadow.camera, { left: -15, right: 15, top: 10, bottom: -10, near: 0.1, far: 60 }); s.shadow.normalBias = 0.03; s.shadow.bias = -0.0008; s.shadow.radius = 4; this.scene.add(s, new THREE.HemisphereLight(sky, ground, amb)); this.lamp = s;
    this.tone = { rim: rim || c, lamps }; shine(this.tone);
  }
  person(x) { const o = fighter(x, x.color, x.school); this.scene.add(o.root); const v = new Float32Array(LONG); v.set(book(x.school, STAND[x.school])); return { o, v, goal: new Float32Array(LONG), key: x.school, walk: 0, tum: 0, side: -1, puff: 0 }; }
  /** Đồ vật loại k, lần đầu cần mới dựng. */
  thing(k, make, max = 8, opt) { return this.kit[k] || (this.kit[k] = new Stuff(this.scene, G(make()), max, opt)); }
  prop(key, off) { const f = off ? GARB[key].off : GARB[key].prop; return f && f() ? this.thing(`${key}${off ? 2 : ""}`, f, 4, { sticker: true }) : null; }
  arm(k) { return this.thing(`vk-${k}`, () => ITEMS[k].f(), 8, { sticker: true }); }
  rock() { return this.thing("da", () => skin(cone(0.42, 1, 5), "tang", "#b87a52", [0, 0.5, 0], 1, 1), 60); }
  slip(i = 0) { return this.thing(`mua${i}`, () => slipper(["#ffcf4a", "#ff7a8a", "#5fd0ff"][i]), 24); }
  charm() { return this.thing("la-bua", () => talisman(1), 20); }
  spike() { return this.thing("gai", () => part(cone(0.1, 0.5, 6), "#7f9a2a", [0, 0, 0]), 24); }

  f(m, x, y, w, h, r = 0, z = 1, a = 1) {
    let c = this.cards.get(m); if (!c) { const k = m.kind; c = new Cards(this.scene, m, LAYER[k] ?? 20, k === "canh" || k === "khoi" ? 90 : 40); this.cards.set(m, c); } c.put(x, y, z, w, h || w, r, a);
  }
  arrow(c, x0, y0, x1, y1, w = 0.8, a = 1, z = -0.7) { this.f(FX.vut(c), (x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0), w, Math.atan2(y1 - y0, x1 - x0), z, a); }
  /** Bút vẽ theo hệ của một người: gốc ở chân, tự lật theo hướng mặt. */
  pen(p, a) { const s = p.f < 0 ? -1 : 1; const X = p.x; const Y = p.y; return { f: (m, x, y, w, h, r = 0, z = 1, q = 1) => this.f(m, X + s * x * BIG, Y + y * BIG, s * w * BIG, (h || w) * BIG, s * r, z, a * q), arrow: (c, x0, y0, x1, y1, w = 0.8) => this.arrow(c, X + s * x0 * BIG, Y + y0 * BIG, X + s * x1 * BIG, Y + y1 * BIG, w * BIG, a) }; }

  /* Hạt bay một lần rồi tắt */
  pop(m, x, y, o = {}) { if (this.bits.length < 160) this.bits.push({ m, x, y, z: o.z ?? 1, w: o.w ?? 1, h: o.h, r: o.r ?? 0, vx: o.vx || 0, vy: o.vy || 0, g: o.g || 0, spin: o.spin || 0, grow: o.grow ?? 0.5, life: o.life ?? 0.35, a: o.a ?? 1, t: 0 }); }
  bang(x, y, k = 1, c = "#ffd23f") {
    this.pop(FX.tia(), x, y, { w: 2.5 * k, r: any(0, 6), z: 0.9, life: 0.26, grow: 0.55 }); this.pop(FX.no(c), x, y, { w: 1.4 * k, r: any(-0.4, 0.4), life: 0.24, grow: 0.5 });
    for (let i = 0; i < 2 + k * 2; i++) this.pop(FX.khoi(), x, y, { w: any(0.25, 0.45) * k, vx: any(-3, 3), vy: any(0, 3), r: i, z: 0.6, life: 0.45, grow: 0.8, a: 0.95 });
  }
  dust(x, y, n = 4, c = "#ffffff", k = 1) { for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; this.pop(FX.khoi(c, 3 + (i % 3)), x + s * 0.2, y + 0.1, { w: any(0.3, 0.5) * k, vx: s * any(0.8, 2.6) * k, vy: any(0.2, 1), r: i, z: 0.7, life: any(0.3, 0.5), grow: 0.9 }); } }
  ring(x, y, c, w = 2.6) { this.pop(FX.vong(c), x, y + 0.06, { w, h: w * 0.2, z: 0.7, life: 0.36, grow: 0.9 }); }

  /* Việc vừa xảy ra trong trận */
  hit(x, y, k, kind, by) { this.bang(x, y, 0.55 + k * 0.6, kind === "xoay" ? "#7ff0b0" : kind === "sam" || kind === "bay" ? "#e6b8ff" : kind === "chao" || kind === "lua" ? "#ff9a3a" : kind === "sen" || kind === "gio" ? "#ff9cc8" : k > 0.75 ? "#ff9a3a" : "#ffd23f"); if (k > 0.8) this.pop(FX.vong(HUES[this.keys[by]] || "#ffffff"), x, y, { w: 2.6, life: 0.3, grow: 0.8, z: 0.5 }); }
  zap(x, y) { this.pop(FX.set("#d9a0ff", 5), x, y + 1.5, { w: 1.4, h: 3.2, life: 0.35, grow: 0.1 }); this.pop(FX.no("#e6b8ff", 13), x, y + 0.2, { w: 2, h: 0.9, life: 0.35 }); this.ring(x, y, "#c98aff", 2.8); }
  blast(x, y) { this.bang(x, y, 1.5, "#ff9a3a"); this.dust(x, y, 6, "#fff0d0", 1.5); }
  stomp(x, y) { this.ring(x, y, "#ffc21a", 3.6); this.dust(x, y, 6, "#fff4d8", 1.3); }
  /** Văng khỏi đài: cột sáng phụt vào từ mép màn hình. */
  gone(x, y, c) { const X = clamp(x, -9.6, 9.6); const Y = clamp(y, -2.6, 6); const r = Math.atan2(1.6 - Y, -X); const [a, b] = [Math.cos(r), Math.sin(r)]; for (const [w, h, col] of [[9, 3.2, c], [7, 1.6, "#ffffff"]]) this.pop(FX.vut(col), X + (a * w) / 2.6, Y + (b * w) / 2.6, { w, h, r: r + PI, life: 0.6, grow: 0.35, z: 0.8 }); this.bang(X, Y, 1.7, c); }

  /* Người */
  act(h, p, i, dt, T) {
    const { o, key } = h; const root = o.root; const gone = !p.alive || p.out; if (gone) { root.visible = false; h.fresh = true; return; }
    root.visible = true; const stand = book(key, STAND[key]); let want = stand; let rate = 16; let whirl = 0; let yaw = 0; const g = h.goal; const B = (n) => book(key, n);
    const mix = (a, b, k) => { for (let j = 0; j < LONG; j++) g[j] = a[j] + (b[j] - a[j]) * k; return g; };
    const X = h.x === undefined || h.fresh ? 0 : p.x - h.x; h.walk += Math.abs(X) * 2.3; h.x = p.x; const m = p.act >= 1 && p.act <= 5 ? SCHOOLS[key].moves[p.act - 1] : p.act === 7 && p.wp ? WEAPONS[WKEYS[p.wp - 1]].m : null; const t = p.at;
    if (p.stun > 0) {
      const v = Math.hypot(p.vx, p.vy); rate = 34;
      if (!p.g && v > 0.2) { want = B("bay"); h.tum -= Math.sign(p.vx || 1) * dt * Math.min(14, v * 26); whirl = h.tum; h.puff -= dt; if (v > 0.32 && h.puff < 0) { h.puff = 0.05; this.pop(FX.khoi(), p.x, p.y + 0.9, { w: 0.5, z: -0.5, life: 0.45, grow: 0.6, r: any(0, 6) }); } } else { want = B("trung"); h.tum = 0; }
    } else {
      h.tum = 0;
      if (m) {
        const atk = B(m.p === "om" && t > m.w + 1 ? m.p2 : m.p); const w = m.w; const e = w + m.a;
        if (t <= w) { want = mix(stand, atk, -0.3); rate = 28; } else if (t <= e + 1) { want = atk; rate = 60; } else { want = mix(atk, stand, ease(clamp((t - e - 1) / m.r))); rate = 34; }
        if (["gQuay", "qXoay", "qRoi"].includes(m.p) && t > w - 1) yaw = ease(clamp((t - w + 1) / (m.a + 3))) * TAU * (p.f < 0 ? -1 : 1);
        if (m.p === "nMoc" && t > w - 1) whirl = ease(clamp((t - w + 1) / (m.a + 5))) * TAU * p.f;
        if (m.p === "vDam" && t > w) want = mix(atk, B("vThu"), Math.max(0, Math.sin((t - w) * 1.4)) * 0.2);
      } else if (p.act === 6) {
        rate = 30;
        if (key === "gay") { want = B("gQuay"); yaw = t * 1.15; } else if (key === "vovi") want = B("vKep"); else if (key === "vat") want = B("dGiam"); else if (key === "bua") want = B("bGoi"); else if (key === "bep") { want = B(Math.floor(t / 4) % 2 ? "cHat" : "cDap"); } else if (key === "dep") want = B(Math.floor(t / 3) % 2 ? "nPhong" : "nVut"); else if (key === "lan") want = B((t - 1) % 15 > 9 ? "lDam" : "lBat"); else { want = B("qXoay"); yaw = t * 1.0; }
      } else if (p.act === 8) { want = B("ne"); rate = 40; } else if (p.act === 9) want = B("bam");
      else if (!p.g) { want = B(p.vy > 0.02 ? "nhay" : "roi"); rate = 14; } else if (Math.floor(p.d / 3) === 0 && Math.abs(p.vx) < 0.08) { want = B("cui"); rate = 24; }
      else if (Math.abs(p.vx) > 0.05) {
        want = mix(B("chay"), stand, 0); rate = 26; const s = Math.sin(h.walk); const c = Math.cos(h.walk); const q = clamp(Math.abs(p.vx) / 0.2);
        g[AT.fn + 2] = 0.42 * s * q; g[AT.fn + 1] = 0.25 * Math.max(0, c) * q; g[AT.an] = -0.55 * s; g[AT.ff + 2] = -0.42 * s * q; g[AT.ff + 1] = 0.25 * Math.max(0, -c) * q; g[AT.af] = 0.55 * s; g[AT.hip + 1] = 0.045 * Math.abs(c); g[AT.ty] = 0.22 * s;
        if (GARB[key].prop?.() || p.wp) for (let j = 0; j < 3; j++) { g[AT.hn + j] = stand[AT.hn + j] + (j === 2 ? -0.08 * s : 0); g[AT.hf + j] = stand[AT.hf + j] + (j === 2 ? 0.08 * s : 0); } else { g[AT.hn + 2] = -0.38 * s; g[AT.hf + 2] = 0.4 * s; g[AT.hn + 1] = 0.66 + 0.1 * Math.abs(s); g[AT.hf + 1] = 0.7 + 0.1 * Math.abs(s); }
      } else { want = mix(stand, stand, 0); const s = Math.sin(this.time * 3.4 + i * 1.7); g[AT.hip + 1] += 0.012 * s; g[AT.hn + 1] += 0.02 * s; g[AT.hf + 1] += 0.024 * s; }
    }
    const k = h.fresh ? 1 : 1 - Math.exp(-dt * rate); h.fresh = false; for (let j = 0; j < LONG; j++) h.v[j] += (want[j] - h.v[j]) * k;
    root.position.set(p.x, p.y, 0.1 + i * 0.13); root.scale.setScalar(BIG); pose(o, h.v, p.f < 0 ? 1 : -1, { whirl, yaw }); root.updateMatrixWorld(true);
    // Bóng dưới chân, tay cầm đồ.
    const fl = floorBelow(this.A, p.x, p.y + 0.05); if (fl) { const up = clamp(1 - (p.y - fl[1]) / 5); this.f(FX.mo("#140c28", 0.62), p.x, fl[1] + 0.03, 1.5 * (0.6 + up * 0.4), 0.34, 0, 0.5, up); }
    if (p.wp) { const w = WKEYS[p.wp - 1]; const [x, y, z, rx, rz, s] = HELD[w]; this.arm(w).matrix(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, 0, rz)), _s.setScalar(s)).premultiply(o.hn.matrixWorld)); } else if (!(key === "dep" && p.away)) this.prop(key)?.matrix(o.hn.matrixWorld);
    this.prop(key, true)?.matrix(o.hf.matrixWorld);
    // Đòn đang ra.
    if (m && !p.stun) { const fx = p.act === 7 ? ARMS[WKEYS[p.wp - 1]] : MOVE[key][p.act - 1]; const u = (t - m.w) / (m.a + 1.6); if (fx && u > 0 && u < 1) fx(this.pen(p, clamp((1 - u) * 2.2) * clamp(u * 6 + 0.4)), u, this.time * 9); }
    if (p.act === 8) this.f(FX.vut("#ffffff", false), p.x - p.f * 0.9, p.y + 0.7, p.f * 2.2, 1.1, 0, -0.5, 0.7);
    if (p.inv > 0 && p.act !== 6 && p.act !== 8) this.f(FX.hao("#bfe6ff"), p.x, p.y + 0.9, 2.6, 2.9, 0, -0.4, 0.45 + 0.3 * Math.sin(this.time * 16));
    if (p.rage >= 100) { this.f(FX.hao("#ffc21a"), p.x, p.y + 0.9, 2.7, 3.0, 0, -0.5, 0.6 + 0.2 * Math.sin(this.time * 7)); }
    if (p.slow > 0) this.f(FX.khoi("#b9c0a8", 6), p.x + 0.3, p.y + 1.7, 0.45, 0, this.time, 0.8, 0.8);
  }

  /* Đồ bay, bẫy, khói, đồ rơi */
  world(f, dt) {
    const { b, N, T } = f; const S = this.shots; const t = this.time;
    b.s.forEach(([id, k, x0, y0, vx0, vy0, by]) => {
      const q = SKIND[k]; const Q = SHOTS[q]; const n = clamp(N - f.at, 0, 7); const vx = vx0 / 100; const vy = vy0 / 100; let x = x0 / 100 + vx * n; let y = y0 / 100 + vy * n - ((Q.g || 0) * n * n) / 2; let o = S.get(id);
      if (!o) S.set(id, o = { x, y, born: t, r: Math.random() * 6 }); else { const e = Math.exp(-dt * 26); const lead = dt * 20; o.x += vx * lead; o.y += vy * lead; if (Math.hypot(x - o.x, y - o.y) > 2.5) { o.x = x; o.y = y; } x = o.x = x + (o.x - x) * e; y = o.y = y + (o.y - y) * e; }
      o.on = this.no; const s = vx < 0 ? -1 : 1; const age = t - o.born; const tail = (c, w, L = 1.5) => { const v = Math.hypot(vx, vy) || 1; this.arrow(c, x - (vx / v) * L * Math.min(1, age * 6), y - (vy / v) * L * Math.min(1, age * 6), x, y, w); };
      if (q === "bua") { this.charm().put(x, y, 0.6, 0.85, 0.3, 0.3, -s * PI / 2 + Math.sin(t * 20) * 0.2); this.f(FX.hao("#b45aff"), x, y, 1.7, 1.7, 0, 0.4, 0.8); tail("#c98aff", 0.5, 1.3); } else if (q === "dep" || q === "dep2") { this.slip(q === "dep" ? 0 : 1).put(x, y, 0.6, 1.25, 0.4, 0.4, -s * t * 22); tail("#ffe27a", 0.7, 1.4); this.f(FX.chem("#ffe27a", { sweep: 3.4 }), x, y, 1.3, 1.3, -s * t * 22, 0.4, 0.6); } else if (q === "mua") { this.slip(id % 3).put(x, y, 0.5, 1.7, 0.4, 0.5, 2.7 + (id % 4) * 0.35); this.arrow("#ffe27a", x - s * 0.15, y + 1.9, x, y, 0.62, 0.9); } else if (q === "lua") { this.f(FX.lua(), x, y, 0.75, 1.0, -s * 1.1 + Math.sin(t * 20 + id) * 0.2, 0.9); this.f(FX.hao("#ff8a2a"), x, y, 1.5, 1.5, 0, 0.5, 0.7); } else if (q === "gio") { const w = 1.3 + age * 2; this.f(FX.gio("#ffd0e6"), x, y, s * w * 1.25, w, 0, 0.7, 0.95); } else if (q === "sau") this.arm("sau").put(x, y - 0.35, 0.5, 0.85, 0, 0, -s * t * 8); else if (q === "gai") this.spike().put(x, y, 0.5, 1, 0, 0, Math.atan2(vy, vx) - PI / 2); else this.f(FX.khoi("#d9ddc8", 6), x, y, 0.9, 0.9, t * 3, 0.8);
    });
    for (const [id, o] of S) if (o.on !== this.no) S.delete(id);
    b.b.forEach(([id, by, x, y, t0]) => { const a = N - t0; const on = a > TRAP.arm; this.f(FX.tran("#e8b0ff"), x / 100, y / 100 + 0.1, 1.7, 0.5, 0, 0.5, on ? 0.75 + 0.25 * Math.sin(t * 6) : 0.4); this.charm().put(x / 100, y / 100 + 0.4 + Math.sin(t * 3 + id) * 0.04, 0.35, on ? 0.8 : 0.6, 0, Math.sin(t * 2) * 0.5, 0.1); if (on) this.f(FX.hao("#c98aff"), x / 100, y / 100 + 0.4, 1.3, 1.3, 0, 0.1, 0.6); });
    b.m.forEach(([id, x, y, t0]) => { const a = clamp((T - t0) / 8); const out = clamp((SMOKE_END - (T - t0)) / 12); for (let i = 0; i < 6; i++) { const q = i * 1.05 + id; this.f(FX.khoi("#cfd4bf", 6), x / 100 + Math.cos(q) * 0.95 * a, y / 100 + Math.sin(q) * 0.7 * a + 0.1, 1.6 * a + 0.2, 0, q + t * 0.4, 0.95 + i * 0.01, 0.82 * out); } });
    b.o.forEach(([id, k, x0, to, t0]) => { const a = N - t0; const x = x0 / 100; const end = to / 100; const y = Math.max(end, 8.5 - 0.24 * a); if (a > 340) return; const land = y <= end; const bob = land ? 0.1 + Math.abs(Math.sin(t * 2.6 + id)) * 0.12 : 0; const w = WKEYS[k]; if (a > 280 && Math.floor(t * 8) % 2) return; this.f(FX.hao("#ffe14d"), x, y + 0.5, 1.9, 1.9, 0, 0, 0.85); this.arm(w).put(x, y + bob, 0.3, w === "choi" || w === "chao" ? 0.72 : 0.82, 0, Math.sin(t * 1.6 + id) * 0.6, 0.12); if (!land) this.f(FX.vut("#fff3b0", false), x, y + 1.6, 2.2, 0.8, -PI / 2, -0.3, 0.6); });
  }

  /* Chiêu cuối */
  climax(f) {
    f.b.z.forEach(([id, k, by, t0, x0, y0, face, pts]) => {
      const u = (k === "vat" || k === "bua" ? f.N : f.T) - t0; const p = f.ps[by]; if (u < 0 || !p) return; const t = this.time; const zx = x0 / 100; const zy = y0 / 100; const x = p.x; const y = p.y; const X = (m, dx, dy, ...a) => this.f(m, x + dx, y + dy, ...a);
      if (k === "gay") {
        const a = clamp(u / 4) * clamp((43 - u) / 5); const big = 1 + clamp((u - 34) / 6) * 0.35; X(FX.mo("#c8ffe0", 0.7), 0, 2.0, 4.4, 5.6, 0, -0.9, a);
        for (let i = 0; i < 6; i++) { const w = (2.3 + i * 0.62) * big; const o = Math.sin(t * 7 + i * 1.3) * 0.28; const c = FX.chem(i % 2 ? "#7ff0b0" : "#2fe07f", { sweep: 3.6 }); const s = Math.sin(t * 16 + i) * 0.14; X(c, o, 0.25 + i * 0.72, w, w * 0.34, 3.2 + s, -0.7, a); X(c, o, 0.13 + i * 0.72, w, w * 0.34, 0.06 + s, i ? 0.75 : 1.2, a); }
        for (let i = 0; i < 5; i++) X(FX.khoi("#eafff2", i + 3), Math.cos(t * 5 + i * 1.26) * 1.7, 0.12, 0.8, 0, i, 1.2, a * 0.9);
      } else if (k === "vovi") { if (p.act !== 6) return; const s = p.f; X(FX.hao("#3fa8ff"), -s * 1.0, 0.9, 6, 3.8, 0, -0.9); X(FX.rong("#2f9bff"), -s * 1.9, 0.95 + Math.sin(t * 9) * 0.12, s * 6.4 * clamp(u / 4), 4.4, 0, -0.6); this.arrow("#8fd8ff", x - s * 5.5, y + 0.8, x, y + 0.85, 1.2, 0.9, -0.65); } else if (k === "vat") {
        for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const xx = zx + s * (1.1 + i * 1.3); const a = u - (5 + 3 * i); if (a < -4 || !this.A.plat.some(([cx, cy, w]) => Math.abs(cy - zy) < 0.2 && Math.abs(xx - cx) <= w)) continue; if (a < 0) { this.f(FX.hao("#ff7a2a"), xx, zy + 0.1, 1.6, 0.8, 0, 0.6, 0.8); continue; }
          const up = clamp(a / 1.6) * clamp((16 - a) / 6); if (up <= 0) continue; const hgt = [1.0, 1.3, 1.6, 1.85, 1.6, 1.35, 1.0][i]; for (const [dx, q, r] of [[0, 1, 0.12], [-0.34, 0.62, 0.42], [0.36, 0.55, -0.35]]) this.rock().put(xx + dx, zy - 0.12, 0.25 + dx * 0.3, [q, q * hgt * 1.3 * up, q], 0, i + dx, s * r); this.f(FX.khoi("#f0dcc8", (i % 6) + 2), xx, zy + 0.14, 1.0, 0.8, i, 1, clamp((9 - a) / 6)); this.f(FX.hao("#ff7a2a"), xx, zy + 0.5, 2, 2, 0, 0.6, up * 0.5); }
      } else if (k === "bua") {
        if (p.act === 6) { X(FX.tran("#e0a0ff"), 0, 1.0, 2.7, 2.7, t, -0.4); X(FX.hao("#b45aff"), 0, 0.9, 4, 4, 0, -0.5); for (let i = 0; i < 4; i++) this.charm().put(x + Math.cos(t * 2.4 + i * 1.571) * 1.3, y + 1.0 + Math.sin(t * 2.4 + i * 1.571) * 0.9, 0.4, 0.75, 0, 0, Math.sin(t + i) * 0.3); }
        pts.forEach(([a, b, at], i) => { const px = a / 100; const py = b / 100; const w = u - at; if (w < 0 || w > 17) return; if (w < 10) { const q = clamp(w / 3); this.f(FX.tran("#ff9aff"), px, py + 0.1, 2.5 * q, 0.62, 0, 0.7, 0.7 + 0.3 * Math.sin(t * 26)); this.f(FX.vong("#ff5ad0"), px, py + 0.1, 2.6 - w * 0.12, 0.55, 0, 0.75); this.f(FX.hao("#b45aff"), px, py + 3, 0.9, 7, 0, 0.4, 0.35 + w * 0.04); return; }
          const g = clamp((17 - w) / 6); const h = 8.5 - py; this.f(FX.hao("#b45aff"), px, py + 1.6, 3.4, 5.6, 0, 0.5, g); this.f(FX.set("#d9a0ff", 5 + i * 4), px, py + h / 2, 2.0, h, 0, 0.9, w < 11.5 || Math.floor(t * 24) % 2 ? g : g * 0.5); this.f(FX.no("#e6b8ff", 13), px, py + 0.22, 2.2, 1.0, 0, 1.0, g); this.f(FX.vong("#c98aff"), px, py + 0.06, 2.0 + (w - 10) * 0.25, 0.5, 0, 0.8, g); });
      } else if (k === "bep") {
        const a = clamp(u / 5) * clamp((71 - u) / 6); X(FX.hao("#ff8a2a"), 0, 1.0, 7, 4.6, 0, -0.9, a); X(FX.chem("#ff8a2a", { sweep: 3.6 }), 0, 1.0, 5.4, 2.0, 3.2, -0.8, a); X(FX.chem("#ffb52e", { sweep: 3.6 }), 0, 0.85, 5.4, 2.0, 0.06, 1.3, a);
        for (let i = 0; i < 6; i++) { const q = i * 1.047 + t * 5.2; const r = 2.3 * a; const px = Math.cos(q) * r; const py = 1.1 + Math.sin(q) * 0.62; const z = -Math.sin(q) * 1.3; X(FX.lua(), px, py + 0.75, 1.0, 1.35, Math.cos(q) * 0.25, z - 0.1, a); this.thing("chao6", pan, 12).put(x + px, y + py - 0.1, z, 0.95 * a, 1.05, 0, -Math.cos(q) * 0.5); }
      } else if (k === "dep") { const a = clamp(u / 4) * clamp((60 - u) / 8); if (p.act === 6) X(FX.hao("#2fe0d0"), 0, 0.9, 3.6, 3.6, 0, -0.6, a); for (let i = 0; i < 4; i++) this.f(FX.khoi("#bfeee8", i + 2), zx + face * (1.2 + i * 2.5) + Math.sin(t + i) * 0.3, 6.3, 3.1, 1.5, 0, -0.9, a * 0.92); } else if (k === "lan") {
        if (p.act !== 6) return; const v = (u - 1 + 15) % 15; const s = p.f; X(FX.hao("#ffb52e"), 0, 0.8, 4.6, 4.2, 0, -0.9); if (v < 10) for (const [dx, w] of [[-0.6, 1.1], [0.1, 1.4], [0.8, 1.0]]) X(FX.khoi("#ffffff", 4), dx, -0.15, w, w * 0.7, 0, 1.3, 0.95); else this.arrow("#ffd76a", x, y + 3.2, x, y + 0.5, 1.7, 1); X(FX.hao("#fff0a0"), s * 0.2, 0.9, 2.4, 2.4, 0, -0.4, 0.6);
      } else if (k === "quat") {
        const a = clamp(u / 4) * clamp((43 - u) / 5); const big = 1 + clamp((u - 33) / 7) * 0.5; X(FX.hao("#ff7ab8"), 0, 1.4, 8, 6, 0, -1.1, a); X(FX.sen("#ff6fae"), 0, 1.15, 4.3 * a * big, 0, t * 0.9, -0.9, a);
        for (let i = 0; i < 4; i++) { const w = (3.0 + i * 0.75) * big; const s = Math.sin(t * 13 + i) * 0.12; X(FX.chem("#ffa0cc", { sweep: 3.6 }), 0, 0.1 + i * 0.75, w, w * 0.3, 0.06 + s, 1.2, a); X(FX.chem("#ff7ab8", { sweep: 3.6 }), 0, 0.2 + i * 0.75, w, w * 0.3, 3.2 + s, -0.7, a); }
        for (let i = 0; i < 26; i++) { const q = i * 2.4 + t * (2.2 + (i % 3) * 0.5); const r = (1.4 + (i % 9) * 0.55 + clamp(u / 40) * 1.2) * big; X(FX.canh(i % 3 ? "#ff8fc0" : "#ffd0e4"), Math.cos(q) * r, 1.7 + Math.sin(q) * r * 0.55, 0.34 + (i % 4) * 0.06, 0, q + 1, i % 2 ? 1.4 : -0.5, a); }
        for (const s of [-1, 1]) for (const [dy, d] of [[0.8, 0], [2.4, 0.5]]) { const q = (t * 1.5 + d) % 1; X(FX.gio("#ffd0e6"), s * (2.4 + q * 2.6), dy, s * 1.9, 1.35, 0, 1, a * (1 - q)); }
      }
    });
  }

  /** f: khung hình của Vo.frame(), dt giây. */
  draw(f, dt) {
    this.time += dt; this.no = (this.no || 0) + 1; const t = this.time; f.at = f.tick; const G1 = this.A.sign; let sign = null;
    if (G1) { const c = f.tick - (f.b.q || 0) + (f.b.h > 0 ? 0 : clamp(f.N - f.tick, 0, 8)); if (c >= G1.every) { const x = 15 - (c % G1.every) * G1.speed; sign = x < -15 ? null : x; } }
    this.tick(t, { sign });
    f.ps.forEach((p, i) => this.act(this.men[i], p, i, dt, f.T)); this.world(f, dt); this.climax(f); this.motes(dt); this.finish(dt);
  }
  motes(dt) { this.bits = this.bits.filter((q) => { q.t += dt; const k = q.t / q.life; if (k >= 1) return false; q.x += q.vx * dt; q.y += q.vy * dt; q.vy -= q.g * dt; q.r += q.spin * dt; const s = 1 - q.grow + q.grow * Math.sqrt(k) * 1.4; this.f(q.m, q.x, q.y, q.w * s, (q.h || q.w) * s, q.r, q.z, q.a * clamp((1 - k) * 2.4)); return true; }); }
  finish(dt) {
    const pools = [...Object.values(this.kit), ...this.cards.values()]; if (this.cold) this.warm(); else pools.forEach((p) => p.end());
    if (!this.baked) this.bake(); this.gl.render(this.scene, this.cam);
    if (++this.seen > 40) this.slow += dt > 0.03 ? 1 : -0.6; this.slow = Math.max(0, this.slow); // máy chậm thì giảm độ nét từng nấc, không dưới SHARP
    if (this.slow > 40 && this.dpr > SHARP && this.area) { this.dpr = Math.max(SHARP, this.dpr * 0.85); this.slow = 0; this.seen = 0; this.resize(...this.area); }
  }
  /** Chỉ vẽ võ đài, làm nền cho màn chọn phái và màn kết trận. */
  scenery(dt = 0) { this.men.forEach((h) => { h.o.root.visible = false; }); this.time += dt; this.tick(this.time, { sign: null }); this.finish(dt); }
  /** Khung đầu: vẽ thử mọi thứ có thể xuất hiện (cỡ bằng 0), để giữa trận không món nào phải nạp vào máy rồi làm khựng hình. */
  warm() {
    this.cold = false; const pen = { f: (m, x, y, w, h) => this.f(m, 0, -50, 0.001, 0.001, 0, 0, 1), arrow: (c) => this.f(FX.vut(c), 0, -50, 0.001, 0.001, 0, 0, 1) }; const once = (...l) => l.forEach((m) => pen.f(m));
    for (const k of new Set(this.keys)) { MOVE[k].forEach((fx) => fx?.(pen, 0.5, 0)); this.prop(k)?.put(0, -50, 0, 0.001); this.prop(k, true)?.put(0, -50, 0, 0.001); }
    WKEYS.forEach((k) => { this.arm(k).put(0, -50, 0, 0.001); ARMS[k]?.(pen, 0.5, 0); }); const has = (k) => this.keys.includes(k);
    once(FX.tia(), FX.no("#ffd23f"), FX.no("#ff9a3a"), FX.khoi(), FX.khoi("#ffffff", 4), FX.khoi("#ffffff", 5), FX.mo("#140c28", 0.62), FX.vut("#ffffff", false), FX.vut("#fff3b0", false), FX.hao("#bfe6ff"), FX.hao("#ffc21a"), FX.hao("#ffe14d"), FX.khoi("#cfd4bf", 6), FX.khoi("#b9c0a8", 6), FX.khoi("#d9ddc8", 6), FX.vong("#ffffff"), FX.vut("#ffe27a"), FX.chem("#ffe27a", { sweep: 3.4 })); this.slip(1).put(0, -50, 0, 0.001); this.spike().put(0, -50, 0, 0.001);
    if (has("gay")) once(FX.mo("#c8ffe0", 0.7), FX.chem("#7ff0b0", { sweep: 3.6 }), FX.chem("#2fe07f", { sweep: 3.6 }), ...[3, 4, 5, 6, 7].map((i) => FX.khoi("#eafff2", i)));
    if (has("vovi")) once(FX.hao("#3fa8ff"), FX.rong("#2f9bff")); if (has("vat")) { once(FX.hao("#ff7a2a"), ...[2, 3, 4, 5, 6, 7].map((i) => FX.khoi("#f0dcc8", i))); this.rock().put(0, -50, 0, 0.001); }
    if (has("bua")) { once(FX.tran("#e0a0ff"), FX.tran("#e8b0ff"), FX.tran("#ff9aff"), FX.hao("#b45aff"), FX.hao("#c98aff"), FX.vong("#ff5ad0"), FX.vong("#c98aff"), FX.no("#e6b8ff", 13), ...[5, 9, 13].map((i) => FX.set("#d9a0ff", i))); this.charm().put(0, -50, 0, 0.001); }
    if (has("bep")) { once(FX.hao("#ff8a2a"), FX.lua(), FX.chem("#ff8a2a", { sweep: 3.6 }), FX.chem("#ffb52e", { sweep: 3.6 })); this.thing("chao6", pan, 12).put(0, -50, 0, 0.001); }
    if (has("dep")) { once(FX.hao("#2fe0d0"), ...[2, 3, 4, 5].map((i) => FX.khoi("#bfeee8", i))); [0, 2].forEach((i) => this.slip(i).put(0, -50, 0, 0.001)); } if (has("lan")) once(FX.hao("#ffb52e"), FX.hao("#fff0a0"), FX.vut("#ffd76a"), FX.lua("#ff5a1a"), FX.vong("#ffc21a"));
    if (has("quat")) once(FX.hao("#ff7ab8"), FX.sen("#ff6fae"), FX.gio("#ffd0e6"), FX.canh("#ff8fc0"), FX.canh("#ffd0e4"), FX.chem("#ffa0cc", { sweep: 3.6 }), FX.chem("#ff7ab8", { sweep: 3.6 }));
    [...Object.values(this.kit), ...this.cards.values()].forEach((p) => p.end());
  }
  /** Vẽ thật cả võ đài rồi chụp lại màu và độ sâu. */
  bake() {
    const { gl, scene, cam } = this; const { x: W, y: H } = gl.getDrawingBufferSize(new THREE.Vector2()); const u = this.wall.material.uniforms; const all = scene.children.filter((o) => !o.isLight); const was = all.map((o) => o.visible);
    all.forEach((o) => { o.visible = this.fixed.includes(o); }); gl.shadowMap.needsUpdate = true; gl.render(scene, cam);
    if (!u.shot.value || u.shot.value.image.width !== W || u.shot.value.image.height !== H) { u.shot.value?.dispose(); u.shot.value = new THREE.FramebufferTexture(W, H); u.shot.value.minFilter = u.shot.value.magFilter = THREE.NearestFilter; }
    gl.copyFramebufferToTexture(u.shot.value);
    this.deep?.depthTexture.dispose(); this.deep?.dispose(); const to = this.deep = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    gl.setRenderTarget(to); gl.render(scene, cam); gl.setRenderTarget(null); u.deep.value = to.depthTexture;
    all.forEach((o, i) => { o.visible = was[i]; }); this.fixed.forEach((o) => { o.visible = false; }); this.wall.visible = true; this.baked = true;
  }
  resize(w, h) {
    this.area = [w, h]; if (!w || !h || !this.scene) return; this.gl.setPixelRatio(this.dpr); this.gl.setSize(w, h, false); const c = this.cam; c.aspect = w / h;
    const [y, base] = this.A.at; const tall = Math.max(base, 19.4 / c.aspect); const d = tall / 2 / Math.tan((c.fov / 2) * PI / 180); const a = TILT * PI / 180; c.position.set(0, y + Math.sin(a) * d, Math.cos(a) * d); c.lookAt(0, y, 0); c.near = Math.max(4, d - 14); c.far = d + 120; c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.sky.scale.setScalar(Math.max(1, (d + 70) / 98)); if (this.baked) { this.fixed.forEach((o) => { o.visible = true; }); this.wall.visible = false; this.baked = false; }
  }
  /** Chỗ (x, cao) nằm ở đâu trên màn hình. */
  at(x, y, z = 0) { const [w, h] = this.area; _p.set(x, y, z).project(this.cam); return [((_p.x + 1) / 2) * w, ((1 - _p.y) / 2) * h]; }
  clear() {
    if (!this.scene) return; this.scene.traverse((o) => { if (o.isInstancedMesh) { o.dispose(); if (o.material instanceof THREE.ShaderMaterial && o.material.transparent) o.material.dispose(); } if (o.isMesh && o.geometry !== CARD) o.geometry.dispose(); if (o.isSkinnedMesh) o.skeleton.dispose(); if (o.material?.fog === false || o.material?.isMeshPhongMaterial) { o.material.map?.dispose(); o.material.dispose(); } });
    this.wall.material.uniforms.shot.value?.dispose(); this.wall.material.dispose(); this.deep?.depthTexture.dispose(); this.deep?.dispose(); this.deep = null; this.lamp.shadow.dispose(); this.scene = null;
  }
  dispose() { this.clear(); this.gl.dispose(); this.gl.forceContextLoss(); }
}
const SMOKE_END = 70;
/** Ánh đèn của võ đài, dùng chung cho mọi chất liệu. */
function shine({ rim, lamps }) { U.uRim.value.set(rim); U.uFoot.value.set("#ffffff"); U.uCloud.value = 0; U.uN.value = lamps.length; U.uYard.value.set(1e3, 1e3, 0); for (let i = 0; i < LAMPS; i++) { const [x, y, z, r, q, e] = lamps[i] || [0, -99, 0, 1, "#000", 0]; U.uLamp.value[i].set(x, y, z, r); U.uGlow.value[i].set(q).multiplyScalar(e); } }

/* ── Chụp chân dung ── */
let studio; let rest = 0;
/** who: { look, nv, ao, color, school }, thế, khung hình. Trả về ảnh nền trong suốt. now: khung cảnh đang chạy, để trả lại ánh đèn của nó. */
function portrait(who, { pose: name, turn, w = 300, h = 300, y = 0.75, x = 0, tall = 2, scarf = true, sharp = 2 }, now) {
  if (!studio) { const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); gl.setClearColor(0, 0); studio = { gl, cam: new THREE.PerspectiveCamera(20, 1, 1, 60) }; }
  const { gl, cam } = studio; const scene = new THREE.Scene(); const s = new THREE.DirectionalLight("#fff3da", 2.8); s.position.set(-5, 10, 8); scene.add(s, new THREE.HemisphereLight("#dff1ff", "#8a7a90", 1.7)); shine({ rim: "#fff3da", lamps: [] });
  const o = fighter(who, who.color, who.school, { noscarf: !scarf }); pose(o, flatten({ ...POSE[name || STAND[who.school]], ...(turn ? { turn } : {}) }, who.school), -1); scene.add(o.root); o.root.updateMatrixWorld(true);
  for (const [k, hand] of [["prop", o.hn], ["off", o.hf]]) { const f = GARB[who.school][k]?.(); if (!f || (name === "nPhong" && k === "prop")) continue; compile(G(f), { sticker: true }).forEach(({ geo, mat, order }) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; hand.add(m); }); }
  light(o.root); cam.aspect = w / h; const d = tall / 2 / Math.tan((10 * PI) / 180); cam.position.set(x, y + Math.sin(0.07) * d, Math.cos(0.07) * d); cam.lookAt(x, y, 0); cam.updateProjectionMatrix(); gl.setPixelRatio(sharp); gl.setSize(w, h, false); gl.render(scene, cam);
  const url = gl.domElement.toDataURL("image/png"); scene.traverse((m) => { m.geometry?.dispose(); m.skeleton?.dispose(); }); if (now?.tone) shine(now.tone);
  clearTimeout(rest); rest = setTimeout(() => { studio?.gl.dispose(); studio?.gl.forceContextLoss(); studio = null; }, 5000); return url;
}
window.KGL_BOOM.VoScene = VoScene; window.KGL_BOOM.portrait = portrait;
export { HUES, VoScene, portrait };
