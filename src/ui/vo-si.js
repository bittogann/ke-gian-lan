/* Đấu sĩ của Võ Đài Loạn Đả: vẫn là nhân vật và áo của cửa hàng, thêm khuỷu tay, đầu gối, bàn tay riêng để ra đòn, và đồ của môn phái. */
import * as THREE from "three";
import { G, INK, box, bowl, cap, compile, cone, cyl, dome, ext, jointed, line, part, patch, poly, sph, tex, toon, tor, disc } from "./boom-hinh.js";
import { PEOPLE, SHIRTS, SKIN, cloth, face, hairs, mats, skinMat } from "./boom-nguoi.js";
import { T, tint } from "./bit-ve.js";
import { sandal } from "./bit-vat.js";
import { pan } from "./vo-do.js";
import { light } from "./bit-sang.js";

const flat = { bare: true }; const glow = { basic: true, bare: true };
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)); const both = (f) => [-1, 1].map(f);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ── Đồ nghề môn phái ── */
const ran = () => tex(256, 64, (x) => { x.fillStyle = "#f4f1ea"; x.fillRect(0, 0, 256, 64); x.fillStyle = "rgba(18,20,30,.62)"; for (let i = 0; i < 16; i++) x.fillRect(i * 16, 0, 8, 64); for (let i = 0; i < 4; i++) x.fillRect(0, i * 16, 256, 8); });
const paper = () => tex(128, 256, (x) => { x.fillStyle = "#ffd94a"; x.fillRect(0, 0, 128, 256); x.strokeStyle = "#c81e2a"; x.lineWidth = 6; x.strokeRect(9, 9, 110, 238); x.lineWidth = 11; const L = (p) => line(x, p, "#c81e2a", 10);
  L([[36, 40], [92, 40]]); L([[64, 26], [64, 96]]); L([[34, 68], [94, 68]]); L([[44, 96], [84, 96], [50, 128], [88, 140], [44, 168], [84, 186]]); L([[64, 186], [64, 226]]); L([[40, 206], [88, 206]]); });
const paperM = () => mats.bua || (mats.bua = toon({ map: paper() }));
const talisman = (s = 1) => [part(box(0.34 * s, 0.66 * s, 0.03, 0.01), "#ffd94a", [0, 0, 0]), part(box(0.33 * s, 0.65 * s, 0.045, 0.01), "#fff", [0, 0, 0], { ...flat, map: paperM() })];
const staff = (L = 2.1) => G(T(cyl(0.05, 0.05, L, 12), "tre", "#d9a441", [0, 0, 0], 1, 1), many(7, (i) => part(cyl(0.06, 0.06, 0.035, 12), "#a86f22", [0, -L / 2 + 0.2 + (i * (L - 0.4)) / 6, 0], flat)), both((s) => [part(cyl(0.068, 0.068, 0.2, 12), "#e02f38", [0, s * (L / 2 - 0.1), 0]), part(cyl(0.074, 0.074, 0.04, 12), "#ffd23f", [0, s * (L / 2 - 0.22), 0])]));
const sword = () => G(T(box(0.1, 1.0, 0.035, 0.015), "go", "#b5703a", [0, 0.68, 0]), part(cone(0.062, 0.16, 4), "#b5703a", [0, 1.25, 0, 0, 0.785, 0, [1, 1, 0.5]]), many(3, (i) => part(cyl(0.035, 0.035, 0.045, 12), "#ffd23f", [0, 0.42 + i * 0.22, 0, Math.PI / 2], flat)), part(box(0.28, 0.08, 0.1, 0.02), "#ffd23f", [0, 0.15, 0]), T(cyl(0.045, 0.045, 0.26, 8), "go", "#6a2f2a", [0, 0, 0]), part(cap(0.03, 0.2), "#e02f38", [0, -0.26, 0]));
const bigua = () => tex(256, 256, (x) => { disc(x, 128, 128, 120, "#ffd23f", INK, 8); disc(x, 128, 128, 62, "#fff", INK, 6); x.beginPath(); x.arc(128, 128, 60, -1.57, 1.57); x.fillStyle = INK; x.fill(); disc(x, 128, 98, 30, "#fff"); disc(x, 128, 158, 30, INK); disc(x, 128, 98, 9, INK); disc(x, 128, 158, 9, "#fff"); for (let i = 0; i < 8; i++) { x.save(); x.translate(128, 128); x.rotate(i * 0.785); [74, 87, 100].forEach((r, k) => { x.fillStyle = INK; if ((i >> k) & 1) x.fillRect(-20, -r - 4, 40, 7); else { x.fillRect(-20, -r - 4, 16, 7); x.fillRect(4, -r - 4, 16, 7); } }); x.restore(); } });
const band = (c) => [part(tor(0.4, 0.045), c, [0, 0.15, -0.01, Math.PI / 2 - 0.3]), part(sph(0.07, 8), c, [0, 0.03, -0.42]), both((s) => part(cap(0.04, 0.3), c, [s * 0.08, -0.06, -0.55, 0.95, 0, s * 0.35, [1, 1, 0.5]]))];
const belt = (c, y = 0.02, tail = true) => [part(tor(0.235, 0.05), c, [0, y, 0, Math.PI / 2, 0, 0, [1, 0.84, 1]]), part(sph(0.07, 8), c, [0, y, 0.22]), tail && both((s) => part(box(0.075, 0.3, 0.03, 0.01), c, [s * 0.06, y - 0.17, 0.24, -0.15, 0, s * 0.25]))];

