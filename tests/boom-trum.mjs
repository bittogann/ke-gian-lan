/** Đánh boss trong Đặt Boom: bàn đấu, báo trước rồi mới giáng đòn, mất máu, mạng, từng con đánh riêng, hiệp và thưởng, độ khó theo số người. */
import { BOSSES, BOSS_SECONDS, LIVES, MAPS, TICK } from "../src/game/boom-config.js";
import { BRICK, WALL, arena, cellOf, putBomb, step, whole } from "../src/game/boom-luat.js";
import { body, hits } from "../src/game/boom-trum.js";
import { drive } from "../src/game/boom-bot.js";
import { openGame } from "../src/game/games.js";

const must = (c, t) => { if (!c) throw new Error(t); };
let now = 1e12;
Date.now = () => now;
const ALL = Object.keys(BOSSES);
const field = (map, n = 1) => arena(Array.from({ length: n }, (_, i) => `p${i}`), { drop: "vua", roundSec: BOSS_SECONDS, map, boss: true });
/** Cho trùm đứng yên ở việc act, không ai chết. */
const still = (s, act) => Object.assign(s.boss, { act, at: s.t, end: s.t + 9999, marks: [], path: [], kids: [], arms: [] });
/** Đặt một quả bom sắp nổ sát thân trùm. */
const hitBoss = (s, n = 1) => { for (let i = 0; i < n; i++) s.bombs.push({ n: ++s.no, x: s.boss.x - 2, y: s.boss.y + i - 1, o: "p0", fuse: 1, r: 2, pi: false, v: 0, pass: [] }); return step(s); };
const solo = (mode = "boss", names = ["An"], more = {}) => { const g = openGame("boom", null, "ABCDE"); names.forEach((name) => g.addPlayer({ name })); g.act(g.g.players[0].id, "SETTINGS", { mode, ...more }); g.act(g.g.players[0].id, "START"); return g; };
const fight = (g) => { now += 3001; g.tick(now); };
const beat = (g) => { now += TICK; g.beat(now); };

