/*
 * Ba võ đài nhìn ngang của Võ Đài Loạn Đả. Mặt sàn chính ở độ cao 0, người đứng ở z = 0; chỗ các sàn khớp với ARENAS trong vo-config.js.
 * Mọi thứ đứng yên được vẽ một lần rồi chụp lại (vo-canh.js). Thứ nào chuyển động thì cho vào S.live và dời chỗ trong hàm trả về: (T giây, k) => …
 */
import * as THREE from "three";
import { MATS, G, INK, box, cap, compile, cone, cyl, disc, ext, geo, line, part, poly, slab, solid, sph, tex, tor } from "./boom-hinh.js";
import { D, T, any, land, seeded, setFinish, tint } from "./bit-ve.js";
import { U, earth, grain, light } from "./bit-sang.js";
import { at, FIVE, banana, basket, both, crate, house, jar, lamp, many, palm, stool, strand, tree } from "./bit-vat.js";
import { FX, spr } from "./vo-hieu.js";
setFinish(grain);
const flat = { bare: true }; const lit = { basic: true, bare: true };
const PI = Math.PI;

/** live: thứ này chuyển động, không chụp chung với nền. */
const add = (S, parts, { cast = true, live = false } = {}) => { const o = solid(compile(G(parts)).filter((p) => cast || p.mat !== MATS.ink)); o.traverse((m) => { if (m.isMesh && !(m.material instanceof THREE.ShaderMaterial)) { m.castShadow = cast; m.receiveShadow = true; } }); light(o); S.scene.add(o); if (live) S.live.push(o); return o; };
const dot = (S, ...a) => { const o = spr(...a); S.scene.add(o); return o; };
/** Phông trời vẽ tay, che kín phía sau. */
function sky(S, y0, y1, z, wide, draw) { const t = tex(2048, 1024, (x) => { draw(x, seeded(12)); grain(x, 2048, 1024, 0.16); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, y1 - y0), new THREE.MeshBasicMaterial({ map: t, fog: false })); m.position.set(0, (y0 + y1) / 2, z); m.renderOrder = -10; S.scene.add(m); S.sky = m; return m; }
const grad = (x, cs, h = 1024) => { const g = x.createLinearGradient(0, 0, 0, h); cs.forEach(([k, c]) => g.addColorStop(k, c)); x.fillStyle = g; x.fillRect(0, 0, 2048, 1024); };
/** Mây bông nhiều cụm, mặt trên sáng, mặt dưới ngả màu. */
const cloud = (x, r, X, Y, s, top, low, a = 1) => { x.save(); x.globalAlpha = a; const b = many(11, (i) => [X + (i - 5) * 30 * s + any(r, -8, 8) * s, Y - Math.sin((i / 10) * PI) * 58 * s * any(r, 0.6, 1.2), any(r, 34, 56) * s]); b.forEach(([a1, b1, q]) => D.blob(x, a1, b1 + 14 * s, q, q * 0.86, r, low)); b.forEach(([a1, b1, q]) => D.blob(x, a1 - 4 * s, b1, q * 0.94, q * 0.8, r, top)); b.slice(2, 8).forEach(([a1, b1, q]) => D.blob(x, a1 - 10 * s, b1 - 10 * s, q * 0.55, q * 0.42, r, tint(top, 0.6))); x.restore(); };
const ridge = (x, r, y, h, c, { step = 70, edge, round } = {}) => { x.beginPath(); x.moveTo(0, 1024); let Y = y; const pts = []; for (let X = -40; X <= 2100; X += step) { Y = y - Math.abs(Math.sin(X * 0.0031 + y) + Math.sin(X * 0.0083 + y * 2) * 0.5) * h * any(r, 0.75, 1.1); pts.push([X, Y]); } x.lineTo(-40, 1024); pts.forEach((p, i) => { if (round && i) { const q = pts[i - 1]; x.quadraticCurveTo(q[0], q[1], (q[0] + p[0]) / 2, (q[1] + p[1]) / 2); } else x.lineTo(...p); }); x.lineTo(2100, 1024); x.closePath(); x.fillStyle = c; x.fill(); if (edge) { x.save(); x.clip(); pts.forEach(([a, b], i) => { x.beginPath(); x.moveTo(a, b); x.lineTo(a + step * 0.9, b + h * 0.7); x.lineTo(a - step * 0.1, b + h * 0.9); x.fillStyle = edge; x.globalAlpha = 0.5; x.fill(); }); x.restore(); } };
/** Ván sàn: mặt trên nhìn hơi nghiêng, mép trước là tiết diện. */
const deck = (w, d, c, y = 0, x = 0, thick = 0.34, kind = "van") => [T(box(w, thick, d, 0.05), kind, c, [x, y - thick / 2, 0], w / 2.4, 1), T(box(w + 0.14, 0.13, 0.14, 0.04), "go", tint(c, -0.32), [x, y - 0.05, d / 2], w / 2, 0.4)];

