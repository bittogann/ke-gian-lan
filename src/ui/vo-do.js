/* Bảy vũ khí nhặt trong trận Võ Đài Loạn Đả. */
import { G, box, cone, cyl, part, sph, tor } from "./boom-hinh.js";
import { T } from "./bit-ve.js";
import { at, durian, many, sandal, stool } from "./bit-vat.js";
const flat = { bare: true }; const PI = Math.PI;
const pan = () => G(T(cyl(0.42, 0.34, 0.13, 26), "thep", "#4a5470", [0, 0.62, 0, PI / 2]), part(cyl(0.35, 0.35, 0.02, 24), "#2a3148", [0, 0.62, 0.07, PI / 2], flat), T(box(0.1, 0.52, 0.07, 0.03), "go", "#a8552f", [0, 0.02, 0]), part(cyl(0.05, 0.05, 0.09, 8), "#dfe6ee", [0, 0.24, 0], flat));
const pipe = () => G(T(cyl(0.12, 0.13, 1.35, 16), "tre", "#b5702f", [0, 0.35, 0]), [-0.22, 0.12, 0.5, 0.95].map((y) => part(cyl(0.142, 0.142, 0.05, 16), "#6a3a1a", [0, y, 0], flat)), T(cone(0.09, 0.26, 10), "go", "#7a4a2a", [0.18, 0.05, 0, 0, 0, -1.1]), part(cyl(0.1, 0.06, 0.1, 10), "#e0a040", [0.3, 0.12, 0, 0, 0, -0.5]), part(sph(0.055, 8), "#ff6a2a", [0.32, 0.19, 0], { basic: true }), part(cyl(0.085, 0.085, 0.03, 14), "#1a0f18", [0, 1.03, 0], flat));
const hat = () => G(T(cone(0.6, 0.42, 28), "dan", "#f0cf7a", [0, 0.2, 0], 5, 2), many(3, (i) => part(tor(0.17 + i * 0.16, 0.012), "#b98a3a", [0, 0.29 - i * 0.112, 0, PI / 2], flat)), part(tor(0.3, 0.02, PI), "#ff7fae", [0, 0, 0, 0, 0, PI], flat));
const broom = () => G(T(cyl(0.045, 0.045, 1.25, 10), "tre", "#d9a441", [0, 0.5, 0]), T(cone(0.34, 0.62, 12), "rom", "#e0b04a", [0, -0.3, 0, 0, 0, 0, [1, 1, 0.5]]), [-0.12, -0.24].map((y) => part(cyl(0.15 - y * 0.2, 0.16 - y * 0.2, 0.05, 14), "#e02f38", [0, y, 0, 0, 0, 0, [1, 1, 0.55]], flat)));
const chairS = () => at(0, 0, 0, 0, 1.15, stool("#ef3d3d"));
const ITEMS = {
  dep: { n: "Dép tổ ong", d: "Ném xa, tự bay về", f: () => at(0, 0.45, 0, 0, 1.15, sandal("#ffcf4a")) }, chao: { n: "Chảo gang", d: "Đỡ được đồ ném", f: () => at(0, 0.28, 0, 0, 1.05, pan()) }, dieu: { n: "Điếu cày", d: "Phun khói che mắt", f: () => at(0, 0.3, 0, 0, 0.95, pipe()) }, sau: { n: "Sầu riêng", d: "Ném ra nổ gai tứ phía", f: () => at(0, 0, 0, 0, 1.15, durian()) }, ghe: { n: "Ghế nhựa", d: "Quật hất tung lên trời", f: chairS }, non: { n: "Nón lá", d: "Che đầu, rơi chậm lại", f: () => at(0, 0.3, 0, 0, 1.05, hat()) }, choi: { n: "Chổi rơm", d: "Quét văng cả đám", f: () => at(0, 0.5, 0, 0, 0.82, broom()) } };

export { ITEMS, broom, hat, pan, pipe };
