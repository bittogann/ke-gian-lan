/*
 * Chất liệu của các bàn Đặt Boom: gỗ, đá, ngói, lá, vải… phủ lên mọi khối đứng yên và đồ vỡ được.
 *
 * Mọi chất liệu nằm chung trong một chồng ảnh (texture array), mỗi mảnh chỉ nhớ mình dùng tờ nào. Nhờ vậy cả cảnh vẫn là một lần vẽ dù có hàng chục
 * chất liệu. Ảnh vẽ bằng xám rồi nhân với màu của mảnh, nên một tờ gỗ dùng được cho mọi màu gỗ. Vài tờ có màu riêng (thổ cẩm, gốm hoa) thì giữ nguyên màu.
 * forge() thay cho compile() ở boom-hinh.js: skin là bảng "màu nào là chất liệu gì" của từng bản đồ, k ở một mảnh thì chỉ thẳng chất liệu.
 */
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MATS, tidy, toon } from "./boom-hinh.js";
import { KIND, seeded, setFinish, tint } from "./bit-ve.js";
import { grain } from "./bit-sang.js";

setFinish(grain);
const S = 256; const GREY = "#b8b8b8";
/** Tờ xám, nhân với màu của mảnh. "tron" chỉ có vân loang nhẹ, dành cho mọi thứ không ghi chất liệu. */
const PLAIN = ["tron", "go", "van", "vo", "da", "tang", "gach", "la", "rom", "ngoi", "dan", "ton", "thep", "voi", "nhua", "dat", "long", "vay", "cat", "lop"];
/** Tờ có màu riêng: tên, cách vẽ, màu, màu phụ. */
const TINTED = [["thocam", "tho", "#c22a2a"], ["hoalam", "su", "#2c5fd0"], ["hoahong", "hoa", "#ff7ab8"], ["hoavang", "hoa", "#ffc93c"], ["hoado", "hoa", "#ff6a5a"], ["socdo", "soc", "#ef4444", "#fff4e0"], ["socxanh", "soc", "#2f8fd8", "#ffffff"], ["soccam", "soc", "#ff7a1f", "#ffffff"], ["soctim", "soc", "#8a5bd6", "#fff0c2"], ["lua", "tho", "#8a3fb0"]];
const SHEET = Object.fromEntries([...PLAIN, ...TINTED.map((x) => x[0])].map((k, i) => [k, i]));
/** Một đơn vị của bàn lặp mấy lần. */
const DENSE = { la: 0.8, hoahong: 0.85, hoavang: 0.85, hoado: 0.85, ngoi: 0.75, da: 0.62, gach: 0.7, go: 0.7, van: 0.75, vo: 0.8, dan: 0.9, thep: 1, voi: 0.5, tang: 0.55, dat: 0.6, rom: 0.7, ton: 0.8, hoalam: 1, thocam: 0.9, lua: 0.9, tron: 0.45, nhua: 1, long: 0.8, vay: 0.8, cat: 0.35, lop: 0.8 };
/** Chất liệu chỉ Đặt Boom dùng: vảy rồng, cát mịn, đá trầm tích nhiều lớp. */
const OWN = {
  vay(x, c, r) { KIND.ngoi(x, "#f2f2f2", r); },
  cat(x, c, r) { x.fillStyle = c; x.fillRect(0, 0, S, S); for (let i = 0; i < 9; i++) for (const [d, q] of [[0, -0.09], [-6, 0.14]]) { const y = i * 29 + 12 + d; x.beginPath(); for (let k = 0; k <= 32; k++) x.lineTo(k * 8, y + Math.sin(k * 0.3927 + i) * 6); x.strokeStyle = tint(c, q); x.lineWidth = 5; x.stroke(); } for (let i = 0; i < 260; i++) { x.fillStyle = tint(c, i % 2 ? 0.3 : -0.2); x.fillRect(r() * S, r() * S, 2.5, 2.5); } },
  lop(x, c, r) { for (let y = -10, i = 0; y < S; i++) { const h = 14 + r() * 26; x.beginPath(); x.moveTo(0, y); for (let k = 0; k <= 16; k++) x.lineTo(k * 16, y + Math.sin(k * 0.785 + i * 2) * 4); x.lineTo(S, S); x.lineTo(0, S); x.fillStyle = tint(c, [0.12, -0.1, 0.24, -0.2, 0.02][i % 5]); x.fill(); y += h; } for (let i = 0; i < 90; i++) { x.fillStyle = tint(c, i % 2 ? 0.25 : -0.28); x.fillRect(r() * S, r() * S, 5, 3); } },
};
const LONG = { go: 1, van: 1 }; // vân chạy dọc theo chiều dài của khối