/** Mặt đất trôi về sau: ảnh lật gương nối nhau nên không lộ mép. */
/** Mặt đất trôi: nắng chiếu đều nên màu sáng tính sẵn, mỗi điểm ảnh chỉ còn việc đọc hình. */
const flatten = (m) => { m.material = new THREE.MeshBasicMaterial({ map: m.material.map }); m.material.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = max(vec3(0.), mix(vec3(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722))), diffuseColor.rgb, 1.13));"); }; return m; };
/** Dải cảnh trôi ở xa: chiếu sáng một lần, chụp thành tấm hình trong suốt rồi chỉ việc cho trôi. o: { long, y0, y1, z, far }. */
function postcard(S, parts, { long, y0, y1, z, far }) {
  const o = add(S, parts, { cast: false }); const a = S.tilt * PI / 180; const [W, H] = [4096, Math.round((4096 * (y1 - y0)) / long)]; const mid = (y0 + y1) / 2;
  const to = new THREE.WebGLRenderTarget(W, H, { samples: 4, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const cam = new THREE.OrthographicCamera(-long / 2, long / 2, (y1 - y0) / 2, (y0 - y1) / 2, 1, 200); cam.position.set(0, mid + Math.sin(a) * far, z + Math.cos(a) * far); cam.lookAt(0, mid, z); cam.updateMatrixWorld();
  const card = new THREE.Mesh(new THREE.PlaneGeometry(long, y1 - y0), new THREE.MeshBasicMaterial({ map: to.texture, transparent: true, premultipliedAlpha: true, depthWrite: false, fog: false })); card.position.set(0, mid, z); card.rotation.x = -a; card.renderOrder = -5; card.material.addEventListener("dispose", () => to.dispose());
  S.later = (gl) => { const { scene } = S; const was = scene.children.map((q) => q.visible); scene.children.forEach((q) => { q.visible = q === o || !!q.isLight; }); const { r, g, b, k } = { ...gl.getClearColor(new THREE.Color()), k: gl.getClearAlpha() }; gl.setClearColor(0, 0); gl.setRenderTarget(to); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(null); gl.setClearColor(new THREE.Color(r, g, b), k); scene.children.forEach((q, i) => { q.visible = was[i]; }); scene.remove(o); o.traverse((m) => m.geometry?.dispose()); };
  const twin = card.clone(); S.scene.add(card, twin); S.live.push(card, twin); return (x) => { card.position.x = x; twin.position.x = x + long; };
}
const roll = (S, m, long) => { m.material.map.wrapS = THREE.MirroredRepeatWrapping; m.userData.long = long; S.scene.add(m); S.live.push(m); return m; };
/** Ánh nước lấp lánh, vẽ thêm lên trên mặt nước đã chụp. */
const shimmer = (c) => new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(c) } },
  vertexShader: "varying vec2 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}",
  fragmentShader: "varying vec2 p;uniform float t;uniform vec3 c;void main(){vec2 q=p*vec2(.75,1.5);float a=sin(q.x+t*.9+sin(q.y*1.3+t*.6)*1.4)*sin(q.y*1.7-t*.7+sin(q.x*.8-t*.5)*1.6);float b=sin(q.x*2.3-t*1.3+q.y)*sin(q.y*2.9+t);float k=smoothstep(.82,1.,a*.75+b*.4)*smoothstep(-46.,-8.,p.y);gl_FragColor=vec4(c*k*.55,k*.55);}" }));

/* ── Ghe ── */
const hull = (L, H, W, lift) => geo(`ghe${L},${H},${W},${lift}`, () => {
  const n = 28; const sec = [[-1, 0], [-0.86, -0.55], [-0.45, -1], [0.45, -1], [0.86, -0.55], [1, 0], [0.86, 0.02], [-0.86, 0.02]]; const P = []; const uv = []; const I = [];
  for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1; const a = Math.abs(t); const w = W / 2 * Math.sqrt(Math.max(0.012, 1 - a ** 3.2)); const y = lift * a ** 3; const h = H * (1 - 0.55 * a ** 4); sec.forEach(([z, q], k) => { P.push(t * L / 2, y + (q > 0 ? 0.02 : q * h), z * w); uv.push(i / n * L / 2.2, k / 5); }); }
  const m = sec.length; for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = i * m + k; const b = i * m + (k + 1) % m; I.push(a, a + m, b, b, a + m, b + m); }
  for (let k = 1; k < m - 1; k++) { I.push(0, k, k + 1); const e = n * m; I.push(e, e + k + 1, e + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I); g.computeVertexNormals(); return g; });
