/*
 * Nền đứng yên của BitParty: máy quay không di chuyển, nên mặt đất và cảnh vật chỉ cần tô màu thật một lần rồi chụp lại ("chụp nền").
 * Mỗi khung sau đó, từng điểm của nền lấy đúng màu đã chụp ở đúng chỗ ấy, nên hình y hệt mà điện thoại nhẹ đi nhiều lần. Bóng mây và nước vẫn chuyển động, tính thêm trên màu đã chụp.
 * Cảnh vật vẫn được vẽ đúng hình khối, nên người chơi đứng sau vẫn bị che như thường. Có gì ở nền thay đổi (cỡ màn hình, đồ vật đổ bóng dời chỗ) thì gọi drop() để vẽ thật rồi chụp lại.
 */
import * as THREE from "three";
import { NOISE, U, water } from "./bit-sang.js";

const STEADY = 3; // nền phải yên bao nhiêu khung rồi mới chụp

/* Hai chất liệu này sân nào cũng dùng, giữ lại suốt để đổi sân không phải dịch lại. */
const SHOT = { value: null }; const PAN = { value: new THREE.Vector2() }; // PAN: màn hình đang xem chỗ nào của tấm chụp, tính bằng điểm ảnh từ góc trái dưới
const PLAIN = new THREE.ShaderMaterial({ uniforms: { shot: SHOT, pan: PAN }, vertexShader: "void main(){vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\ngl_Position=projectionMatrix*modelViewMatrix*p;}", fragmentShader: "uniform highp sampler2D shot;uniform vec2 pan;void main(){gl_FragColor=vec4(texelFetch(shot,ivec2(gl_FragCoord.xy+pan),0).rgb,1.);}" });
const HULLS = new Map();

class Backdrop {
  /** ground: mặt đất, S: thông số sân (floor, cloud). */
  constructor(scene, ground, { floor = {} }) {
    this.scene = scene; this.list = []; this.wait = STEADY; this.on = false; this.shot = SHOT; this.soil = floor.wet ? { value: null } : this.shot; this.ground = ground; // sân có nước: mặt đất chụp riêng, tối đi một nửa và chưa làm đậm màu, để tính nước xong vẫn đúng từng màu
    this.earth = new THREE.ShaderMaterial({
      uniforms: { shot: this.soil, pan: PAN, uT: U.uT, uCloud: U.uCloud },
      vertexShader: `uniform float uT,uCloud;varying vec3 vW;varying float vC;${NOISE}void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vC=pow(${floor.wet ? "2.*" : ""}(1.-uCloud*cloud(w.xz)),1./2.4);gl_Position=projectionMatrix*viewMatrix*w;}`,
      // Màu chụp đã mã hóa sRGB: nhân độ sáng m thì bằng nhân m^(1/2.4) sau khi bù 0.055.
      fragmentShader: `uniform highp sampler2D shot;uniform vec2 pan;uniform float uT;varying vec3 vW;varying float vC;${NOISE}void main(){vec3 c=max(vec3(0.),(texelFetch(shot,ivec2(gl_FragCoord.xy+pan),0).rgb+.055)*vC-.055);
        ${floor.wet ? `vec3 outgoingLight=sRGBTransferEOTF(vec4(c,1.)).rgb;${water(floor.wet, floor.foam, floor.lace, floor.surf)}
        outgoingLight=max(vec3(0.),mix(vec3(dot(outgoingLight,vec3(.3,.59,.11))),outgoingLight,1.14));c=sRGBTransferOETF(vec4(min(outgoingLight,vec3(1.)),1.)).rgb;` : ""}
        gl_FragColor=vec4(c,1.);}`,
    });
    this.add(ground, this.earth);
  }
  add(o, as) { o.traverse((m) => this.join(m, as)); }
  /** Một mảnh của nền. Mảnh vẽ nhiều bản (Pool) cũng được, miễn là bản nào còn hiện thì nằm yên một chỗ. */
  join(m, as) {
    if (!m.isMesh) return; let fake = as || PLAIN; const { th } = m.material.uniforms || {};
    if (th) { // viền đen: phình ra đúng như cũ, màu lấy từ hình chụp
      if (!HULLS.has(m.material)) { const h = m.material.clone(); h.uniforms = { th, shot: SHOT, pan: PAN }; h.fragmentShader = PLAIN.fragmentShader; HULLS.set(m.material, h); }
      fake = HULLS.get(m.material);
    }
    this.list.push({ m, real: m.material, fake });
  }
  /** Nền sắp đổi: vẽ thật trở lại. */
  drop() { this.wait = STEADY; if (this.on) { this.on = false; this.list.forEach((x) => { x.m.material = x.real; }); } }
  /** Gọi trước mỗi khung. Nền yên đủ lâu thì chụp. */
  ready(gl, cam) { if (!this.on && --this.wait <= 0) { this.shoot(gl, cam); this.on = true; this.list.forEach((x) => { x.m.material = x.fake; }); } }
  /** Vẽ thật riêng phần nền rồi chụp lại. box: chỉ chụp lại khung này. */
  shoot(gl, cam, box) {
    const hid = []; const only = (set) => this.scene.traverseVisible((o) => { if (o.isMesh && !set.has(o)) hid.push(o); }); const hide = () => hid.forEach((o) => { o.visible = false; });
    only(new Set(this.list.map((x) => x.m))); hide(); U.uBake.value = 1; this.take(gl, cam, this.shot, box);
    if (this.soil !== this.shot) { only(new Set([this.ground])); hide(); U.uBake.value = 2; this.take(gl, cam, this.soil, box); }
    U.uBake.value = 0; hid.forEach((o) => { o.visible = true; });
  }
  take(gl, cam, to) {
    const { x: w, y: h } = gl.getDrawingBufferSize(new THREE.Vector2()); const old = to.value;
    if (!old || old.image.width !== w || old.image.height !== h) { old?.dispose(); to.value = new THREE.FramebufferTexture(w, h); to.value.minFilter = to.value.magFilter = THREE.NearestFilter; }
    gl.render(this.scene, cam); gl.copyFramebufferToTexture(to.value);
  }
  dispose() { this.drop(); for (const t of new Set([this.shot, this.soil])) { t.value?.dispose(); t.value = null; } this.earth.dispose(); this.list = []; }
}

