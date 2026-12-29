/*
 * Nền đứng yên của BitParty: máy quay không di chuyển, nên mặt đất và cảnh vật chỉ cần tô màu thật một lần rồi chụp lại ("chụp nền").
 * Mỗi khung sau đó, từng điểm của nền lấy đúng màu đã chụp ở đúng chỗ ấy, nên hình y hệt mà điện thoại nhẹ đi nhiều lần. Bóng mây và nước vẫn chuyển động, tính thêm trên màu đã chụp.
 * Cảnh vật vẫn được vẽ đúng hình khối, nên người chơi đứng sau vẫn bị che như thường. Có gì ở nền thay đổi (cỡ màn hình, đồ vật đổ bóng dời chỗ) thì gọi drop() để vẽ thật rồi chụp lại.
 */
import * as THREE from "three";
import { NOISE, U, water } from "./bit-sang.js";

const STEADY = 3; // nền phải yên bao nhiêu khung rồi mới chụp

/* Hai chất liệu này sân nào cũng dùng, giữ lại suốt để đổi sân không phải dịch lại. */
const SHOT = { value: null };
const PLAIN = new THREE.ShaderMaterial({ uniforms: { shot: SHOT }, vertexShader: "void main(){vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\ngl_Position=projectionMatrix*modelViewMatrix*p;}", fragmentShader: "uniform highp sampler2D shot;void main(){gl_FragColor=vec4(texelFetch(shot,ivec2(gl_FragCoord.xy),0).rgb,1.);}" });
const HULLS = new Map();

class Backdrop {
  /** ground: mặt đất, S: thông số sân (floor, cloud). */
  constructor(scene, ground, { floor = {} }) {
    this.scene = scene; this.list = []; this.wait = STEADY; this.on = false; this.shot = SHOT; this.soil = floor.wet ? { value: null } : this.shot; this.ground = ground; // sân có nước: mặt đất chụp riêng, tối đi một nửa và chưa làm đậm màu, để tính nước xong vẫn đúng từng màu
    this.earth = new THREE.ShaderMaterial({
      uniforms: { shot: this.soil, uT: U.uT, uCloud: U.uCloud },
      vertexShader: `uniform float uT,uCloud;varying vec3 vW;varying float vC;${NOISE}void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vC=pow(${floor.wet ? "2.*" : ""}(1.-uCloud*cloud(w.xz)),1./2.4);gl_Position=projectionMatrix*viewMatrix*w;}`,
      // Màu chụp đã mã hóa sRGB: nhân độ sáng m thì bằng nhân m^(1/2.4) sau khi bù 0.055.
      fragmentShader: `uniform highp sampler2D shot;uniform float uT;varying vec3 vW;varying float vC;${NOISE}void main(){vec3 c=max(vec3(0.),(texelFetch(shot,ivec2(gl_FragCoord.xy),0).rgb+.055)*vC-.055);
        ${floor.wet ? `vec3 outgoingLight=sRGBTransferEOTF(vec4(c,1.)).rgb;${water(floor.wet, floor.foam)}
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
      if (!HULLS.has(m.material)) { const h = m.material.clone(); h.uniforms = { th, shot: SHOT }; h.fragmentShader = PLAIN.fragmentShader; HULLS.set(m.material, h); }
      fake = HULLS.get(m.material);
    }
    this.list.push({ m, real: m.material, fake });
  }
  /** Nền sắp đổi: vẽ thật trở lại. */
  drop() { this.wait = STEADY; if (this.on) { this.on = false; this.list.forEach((x) => { x.m.material = x.real; }); } }
  /** Gọi trước mỗi khung. Nền yên đủ lâu thì chụp. */
  ready(gl, cam) {
    if (this.on || --this.wait > 0) return;
    const hid = []; const only = (set) => this.scene.traverseVisible((o) => { if (o.isMesh && !set.has(o)) hid.push(o); }); const hide = () => hid.forEach((o) => { o.visible = false; });
    only(new Set(this.list.map((x) => x.m))); hide(); U.uBake.value = 1; this.take(gl, cam, this.shot);
    if (this.soil !== this.shot) { only(new Set([this.ground])); hide(); U.uBake.value = 2; this.take(gl, cam, this.soil); }
    U.uBake.value = 0; hid.forEach((o) => { o.visible = true; });
    this.on = true; this.list.forEach((x) => { x.m.material = x.fake; });
  }
  take(gl, cam, to) {
    const { x: w, y: h } = gl.getDrawingBufferSize(new THREE.Vector2()); const old = to.value;
    if (!old || old.image.width !== w || old.image.height !== h) { old?.dispose(); to.value = new THREE.FramebufferTexture(w, h); to.value.minFilter = to.value.magFilter = THREE.NearestFilter; }
    gl.render(this.scene, cam); gl.copyFramebufferToTexture(to.value);
  }
  dispose() { this.drop(); for (const t of new Set([this.shot, this.soil])) { t.value?.dispose(); t.value = null; } this.earth.dispose(); this.list = []; }
}

export { Backdrop };