let kit = null; let work = null;
/** Vẽ thêm một tờ chất liệu. Trả về false khi đã đủ. */
function sheet() {
  if (kit) return false;
  if (!work) { const list = [...PLAIN.map((k) => [k, k, GREY]), ...TINTED]; const c = document.createElement("canvas"); c.width = c.height = S; work = { list, i: 0, data: new Uint8Array(S * S * 4 * list.length), x: c.getContext("2d", { willReadFrequently: true }) }; }
  const { list, i, data, x } = work; if (i >= list.length) return false;
  const [, k, col, d] = list[i];
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.lineCap = x.lineJoin = "round";
  const draw = OWN[k] || KIND[k]; if (draw) draw(x, col, seeded(i * 77 + 5), d); else { x.fillStyle = col; x.fillRect(0, 0, S, S); }
  grain(x, S, S, k === "tron" ? 0.42 : 0.3, [1]);
  data.set(x.getImageData(0, 0, S, S).data, i * S * S * 4); work.i++;
  return true;
}
/** Chồng ảnh chất liệu, vẽ một lần cho cả phiên. */
function sheets() {
  if (kit) return kit;
  while (sheet());
  kit = new THREE.DataArrayTexture(work.data, S, S, work.list.length); work = null; kit.colorSpace = THREE.SRGBColorSpace; kit.wrapS = kit.wrapT = THREE.RepeatWrapping; kit.magFilter = THREE.LinearFilter; kit.minFilter = THREE.LinearMipmapLinearFilter; kit.generateMipmaps = true; kit.anisotropy = 4; kit.needsUpdate = true;
  return kit;
}
/** Vẽ sẵn từng tờ lúc rảnh ở phòng chờ, để vào trận khỏi đợi. */
const early = () => { if (sheet()) setTimeout(early, 40); };
setTimeout(early, 600);
/** Chất liệu duy nhất của cả cảnh. more() được lux() ở bit-sang.js gọi khi dịch chương trình. */
const PAINT = toon({ vertexColors: true });
PAINT.more = (s) => {
  s.uniforms.uKit = { value: sheets() };
  s.vertexShader = `attribute vec3 tuv;varying vec3 vT;\n${s.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvT=tuv;");
  s.fragmentShader = `uniform mediump sampler2DArray uKit;varying vec3 vT;float kitH(vec2 p){return dot(texture(uKit,vec3(p,vT.z)).rgb,vec3(.4));}\n${s.fragmentShader}`
    .replace("#include <color_fragment>", `#include <color_fragment>\ndiffuseColor.rgb*=texture(uKit,vT).rgb*(vT.z<${PLAIN.length - 0.5}?2.05:1.);`)
    .replace("#include <normal_fragment_maps>", `{vec2 kx=dFdx(vT.xy),ky=dFdy(vT.xy);float h0=kitH(vT.xy);vec2 dH=vec2(kitH(vT.xy+kx)-h0,kitH(vT.xy+ky)-h0)*2.2;vec3 sx=normalize(dFdx(-vViewPosition)),sy=normalize(dFdy(-vViewPosition));vec3 r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1)*faceDirection;vec3 gr=sign(det)*(dH.x*r1+dH.y*r2);normal=normalize(abs(det)*normal-gr);}`);
};
PAINT.more.key = "-kit";