/**
 * Nền chụp rộng hơn màn hình, cho máy quay biết đi theo người chơi: máy quay chỉ dời khung nhìn trên một tấm hình lớn (setViewOffset), nên tấm chụp vẫn khớp từng điểm.
 * Khi một góc nhỏ thay đổi (gạch vỡ) thì redo() chỉ vẽ và chụp lại đúng góc đó, không làm khựng hình.
 * Ngoài màu còn chụp cả độ sâu: mọi vật đứng yên gộp thành một tấm phẳng duy nhất (this.wall) mà người đi sau gạch, sau nhà vẫn bị che đúng chỗ. Mặt nước vẫn vẽ riêng.
 */
const DEEP = { value: null }; const SOIL = { value: null };
const WALL = new THREE.ShaderMaterial({ uniforms: { shot: SHOT, deep: DEEP, soil: SOIL, pan: PAN }, depthFunc: THREE.AlwaysDepth, vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: `uniform highp sampler2D shot,deep,soil;uniform vec2 pan;void main(){ivec2 p=ivec2(gl_FragCoord.xy+pan);float d=texelFetch(deep,p,0).r;
  if(d>=1.){d=min(min(texelFetch(deep,p+ivec2(1,0),0).r,texelFetch(deep,p-ivec2(1,0),0).r),min(texelFetch(deep,p+ivec2(0,1),0).r,texelFetch(deep,p-ivec2(0,1),0).r));if(d>=1.)discard;
    // Điểm sát mép vật trên mặt nước: nếu có dính một phần của vật thì giữ màu đã chụp cho mép mịn, còn lại nhường cho nước.
    vec3 g=2.*sRGBTransferEOTF(texelFetch(soil,p,0)).rgb;g=sRGBTransferOETF(vec4(clamp(mix(vec3(dot(g,vec3(.3,.59,.11))),g,1.14),0.,1.),1.)).rgb-texelFetch(shot,p,0).rgb;if(dot(abs(g),vec3(1.))<.1)discard;}
  gl_FragColor=vec4(texelFetch(shot,p,0).rgb,1.);gl_FragDepth=d;}` });
