/*
 * Ánh sáng của BitParty: làm cho chất liệu truyện tranh có khối, có độ nổi và ăn sáng với cảnh.
 *
 * lux(chất liệu) trả về bản có thêm: chuyển sáng tối mềm ba bậc, viền sáng phía mặt trời, chân vật tối dần xuống đất, chỗ gồ ghề theo hoa văn,
 * và ánh đèn màu của sân. earth() là mặt đất: có độ nổi, độ bóng, bóng mây trôi, nước gợn sóng lấp lánh.
 * Tất cả tính ngay trong lúc tô màu, không thêm lượt vẽ nào, nên điện thoại vẫn theo kịp.
 */
import * as THREE from "three";
import { seeded } from "./bit-ve.js";

const LAMPS = 6;
const U = { uT: { value: 0 }, uLamp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 0, 0, 1)) }, uGlow: { value: Array.from({ length: LAMPS }, () => new THREE.Color(0, 0, 0)) }, uRim: { value: new THREE.Color("#ffffff") }, uFoot: { value: new THREE.Color("#000000") }, uCloud: { value: 0 }, uN: { value: 0 }, uBake: { value: 0 }, uYard: { value: new THREE.Vector3(1e3, 1e3, 0) } }; // uYard: nửa rộng, nửa dài của bàn và độ cao mặt đất ngoài bàn (chỉ Đặt Boom)