/** Quạt lụa: tay cầm ở gốc, xòe lên trên. */
const fan = (c = "#ff5f9e") => { const R = 0.62; const A = 1.12; const arc = (r, n = 14) => many(n + 1, (i) => { const a = -A + (2 * A * i) / n; return [Math.sin(a) * r, Math.cos(a) * r]; }); const sec = (n, r0, r1, col, z) => part(ext(`quat${n}`, poly([...arc(r1), ...arc(r0).reverse()]), 0.02, 0.006), col, [0, (r1 + r0 * Math.cos(A)) / 2, z], n === "a" ? undefined : flat);
  return G(sec("a", 0.16, R, c, -0.01), sec("b", R * 0.86, R * 0.98, "#ffe27a", -0.018), sec("d", R * 0.5, R * 0.56, "#ffffff", -0.018), sec("e", R * 0.86, R * 0.98, "#ffe27a", 0.018), sec("g", R * 0.5, R * 0.56, "#ffffff", 0.018), many(9, (i) => { const a = -A + (i * 2 * A) / 8; return part(box(0.022, R * 0.98, 0.05, 0.004), "#8a3a1f", [Math.sin(a) * R * 0.49, Math.cos(a) * R * 0.49, 0, 0, 0, -a], flat); }), part(sph(0.05, 8), "#ffd23f", [0, 0, 0]), part(cap(0.022, 0.2), "#e02f58", [0, -0.17, 0], flat)); };
const slipper = (c = "#ffcf4a", k = 0.68) => { const o = G(sandal(c)); o.scale.setScalar(k); o.rotation.set(-Math.PI / 2, 0, 0); o.position.set(0, 0.16, 0); return G(o); };
const toque = (own) => { const o = G(part(cyl(0.3, 0.31, 0.2, 22), "#ffffff", [0, 0, 0]), part(tor(0.31, 0.03), "#ff8a1f", [0, -0.06, 0, Math.PI / 2], flat), many(7, (i) => part(sph(0.17, 12), "#ffffff", [Math.cos(i * 0.9) * 0.22, 0.22, Math.sin(i * 0.9) * 0.22])), part(sph(0.26, 14), "#ffffff", [0, 0.27, 0])); o.position.set(0, own ? 0.36 : 0.42, -0.08); o.rotation.x = -0.2; if (!own) o.scale.setScalar(0.85); return o; };
/** Đầu lân đội như mũ, mặt người ở trong miệng lân. */
const lion = () => { const R = "#e0202f"; const Y = "#ffc21a"; return [part(new THREE.SphereGeometry(0.485, 22, 14, 0, Math.PI * 2, 0, 1.75), R, [0, 0.02, -0.08, -0.95]), part(sph(1, 18), R, [0, 0.36, 0.24, -0.12, 0, 0, [0.41, 0.17, 0.31]]), part(tor(0.36, 0.05), Y, [0, 0.27, 0.22, Math.PI / 2 - 0.12, 0, 0, [1.08, 0.86, 1]]), many(7, (i) => { const a = (i - 3) * 0.33; return part(box(0.075, 0.09, 0.04, 0.012), "#ffffff", [Math.sin(a) * 0.37, 0.2, 0.22 + Math.cos(a) * 0.3, 0, a, 0]); }),
  both((s) => [part(sph(0.15, 14), "#ffffff", [s * 0.19, 0.53, 0.24]), part(sph(0.085, 10), INK, [s * 0.2, 0.55, 0.345], flat), part(sph(0.03, 6), "#ffffff", [s * 0.17, 0.59, 0.41], flat), part(tor(0.15, 0.045), Y, [s * 0.19, 0.53, 0.22]), part(sph(1, 10), Y, [s * 0.47, 0.42, -0.06, 0, 0, -s * 0.7, [0.1, 0.18, 0.06]]), part(sph(1, 10), "#ff8fb0", [s * 0.48, 0.42, -0.02, 0, 0, -s * 0.7, [0.06, 0.12, 0.06]], flat)]), part(sph(1, 12), Y, [0, 0.43, 0.52, 0, 0, 0, [0.12, 0.08, 0.08]]), part(cone(0.085, 0.32, 10), Y, [0, 0.76, 0.08, 0.15]), part(tor(0.09, 0.035), "#ffffff", [0, 0.63, 0.08, Math.PI / 2]),
  many(13, (i) => { const a = 0.95 + i * 0.365; return part(sph(0.092, 9), i % 2 ? "#ffffff" : "#fff0c0", [Math.sin(a) * 0.45, Math.cos(a) * 0.45 + 0.02, 0.1 - Math.cos(a) * 0.1]); }), many(5, (i) => part(sph(0.1, 9), "#ffffff", [0, 0.56 - i * 0.17, -0.42 - Math.sin(i * 0.8) * 0.12]))]; };
