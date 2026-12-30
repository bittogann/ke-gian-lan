/* Cho người máy đấu với nhau để đo độ cân bằng của 8 môn phái. Chạy: node tests/vo-can.mjs [số trận mỗi cặp] [tài 0..1] */
import { ARENAS, KEYS_VO, SCHOOLS } from "../src/game/vo-config.js";
import { open, places, step } from "../src/game/vo-luat.js";
import { drive } from "../src/game/vo-bot.js";
const N = Number(process.argv[2] || 40); const skill = Number(process.argv[3] || 0.75); const maps = Object.keys(ARENAS); const K = KEYS_VO.length;
let seed = Number(process.env.HAT || 7); const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const win = KEYS_VO.map(() => KEYS_VO.map(() => 0)); let len = 0; let time = 0; let games = 0; const kinds = {}; const ult = KEYS_VO.map(() => 0); const dmg = KEYS_VO.map(() => 0); const by = KEYS_VO.map(() => ({})); const self = KEYS_VO.map(() => 0); let kos = 0; let pctKo = 0;
for (let a = 0; a < K; a++) for (let b = a + 1; b < K; b++) for (let n = 0; n < N; n++) {
  const flip = n % 2; const s = open(maps[n % 3], [{ id: "a", sk: flip ? b : a }, { id: "b", sk: flip ? a : b }], { items: n % 4 !== 3 }); let pct = [0, 0];
  while (!s.done) { drive(s, ["a", "b"], rnd, skill); pct = s.ps.map((p) => p.pct || pct); const e = step(s, rnd); e.forEach((x) => { if (x[0] === "ko") { kos++; } if (x[0] === "hit" && x[1] >= 0) { const k = s.ps[x[1]].sk; by[k][x[6]] = (by[k][x[6]] || 0) + 1; } }); if (s.t > 9000) throw new Error("không dứt"); }
  const pl = places(s); const i = flip ? 1 : 0; games++; len += s.t - (s.pause || 0); if (s.left <= 0) time++;
  if (pl[0] === pl[1]) { win[a][b] += 0.5; win[b][a] += 0.5; } else if (pl[i] === 1) win[a][b]++; else win[b][a]++;
  s.ps.forEach((p) => { ult[p.sk] += p.st.ult; dmg[p.sk] += p.st.dmg; self[p.sk] += p.st.self; });
}
const pc = (v) => `${Math.round(v * 100)}`.padStart(4);
console.log("            ", KEYS_VO.map((k) => k.padStart(4)).join(""), " | thắng  chiêu cuối  sát thương  tự rớt");
let worst = 0; const rate = KEYS_VO.map((k, a) => { const all = win[a].reduce((x, y) => x + y, 0) / (N * (K - 1)); console.log(SCHOOLS[k].name.padEnd(13), KEYS_VO.map((_, b) => (a === b ? "   ." : pc(win[a][b] / N))).join(""), " |", pc(all), "%   ", (ult[a] / (N * (K - 1))).toFixed(1), "      ", Math.round(dmg[a] / (N * (K - 1))), "     ", (self[a] / (N * (K - 1))).toFixed(2)); worst = Math.max(worst, Math.abs(all - 0.5)); return all; });
console.log(`${games} trận, trung bình ${Math.round(len / games / 20)} giây, hết giờ ${Math.round(time / games * 100)}%, ${(kos / games).toFixed(1)} mạng mỗi trận. Lệch nhiều nhất ${Math.round(worst * 100)} điểm phần trăm.`);
if (process.env.CHI) KEYS_VO.forEach((k, i) => console.log(k, JSON.stringify(by[i])));
if (process.env.DAT && worst > Number(process.env.DAT)) { console.error("Lệch quá mức cho phép."); process.exit(1); }
