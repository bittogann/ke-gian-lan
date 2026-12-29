/** BitParty qua mạng giả lập: máy người chơi đi trước, máy chủ quyết định; cả 20 trò phải khớp nhau và mượt dù mạng chậm. TRO=tên trò để thử riêng. */
import { openGame } from "../src/game/games.js";
import { GAMES, TICK } from "../src/game/bit-config.js";
import { Bit } from "../src/ui/bit-may.js";

let bad = 0; const must = (ok, why) => { if (!ok) { bad++; console.log("✗", why); } };
const rand = (n) => Math.floor(Math.random() * n); const copy = (d) => JSON.parse(JSON.stringify(d));

function play(key, { lag, jit, spike = 0, alone = false, secs = 40 }) {
  const g = openGame("bit", null, "ABCDE"); g.addPlayer({ name: "An" }); const { id } = g.g.players[0]; g.act(id, "BOTS", 5);
  g.g.settings.off = Object.keys(GAMES).filter((k) => k !== key); if (GAMES[key].min) g.g.settings.off = Object.keys(GAMES).filter((k) => k !== key);
  g.act(id, "START"); const { s } = g; must(s.key === key, `mở nhầm trò ${s.key}`); const at = s.ps.findIndex((p) => p.id === id); const me = s.ps[at];
  if (alone) s.ps.forEach((p) => { if (p !== me && key !== "tron" && key !== "pha") p.alive = false; });
  const up = []; const down = []; const wire = (list) => (t, d) => { const when = Math.max(t + lag + Math.random() * jit + (Math.random() < spike ? 150 + rand(150) : 0), list.length ? list[list.length - 1].at : 0); list.push({ at: when, d: copy(d) }); };
  const toServer = wire(up); const toMe = wire(down); let now = 1000;
  Bit.clear(); Bit.me = ""; Bit.fixes = 0; Bit.n = 0; Bit.send = (d) => toServer(now, d); Bit.use(id, false);
  toMe(now, g.lens(id, g.picture())); while (down.length) { now = down[0].at; Bit.receive(down.shift().d, now); } g.timeout(); Bit.use(id, true); up.length = 0;
  let beat = now; let last = null; let seen = null; let jerk = 0; let hop = 0; let frames = 0; let turns = 0; let bytes = 0; let packs = 0; let wild = 0;
  for (const end = now + secs * 1000; now < end && g.g.phase === "FIGHT"; now += 16) {
    while (up.length && up[0].at <= now) g.live(id, up.shift().d);
    for (; beat <= now; beat += TICK) { if (g.g.phase !== "FIGHT") break; const d = g.beat(beat); if (d) { const own = g.lens(id, d); bytes += JSON.stringify(own).length; packs++; toMe(now, own); } }
    while (down.length && down[0].at <= now) Bit.receive(down.shift().d, now);
    if (rand(1000) < 45) { Bit.steer(rand(6) ? 1 + rand(16) : 0); turns++; } if (rand(1000) < 14) Bit.press();
    const f = Bit.frame(now, 16); if (!f) continue; frames++;
    f.ps.forEach((p) => { if (!Number.isFinite(p.x + p.z)) wild++; });
    const p = f.ps[at]; if (p?.alive && last && Bit.live) { const v = Math.hypot(p.x - last.x, p.z - last.z); if (v > 0.24 && v < 2) jerk++; } last = p?.alive ? { x: p.x, z: p.z } : null;
    const q = f.ps.map((r) => (r.alive && !r.hid ? [r.x, r.z] : null)); if (seen) q.forEach((r, i) => { if (i !== at && r && seen[i]) { const v = Math.hypot(r[0] - seen[i][0], r[1] - seen[i][1]); if (v < 2) hop = Math.max(hop, v); } }); seen = q;
  }
  // Buông tay một lúc thì hai bên phải ở cùng một chỗ.
  Bit.steer(0);
  if (alone) for (const end = now + 1200; now < end; now += 16) { while (up.length && up[0].at <= now) g.live(id, up.shift().d); for (; beat <= now; beat += TICK) { const d = g.beat(beat); if (d) toMe(now, d); } while (down.length && down[0].at <= now) Bit.receive(down.shift().d, now); Bit.frame(now, 16); }
  while (down.length) Bit.receive(down.shift().d, now);
  const gap = g.g.phase === "FIGHT" && me.alive && Bit.mine ? Math.hypot(Bit.mine.p.x - me.x, Bit.mine.p.z - me.z) : 0;
  must(!wild, `${key}: vị trí hỏng ${wild} lần`); if (alone && key !== "keo") must(gap < 0.05, `${key} trễ ${lag}+${jit}: đứng yên rồi vẫn lệch ${gap.toFixed(3)}`);
  return { fixes: Bit.fixes, turns, jerk, hop, frames, size: bytes / Math.max(1, packs), world: [s, Bit.s] };
}
const keys = process.env.TRO?.split(",") || Object.keys(GAMES);
for (const [lag, jit, spike] of [[40, 20, 0], [90, 50, 0.01], [150, 100, 0.03]]) {
  const rows = keys.map((key) => { const all = Array.from({ length: 3 }, () => play(key, { lag, jit, spike })); play(key, { lag, jit, spike, alone: true, secs: 12 }); const sum = (k) => all.reduce((n, x) => n + x[k], 0); return { key, giat: (1000 * sum("jerk")) / sum("frames"), hop: Math.max(...all.map((x) => x.hop)), sua: sum("fixes") / Math.max(1, sum("turns")), goi: Math.round(sum("size") / 3) }; });
  console.log(`trễ ${lag} ms, dao động ${jit} ms${spike ? ", hay khựng" : ""}`); rows.forEach((r) => console.log(`  ${r.key}: mình giật ${r.giat.toFixed(1)}‰, người khác nhích nhiều nhất ${r.hop.toFixed(2)}, sửa ${r.sua.toFixed(2)} mỗi lần rẽ, gói ${r.goi} chữ`));
}
console.log(bad ? `${bad} lỗi` : "BitParty qua mạng: đạt"); process.exit(bad ? 1 : 0);