const tests = {
  "Bàn đấu nào trùm cũng đi được, người ở góc không bị vây"() {
    for (const map of ALL) for (let k = 0; k < 20; k++) {
      const s = field(map, 4); must(s.grid.filter((v) => v === WALL).length === 12, `${map}: sai số cột`);
      must(body(s).every((i) => !s.grid[i]) || map === "cau-rong", `${map}: trùm đứng trong gạch`);
      for (const p of s.ps) { const c = cellOf(s, p); must(!s.grid[c] && [1, -1, s.w, -s.w].filter((d) => s.grid[c + d] === 0).length >= 1, `${map}: góc bị vây`); must(!hits(s, p), `${map}: vừa vào đã trúng`); }
      must(s.ps.every((p) => p.team === 0 && p.lives === LIVES[4]) && !s.sp, "sai phe hoặc sai mạng");
    }
    must(ALL.join() === Object.keys(MAPS).join(), "mỗi bản đồ phải có một trùm");
  },
  "Đòn nào cũng báo trước ít nhất 0,7 giây, và mọi máy đều được báo"() {
    for (const map of ALL) for (let k = 0; k < 6; k++) {
      const s = field(map, 2); const due = new Map(); const acts = new Set();
      s.ps.forEach((p) => { p.lives = 1e6; });
      while (s.t < 1500) {
        if (s.t === 700) s.boss.mad = true;
        for (const [what, a] of step(s)) {
          if (what === "m") { must(a.at - s.t >= 14, `${map} báo gấp ${a.at - s.t}`); must(a.cells.length || a.fx === "da", `${map} đòn rỗng`); a.cells.forEach((i) => due.set(`${a.at}|${i}`, 1)); }
          if ((what === "y" || what === "f") && a.length) must(a.every((i) => due.has(`${s.t}|${i}`)), `${map} giáng chỗ chưa báo`);
        }
        acts.add(s.boss.act);
        must(s.boss.x >= 1 && s.boss.y >= 1 && s.boss.x <= s.w - 2 && s.boss.y <= s.h - 2, `${map} ra ngoài bàn`);
        must(JSON.stringify(whole(s)).length < 6000, "gói quá to");
      }
      must(acts.size >= 4, `${map} chỉ biết ${[...acts]}`);
    }
  },
  "Mỗi con một kiểu riêng: thân dài, bóng giả, xúc tu, đàn con, đá rơi"() {
    const seen = (map, f) => { const s = field(map, 2); s.ps.forEach((p) => { p.lives = 1e6; }); for (let i = 0; i < 1400; i++) { const e = step(s); if (f(s, e)) return true; } return false; };
    must(seen("cau-rong", (s) => body(s).length > 12), "rồng không có thân"); must(seen("sai-gon", (s) => s.boss.act === "huc") && seen("sai-gon", (s) => s.boss.act === "choang"), "xe không húc");
    must(seen("hoi-an", (s) => s.boss.fakes.length >= 2), "không có bóng giả"); must(seen("cuu-long", (s) => s.boss.act === "lan" && !body(s).length), "cá sấu không lặn");
    must(seen("ha-long", (s) => s.boss.arms.length >= 3), "không có xúc tu"); must(seen("mui-ne", (s) => s.boss.kids.length >= 3), "không có đàn con"); must(seen("tay-bac", (s, e) => e.some((x) => x[0] === "b")), "không ném đá");
  },
  "Bom nổ trúng thì mất máu, lúc mệt mất gấp đôi, không trừ dồn, bom của ai tính cho người đó"() {
    const s = field("tay-bac"); still(s, "di"); s.boss.act = "dam"; const { max } = s.boss;
    hitBoss(s); must(s.boss.hp === max - 1 && s.ps[0].kills === 1, `còn ${s.boss.hp}/${max}`); hitBoss(s); must(s.boss.hp === max - 1, "trừ dồn");
    for (let i = 0; i < 14; i++) step(s); still(s, "nghi"); hitBoss(s, 3); must(s.boss.hp === max - 7 && s.ps[0].kills === 7, `nghỉ mà còn ${s.boss.hp}/${max}`);
    const c = field("cuu-long"); still(c, "lan"); c.boss.end = c.t + 5; hitBoss(c); must(c.boss.hp === c.boss.max, "đang lặn mà trúng");
  },
  "Lửa của trùm và bom của người khác: trùm không tự đau, đồng đội không hại nhau"() {
    const s = field("mui-ne", 2); still(s, "nghi"); const [p, q] = s.ps; Object.assign(p, { x: 0, y: 4 }); Object.assign(q, { x: 0, y: 5 }); s.grid.fill(0);
    s.bombs.push({ n: 1, x: 0, y: 6, o: "p0", fuse: 1, r: 3, pi: false, v: 0, pass: [] }); step(s); must(p.trap && !q.trap, "sai người bị nhốt");
  },
  "Trúng đòn thì bị nhốt, không ai cứu mất một mạng, hết mạng thì bị loại; đồng đội cứu thì không mất"() {
    const s = field("ha-long"); still(s, "ngoi"); const [p] = s.ps; const all = p.lives; must(all === LIVES[1], "sai số mạng");
    for (let k = 1; k <= all; k++) { Object.assign(p, { x: s.boss.x, y: s.boss.y, inv: 0 }); step(s); must(p.trap && p.alive, "chạm trùm mà không sao"); for (let i = 0; i < 41; i++) step(s); must(k < all ? p.alive && !p.trap && p.lives === all - k : !p.alive, `lần ${k}: còn ${p.lives} mạng`); }
    const t = field("ha-long", 2); still(t, "ngoi"); const [a, b] = t.ps; Object.assign(a, { x: t.boss.x + 1, y: t.boss.y }); step(t); Object.assign(b, { x: a.x, y: a.y, inv: 1e9 }); step(t); must(!a.trap && a.lives === LIVES[2], "cứu mà vẫn mất mạng");
  },
  "Trùm giẫm vỡ đồ, đồ giấu bên trong rơi ra; bom chặn được đàn con"() {
    let fell = 0; for (let k = 0; k < 12; k++) { const s = field("tay-bac"); s.ps[0].lives = 1e6; for (let i = 0; i < 700; i++) fell += step(s).filter((e) => e[0] === "i").length; must(Object.keys(s.hide).every((i) => s.grid[i] === BRICK), "đồ giấu bị bỏ quên"); } must(fell > 0, "không rơi đồ nào");
    const s = field("mui-ne"); still(s, "nghi"); s.grid.fill(WALL); for (let x = 0; x < 6; x++) s.grid[x] = 0; Object.assign(s.ps[0], { x: 0, y: 0, d: 0 });
    s.boss.kids = [{ n: 1, id: "~con", x: 5, y: 0, d: 0, face: 3 }]; s.bombs.push({ n: 1, x: 2, y: 0, o: "p0", fuse: 9999, r: 1, pi: false, v: 0, pass: [] });
    for (let i = 0; i < 200; i++) step(s); must(s.boss.kids[0].x >= 3 && !s.ps[0].trap, "đi xuyên bom"); s.bombs[0].fuse = 1; s.bombs[0].r = 4; s.boss.kids[0].x = 4; step(s); must(!s.boss.kids.length, "con không chết vì lửa");
  },
  "Một mình mở được ván đánh boss, chế độ khác thì không"() {
    const g = solo(); must(g.g.phase === "COUNT" && g.s.boss, "không mở được"); must(g.s.left === BOSS_SECONDS * 20, "sai giờ"); fight(g); for (let i = 0; i < 40; i++) beat(g); must(g.g.phase === "FIGHT" && g.s.t === 40, "không chạy");
    must(solo("le").g.phase === "LOBBY" && solo("doi").g.phase === "LOBBY", "một mình mà đấu lẻ được");
  },
  "Hạ boss thì cả nhóm thắng, kể cả người đã hết mạng; không trùng boss; không cộng điểm xếp hạng"() {
    const g = solo("boss", ["An", "Bình", "Cường"], { rounds: 3 }); const met = new Set();
    for (let r = 0; r < 3; r++) { met.add(g.g.map); fight(g); g.s.ps[0].alive = false; if (r < 2) g.s.boss.hp = 0; else g.s.ps.forEach((p) => { p.alive = false; }); beat(g); must(g.g.phase === "SCORE" && g.g.show.boss === (r < 2 ? "win" : "lose"), `hiệp ${r + 1} chốt sai`); now += 5001; g.tick(now); }
    must(met.size === 3, "gặp lại boss cũ"); must(g.g.phase === "END_GAME" && g.g.end.downs === 2 && g.g.end.of === 3, "tổng kết sai"); must(g.g.players.every((p) => p.won && p.gain === 0 && !p.score), "thưởng sai");
    g.act(g.g.players[0].id, "START"); must(g.g.phase === "COUNT" && g.g.downs === 0, "ván mới còn số cũ");
  },
  "Hết giờ là thua, hạ chưa tới một nửa thì không thắng ván"() {
    const g = solo("boss", ["An"], { rounds: 3 }); for (let r = 0; r < 3; r++) { fight(g); if (r) g.s.left = 1; else g.s.boss.hp = 0; beat(g); must(g.g.show.why === (r ? "time" : "last"), "sai lý do"); now += 5001; g.tick(now); } must(g.g.end.downs === 1 && !g.g.players[0].won, "vẫn thắng");
  },
  "Lưu rồi nạp lại giữa trận thì boss còn nguyên"() {
    for (const map of ALL) { const g = solo("boss", ["An"], { map }); fight(g); for (let i = 0; i < 130; i++) beat(g); const [x, y] = JSON.parse(JSON.stringify([g.save(), g.saveInk()])); const f = openGame("boom", x, "ABCDE"); f.loadInk(y); f.woke(); must(f.s.boss.act === g.s.boss.act && f.s.boss.hp === g.s.boss.hp, `${map} mất boss`); for (let i = 0; i < 60; i++) beat(f); }
  },
};
/** Bot đánh thử: không quá dễ, không quá khó, với mọi số người. */
function trial(times) {
  for (const map of ALL) {
    const row = [];
    for (const n of [1, 2, 3, 4]) {
      let win = 0; let size = 0;
      for (let k = 0; k < times; k++) {
        const s = field(map, n); const ids = s.ps.map((p) => p.id);
        while (s.boss.hp > 0 && s.left > 0 && s.ps.some((p) => p.alive)) { drive(s, ids); step(s); if (s.t % 50 === 0) size = Math.max(size, JSON.stringify(whole(s)).length); }
        if (s.boss.hp <= 0) win++;
      }
      row.push(Math.round((win / times) * 100)); must(win / times > 0.3, `${map}, ${n} người: chỉ thắng ${win}/${times}`); must(size < 4000, `gói ${size} chữ`);
    }
    console.log(`  ${BOSSES[map].name}: bot thắng ${row.join("%, ")}% khi đánh 1, 2, 3, 4 người`);
  }
}

let bad = 0;
for (const [name, f] of Object.entries(tests)) try { f(); console.log("  ĐẠT ", name); } catch (e) { bad++; console.log("  HỎNG", name, "-", e.message); }
try { trial(Number(process.env.VAN) || 12); } catch (e) { bad++; console.log("  HỎNG bot -", e.message); }
console.log(bad ? `${bad} mục hỏng` : "Luật đánh boss: đạt");
process.exit(bad ? 1 : 0);