const ROUND = /Sphere|Cylinder|Cone|Lathe|Torus|Capsule/;
const _n = new THREE.Vector3(); const _v = new THREE.Vector3(); const _k = new THREE.Vector3();
/** Chỗ lấy vân trên tờ ảnh, đo theo kích cỡ thật của mảnh để vân mọi nơi to bằng nhau. */
function lay(g, node, sheet, name, seed) {
  const P = g.attributes.position; const N = g.attributes.normal; const V = g.attributes.uv; const out = new Float32Array(P.count * 3);
  _k.setFromMatrixScale(node.matrixWorld); const d = DENSE[name] || 0.8; const ox = (seed * 0.377) % 1; const oy = (seed * 0.731) % 1;
  g.computeBoundingBox(); const size = g.boundingBox.getSize(new THREE.Vector3()).multiply(_k); const round = ROUND.test(g.type) && V;
  const around = Math.max(1, Math.round(Math.max(size.x, size.z) * 3.14 * d)); const tall = Math.max(0.35, (/Sphere/.test(g.type) ? 1.57 : 1) * size.y * d);
  for (let i = 0; i < P.count; i++) {
    _n.fromBufferAttribute(N, i); _v.fromBufferAttribute(P, i).multiply(_k); let u; let v; const ax = Math.abs(_n.x); const ay = Math.abs(_n.y); const az = Math.abs(_n.z);
    if (round && !(ay > 0.95 && /Cylinder|Cone/.test(g.type))) { u = V.getX(i) * around; v = V.getY(i) * tall; if (LONG[name]) [u, v] = [v, u]; } else {
      const [a, b, la, lb] = ay >= ax && ay >= az * 0.999 ? [_v.x, -_v.z, size.x, size.z] : az >= ax ? [_v.x, _v.y, size.x, size.y] : [_v.z, _v.y, size.z, size.y];
      u = a * d; v = b * d; if (name === "lop" && ay > 0.7) v = v * 0.06 + 0.3; if (LONG[name] && lb > la) [u, v] = [v, u];
    }
    out[i * 3] = u + ox; out[i * 3 + 1] = v + oy; out[i * 3 + 2] = sheet;
  }
  return new THREE.BufferAttribute(out, 3);
}
/** Gộp cả nhóm thành vài mảnh như compile(), nhưng mọi khối có màu đều được phủ chất liệu theo bảng skin. */
function forge(group, skin = {}) {
  group.updateMatrixWorld(true); const bins = new Map(); let seed = 0;
  const put = (mat, g) => { const b = bins.get(mat) || []; b.push(g); bins.set(mat, b); };
  group.traverse((n) => {
    if (!n.bit) return; const { g, color, o } = n.bit; const src = tidy(g); const base = src.clone(); const count = base.attributes.position.count;
    const name = o.k || skin[color] || "tron"; seed++;
    if (!o.basic) base.setAttribute("tuv", lay(src, n, SHEET[name], name, seed));
    base.applyMatrix4(n.matrixWorld);
    const c = new THREE.Color(!o.basic && SHEET[name] >= PLAIN.length ? o.tone || "#ffffff" : color); const a = new Float32Array(count * 3); for (let i = 0; i < count; i++) c.toArray(a, i * 3);
    base.setAttribute("color", new THREE.BufferAttribute(a, 3)); base.deleteAttribute("uv"); base.clearGroups(); put(o.basic ? MATS.flat : PAINT, base);
    if (!o.bare) { const h = new THREE.BufferGeometry(); h.setAttribute("position", base.attributes.position); h.setIndex(base.index); const w = mergeVertices(h, 1e-3); w.computeVertexNormals(); put(MATS.ink, w); }
  });
  return [...bins].map(([mat, list]) => ({ mat, order: 0, geo: list.length > 1 ? mergeGeometries(list) : list[0] }));
}
export { PAINT, forge };