/** Mũi ghe sơn đỏ có mắt. */
const eye = (x, y, z, s, k) => [part(sph(1, 14), "#fff", [x, y, z, 0, k * 0.5, 0, [0.24 * s, 0.17 * s, 0.05]]), part(sph(1, 10), INK, [x + k * 0.03, y, z + 0.04, 0, k * 0.5, 0, [0.11 * s, 0.11 * s, 0.05]], flat), part(sph(0.03 * s, 6), "#fff", [x + 0.01, y + 0.04 * s, z + 0.1], flat)];
const boat = (L, H, W, lift, c, load) => G(T(hull(L, H, W, lift), "van", c, [0, 0, 0]), both((k) => T(hull(L * 1.002, H * 0.3, W * 1.04, lift), "go", tint(c, -0.35), [0, 0.03, 0])), load);
const fruit = (c, n = 9, r = 0.17) => many(n, (i) => part(sph(r, 10), i % 3 ? c : tint(c, 0.25), [((i % 5) - 2) * r * 1.7, Math.floor(i / 5) * r * 1.4, (i % 2) * r]));
const hoop = (w, h, d, c = "#c99a4a") => T(geo(`mui${w},${h},${d}`, () => new THREE.CylinderGeometry(h, h, w, 20, 4, true, -PI / 2 - 0.05, PI + 0.1).rotateZ(PI / 2).rotateX(PI / 2)), "dan", c, [0, 0, 0, 0, 0, 0, [1, 1, d / h]], 5, 6);

function cho(S) {
  sky(S, -14, 9.5, -70, 84, (x, r) => { grad(x, [[0, "#2f9be6"], [0.35, "#7fd0f5"], [0.62, "#ffe9b5"], [0.72, "#ffcf8a"], [1, "#d9a566"]]); D.glow(x, 1480, 560, 620, "#fff3c0", 0.95); disc(x, 1480, 560, 70, "#fffbe6"); [[260, 330, 1.9], [860, 210, 1.5], [1290, 330, 1.1], [1800, 260, 1.8], [560, 470, 1.0], [1700, 480, 1.2]].forEach(([a, b, s]) => cloud(x, r, a, b, s, "#ffffff", "#f5c9a0", 0.96)); ridge(x, r, 700, 70, "#8fbf9a", { round: true, step: 46 }); ridge(x, r, 740, 60, "#5fa27a", { round: true, step: 34 }); ridge(x, r, 772, 44, "#3f8a5e", { round: true, step: 26 }); });
  S.scene.fog = new THREE.Fog("#ffe2b8", 30, 92);
  const w = new THREE.Mesh(new THREE.PlaneGeometry(90, 90, 90, 60).rotateX(-PI / 2), earth(land(60, 60, 34, (x, r, a, b) => D.water(x, r, a, b, "#2f9f94", 420)), { gloss: 0.4, wet: "1.", lace: 1.3 })); w.position.set(0, -2.7, -24); w.receiveShadow = true; S.scene.add(w); U.uT.value = 3;
  const glint = shimmer("#ffffff"); glint.position.copy(w.position); glint.position.y += 0.02; S.scene.add(glint); S.live.push(glint);
  // Bờ xa: nhà sàn, dừa, chuối.
  add(S, [many(9, (i) => { const X = -26 + i * 6.4; const z = -30 - (i % 3) * 3; return [house(X, z, 4.2, 2.4, ["#f5d98a", "#bfe0d2", "#f2b8a0", "#e9e2c8"][i % 4], ["#b5563a", "#3f7f8a", "#a8683a"][i % 3], { y: -1.5 }), many(4, (k) => T(cyl(0.12, 0.12, 2, 7), "go", "#6a4a30", [X - 1.6 + k * 1.05, -2.1, z + 1.3]))]; }), many(15, (i) => palm(-27 + i * 4.1, -2, -33 - (i % 3) * 3, 1.9 + (i % 4) * 0.35, i)), many(8, (i) => at(-25 + i * 7, -2.4, -29, 0, 1.8, banana(0, 0, 1)))], { cast: false });
  // Ghe chở trái cây phía sau.
  const row = [[-9.2, -9, 5.4, "#a8552f", "#ff8a2b", "#e0457f"], [8.8, -8, 5.8, "#2f7f86", "#ffd23f", "#2aa6b8"], [-1.4, -15, 6.4, "#8a5a34", "#6cbf4a", "#ff8a2b"], [14.6, -16, 6, "#b5402f", "#ef4444", "#3fa34d"], [-16, -17, 6, "#3f6fa8", "#ffd23f", "#ef4444"]];
  add(S, row.map(([x, z, L, c, f, u]) => at(x, -2.05, z, 0.12, 1, boat(L, 0.75, 1.7, 0.75, c), both((k) => [0, 1].map((q) => at(k * (0.5 + q * 0.85), 0.1, 0.3, 0, 0.9, basket("#d9a55a", q ? tint(f, 0.2) : f)))), T(cyl(0.05, 0.06, 3.3, 7), "tre", "#d9b45a", [L * 0.3, 1.6, -0.2]), many(3, (i) => part(sph(0.2, 9), [f, "#6cbf4a", "#ffd23f"][i], [L * 0.3, 3.1 - i * 0.42, 0.05])), at(-L * 0.28, 0.1, 0, 0, 1, hoop(1.5, 0.72, 0.7)), T(cyl(0.72, 0.72, 0.06, 20), "soc", u, [-L * 0.28 + 0.8, 0.1, 0, 0, 0, PI / 2], 2, 1))), { cast: false });
  // Võ đài: ghe lớn, hai mũi cong có mắt.
  const c = "#c2703a";
  add(S, [at(0, -0.36, 0, 0, 1, T(hull(19.4, 1.9, 3.5, 1.35), "van", c, [0, 0, 0]), T(hull(19.46, 0.42, 3.62, 1.35), "go", "#c8262f", [0, 0.06, 0]), T(hull(19.44, 1.02, 3.57, 1.35), "van", "#2f8f86", [0, 0, 0])), deck(13.6, 2.7, "#d79a55"), both((k) => eye(k * 7.9, -0.55, 1.3, 1.7, k)),
    many(9, (i) => [T(tor(0.36, 0.13), "vo", "#2b2f3a", [-6 + i * 1.5, -0.98, 1.72], 4, 1), part(cyl(0.02, 0.02, 0.5, 5), "#e8d9b0", [-6 + i * 1.5, -0.5, 1.72], flat)])]);
  // Sàn tre hai bên và sàn cao ở giữa.
  const rack = (x, y, w, col) => [deck(w, 1.9, "#e0ae62", y, x, 0.22), many(Math.round(w / 0.42), (i) => part(ext("rua", poly([[-0.2, 0.12], [0.2, 0.12], [0.2, -0.1], [0, -0.24], [-0.2, -0.1]]), 0.02, 0.008), i % 2 ? "#ffffff" : col, [x - w / 2 + 0.21 + i * 0.42, y - 0.3, 0.98], flat))];
  add(S, [rack(-5.2, 1.95, 4.0, "#e0342f"), rack(5.2, 1.95, 4.0, "#1f8fd0"), rack(0, 3.75, 3.8, "#f0a81f"),
    [-6.95, -3.4, 3.4, 6.95].map((x) => T(cyl(0.075, 0.09, x < 0 ? 4.6 : 4.6, 9), "tre", "#d9b45a", [x, 1.6 + (Math.abs(x) < 4 ? 0.9 : 0), -0.8], 1, 2)), both((k) => part(cyl(0.025, 0.025, 2.1, 5), "#f0e0b0", [k * 2.6, 4.35, -0.6, 0, 0, k * 1.05], flat)),
    at(-3.9, 1.95, -0.62, 0, 0.62, basket("#d9a55a", "#ff8a2b")), at(6.3, 1.95, -0.62, 0, 0.62, basket("#d9a55a", "#ffd23f")), at(-6.4, 0, -0.95, 0, 0.72, jar()), at(6.4, 0, -0.9, 0, 0.75, basket("#d9a55a", "#6cbf4a")), at(5.6, 0, -1.05, 0, 0.62, basket("#d9a55a", "#ef4444")), at(-0.2, 0, -1.02, 0, 0.8, crate()), lamp(-3.45, 3.3, -0.55, 0.6, "#ff5a4a"), lamp(3.45, 3.3, -0.55, 0.6, "#ffb52e"), strand(-3.4, -0.8, 3.4, -0.8, 3.35, 9, 0.35, FIVE)]);
  // Bọt nước quanh thân ghe và lục bình.
  add(S, many(11, (i) => at(-11 + i * 2.3, -2.62, 2.2 + (i % 3) * 0.7, i, 0.7, many(5, (k) => T(sph(1, 9), "la", k % 2 ? "#4fbf5a" : "#36a050", [Math.cos(k * 1.26) * 0.3, 0.1, Math.sin(k * 1.26) * 0.3, 0, -k, 0.5, [0.32, 0.08, 0.24]], 2, 1)), part(cone(0.12, 0.4, 7), "#b98af0", [0, 0.4, 0]))));
  for (let i = 0; i < 11; i++) (dot(S, FX.mo("#ffffff", 0.55), -8.7 + i * 1.75, -2.35, 1.9, 2.6, 0.42, 0, 3));
  S.sun({ c: "#ffe2ad", k: 3.0, at: [7, 11, 9], sky: "#d6f1ff", ground: "#c08a5a", amb: 1.55 });
  return (T) => { glint.material.uniforms.t.value = T; };
}

