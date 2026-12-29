/** Động tác nhân vật: mọi tên được gọi đều có, không ra số hỏng, không đổi chỗ đứng, chạy thì đánh tay thật, đèn đỏ thì đứng im, đổi động tác không giật. */
import { readFileSync } from "node:fs";
import { ACT, ONE, move } from "../src/ui/boom-dong.js";

let bad = 0; const ok = (v, name) => { console.log(`${v ? "  ĐẠT " : "  HỎNG"} ${name}`); if (!v) bad++; };
const v3 = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }); const node = () => ({ position: v3(), rotation: v3(), scale: v3() });
const man = () => ({ root: node(), spin: node(), head: node(), l: node(), r: node(), al: node(), ar: node(), walk: 0 });
const nums = (o) => ["spin", "head", "l", "r", "al", "ar"].flatMap((k) => ["position", "rotation", "scale"].flatMap((q) => [o[k][q].x, o[k][q].y, o[k][q].z]));
const play = (o, q, n, t0 = 0, turn = 0) => { const out = []; for (let i = 0; i < n; i++) { move(o, typeof q === "function" ? q(i) : q, 1 / 60, t0 + i / 60, 1, turn); out.push(nums(o)); } return out; };

const src = ["bit-dien.js", "BitParty.jsx", "boom-canh.js", "bit-canh.js"].map((f) => readFileSync(new URL(`../src/ui/${f}`, import.meta.url), "utf8")).join("\n");
const acts = [...src.matchAll(/act = ([^;]+);/g)].flatMap((m) => [...m[1].matchAll(/[?:=]? ?"([a-z]+)"/g)].map((x) => x[1])).filter((x) => x !== "cuoi" || ACT.cuoi);
const ones = [...src.matchAll(/show\.play\([^,]+, (?:[^"]*\? )?"([a-z]+)"/g), ...src.matchAll(/\["([a-z]+)", \d+\]/g)].map((m) => m[1]);
ok(acts.length > 20 && acts.every((k) => ACT[k]), `mọi tư thế được gọi đều có (${new Set(acts).size})${acts.filter((k) => !ACT[k]).join(" ")}`); ok(ones.length > 12 && ones.every((k) => ONE[k]), `mọi động tác một lần được gọi đều có (${new Set(ones).size}) ${ones.filter((k) => !ONE[k]).join(" ")}`);

let clean = true; let still = true; let calm = true;
for (const act of ["", ...Object.keys(ACT)]) for (const walk of [false, true]) { const o = man(); o.root.position.set(3, 0, -2); const all = play(o, { act, walk, up: 0.4 }, 90); clean &&= all.flat().every(Number.isFinite); still &&= o.root.position.x === 3 && o.root.position.z === -2 && o.spin.position.x === 0 && o.spin.position.z === 0; const last = all.at(-1); calm &&= last.every((v) => Math.abs(v) < 4); }
for (const one of Object.keys(ONE)) { const o = man(); clean &&= play(o, (i) => ({ walk: false, one: i < 40 ? [one, i / 40] : null }), 80).flat().every(Number.isFinite); }
ok(clean, "không động tác nào ra số hỏng"); ok(still, "động tác không đổi chỗ đứng của người chơi"); ok(calm, "góc xoay luôn trong tầm");

{ const o = man(); const all = play(o, { walk: true }, 90).slice(30); const span = (i) => Math.max(...all.map((x) => x[i])) - Math.min(...all.map((x) => x[i])); const at = (k) => ["spin", "head", "l", "r", "al", "ar"].indexOf(k) * 9 + 3; ok(span(at("al")) > 1.8 && span(at("ar")) > 1.8 && span(at("l")) > 1.5, "chạy thì hai tay đánh hết cỡ, chân bước rộng"); }
{ const o = man(); play(o, { walk: true }, 60); const all = play(o, { walk: false, act: "yen", kind: 1 }, 90, 1).slice(60); ok(all[0].every((v, i) => Math.abs(v - all.at(-1)[i]) < 0.005), "đèn đỏ: đứng im hoàn toàn"); }
{ let jump = 0; const o = man(); let old = null; for (const act of ["", "vang", "om", "zombie", "", "huc", "mung"]) for (const x of play(o, { act, walk: act !== "mung" }, 30)) { if (old) jump = Math.max(jump, ...x.map((v, i) => Math.abs(v - old[i]))); old = x; } ok(jump < 1.9, `đổi động tác lướt đi, không nhảy cóc (${jump.toFixed(2)})`); }
console.log(bad ? `HỎNG ${bad}` : "ĐẠT động tác"); process.exit(bad ? 1 : 0);
