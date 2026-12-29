/*
 * Đồ nghề dựng hình của Đặt Boom: khối cơ bản, chất liệu truyện tranh, viền đen, và compile() gộp nhiều khối thành vài mảnh cho nhẹ.
 * boom-canh.js (nhân vật, bom, lửa) và boom-map.js (các bản đồ) cùng dùng.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const INK = "#0a0d18";

/* ── Hình khối cơ bản, dùng lại cho nhẹ ── */
const memo = {};
const geo = (k, f) => memo[k] || (memo[k] = f());
const box = (w, h, d, r = 0.06) => geo(`b${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 1, r));
const slab = (w, h, d) => geo(`h${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const sph = (r, a = 12) => geo(`s${r},${a}`, () => new THREE.SphereGeometry(r, a, Math.ceil(a * 0.7)));
const cyl = (a, b, h, n = 20) => geo(`c${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
const cone = (r, h, n = 12) => geo(`k${r},${h},${n}`, () => new THREE.ConeGeometry(r, h, n));
const cap = (r, h) => geo(`p${r},${h}`, () => new THREE.CapsuleGeometry(r, h, 4, 10));
const tor = (r, t, arc = Math.PI * 2) => geo(`t${r},${t},${arc}`, () => new THREE.TorusGeometry(r, t, 6, 20, arc));
const dome = (r, to = 1.42) => geo(`d${r},${to}`, () => new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, to));
const bowl = (k, pts) => geo(`l${k}`, () => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getPoints(10), 24));
const patch = (r, half, top, tall) => geo(`f${r},${half},${top}`, () => new THREE.SphereGeometry(r, 16, 16, Math.PI / 2 - half, half * 2, top, tall));
const ext = (k, shape, d = 0.12, b = 0.035) => geo(`e${k}`, () => { const g = new THREE.ExtrudeGeometry(shape(), { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 8 }); g.center(); return g; });
const poly = (pts) => () => new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
const bolt = poly([[0.05, 0.3], [-0.18, -0.02], [-0.02, -0.02], [-0.08, -0.3], [0.18, 0.06], [0.03, 0.06], [0.13, 0.3]]);
const flame = () => { const s = new THREE.Shape(); s.moveTo(0, 0.34); s.bezierCurveTo(0.06, 0.14, 0.26, 0.06, 0.22, -0.12); s.bezierCurveTo(0.19, -0.32, -0.19, -0.32, -0.22, -0.12); s.bezierCurveTo(-0.24, 0, -0.14, 0.06, -0.13, 0.16); s.bezierCurveTo(-0.05, 0.1, -0.04, 0.2, 0, 0.34); return s; };
const shield = () => { const s = new THREE.Shape(); s.moveTo(0, 0.28); s.quadraticCurveTo(0.12, 0.2, 0.24, 0.2); s.quadraticCurveTo(0.26, -0.12, 0, -0.3); s.quadraticCurveTo(-0.26, -0.12, -0.24, 0.2); s.quadraticCurveTo(-0.12, 0.2, 0, 0.28); return s; };
const drill = poly([[0, 0.34], [0.2, 0.04], [0.09, 0.04], [0.09, -0.3], [-0.09, -0.3], [-0.09, 0.04], [-0.2, 0.04]]);
const star = poly(Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8; const r = i % 2 ? 0.07 : 0.18; return [Math.cos(a) * r, Math.sin(a) * r]; }));

/* ── Vẽ bề mặt ── */
function tex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.lineJoin = x.lineCap = "round"; draw(x);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const disc = (x, X, Y, r, f, s, w) => { x.beginPath(); x.arc(X, Y, r, 0, 7); if (f) { x.fillStyle = f; x.fill(); } if (s) { x.strokeStyle = s; x.lineWidth = w; x.stroke(); } };
const line = (x, pts, s, w) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.strokeStyle = s; x.lineWidth = w; x.stroke(); };
/* ── Chất liệu ── */
const ramp = new THREE.DataTexture(new Uint8Array([165, 165, 255, 255]), 4, 1, THREE.RedFormat); ramp.needsUpdate = true;
const toon = (o = {}) => new THREE.MeshToonMaterial({ gradientMap: ramp, ...o });
/** Viền đen: vẽ mặt trong của một bản phình ra. union: các khối chồng nhau chỉ có một đường viền chung. */
const hull = (th, col, union) => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: !union, uniforms: { th: { value: th }, c: { value: new THREE.Color(col).convertLinearToSRGB() } },
  vertexShader: "#include <skinning_pars_vertex>\nuniform float th;void main(){vec4 p=vec4(position,1.);vec3 n=normal;\n#ifdef USE_SKINNING\nmat4 b=bindMatrixInverse*getBoneMatrix(skinIndex.x)*bindMatrix;p=b*p;n=mat3(b)*n;\n#endif\n#ifdef USE_INSTANCING\np=instanceMatrix*p;n=mat3(instanceMatrix)*n;\n#endif\nvec4 m=modelViewMatrix*p;m.xyz+=normalize(normalMatrix*n)*th;gl_Position=projectionMatrix*m;}",
  fragmentShader: "uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);}",
});
const MATS = {
  toon: toon({ vertexColors: true }), flat: new THREE.MeshBasicMaterial({ vertexColors: true }),
  ink: hull(0.032, INK), union: hull(0.042, INK, true), white: hull(0.082, "#ffffff", true),
};

/* ── Dựng và gộp ── */
/** o: map ảnh bề mặt, basic không bóng, bare không viền, decal hình dán lên mặt. */
function part(g, color, [x, y, z, rx = 0, ry = 0, rz = 0, s = 1], o = {}) {
  const m = new THREE.Object3D();
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); if (Array.isArray(s)) m.scale.set(...s); else m.scale.setScalar(s);
  m.bit = { g, color, o };
  return m;
}
const G = (...a) => { const g = new THREE.Group(); a.flat(9).forEach((x) => x && g.add(x)); return g; };
const tidy = (g) => (g.index ? g : mergeVertices(g, 1e-4));
/** Gộp cả nhóm thành vài mảnh, mỗi mảnh một chất liệu. Trả về [{ geo, mat, order }]. */
function compile(group, { sticker } = {}) {
  group.updateMatrixWorld(true);
  const bins = new Map();
  const put = (mat, order, g) => { const b = bins.get(mat) || { mat, order, list: [] }; b.list.push(g); bins.set(mat, b); };
  group.traverse((n) => {
    if (!n.bit) return;
    const { g, color, o } = n.bit;
    const base = tidy(g).clone().applyMatrix4(n.matrixWorld);
    const top = sticker ? 2 : 0;
    const bare = (x) => { const c = new THREE.BufferGeometry(); c.setAttribute("position", x.attributes.position); c.setIndex(x.index); const w = mergeVertices(c, 1e-3); w.computeVertexNormals(); return w; };
    if (o.map) {
      const maps = Array.isArray(o.map) ? o.map : null; // [ảnh bốn mặt bên, ảnh mặt trên]
      if (!maps) { base.clearGroups(); put(o.map, o.decal ? top + 1 : top, base); } else {
        const src = g.clone().applyMatrix4(n.matrixWorld); // hộp chưa gộp đỉnh, sáu mặt là sáu đoạn liền nhau
        for (const [mat, faces] of [[maps[0], [0, 1, 4, 5]], [maps[1], [2, 3]]]) {
          const all = faces.map((f) => { const { start, count } = src.groups[f]; const c = new THREE.BufferGeometry(); for (const k of ["position", "normal", "uv"]) { const a = src.attributes[k]; c.setAttribute(k, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize)); } return c; });
          put(mat, top, tidy(mergeGeometries(all)));
        }
      }
    } else {
      const c = new THREE.Color(color); const n3 = base.attributes.position.count; const a = new Float32Array(n3 * 3);
      for (let i = 0; i < n3; i++) c.toArray(a, i * 3);
      base.setAttribute("color", new THREE.BufferAttribute(a, 3)); base.deleteAttribute("uv"); base.clearGroups();
      put(o.basic ? MATS.flat : MATS.toon, top, base);
    }
    if (!o.bare && !o.decal) { const h = bare(base); put(MATS.ink, top, h); if (sticker) put(MATS.white, 1, h); }
  });
  return [...bins.values()].map(({ mat, order, list }) => ({ mat, order, geo: list.length > 1 ? mergeGeometries(list) : list[0] }));
}
const solid = (parts) => { const g = new THREE.Group(); parts.forEach(({ geo: x, mat, order }) => { const m = new THREE.Mesh(x, mat); m.renderOrder = order; g.add(m); }); return g; };
/** Nhiều khúc cử động được (mỗi khúc là một Bone cùng các mảnh của nó) gộp thành vài lần vẽ: mỗi chất liệu một lần cho cả người. */
function jointed(limbs) {
  const bins = new Map();
  limbs.forEach(({ parts }, i) => parts.forEach(({ geo: g, mat, order }) => {
    const n = g.attributes.position.count; const c = g.clone(); const at = new Uint8Array(n * 4); const w = new Float32Array(n * 4); for (let k = 0; k < n; k++) { at[k * 4] = i; w[k * 4] = 1; }
    c.setAttribute("skinIndex", new THREE.BufferAttribute(at, 4)); c.setAttribute("skinWeight", new THREE.BufferAttribute(w, 4)); c.clearGroups();
    const b = bins.get(mat) || { order, list: [] }; b.list.push(c); bins.set(mat, b);
  }));
  const bones = new THREE.Skeleton(limbs.map((x) => x.bone), limbs.map(() => new THREE.Matrix4())); // hình của mỗi khúc đã nằm sẵn trong hệ của khúc đó
  return [...bins].map(([mat, { order, list }]) => { const m = new THREE.SkinnedMesh(list.length > 1 ? mergeGeometries(list) : list[0], mat); m.renderOrder = order; m.frustumCulled = false; m.bind(bones, new THREE.Matrix4()); return m; });
}
/** Mọi người trong sân dùng chung một bảng khớp xương: mỗi khung chỉ gửi sang bộ vẽ một lần thay vì mỗi người một lần. */
function crew(roots) {
  const all = []; const skins = [];
  roots.forEach((root) => { const mine = []; root.traverse((o) => o.isSkinnedMesh && mine.push(o)); if (!mine.length) return; const { bones } = mine[0].skeleton; mine[0].skeleton.dispose(); mine.forEach((m) => { const a = m.geometry.attributes.skinIndex; for (let i = 0; i < a.count; i++) a.setX(i, a.getX(i) + all.length); a.needsUpdate = true; skins.push(m); }); all.push(...bones); });
  if (!all.length) return; const one = new THREE.Skeleton(all, all.map(() => new THREE.Matrix4())); skins.forEach((m) => m.bind(one, new THREE.Matrix4()));
}

export { INK, geo, box, slab, sph, cyl, cone, cap, tor, dome, bowl, patch, ext, poly, bolt, flame, shield, drill, star, tex, disc, line, ramp, toon, hull, MATS, part, G, tidy, compile, crew, jointed, solid };