const turban = (own) => { const o = G(many(3, (i) => part(tor(0.36 - i * 0.012, 0.062), i % 2 ? "#ff8fc0" : "#d42f7a", [0, i * 0.085, 0, Math.PI / 2])), many(5, (i) => { const a = (i - 2) * 0.5; return part(sph(1, 8), i % 2 ? "#ffd6e6" : "#ff8fc0", [Math.sin(a) * 0.09, 0.09 + Math.cos(a) * 0.07, 0.42, 0, 0, -a, [0.04, 0.1, 0.03]]); }), part(sph(0.045, 8), "#ffd23f", [0, 0.07, 0.45])); o.position.set(0, own ? 0.2 : 0.3, -0.03); o.rotation.x = -0.34; return o; };
const checks = () => tex(128, 128, (x) => { x.fillStyle = "#f4f4f8"; x.fillRect(0, 0, 128, 128); x.fillStyle = "#3a4058"; for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) if ((i + k) % 2) x.fillRect(i * 32, k * 32, 32, 32); });

/** suit arm leg: màu võ phục khi không mặc áo mua. Đồ gắn: head, trunk (gốc ở hông), wrist; prop, off: binh khí tay gần và tay xa, gốc ở lòng bàn tay, mũi hướng lên. */
const GARB = {
  gay: { wn: [-0.12, 0.5, 0.86], c: "#22b866", suit: "#7a4a2c", arm: "#7a4a2c", leg: "#3d2a22", shoe: "#e9d3a0", fist: 1.05,
    draw: (x) => { x.fillStyle = "#8a5230"; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(30,12,4,${0.05 + (i % 4) * 0.03})`; x.fillRect((i * 71) % 512, 0, 5, 256); } x.beginPath(); x.moveTo(80, 0); x.lineTo(136, 150); x.lineTo(180, 0); x.fillStyle = "#f3e2bd"; x.fill(); line(x, [[80, 0], [136, 150], [136, 256]], INK, 6); line(x, [[180, 0], [136, 150]], INK, 6); },
    head: () => band("#22b866"), trunk: () => [belt("#22b866"), part(tor(0.25, 0.062), "#fff", [0, 0.2, 0.0, Math.PI / 2 - 0.1, 0.62, 0, [1, 0.95, 1.4]], { map: mats.ran || (mats.ran = toon({ map: ran() })) })], wrist: "#f3e2bd", prop: () => staff() },
  vovi: { c: "#1d8bff", suit: "#1d78e8", arm: "#1d78e8", leg: "#1d78e8", shoe: "#fdc79b", fist: 1.05,
    draw: (x) => { x.fillStyle = "#1d78e8"; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 90; i++) { x.fillStyle = i % 2 ? "rgba(255,255,255,.07)" : "rgba(0,20,80,.1)"; x.fillRect((i * 53) % 512, 0, 4, 256); } x.beginPath(); x.moveTo(84, 0); x.lineTo(130, 132); x.lineTo(176, 0); x.fillStyle = "#fdc79b"; x.fill(); line(x, [[84, 0], [140, 160]], "#ffffff", 22); line(x, [[176, 0], [118, 160]], "#ffffff", 22); line(x, [[84, 0], [150, 188]], INK, 5); line(x, [[176, 0], [130, 134]], INK, 5); disc(x, 205, 90, 20, "#ffd23f", INK, 4); x.fillStyle = "#e02f38"; x.fillRect(197, 82, 16, 16); },
    head: () => band("#ffd23f"), trunk: () => belt("#ffd23f"), wrist: "#ffffff", ankle: "#ffffff", prop: () => null },
  vat: { c: "#ff5a2b", bare: true, leg: null, shoe: null, fist: 1.42, wide: 1.2, grow: 1.12,
    head: () => band("#e02f38"), trunk: () => [part(tor(0.24, 0.075), "#e02f38", [0, 0.02, 0, Math.PI / 2, 0, 0, [1.02, 0.88, 1]]), part(cyl(0.12, 0.12, 0.07, 18), "#ffd23f", [0, 0.03, 0.27, Math.PI / 2]), part(cyl(0.065, 0.065, 0.08, 6), "#e02f38", [0, 0.03, 0.28, Math.PI / 2], flat), T(box(0.26, 0.34, 0.04, 0.02), "tho", "#c8202a", [0, -0.17, 0.25, -0.1], 0.5, 0.6), T(box(0.24, 0.34, 0.04, 0.02), "tho", "#c8202a", [0, -0.17, -0.24, 0.1], 0.5, 0.6)], wrist: "#ffc21a", big: true, prop: () => null },
  bua: { wn: [0.1, 0.95, 0.35], c: "#a24bff", suit: "#ffb81f", arm: "#ffb81f", leg: "#2c2350", shoe: "#1f1a35", fist: 1.0,
    draw: (x) => { x.fillStyle = "#ffb81f"; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 70; i++) { x.fillStyle = "rgba(150,70,0,.09)"; x.fillRect((i * 67) % 512, 0, 6, 256); } line(x, [[90, 0], [140, 256]], "#2c2350", 30); line(x, [[170, 0], [122, 130]], "#2c2350", 30); for (let i = 0; i < 5; i++) disc(x, 230 + i * 66, 200, 16, null, "#c9620a", 5); },
    head: (own) => (own ? [part(cyl(0.24, 0.31, 0.34, 6), "#2c2350", [0, 0.44, -0.06, -0.18]), part(cyl(0.33, 0.34, 0.1, 6), "#ffd23f", [0, 0.3, -0.03, -0.18]), part(cyl(0.09, 0.09, 0.05, 14), "#a24bff", [0, 0.47, 0.2, Math.PI / 2 - 0.18])] : [G(...talisman(0.42)).translateY(0.24).translateZ(0.36).rotateX(-0.5)]),
    trunk: () => [part(cone(0.33, 0.4, 18), "#ffb81f", [0, -0.07, 0, 0, 0, 0, [1, 1, 0.9]]), part(tor(0.29, 0.03), "#2c2350", [0, -0.24, 0, Math.PI / 2, 0, 0, [1, 0.9, 1]], flat), belt("#a24bff", 0.05), part(new THREE.CircleGeometry(0.2, 24), "#fff", [0, 0.2, -0.235, 0, Math.PI, 0], { ...flat, map: mats.bigua || (mats.bigua = toon({ map: bigua(), transparent: true })) })], wrist: "#2c2350", prop: () => sword() },
  bep: { wn: [0.15, 0.7, 0.75], c: "#ff9a1f", suit: "#ffffff", arm: "#ffffff", leg: "#4a5270", shoe: "#20242e", fist: 1.08, wide: 1.1, grow: 1.05, twist: 1.0,
    draw: (x) => { x.fillStyle = "#fbfaf6"; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 50; i++) { x.fillStyle = "rgba(90,110,160,.06)"; x.fillRect((i * 71) % 512, 0, 5, 256); } line(x, [[82, 0], [92, 256]], "#c8cede", 6); for (let i = 0; i < 4; i++) for (const X of [104, 158]) disc(x, X, 74 + i * 48, 10, "#ff8a1f", INK, 4); },
    head: toque, trunk: () => [part(tor(0.2, 0.07), "#ff8a1f", [0, 0.36, 0.02, Math.PI / 2 + 0.12]), part(box(0.36, 0.34, 0.03, 0.02), "#ff9a2f", [0, -0.16, 0.25, -0.12]), part(box(0.16, 0.1, 0.02, 0.01), "#ffffff", [0, -0.13, 0.275, -0.12], flat), belt("#ff8a1f", 0.02, false), part(box(0.2, 0.26, 0.02, 0.01), "#fff", [0.22, -0.14, -0.13, 0, 1.2, 0], { map: mats.caro || (mats.caro = toon({ map: checks() })) })], wrist: "#ff8a1f", prop: () => { const o = G(pan()); o.scale.setScalar(0.8); return G(o); } },
  dep: { wn: [0.2, 0.4, -1], c: "#22d3c5", suit: "#1d2a48", arm: "#1d2a48", leg: "#1d2a48", shoe: "#ffcf4a", fist: 1.0, twist: 1.0,
    draw: (x) => { x.fillStyle = "#1d2a48"; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 60; i++) { x.fillStyle = i % 2 ? "rgba(255,255,255,.04)" : "rgba(0,0,0,.12)"; x.fillRect((i * 71) % 512, 0, 5, 256); } line(x, [[84, 0], [150, 256]], "#22d3c5", 18); line(x, [[176, 0], [106, 256]], "#22d3c5", 18); for (let i = 0; i < 3; i++) line(x, [[60, 190 + i * 22], [200, 190 + i * 22]], "#0f1830", 5); },
    head: (own) => [own && part(new THREE.SphereGeometry(0.455, 20, 14, 0, Math.PI * 2, 0, 1.75), "#1d2a48", [0, 0.01, -0.07, -0.95]), own && part(new THREE.SphereGeometry(0.405, 26, 10, 0, Math.PI * 2, 1.78, 0.95), "#26365c", [0, 0, 0.005, 0, 0, 0, [1.06, 0.97, 1]]), band("#22d3c5"), part(box(0.24, 0.12, 0.03, 0.02), "#dfe6ee", [0, 0.3, 0.32, -0.55])], trunk: () => [belt("#22d3c5"), both((s) => { const o = G(sandal(s > 0 ? "#ffcf4a" : "#ff6a7a")); o.position.set(s * 0.02, 0.18, -0.3 - (s > 0 ? 0.07 : 0)); o.scale.setScalar(0.74); o.rotation.set(-Math.PI / 2, 0, 0); const g = G(o); g.rotation.z = s * 0.7; return g; })], wrist: "#22d3c5", ankle: "#22d3c5", prop: () => slipper() },
  lan: { c: "#ff3048", suit: "#e0202f", arm: "#e0202f", leg: "#e0202f", shoe: "#ffc21a", fist: 1.15, tall: 0.3,
    draw: (x) => { x.fillStyle = "#e0202f"; x.fillRect(0, 0, 512, 256); for (let r = 0; r < 6; r++) for (let i = 0; i < 14; i++) { const X = i * 40 + (r % 2) * 20; const Y = 20 + r * 44; x.beginPath(); x.arc(X, Y, 23, 0, Math.PI); x.fillStyle = r % 2 ? "#ffc21a" : "#ff7a2a"; x.fill(); x.strokeStyle = "#8a0f1c"; x.lineWidth = 5; x.stroke(); } },
    head: lion, trunk: () => [belt("#ffc21a"), many(9, (i) => part(sph(0.075, 8), "#ffffff", [Math.sin(i * 0.698) * 0.26, -0.09, Math.cos(i * 0.698) * 0.22])), many(4, (i) => part(sph(0.1 - i * 0.012, 9), i % 2 ? "#ffc21a" : "#ffffff", [0, -0.02 + i * 0.07, -0.27 - i * 0.1]))], wrist: "#ffffff", ankle: "#ffffff", prop: () => null },
  quat: { wn: [0.3, 0.35, 1], wf: [-0.3, 0.9, -0.3], c: "#ff5f9e", suit: "#fff0f6", arm: "#ffd0e2", leg: "#ffffff", shoe: "#d42f7a", fist: 0.95, twist: 1.0,
    draw: (x) => { x.fillStyle = "#ff9cc4"; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 50; i++) { x.fillStyle = "rgba(255,255,255,.14)"; x.fillRect((i * 71) % 512, 0, 5, 256); } line(x, [[128, 0], [170, 60], [176, 256]], "#d42f7a", 9); for (const [X, Y, r] of [[96, 150, 22], [70, 210, 15], [230, 100, 18], [330, 170, 24], [430, 90, 18]]) { for (let i = 0; i < 6; i++) disc(x, X + Math.cos(i * 1.05) * r * 0.62, Y + Math.sin(i * 1.05) * r * 0.62, r * 0.45, "#ffffff"); disc(x, X, Y, r * 0.35, "#ffd23f"); } },
    head: turban, trunk: () => [both((k) => [part(box(0.34, 0.42, 0.035, 0.02), "#ff9cc4", [0, -0.2, k * 0.24, -k * 0.16]), part(box(0.34, 0.045, 0.04, 0.01), "#d42f7a", [0, -0.385, k * 0.273, -k * 0.16], flat)]), belt("#d42f7a", 0.03, false), part(sph(0.08, 8), "#ffd23f", [0, 0.03, 0.235])], wrist: "#d42f7a", prop: () => fan(), off: () => fan("#8f6bff") },
};

const HIP = 0.4; const UP = 0.2; const FORE = 0.2; const TH = 0.19; const SH = 0.17; const DOWN = V(0, -1, 0); const UPV = V(0, 1, 0);
/** who: { look, nv, ao }, color: màu người chơi, key: khóa phái. Trả về { root, hn, hf } cùng các khớp; hn hf là hai bàn tay để gắn binh khí. */
function fighter(who, color, key, { noscarf } = {}) {
  const S = GARB[key]; const { look, nv, ao } = who; const P = PEOPLE[nv]; const top = SHIRTS[ao]; const skin = P ? P.skin : SKIN[look.skin]; const round = [1.06, 0.97, 0.97];
  const mask = P ? P.face && skinMat(nv, P.face) : skinMat(`${look.beard ? 1 : 0}${look.glasses ? 1 : 0}${look.hc}`, () => face(look.beard, look.glasses, look.hc));
  const hair = P ? P.top() : [both((s) => part(sph(0.085, 10), skin, [s * 0.4, -0.04, 0])), key === "bua" ? part(dome(0.42), look.hc, [0, 0.0, -0.045, -0.5]) : key === "dep" ? null : hairs[key === "bep" || key === "lan" ? "buzz" : look.hair](look.hc, look.cap)];
  const head = G(!P?.bald && part(sph(0.38, 24), skin, [0, 0, 0, 0, 0, 0, round]), mask && part(patch(0.387, 0.92, 0.82, 1.62), "#fff", [0, 0, 0, 0, 0, 0, round], { map: mask, decal: true }), hair, S.head(!P)); head.position.set(0, 0.27, 0.02);
  const suit = top ? top.color || "#fff" : S.bare ? (P ? P.suit : skin) : "#fff"; const wide = S.wide || 1; const chest = [0, 0.17, 0, 0, 0, 0, [wide, 1.02, 0.82 * wide]];
  const map = top?.draw ? (mats[ao] = mats[ao] || toon({ map: cloth(top.draw) })) : !top && S.draw ? (mats[`phai-${key}`] = mats[`phai-${key}`] || toon({ map: cloth(S.draw) })) : null;
  const extra = G(top ? top.on?.() : S.bare && P?.on, P && !top?.back ? P.back?.() : top?.back?.()); extra.position.y = -0.25;
  const pecs = S.bare && !P && !top && [both((s) => part(sph(1, 12), tint(skin, 0.06), [s * 0.12, 0.25, 0.19, 0, 0, 0, [0.12, 0.09, 0.06]], flat)), both((s) => both((k) => part(sph(1, 8), tint(skin, -0.06), [s * 0.055, 0.12 + k * 0.035, 0.235, 0, 0, 0, [0.05, 0.032, 0.025]], flat)))];
  const trunk = G(part(sph(0.27, 20), suit, chest, map ? { map } : {}), extra, pecs, S.trunk(), !noscarf && [part(tor(0.19, 0.062), color, [0, 0.37, 0.02, Math.PI / 2 + 0.12, 0, 0, [wide, 1, 1]]), both((s) => part(cap(0.045, 0.16), color, [0.1 + s * 0.04, 0.3, -0.24, 0.9, 0, s * 0.4, [1, 1, 0.6]]))]);
  const armC = top?.arm || (S.bare ? P?.arm || skin : S.arm); const handC = P?.hand || skin; const legC = S.leg || P?.leg || skin; const shoeC = S.shoe && key !== "vovi" ? S.shoe : P?.shoe || skin; const thick = S.big ? 1.28 : 1;
  const limbs = []; const bone = (g) => { const b = new THREE.Bone(); limbs.push({ bone: b, parts: compile(g, { sticker: true }) }); return b; };
  const seg = (r, L, c, x) => G(part(cap(r, L), c, [0, -L / 2, 0]), x);
  const hand = () => G(part(sph(0.105 * S.fist, 14), handC, [0, 0, 0]), part(sph(0.045 * S.fist, 8), handC, [0.07, 0.05, 0.05]));
  const shoe = () => G(part(box(0.2 * thick, 0.14, 0.3 * thick, 0.06), shoeC, [0, -0.03, 0.06]), S.ankle && part(cyl(0.095, 0.095, 0.07, 12), S.ankle, [0, 0.06, 0]));
  const cuff = () => part(cyl(0.092 * thick, 0.088 * thick, 0.1, 12), S.wrist, [0, -FORE + 0.055, 0]);
  const b = { body: bone(trunk), head: bone(head), un: bone(seg(0.078 * thick, UP, armC)), uf: bone(seg(0.078 * thick, UP, armC)), an: bone(seg(0.072 * thick, FORE, armC, cuff())), af: bone(seg(0.072 * thick, FORE, armC, cuff())), hn: bone(hand()), hf: bone(hand()), tn: bone(seg(0.095 * thick, TH, legC)), tf: bone(seg(0.095 * thick, TH, legC)), sn: bone(seg(0.086 * thick, SH, legC)), sf: bone(seg(0.086 * thick, SH, legC)), kn: bone(shoe()), kf: bone(shoe()) };
  const spin = G(...Object.values(b), ...jointed(limbs)); const tilt = G(spin); const root = G(tilt); light(root);
  return { root, tilt, spin, b, wide, S, hn: b.hn, hf: b.hf };
}

/*
 * Một thế là một dãy số, để hai thế trộn được với nhau từng số một.
 * Trong vo-the.js mọi điểm là [về phía người xem, cao, về phía trước], chân đất ở 0.
 * hn hf: tay gần, tay xa. fn ff: chân gần, chân xa, số thứ tư là góc bàn chân ("x" là bàn chân theo ống quyển). wn wf: hướng binh khí. hip: hông xê dịch, tx cúi, ty vặn, tz nghiêng, head: [gật, quay, nghiêng], roll: lật cả người, turn: xoay về phía người xem, tw: xoay binh khí quanh trục.
 */
const BASE = { hn: [0.24, 0.62, 0.3], hf: [-0.16, 0.74, 0.4], fn: [0.13, 0, -0.17], ff: [-0.12, 0, 0.2], hip: [0, 0, 0], tx: 0.1, ty: 0, tz: 0, head: [0, 0, 0], roll: 0, turn: 0.92 };
const AT = { hn: 0, hf: 3, fn: 6, ff: 9, an: 12, af: 13, xn: 14, xf: 15, hip: 16, tx: 19, ty: 20, tz: 21, head: 22, roll: 25, turn: 26, wn: 27, wf: 30, gn: 33, gf: 34, tw: 35 }; const LONG = 36;
/** Đổi một thế viết tay thành dãy số. key: phái, để biết cầm binh khí thế nào khi thế đó không ghi. */
function flatten(p0, key) {
  const p = { ...BASE, ...p0 }; const v = new Float32Array(LONG); const S = GARB[key]; const wn = p.wn || S.wn; const wf = p.wf || S.wf;
  v.set(p.hn, 0); v.set(p.hf, 3); v.set(p.fn.slice(0, 3), 6); v.set(p.ff.slice(0, 3), 9);
  [p.fn[3], p.ff[3]].forEach((a, i) => { v[AT.an + i] = typeof a === "number" ? a : 0; v[AT.xn + i] = a === "x" ? 1 : 0; });
  v.set(p.hip, AT.hip); v[AT.tx] = p.tx; v[AT.ty] = p.ty; v[AT.tz] = p.tz; v.set(p.head, AT.head); v[AT.roll] = p.roll; v[AT.turn] = p.turn;
  if (wn) { v.set(wn, AT.wn); v[AT.gn] = 1; } if (wf) { v.set(wf, AT.wf); v[AT.gf] = 1; } v[AT.tw] = p.tw ?? S.twist ?? 0; return v;
}

const _d = V(0, 0, 0); const _n = V(0, 0, 0); const _e = V(0, 0, 0); const _a = V(0, 0, 0); const _t = V(0, 0, 0); const _p = V(0, 0, 0); const _hip = V(0, 0, 0); const _q = new THREE.Quaternion(); const _q2 = new THREE.Quaternion(); const _r = new THREE.Euler(); const _m = new THREE.Matrix4();
/** Hai khúc b1 b2 dài A B, từ điểm a tới điểm t, khuỷu quay về phía pole. */
function bend(b1, b2, a, t, A, B, pole) {
  _d.copy(t).sub(a); let L = _d.length() || 1e-3; const k = Math.max(1, L / ((A + B) * 0.995)); const p = A * k; const q = B * k; _d.normalize(); L = Math.max(Math.abs(p - q) + 1e-3, Math.min(L, p + q - 1e-4));
  const x = (p * p - q * q + L * L) / (2 * L); const h = Math.sqrt(Math.max(0, p * p - x * x)); _n.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  _e.copy(a).addScaledVector(_d, x).addScaledVector(_n, h);
  b1.position.copy(a); b1.quaternion.setFromUnitVectors(DOWN, _n.copy(_e).sub(a).normalize()); b1.scale.set(1, k, 1); b2.position.copy(_e); b2.quaternion.setFromUnitVectors(DOWN, _n.copy(t).sub(_e).normalize()); b2.scale.set(1, k, 1);
}
/** Đặt người o theo dãy số v. side: 1 quay mặt sang trái, -1 sang phải; whirl: lật thêm bao nhiêu, yaw: xoay thêm quanh trục đứng. */
function pose(o, v, side = -1, { whirl = 0, yaw = 0 } = {}) {
  const s = side; const { b } = o; const at = (i, w) => w.set(v[i] * s, v[i + 1], v[i + 2]); const grow = o.S.grow || 1;
  o.spin.rotation.y = (s < 0 ? v[AT.turn] : -v[AT.turn]) + yaw; o.tilt.position.y = 0.75 * grow; o.tilt.scale.setScalar(grow); o.spin.position.y = -0.75; o.tilt.rotation.z = (s < 0 ? -1 : 1) * v[AT.roll] + whirl;
  _hip.set(v[AT.hip] * s, HIP + v[AT.hip + 1], v[AT.hip + 2]); b.body.position.copy(_hip); b.body.rotation.set(v[AT.tx], v[AT.ty] * -s, v[AT.tz] * s, "YXZ"); b.body.updateMatrix(); const M = b.body.matrix;
  b.head.position.set(0, 0.4, 0).applyMatrix4(M); b.head.quaternion.copy(b.body.quaternion).multiply(_q.setFromEuler(_r.set(v[AT.head] - v[AT.tx] * 0.6, v[AT.head + 1] * -s, v[AT.head + 2] * s, "YXZ")));
  for (const [c, H, W, Gx, u, f, h] of [[1, 0, AT.wn, AT.gn, b.un, b.an, b.hn], [-1, 3, AT.wf, AT.gf, b.uf, b.af, b.hf]]) {
    _a.set(c * 0.215 * o.wide * s, 0.29, 0).applyMatrix4(M); at(H, _t); bend(u, f, _a, _t, UP, FORE, _p.set(c * 0.9 * s, -0.9, -0.45));
    h.position.copy(_t).addScaledVector(_p.copy(DOWN).applyQuaternion(f.quaternion), 0.04); h.quaternion.copy(f.quaternion);
    if (v[Gx] > 0.02) { at(W, _p); if (_p.lengthSq() > 1e-6) { _q.setFromUnitVectors(UPV, _p.normalize()); if (v[AT.tw]) _q.multiply(_q2.setFromAxisAngle(UPV, v[AT.tw] * s)); h.quaternion.slerp(_q, Math.min(1, v[Gx])); } }
  }
  _m.copy(M).setPosition(_hip);
  for (const [c, F, A, X, u, f, k] of [[1, 6, AT.an, AT.xn, b.tn, b.sn, b.kn], [-1, 9, AT.af, AT.xf, b.tf, b.sf, b.kf]]) {
    _a.set(c * 0.115 * o.wide * s, -0.03, 0).applyMatrix4(_m); at(F, _t); _t.y += 0.1; bend(u, f, _a, _t, TH, SH, _p.set(c * 0.35 * s, 0.15, 1));
    k.position.copy(_t); k.quaternion.setFromEuler(_r.set(v[A], 0, 0, "XYZ")); const x = v[X]; if (x > 0.01) { k.quaternion.slerp(f.quaternion, x); k.position.addScaledVector(_p.copy(DOWN).applyQuaternion(k.quaternion), 0.07 * x); }
  }
  return o;
}
export { AT, GARB, LONG, fan, fighter, flatten, pose, slipper, talisman };