const ramp = (() => { const n = 64; const d = new Uint8Array(n * 4); const s = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  for (let i = 0; i < n; i++) { const t = i / (n - 1); const v = 0.4 + 0.33 * s(0.42, 0.52, t) + 0.27 * s(0.68, 0.8, t); d.fill(Math.round(v * 255), i * 4, i * 4 + 4); }
  const t = new THREE.DataTexture(d, n, 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();

/** Vân loang và bóng mây, dùng chung cho mặt đất vẽ thật và nền đã chụp. */
const NOISE = `float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y);}
float cloud(vec2 p){p=p*.16+vec2(uT*.045,uT*.02);return smoothstep(.42,.72,nz(p)*.65+nz(p*2.3)*.35);}
`;
const HEAD = `varying vec3 vW;uniform float uT;uniform vec4 uLamp[${LAMPS}];uniform vec3 uGlow[${LAMPS}];uniform vec3 uRim;uniform vec3 uFoot;uniform float uCloud;uniform float uBake;uniform vec3 uYard;uniform int uN;
vec3 lampAt(vec3 p,vec3 n){vec3 c=vec3(0.);for(int i=0;i<${LAMPS};i++){if(i>=uN)break;vec3 d=vec3(uLamp[i].x,uLamp[i].y,uLamp[i].z)-p;float q=max(0.,1.-length(d)/uLamp[i].w);c+=uGlow[i]*q*q*(.45+.55*max(0.,dot(n,normalize(d))));}return c;}
${NOISE}`;
const vert = (s) => { s.vertexShader = `varying vec3 vW;\n${s.vertexShader}`.replace("#include <project_vertex>", "#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvW=(modelMatrix*wq).xyz;"); };

const made = new Map();
function lux(m) {
  if (!m.isMeshToonMaterial || m.userData.lux) return m;
  if (made.has(m)) return made.get(m);
  const o = m.clone(); o.gradientMap = ramp; o.userData.lux = true;
  if (m.map && m.map.wrapS === THREE.RepeatWrapping) { o.bumpMap = m.map; o.bumpScale = 1.6; }
  o.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); vert(s); m.more?.(s);
    s.fragmentShader = (HEAD + s.fragmentShader).replace("#include <opaque_fragment>", `
      vec3 V=normalize(vViewPosition);vec3 wn=inverseTransformDirection(normal,viewMatrix);
      float rim=pow(1.-max(0.,dot(normal,V)),2.6)*smoothstep(-.25,.7,dot(wn,normalize(vec3(-.55,.7,.1))));
      float gl=pow(max(0.,dot(wn,normalize(normalize(vec3(-6.,13.,6.))+inverseTransformDirection(V,viewMatrix)))),26.);
      float fy=vW.y-(abs(vW.x)>uYard.x||abs(vW.z)>uYard.y?uYard.z:0.);
      outgoingLight*=mix(uFoot,vec3(1.),max(smoothstep(-.1,.75,fy),max(step(fy,-.8),step(.85,wn.y)*step(fy,.08))));
      outgoingLight+=uRim*(rim*.42)*(diffuseColor.rgb*.7+.3)+uRim*gl*.16;
      outgoingLight+=diffuseColor.rgb*lampAt(vW,wn);
      outgoingLight=max(vec3(0.),mix(vec3(dot(outgoingLight,vec3(.3,.59,.11))),outgoingLight,1.14));
      #include <opaque_fragment>`);
  };
  o.customProgramCacheKey = () => `bit-lux${m.more ? m.more.key : ""}`; made.set(m, o); return o;
}
/** Thay mọi chất liệu trong một nhóm vật bằng bản có ánh sáng. */
/** Cụm cỏ nhỏ mọc ven sân, ngọn đung đưa theo gió. */
function tufts(spots, cols) {
  const g = new THREE.BufferGeometry(); const P = []; const C = []; const r = seeded(33);
  for (const [x, z, s] of spots) for (let i = 0; i < 6; i++) { const a = i * 1.05 + r(); const l = (0.26 + r() * 0.2) * s; const w = 0.045 * s; const bx = x + Math.cos(a) * 0.07 * s; const bz = z + Math.sin(a) * 0.05 * s; const tx = bx + Math.cos(a) * l * 0.55; const c = new THREE.Color(cols[Math.floor(r() * cols.length)]); const d = c.clone().multiplyScalar(0.45);
    P.push(bx - w, 0.01, bz, bx + w, 0.01, bz, tx, l, bz + Math.sin(a) * l * 0.2); C.push(...d.toArray(), ...d.toArray(), ...c.toArray()); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.uniforms.uT = U.uT; s.vertexShader = `uniform float uT;\n${s.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.x+=sin(uT*1.8+position.x*.9+position.z*.6)*position.y*.22;"); };
  return new THREE.Mesh(g, m);
}
const light = (root) => root.traverse((o) => { if (o.isMesh && !Array.isArray(o.material)) o.material = lux(o.material); });

/** Nước gợn sóng, lấp lánh, có bọt ở mép; đổi thẳng vào outgoingLight. */
const water = (wet, foam, lace = 1, surf = 1) => `{vec2 p=vW.xz;float w=clamp(${wet},0.,1.);if(w>0.){
        vec2 q=p*1.15;float a=0.;float t=uT*.7;
        vec2 z=q;float c=0.;for(int i=0;i<3;i++){float k=float(i);z=q+vec2(cos(t*(1.-k*.25)-z.x*1.3)+sin(t+z.y*1.6),sin(t*(1.1-k*.2)-z.y*1.4)+cos(t-z.x*1.5))*.55;c+=1./(.35+abs(sin(z.x*1.9+t)+cos(z.y*2.1-t)));}
        c=pow(clamp(c/6.5,0.,1.),2.2);
        outgoingLight=mix(outgoingLight,outgoingLight*(.82+.3*nz(p*.5+t*.15))+vec3(.75,1.,.98)*c*${(0.3 * lace).toFixed(3)},w);
        float g=step(.986,h2(floor(p*7.)))*pow(.5+.5*sin(uT*3.+h2(floor(p*7.)+3.)*40.),8.);vec2 gc=fract(p*7.)-.5;outgoingLight+=w*g*vec3(1.)*max(0.,1.-6.*min(abs(gc.x)+abs(gc.y)*4.,abs(gc.y)+abs(gc.x)*4.));
        ${foam ? `float d=${foam};float sh=smoothstep(.16,.0,abs(d-.42-.22*sin(uT*1.1+p.x*.35)-nz(p*2.)*.22))+.5*smoothstep(.09,.0,abs(d-1.15-.3*sin(uT*.8+p.y*.4)-nz(p*1.6)*.3));outgoingLight=mix(outgoingLight,vec3(.95,1.,1.),clamp(sh,0.,1.)*${(0.75 * surf).toFixed(3)}*w);` : ""}
      }}`;
/** Mặt đất. wet: biểu thức GLSL cho biết chỗ p (vec2) có phải nước không, từ 0 tới 1; shore: khoảng cách tới mép nước để vẽ bọt. */
function earth(map, { bump = 3, gloss = 0.12, shine = 22, wet, foam, still, lace, surf } = {}) {
  const m = new THREE.MeshPhongMaterial({ map, bumpMap: map, bumpScale: bump, specular: new THREE.Color(gloss, gloss, gloss), shininess: shine }); m.userData.lux = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); vert(s);
    s.fragmentShader = (HEAD + s.fragmentShader).replace("#include <opaque_fragment>", `
      vec3 wn=inverseTransformDirection(normal,viewMatrix);
      ${still ? "" : "if(uBake<.5)outgoingLight*=1.-uCloud*cloud(vW.xz);"}
      outgoingLight+=diffuseColor.rgb*lampAt(vW,wn);
      ${wet ? `if(uBake<.5)${water(wet, foam, lace, surf)}` : ""}
      if(uBake>1.5)outgoingLight*=.5;else outgoingLight=max(vec3(0.),mix(vec3(dot(outgoingLight,vec3(.3,.59,.11))),outgoingLight,1.14));
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `bit-earth${wet || ""}${foam || ""}${lace || ""}${surf || ""}${still ? "-still" : ""}`; return m;
}

/* ── Vân mịn: lớp loang nhiều cỡ phủ lên mọi mặt vẽ, để không còn mảng màu trơn ── */
let cloudy;
function grainOf() { // ô vuông 256 lặp liền mép, xám quanh mức giữa
  if (cloudy) return cloudy; const n = 256; const r = seeded(91); const out = new Float32Array(n * n);
  for (const [cells, k] of [[4, 0.34], [8, 0.26], [16, 0.18], [48, 0.12], [128, 0.1]]) { const g = Array.from({ length: cells * cells }, () => r() - 0.5); const s = n / cells;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = Math.floor(x / s); const Y = Math.floor(y / s); let a = x / s - X; let b = y / s - Y; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const at = (i, j) => g[(j % cells) * cells + (i % cells)]; out[y * n + x] += k * ((at(X, Y) * (1 - a) + at(X + 1, Y) * a) * (1 - b) + (at(X, Y + 1) * (1 - a) + at(X + 1, Y + 1) * a) * b); } }
  cloudy = document.createElement("canvas"); cloudy.width = cloudy.height = n; const x = cloudy.getContext("2d"); const d = x.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = Math.max(0, Math.min(255, 128 + out[i] * 330)); d.data.set([v, v, v, 255], i * 4); } x.putImageData(d, 0, 0); return cloudy;
}
/** Phủ vân lên khung vẽ rộng W x H điểm ảnh, k là độ đậm, big là cỡ vân. */
function grain(x, W, H, k = 0.5, sizes = [1, 3.1]) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "overlay"; x.globalAlpha = k; for (const s of sizes) { const p = x.createPattern(grainOf(), "repeat"); p.setTransform(new DOMMatrix([s, 0, 0, s, s * 40, 0])); x.fillStyle = p; x.fillRect(0, 0, W, H); } x.restore(); }