class Panorama extends Backdrop {
  constructor(...a) { super(...a); this.wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), WALL); this.wall.frustumCulled = false; this.wall.renderOrder = -9; this.wall.visible = false; this.scene.add(this.wall); }
  /** Lúc đã chụp xong thì tấm phẳng đứng thay cho mọi vật đứng yên. */
  swap(on) { this.wall.visible = on; this.list.forEach((x) => { x.m.material = on ? x.fake : x.real; if (x.m !== this.ground) x.m.visible = !on; }); }
  drop() { this.wait = STEADY; if (this.on) { this.on = false; this.swap(false); } }
  ready(gl, cam) { if (this.on) this.list.forEach((x) => { if (x.m !== this.ground) x.m.visible = false; }); else if (--this.wait <= 0) { this.shoot(gl, cam); this.depth(gl, cam); SOIL.value = this.soil.value; this.on = true; this.swap(true); } }
  /** Chụp độ sâu của mọi vật đứng yên, trừ mặt đất ngoài bàn. */
  depth(gl, cam, box) {
    const { W, H } = this; let to = this.deep;
    if (!to || to.width !== W || to.height !== H) { to?.dispose(); to = this.deep = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); DEEP.value = to.depthTexture; box = null; }
    const set = new Set(this.list.map((x) => x.m)); set.delete(this.ground); const hid = []; this.scene.traverseVisible((o) => { if (o.isMesh && !set.has(o)) hid.push(o); }); hid.forEach((o) => { o.visible = false; });
    this.list.forEach((x) => { x.m.material = x.fake; }); const [l, t, r, b] = box || [0, 0, W, H]; to.scissorTest = true; to.scissor.set(l, H - b, r - l, b - t); this.aim(0, 0, W, H);
    gl.setRenderTarget(to); gl.render(this.scene, cam); gl.setRenderTarget(null); hid.forEach((o) => { o.visible = true; });
  }
  dispose() { super.dispose(); this.deep?.depthTexture.dispose(); this.deep?.dispose(); this.deep = DEEP.value = null; this.wall.geometry.dispose(); }
  /** aim(x, y, w, h): cho máy quay nhìn vào chỗ cách góc trái trên của tấm hình x, y điểm ảnh, rộng w x h (bỏ trống là bằng màn hình). W, H: cỡ tấm hình. */
  frame(W, H, aim) { if (this.W !== W || this.H !== H) this.drop(); Object.assign(this, { W, H, aim }); }
  take(gl, cam, to, box) {
    const { x: w, y: h } = gl.getDrawingBufferSize(new THREE.Vector2()); const { W, H } = this; const A = gl.getContext(); const [l, t, r, b] = box || [0, 0, W, H];
    if (!to.value || to.value.image.width !== W || to.value.image.height !== H) { to.value?.dispose(); to.value = new THREE.FramebufferTexture(W, H); to.value.minFilter = to.value.magFilter = THREE.NearestFilter; gl.initTexture(to.value); }
    const id = gl.properties.get(to.value).__webglTexture; const q = gl.getPixelRatio();
    for (let y = t; y < b; y += h) for (let x = l; x < r; x += w) {
      const cw = Math.min(w, r - x); const ch = Math.min(h, b - y); this.aim(x, y);
      gl.setScissor(0, (h - ch) / q, cw / q, ch / q); gl.setScissorTest(true); gl.render(this.scene, cam); gl.setScissorTest(false);
      gl.state.bindTexture(A.TEXTURE_2D, id); A.copyTexSubImage2D(A.TEXTURE_2D, 0, x, H - y - ch, 0, h - ch, cw, ch);
    }
    gl.state.unbindTexture();
  }
  /** Chụp lại khung [trái, trên, phải, dưới] của tấm hình. */
  redo(gl, cam, [l, t, r, b]) {
    const box = [Math.max(0, Math.floor(l)), Math.max(0, Math.floor(t)), Math.min(this.W, Math.ceil(r)), Math.min(this.H, Math.ceil(b))]; if (box[2] <= box[0] || box[3] <= box[1]) return;
    this.swap(false); this.shoot(gl, cam, box); this.depth(gl, cam, box); this.swap(true);
  }
}

export { Backdrop, PAN, Panorama };