/* ── Mái đình ── */
/** Mái ngói nhìn từ trước: mặt dốc lợp ngói, bờ nóc, hai đầu đao cong. x, y: giữa bờ nóc. */
const temple = (x, y, w, drop, { holes = [], c = "#b8492f", tail = 1 } = {}) => {
  const L = Math.hypot(drop, 1.3); const a = Math.atan2(1.3, drop); const n = Math.round(w / 0.42);
  return [T(box(w, 0.3, 0.95, 0.08), "tang", "#c9b89a", [x, y - 0.15, 0], w / 2, 0.5), T(box(w + 0.1, 0.1, 1.04, 0.04), "ngoi", tint(c, -0.15), [x, y - 0.32, 0], w / 1.2, 1),
    T(box(w + 0.7, L, 0.12, 0.03), "ngoi", c, [x, y - 0.36 - drop / 2, 0.45 + 0.65, -a, 0, 0], w / 2.1, L / 1.9),
    many(n, (i) => { const X = x - (w + 0.4) / 2 + ((i + 0.5) * (w + 0.4)) / n; return [T(cyl(0.085, 0.085, L, 8), "ngoi", tint(c, i % 2 ? -0.12 : 0.05), [X, y - 0.33 - drop / 2, 0.5 + 0.68, -a, 0, 0], 1, 4), part(cyl(0.12, 0.12, 0.06, 12), "#e8b04a", [X, y - 0.36 - drop, 0.5 + 1.36, PI / 2 - 0.1])]; }),
    holes.map(([hx, hy]) => [part(sph(1, 7), "#1a0f18", [x + hx, y - 0.36 - hy, 0.6 + hy * 1.3 / drop, -a, 0, 0.3, [0.42, 0.34, 0.08]]), part(box(0.7, 0.07, 0.05, 0.02), "#6a3f26", [x + hx, y - 0.36 - hy, 0.7 + hy * 1.3 / drop, -a, 0, 0.1], flat)]),
    both((k) => [many(5, (i) => T(box(0.5, 0.26 - i * 0.03, 0.4 - i * 0.04, 0.06), "tang", "#d8c7a4", [x + k * (w / 2 + 0.1 + i * 0.3) * 1, y - 0.18 + i * i * 0.075 * tail, 0, 0, 0, k * i * 0.24])), part(cone(0.13, 0.5, 8), "#e8b04a", [x + k * (w / 2 + 1.5), y + 1.3 * tail, 0, 0, 0, -k * 0.2])])];
};
const pillar = (x, y0, y1, z, r = 0.2) => [T(cyl(r, r, y1 - y0, 14), "go", "#b3262b", [x, (y0 + y1) / 2, z], 1, 2), part(cyl(r * 1.25, r * 1.25, 0.16, 14), "#e8b04a", [x, y1 - 0.1, z])];
function dinh(S) {
  sky(S, -17, 10, -70, 84, (x, r) => { grad(x, [[0, "#0d1546"], [0.4, "#2a2f86"], [0.66, "#7a4f9e"], [0.8, "#d97f8c"], [1, "#2a2350"]]); for (let i = 0; i < 240; i++) { x.globalAlpha = any(r, 0.3, 1); disc(x, r() * 2048, r() * 620, any(r, 0.8, 2.8), "#fff"); } x.globalAlpha = 1;
    D.glow(x, 1010, 395, 640, "#ffe9b8", 0.75); x.save(); x.translate(1010, 395); x.scale(0.64, 1); x.translate(-1010, -395); disc(x, 1010, 395, 232, "#fff0c4"); x.beginPath(); x.arc(1010, 395, 232, 0, 7); x.clip(); [[930, 330, 58], [1090, 300, 40], [1060, 450, 76], [900, 480, 36], [1160, 420, 30], [1000, 240, 28]].forEach(([a, b, q]) => D.blob(x, a, b, q, q * 0.8, r, "#efd596")); D.glow(x, 1130, 520, 260, "#d9a86a", 0.5); x.restore();
    [[300, 520, 1.9], [760, 600, 1.4], [1420, 560, 1.7], [1850, 470, 1.6], [1130, 640, 1.1], [90, 330, 1.0], [1640, 250, 0.9]].forEach(([a, b, s]) => cloud(x, r, a, b, s, "#8f6fc0", "#4a3f8c", 0.9)); ridge(x, r, 780, 150, "#3a2f78", { round: true, step: 90 }); ridge(x, r, 830, 110, "#2a2560", { round: true, step: 70 }); });
  S.scene.fog = new THREE.Fog("#5a4a9c", 32, 74);
  add(S, [many(11, (i) => { const X = -27 + i * 5.4 + (i % 2); const z = -24 - (i % 3) * 5; return house(X, z, 4.4, 2.6, ["#c9a26a", "#a87f8c", "#8f9ab8"][i % 3], ["#8a3f38", "#4a4a7a", "#7a4a3a"][i % 3], { y: -5.8 + (i % 3) * 0.6, win: "#ffd76a" }); }), many(9, (i) => tree(-26 + i * 6.5, -21 - (i % 2) * 9, 2.4, "la", "#35705a", -6))], { cast: false });
  add(S, [temple(0, 0, 15.4, 1.55, { holes: [[-1.9, 0.75], [4.9, 1.0]] }), T(slab(15.2, 0.5, 0.5), "go", "#8a2a24", [0, -2.2, 1.35], 5, 0.5), many(16, (i) => part(sph(0.1, 8), "#e8b04a", [-7.12 + i * 0.95, -2.2, 1.62], flat)), [-7, -2.4, 2.4, 7].map((x) => pillar(x, -6, -2.3, 1.1, 0.27)), many(3, (i) => [T(slab(3.9, 3.4, 0.2), "van", "#6a2f2a", [-4.75 + i * 4.75, -4.4, 0.3], 1.2, 1.4), many(6, (k) => part(box(0.34, 0.5, 0.05, 0.02), "#ffc65a", [-4.75 + i * 4.75 - 0.95 + (k % 3) * 0.95, -3.3 - Math.floor(k / 3) * 0.75, 0.45], lit))]),
    temple(-5.2, 2.45, 3.4, 0.36, { c: "#3f8f86", tail: 0.55 }), temple(5.2, 2.45, 3.4, 0.36, { c: "#3f8f86", tail: 0.55 }), both((k) => both((q) => pillar(k * 5.2 + q * 1.3, 0, 2.1, -0.5, 0.11))), temple(0, 4.35, 3.1, 0.4, { c: "#c08a2a", tail: 0.5 }), both((q) => pillar(q * 1.25, 0, 4.0, -0.7, 0.11)),
    part(sph(0.26, 14), "#ffe08a", [0, 1.35, -0.75], { basic: true }), many(8, (i) => part(cone(0.07, 0.24, 6), "#ff9a3a", [Math.cos(i * 0.785) * 0.38, 1.35 + Math.sin(i * 0.785) * 0.38, -0.75, 0, 0, i * 0.785 - PI / 2], lit)),
    [[-7, 1.35], [7, 1.35], [-3.4, 1.35], [3.4, 1.35]].map(([x, y], i) => lamp(x, y, 0.35, 0.62, i % 2 ? "#ffb52e" : "#ff5a3a")), [-4.9, 0, 4.9].map((x, i) => lamp(x, -2.95, 1.7, 0.75, i === 1 ? "#ffb52e" : "#ff5a3a"))]);
  const low = new THREE.Mesh(new THREE.PlaneGeometry(90, 70).rotateX(-PI / 2), earth(land(60, 46, 24, (x, r, a, b) => { D.grass(x, r, a, b, "#2f4f7a", 900); }), {})); low.position.set(0, -6.2, -33); S.scene.add(low);
  // Đèn trời bay lên chầm chậm.
  const sky9 = many(9, (i) => { const o = add(S, part(cyl(0.34, 0.26, 0.7, 10), "#ffb04a", [0, 0, 0], { basic: true }), { cast: false, live: true }); const g = spr(FX.hao("#ffa040"), 0, 0, 0.3, 2.4); S.scene.add(g); S.live.push(g); return [o, g, -11 + i * 2.8, 2.4 + ((i * 7) % 5) * 1.35, -9 - (i % 3) * 3, i]; });
  [[-7, 1.35], [7, 1.35], [-3.4, 1.35], [3.4, 1.35], [-4.9, -2.95], [4.9, -2.95], [0, -2.95]].forEach(([x, y], i) => (dot(S, FX.hao(i % 2 ? "#ff9a3a" : "#ff6a4a"), x, y, y < 0 ? 2.1 : -0.2, 2.1, 2.1, 0, 4)));
  for (let i = 0; i < 7; i++) (dot(S, FX.mo("#b9a0e8", 0.5), -12 + i * 4, -4.9, 3 + (i % 2), 9, 2.4, 0, 30));
  S.sun({ c: "#cfd8ff", k: 2.1, at: [-3, 9, 9], sky: "#a9b4ff", ground: "#ff9a6a", amb: 1.55, rim: "#ffe6b0", lamps: [[-7, 1, 1.4, 5, "#ff8a3a", 1.1], [7, 1, 1.4, 5, "#ff8a3a", 1.1], [0, 1.4, 0.6, 4.5, "#ffd060", 0.8], [0, -3, 2.6, 5, "#ffb050", 1.0], [-4.9, -3, 2.6, 4.5, "#ff7a4a", 1.0], [4.9, -3, 2.6, 4.5, "#ff7a4a", 1.0]] });
  return (T) => sky9.forEach(([o, g, x, y, z, i]) => { const Y = 1.6 + ((y + T * 0.16) % 7.4); const X = x + Math.sin(T * 0.4 + i) * 0.3; o.position.set(X, Y, z); o.scale.setScalar(0.85 * Math.min(1, (Y - 1.4) * 1.2, (9 - Y) * 1.2)); g.position.set(X, Y, z + 0.4); g.scale.setScalar(o.scale.x * (2.7 + Math.sin(T * 3 + i) * 0.15)); });
}