/** Tấm lọc cuối: nắng ấm rọi chéo từ góc trái, bốn góc tối dịu. */
function veil(warm, dark, k) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uT: U.uT, a: { value: new THREE.Color(warm).convertLinearToSRGB() }, b: { value: new THREE.Color(dark).convertLinearToSRGB() }, k: { value: k } },
    // Mọi thứ ở đây loang rất mềm, nên tính ở các đỉnh của một lưới dày rồi nội suy: nhìn y hệt mà không tốn sức tô từng điểm.
    vertexShader: `varying vec4 q;uniform float uT,k;uniform vec3 a,b;void main(){gl_Position=vec4(position.xy,0.,1.);vec2 p=position.xy*vec2(1.6,1.);float d=smoothstep(.95,2.05,length(p));float s=dot(p-vec2(-1.7,1.1),normalize(vec2(.62,-.55)));float w=dot(p-vec2(-1.7,1.1),normalize(vec2(.55,.62)));
      float ray=(.5+.5*sin(w*5.+uT*.12))*(.55+.45*sin(w*11.7-uT*.17+1.3));ray=max(0.,ray)*exp(-s*.85)*smoothstep(1.5,.2,abs(w));float g=ray*k+exp(-length(p-vec2(-1.6,1.))*1.5)*k*.9;
      q=vec4(a*g+b*d*.32,d*.32);}`,
    fragmentShader: "varying vec4 q;void main(){gl_FragColor=q;}" });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 72, 40), m); q.frustumCulled = false; q.renderOrder = 99; return q;
}
export { LAMPS, NOISE, U, earth, grain, light, lux, tufts, veil, water };
