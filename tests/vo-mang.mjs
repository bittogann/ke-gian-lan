/** Võ Đài Loạn Đả qua mạng giả lập: máy người chơi đi trước, máy chủ quyết định; hai bên phải khớp nhau và mượt dù mạng chậm. PHAI=tên phái để thử riêng. */
import { openGame } from "../src/game/games.js";
import { KEYS_VO, TICK } from "../src/game/vo-config.js";
import { Vo } from "../src/ui/vo-may.js";

let bad = 0; const must = (ok, why) => { if (!ok) { bad++; console.log("✗", why); } };
const rand = (n) => Math.floor(Math.random() * n); const copy = (d) => JSON.parse(JSON.stringify(d));

function play(school, { lag, jit, spike = 0, alone = false, secs = 40 }) {
  const g = openGame("vo", null, "ABCDE"); g.addPlayer({ name: "An" }); const { id } = g.g.players[0]; g.act(id, "BOTS", 3); g.act(id, "SETTINGS", { items: !alone });
  g.act(id, "START"); g.act(id, "PICK", { k: school, lock: true }); const { s } = g; must(g.g.phase === "COUNT", `chưa vào trận: ${g.g.phase}`); const at = s.ps.findIndex((p) => p.id === id); const me = s.ps[at];
  if (alone) { g.g.settings.arena = "cho"; s.ps.forEach((p) => { if (p !== me) Object.assign(p, { out: 1e9 }); }); }
  const up = []; const down = []; const wire = (list) => (t, d) => { const when = Math.max(t + lag + Math.random() * jit + (Math.random() < spike ? 150 + rand(150) : 0), list.length ? list[list.length - 1].at : 0); list.push({ at: when, d: copy(d) }); };
  const toServer = wire(up); const toMe = wire(down); let now = 1000;
  Vo.clear(); Vo.me = ""; Vo.fixes = 0; Vo.n = 0; Vo.send = (d) => toServer(now, d); Vo.use(id, false);
  toMe(now, g.picture()); while (down.length) { now = down[0].at; Vo.receive(down.shift().d, now); } g.timeout(); Vo.use(id, true); up.length = 0;
  let beat = now; let last = null; let seen = null; let jerk = 0; let hop = 0; let frames = 0; let cmds = 0; let bytes = 0; let packs = 0; let wild = 0; let most = 0;
  const pump = (dt = 16) => {
    while (up.length && up[0].at <= now) g.live(id, up.shift().d);
    for (; beat <= now; beat += TICK) { if (g.g.phase !== "FIGHT") break; const d = g.beat(beat); if (d) { const n = JSON.stringify(d).length; bytes += n; most = Math.max(most, n); packs++; toMe(now, d); } }
    while (down.length && down[0].at <= now) Vo.receive(down.shift().d, now);
    return Vo.frame(now, dt);
  };
  for (const end = now + secs * 1000; now < end && g.g.phase === "FIGHT"; now += 16) {
    if (rand(1000) < 50) { Vo.steer(rand(5) ? rand(9) : 4); cmds++; } if (rand(1000) < 40) { if (Vo.press([1, 1, 2, 4, 4, 8][rand(6)])) cmds++; }
    const f = pump(); if (!f) continue; frames++;
    f.ps.forEach((p) => { if (!Number.isFinite(p.x + p.y + p.at)) wild++; });
    const p = f.ps[at]; if (Vo.live && last) { const v = Math.hypot(p.x - last[0], p.y - last[1]); if (v > 0.55 && v < 4) jerk++; } last = Vo.live ? [p.x, p.y] : null;
    const q = f.ps.map((r) => (r.alive && !r.out ? [r.x, r.y] : null)); if (seen) q.forEach((r, i) => { if (i !== at && r && seen[i]) { const v = Math.hypot(r[0] - seen[i][0], r[1] - seen[i][1]); if (v < 4) hop = Math.max(hop, v); } }); seen = q;
  }
  Vo.steer(4); if (alone) for (const end = now + 2500; now < end; now += 16) pump(); while (down.length) Vo.receive(down.shift().d, now);
  const gap = g.g.phase === "FIGHT" && me.alive && !me.out && Vo.mine ? Math.hypot(Vo.mine.p.x - me.x, Vo.mine.p.y - me.y) : 0;
  must(!wild, `${school}: vị trí hỏng ${wild} lần`); if (alone) must(gap < 0.06, `${school} trễ ${lag}+${jit}: đứng yên rồi vẫn lệch ${gap.toFixed(3)}`);
  return { fixes: Vo.fixes, cmds, jerk, hop, frames, size: bytes / Math.max(1, packs), most };
}
const keys = process.env.PHAI?.split(",") || KEYS_VO;
for (const [lag, jit, spike] of [[20, 5, 0], [40, 20, 0], [90, 50, 0.01], [150, 100, 0.03]]) {
  const rows = keys.map((key) => { const all = Array.from({ length: 2 }, () => play(key, { lag, jit, spike })); const solo = play(key, { lag, jit, spike, alone: true, secs: 15 }); const sum = (k) => all.reduce((n, x) => n + x[k], 0);
    if (lag <= 40) must(solo.fixes / Math.max(1, solo.cmds) < 0.4, `${key} trễ ${lag}: một mình mà vẫn bị sửa ${solo.fixes} lần trên ${solo.cmds} lệnh`);
    return { key, giat: (1000 * sum("jerk")) / sum("frames"), hop: Math.max(...all.map((x) => x.hop)), sua: sum("fixes") / Math.max(1, sum("cmds")), solo: solo.fixes / Math.max(1, solo.cmds), goi: Math.round(sum("size") / 2), most: Math.max(...all.map((x) => x.most)) }; });
  console.log(`trễ ${lag} ms, dao động ${jit} ms${spike ? ", hay khựng" : ""}`); rows.forEach((r) => console.log(`  ${r.key.padEnd(5)} mình giật ${r.giat.toFixed(1)}‰, người khác nhích nhiều nhất ${r.hop.toFixed(2)}, sửa ${r.sua.toFixed(2)} mỗi lệnh (một mình ${r.solo.toFixed(2)}), gói ${r.goi} chữ, lớn nhất ${r.most}`));
}
console.log(bad ? `${bad} lỗi` : "Võ Đài qua mạng: đạt"); process.exit(bad ? 1 : 0);