/* ── Xe khách ── */
const words = (w, h, t, bg, fg, font) => tex(w, h, (x) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = font; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(t, w / 2, h / 2 + 4); });
const paint = (t) => new THREE.MeshBasicMaterial({ map: t });
const bag = (c, w = 1, h = 0.7) => G(T(box(w, h, 0.7, 0.12), "tho", c, [0, h / 2, 0], 0.9, 0.7), part(tor(0.14, 0.035, PI), tint(c, -0.4), [0, h, 0]));
function xe(S) {
  sky(S, -14, 11, -80, 90, (x, r) => { grad(x, [[0, "#1f7fe0"], [0.45, "#6cc6f8"], [0.74, "#e6f7ff"], [1, "#cfeccb"]]); D.glow(x, 420, 210, 480, "#fff6c8", 0.9); disc(x, 420, 210, 60, "#fffdf0"); [[760, 260, 2.1], [1360, 190, 1.6], [1840, 330, 2.0], [180, 430, 1.4], [1120, 420, 1.2]].forEach(([a, b, s]) => cloud(x, r, a, b, s, "#ffffff", "#b9d8ee")); ridge(x, r, 720, 330, "#86a9cf", { step: 120, edge: "#a9c6e2" }); ridge(x, r, 770, 210, "#5f93a8", { step: 96, edge: "#7fb3ba" }); ridge(x, r, 800, 90, "#4f9a6a", { round: true, step: 60 }); });
  S.scene.fog = new THREE.Fog("#d5eef8", 32, 96);
  const field = roll(S, new THREE.Mesh(new THREE.PlaneGeometry(100, 62).rotateX(-PI / 2), earth(land(60, 40, 40, (x, r, a, b) => { D.grass(x, r, a, b, "#8fcf3f", 2600); for (let i = 0; i < 9; i++) { const y = -18 + i * 3.6; D.trail(x, r, [[-30, y], [0, y + any(r, -0.5, 0.5)], [30, y]], 0.32, "#b98a4a"); } for (let i = 0; i < 8; i++) { x.fillStyle = "rgba(120,200,225,.75)"; x.fillRect(any(r, -28, 24), -17.6 + (i % 8) * 3.6, any(r, 3, 7), 2.6); } }), { gloss: 0.08 })), 100); field.position.set(0, -3.8, -34); flatten(field);
  const road = roll(S, new THREE.Mesh(new THREE.PlaneGeometry(60, 9).rotateX(-PI / 2), earth(land(60, 9, 60, (x, r, a, b) => { D.fill(x, a, b, "#5a6072"); D.mottle(x, r, a, b, "#5a6072", 220, 0.5, 0.1, 1.5); for (let i = 0; i < 160; i++) { const X = any(r, -a, a); const Y = any(r, -b, b); D.line(x, [[X, Y], [X + any(r, 1, 4), Y]], r() < 0.5 ? "rgba(255,255,255,.12)" : "rgba(10,14,30,.18)", 0.05); } for (let i = 0; i < 14; i++) { x.fillStyle = "#ffe9a0"; x.fillRect(-30 + i * 4.4, 1.6, 2.6, 0.22); } x.fillStyle = "#f4f6ff"; x.fillRect(-30, -4.1, 60, 0.18); }), { gloss: 0.05 })), 60); road.position.set(0, -3.75, -0.5); flatten(road);
  // Cảnh ven đường: một dải dài 64, vẽ hai lần nối đuôi nhau rồi trôi về sau.
  const trees = postcard(S, [many(8, (i) => tree(-28 + i * 8, -15 - (i % 3) * 5, 2.0, "la", ["#4fae4a", "#7bbf3f", "#3f9a5a"][i % 3], -3.6)), many(3, (i) => house(-17 + i * 17, -21, 4.6, 2.6, ["#f5d98a", "#f2b8a0", "#bfe0d2"][i], ["#b5563a", "#3f7f8a", "#a8683a"][i], { y: -3.6 }))], { long: 64, y0: -4.4, y1: 3.6, z: -19.5, far: 46 });
  const strip = add(S, [many(16, (i) => [T(cyl(0.1, 0.1, 1, 8), "tang", "#ffffff", [-30 + i * 4, -3.2, -5.4]), part(cyl(0.105, 0.105, 0.24, 8), "#ef4444", [-30 + i * 4, -2.85, -5.4], flat)]), many(3, (i) => [T(cyl(0.12, 0.15, 7.6, 9), "tang", "#a7a39a", [-21 + i * 21.33, -0.2, -7]), T(box(1.9, 0.14, 0.14, 0.03), "go", "#8a5a34", [-21 + i * 21.33, 3.1, -7])]), [2.95, 3.25].map((y) => part(cyl(0.02, 0.02, 64, 4), "#2b3040", [0, y, -7, 0, 0, PI / 2], flat))], { cast: false, live: true });
  const twin = strip.clone(); S.scene.add(twin); S.live.push(twin);
  const B = "#ffb81f";
  const win = (x) => [part(box(1.2, 0.92, 0.08, 0.08), "#24324f", [x, -1.12, 1.33]), part(box(1.08, 0.8, 0.04, 0.06), "#8fd8ff", [x, -1.12, 1.37], flat), part(ext("lap", poly([[-0.3, -0.38], [-0.06, -0.38], [0.24, 0.38], [0, 0.38]]), 0.01, 0.004), "#e4f7ff", [x + 0.1, -1.12, 1.4], flat), part(box(1.08, 0.05, 0.05, 0.01), "#24324f", [x, -0.92, 1.4], flat)];
  add(S, [T(box(16.4, 2.9, 2.6, 0.32), "thep", B, [0, -1.72, 0], 6, 1), T(box(16.44, 0.5, 2.66, 0.1), "thep", "#e02f38", [0, -2.1, 0], 8, 0.4), T(box(16.44, 0.16, 2.68, 0.05), "thep", "#ffffff", [0, -1.76, 0], 8, 0.2), T(box(16.2, 0.22, 2.5, 0.08), "ton", "#e9eef6", [0, -0.12, 0], 6, 1), many(8, (i) => win(-7.1 + i * 1.42)), part(box(1.05, 1.95, 0.08, 0.06), "#c9861a", [5.0, -1.75, 1.33]), part(box(0.85, 0.95, 0.05, 0.05), "#8fd8ff", [5.0, -1.18, 1.38]), part(box(1.35, 1.05, 0.08, 0.1), "#24324f", [7.1, -1.1, 1.33]), part(box(1.2, 0.9, 0.05, 0.08), "#8fd8ff", [7.1, -1.1, 1.38], flat), part(sph(0.3, 14), "#fff6c0", [8.15, -2.4, 0.85], { basic: true }), T(box(0.5, 0.4, 2.7, 0.08), "thep", "#8b93a8", [8.15, -3.0, 0]), T(box(0.5, 0.4, 2.7, 0.08), "thep", "#8b93a8", [-8.15, -3.0, 0]),
    // Giá hành lý trên nóc.
    many(14, (i) => T(cyl(0.045, 0.045, 0.62, 7), "thep", "#dfe6ee", [-7.8 + i * 1.2, 0.28, -1.05])), T(cyl(0.05, 0.05, 15.6, 8), "thep", "#dfe6ee", [0, 0.58, -1.05, 0, 0, PI / 2]), many(14, (i) => T(cyl(0.045, 0.045, 0.2, 7), "thep", "#dfe6ee", [-7.8 + i * 1.2, -0.02, 1.2])),
    // Chồng hành lý: bục bên trái, bục bên phải.
    at(-6.1, 0, -0.82, 0, 1, bag("#c8202a", 1.8, 0.85)), at(-4.4, 0, -0.82, 0, 1, bag("#1f8f86", 1.5, 0.85)), at(-5.25, 0.85, -0.82, 0, 1, bag("#d97a1f", 2.1, 0.75)), deck(4.0, 1.7, "#d79a55", 1.86, -5.2, 0.2), at(4.5, 0, -0.82, 0, 1.12, crate("#b9834a")), at(5.85, 0, -0.82, 0, 1.12, crate("#c99a5c")), at(5.2, 0.96, -0.82, 0, 0.92, crate("#a9743f")), deck(3.9, 1.7, "#d79a55", 1.86, 5.2, 0.2), at(0.2, 0, -0.75, 0, 0.95, basket("#d9a55a", "#ffd23f")), at(-1.0, 0, -0.75, 0, 0.8, stool("#2f8fe0")), at(1.2, 0, -0.75, 0, 0.7, jar())]);
  // Bốn bánh xe quay tít.
  const wheels = [-5.6, 6.0].map((x) => { const o = add(S, [T(cyl(0.72, 0.72, 0.5, 26), "vo", "#2b2f3a", [0, 0, 0, PI / 2], 6, 1), T(cyl(0.36, 0.36, 0.54, 18), "thep", "#dfe6ee", [0, 0, 0, PI / 2]), many(6, (i) => part(sph(0.06, 6), "#5a628c", [Math.cos(i * 1.05) * 0.22, Math.sin(i * 1.05) * 0.22, 0.28], flat))], { live: true }); o.position.set(x, -3.05, 1.12); return o; });
  // Biển báo quét ngang nóc xe.
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.3), paint(words(560, 208, "ĐÀ LẠT 12 km", "#0f7a4a", "#ffffff", "800 62px 'Be Vietnam Pro'"))); sign.position.set(0, 3.9, 0.42);
  const board = add(S, [T(box(3.8, 1.6, 0.2, 0.08), "thep", "#ffffff", [0, 3.9, 0.28], 2, 1), T(cyl(0.13, 0.13, 9, 9), "thep", "#a7b0c0", [1.0, 0.2, 0.1])], { cast: false, live: true }); board.add(sign);
  const name = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.44), paint(words(1100, 100, "CHUYẾN XE BÃO TÁP", "#e02f38", "#fff3b0", "78px Bangers,'Be Vietnam Pro'"))); name.position.set(-1.3, -2.1, 1.36); S.scene.add(name);
  const q = seeded(5); const rush = many(22, (i) => { const o = spr(FX.vut("#ffffff", false), 0, any(q, -3.4, 6), any(q, -4, -1.2), any(q, 2, 5), any(q, 0.05, 0.13), PI, 6); S.scene.add(o); S.live.push(o); return [o, any(q, 0, 40), any(q, 0.9, 1.6)]; });
  const dust = many(6, (i) => { const o = spr(FX.khoi("#e9e4da", 5), 0, 0, 1.4, 1); S.scene.add(o); S.live.push(o); return o; });
  S.sun({ c: "#fff0cf", k: 2.9, at: [-6, 11, 9], sky: "#d6efff", ground: "#9fbf6a", amb: 1.55 });
  return (T, { sign: X }) => {
    const far = T * 15; for (const m of [field, road]) m.material.map.offset.x = (far / m.userData.long) % 2;
    strip.position.x = -(far % 64); trees(strip.position.x); twin.position.x = strip.position.x + 64; wheels.forEach((o) => { o.rotation.z = -far / 0.72; });
    rush.forEach(([o, at, v]) => { o.position.x = 18 - ((at + far * v) % 36); }); dust.forEach((o, i) => { const k = (T * 1.3 + i / 6) % 1; o.position.set(-8.2 - k * 4.4, -3.2 + k * 0.9, 1.4); o.scale.setScalar(0.5 + k * 1.3); o.visible = k < 0.96; });
    board.visible = X !== null; if (X !== null) board.position.x = X;
  };
}
export const YARD = { cho, dinh, xe };
