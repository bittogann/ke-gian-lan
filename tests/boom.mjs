/** Luật Đặt Boom: đi lại, đặt bom, lan nổ, nổ dây chuyền, sống chết, vật phẩm, hiệp và điểm. */
import { BASE, BURN, DEATH, FLAME, FUSE, GHOST, GRACE, WARN, ITEMS, MAPS, MAX_BOOM, RANDOM_MAP, TALL, TICK, TRAP, WIDE, TOP, paceOf } from "../src/game/boom-config.js";
import { BRICK, BURNT, WALL, aim, arena, cellOf, kickBomb, lap, move, perch, putBomb, ringOf, step, steer, throwBomb, whole } from "../src/game/boom-luat.js";
import { openGame } from "../src/game/games.js";

const must = (c, t) => { if (!c) throw new Error(t); };
let now = 1e12;
Date.now = () => now;
/** Bàn trống, chỉ có tường cứng xen kẽ, người đứng ở các ô cho trước. */
const field = (...at) => {
  const s = arena(at.map((_, i) => `p${i}`), { drop: "vua", roundSec: 120, map: "cau-rong" });
  s.w = 13; s.h = 11; s.hide = {}; s.grid = Array.from({ length: 13 * 11 }, (_, i) => ((i % 13) % 2 && Math.floor(i / 13) % 2 ? WALL : 0));
  s.ps.forEach((p, i) => { [p.x, p.y] = at[i]; });
  return s;
};
const held = (p) => p.alive && p.trap > 0; // đang bị nhốt trong bóng
const run = (s, n) => { const e = []; for (let i = 0; i < n; i++) e.push(...step(s)); return e; };
const set = (s, x, y, v) => { s.grid[y * s.w + x] = v; };
const HIT = FUSE + BURNT - 1; // nhịp mà người đứng yên trong lửa bị dính
const near = (a, b) => Math.abs(a - b) < 1e-3;

const tests = {
  "Vừa đặt bom thì bước ra được, bước ra hẳn thì không quay vào được"() {
    const s = field([2, 0], [12, 10]); const p = s.ps[0];
    must(putBomb(s, p), "không đặt được"); steer(s, p, 1, 2, 0); run(s, 12);
    must(p.x > 3.5, `kẹt ở ${p.x}`); p.d = 4; run(s, 14); must(p.x >= 3, `chui lại vào ô có bom: ${p.x}`);
  },
  "Đang lững chừng trên quả bom mới đặt thì quay lại được"() {
    const s = field([2, 0], [12, 10]); const p = s.ps[0];
    putBomb(s, p); p.d = 2; run(s, 3); must(p.x > 2.3 && p.x < 2.9, "chưa ở giữa"); p.d = 4; run(s, 10); must(p.x < 2, `kẹt ${p.x}`);
  },
  "Người khác không đi xuyên bom"() {
    const s = field([4, 0], [0, 0]); putBomb(s, s.ps[0]); s.ps[0].d = 2; s.ps[1].d = 2; run(s, 30); must(near(s.ps[1].x, 3), `đi tới ${s.ps[1].x}`);
  },
  "Rẽ khi còn lệch thì tự trượt vào lối đi, mọi tốc độ"() {
    for (let speed = 0; speed <= TOP.speed; speed++) for (let off = -0.49; off < 0.5; off += 0.07) {
      const s = field([4 + off, 2], [12, 10]); const p = s.ps[0]; p.speed = speed; p.d = 1; run(s, 20); must(p.x === 4 && p.y < 1, `tốc độ ${speed} lệch ${off}: ${p.x},${p.y}`);
    }
  },
  "Đi ngẫu nhiên không bao giờ lọt vào tường"() {
    const s = arena(["a", "b", "c", "d"], { drop: "vua", roundSec: 180, map: Object.keys(MAPS)[Math.floor(Math.random() * 7)] });
    for (let i = 0; i < 40000; i++) for (const p of s.ps) {
      if (Math.random() < 0.2) p.d = Math.floor(Math.random() * 5);
      move(s, p, p.d, paceOf(5));
      for (const x of [Math.floor(p.x + 1e-6), Math.ceil(p.x - 1e-6)]) for (const y of [Math.floor(p.y + 1e-6), Math.ceil(p.y - 1e-6)]) must(x >= 0 && y >= 0 && x < s.w && y < s.h && !s.grid[y * s.w + x], `lọt tường ở ${p.x},${p.y}`);
      must(Number.isInteger(p.x) || Number.isInteger(p.y), "lệch cả hai chiều");
    }
  },
  "Giới hạn số bom, mỗi ô một quả"() {
    const s = field([2, 0], [12, 10]); const p = s.ps[0]; must(putBomb(s, p) && !putBomb(s, p), "hai quả một ô"); p.x = 6; must(!putBomb(s, p), "quá số bom"); p.bomb = 2; must(putBomb(s, p), "có hai bom mà không đặt được");
  },
  "Đếm ngược đúng giờ rồi nổ"() { const s = field([2, 0], [12, 10]); putBomb(s, s.ps[0]); s.ps[0].x = 12; must(!run(s, FUSE - 1).length && step(s).some((e) => e[0] === "f"), "sai giờ"); },
  "Lửa dừng ở tường cứng, phá một viên gạch rồi dừng"() {
    const s = field([4, 4], [12, 10]); const p = s.ps[0]; p.fire = 5; set(s, 6, 4, BRICK); set(s, 7, 4, BRICK); set(s, 4, 2, WALL); putBomb(s, p); [p.x, p.y] = [0, 0];
    const e = run(s, FUSE); const f = e.find((x) => x[0] === "f")[1]; const has = (x, y) => f.includes(y * 13 + x);
    must(has(5, 4) && has(6, 4) && !has(7, 4), "gạch"); must(has(4, 3) && !has(4, 2) && !has(4, 1), "tường"); must(has(0, 4) && has(4, 9) && !has(4, 10), "tầm"); must(s.grid[4 * 13 + 6] === 0 && s.grid[4 * 13 + 7] === BRICK, "phá sai");
  },
  "Xuyên gạch thì phá hết hàng gạch trong tầm"() { const s = field([4, 4], [12, 10]); const p = s.ps[0]; p.fire = 4; p.pierce = 1; set(s, 6, 4, BRICK); set(s, 7, 4, BRICK); putBomb(s, p); [p.x, p.y] = [0, 0]; run(s, FUSE); must(!s.grid[4 * 13 + 6] && !s.grid[4 * 13 + 7], "không xuyên"); },
  "Nổ dây chuyền trong cùng một nhịp"() {
    const s = field([2, 0], [4, 0], [6, 0], [12, 10]); putBomb(s, s.ps[0]); run(s, 20); putBomb(s, s.ps[1]); putBomb(s, s.ps[2]); s.ps.slice(0, 3).forEach((p, i) => { p.x = i * 2; p.y = 10; });
    const e = run(s, FUSE - 20); must(e.filter((x) => x[0] === "f").length === 3 && !s.bombs.length, "không nổ chuỗi");
  },
  "Hai quả cùng nổ thì cùng bị một viên gạch chặn"() {
    const s = field([2, 0], [6, 0], [12, 10]); s.ps[0].fire = s.ps[1].fire = 5; set(s, 4, 0, BRICK); putBomb(s, s.ps[0]); putBomb(s, s.ps[1]); s.ps[0].y = s.ps[1].y = 10;
    const f = run(s, FUSE).filter((x) => x[0] === "f"); must(!f[0][1].includes(5) && !f[1][1].includes(3), "lửa lọt qua gạch vừa vỡ");
  },
  "Bom đặt vào lửa đang cháy thì nổ ngay"() { const s = field([2, 0], [4, 0], [12, 10]); putBomb(s, s.ps[0]); s.ps[0].y = 10; s.ps[1].y = 10; run(s, FUSE); s.ps[1].x = 4; s.ps[1].y = 0; s.ps[1].inv = 1e9; putBomb(s, s.ps[1]); must(step(s).some((e) => e[0] === "f"), "không nổ"); },
  "Hai người cùng dính lửa thì cùng bị nhốt trong một nhịp"() { const s = field([2, 0], [4, 0]); putBomb(s, s.ps[0]); s.ps[0].x = 1; s.ps[1].x = 3; must(!run(s, HIT - 1).some((x) => x[0] === "t"), "dính quá sớm"); const e = step(s); must(e.filter((x) => x[0] === "t").length === 2, "lệch nhịp"); s.ps.forEach((p) => { p.used = true; }); const o = run(s, TRAP.le); must(o.filter((x) => x[0] === "d").length === 2 && s.ps[0].kills === 1 && s.ps[0].self === 1, "tính sai người hạ"); },
  "Lửa còn cháy thì bước vào vẫn dính, tắt rồi thì không"() {
    for (const [wait, dead] of [[FLAME - BURNT - 1, true], [FLAME - 2, false], [FLAME + 1, false]]) { const s = field([2, 0], [12, 10]); putBomb(s, s.ps[0]); s.ps[0].y = 10; run(s, FUSE + wait); s.ps[0].x = 3; s.ps[0].y = 0; run(s, BURNT); must(held(s.ps[0]) === dead, `chờ ${wait}`); }
  },
  "Áo giáp đỡ đúng một lần"() { const s = field([2, 0], [12, 10]); const p = s.ps[0]; p.shield = 1; putBomb(s, p); run(s, FUSE + FLAME); must(p.alive && !p.shield, "giáp"); s.t += 100; putBomb(s, p); run(s, HIT); must(held(p), "bất tử"); },
  "Đá bom: trượt tới khi gặp vật cản, không trượt đè lên người"() {
    const s = field([2, 0], [9, 0]); const p = s.ps[0]; must(!kickBomb(s, p), "chưa có đồ đã đá được"); p.kick = 1; putBomb(s, p); p.x = 1; p.face = 2; must(kickBomb(s, p), "không đá được"); run(s, 25); must(near(s.bombs[0].x, 8), `dừng ở ${s.bombs[0].x}`);
    must(s.ps.every((q) => Math.abs(q.x - s.bombs[0].x) >= 0.95), "đè lên người");
  },
  "Nhặt đồ: cộng chỉ số, không quá mức tối đa; lửa đốt đồ trên sàn"() {
    const s = field([2, 0], [12, 10]); const p = s.ps[0]; for (let i = 0; i < 9; i++) { s.items[2] = "bomb"; step(s); } must(p.bomb === TOP.bomb, "quá mức");
    s.items[4] = "fire"; putBomb(s, p); p.y = 10; run(s, FUSE); must(!s.items[4], "đồ không cháy");
  },
  "Đồ rơi từ gạch không bị chính quả bom đó đốt"() { const s = field([2, 0], [12, 10]); set(s, 3, 0, BRICK); s.hide[3] = "speed"; putBomb(s, s.ps[0]); s.ps[0].y = 10; run(s, FUSE); must(s.items[3] === "speed", "mất đồ"); },
  "Bản đồ công bằng: chỗ xuất phát thoáng, đồ chia đều, đồ mạnh ở xa, không lộ đồ giấu"() {
    for (const map of Object.keys(MAPS)) for (let n = 2; n <= MAX_BOOM; n++) for (let k = 0; k < 20; k++) {
      const s = arena(Array.from({ length: n }, (_, i) => `p${i}`), { drop: "vua", roundSec: 60, map });
      must(new Set(s.ps.map((p) => cellOf(s, p))).size === n, `${n} người trùng chỗ`);
      s.ps.forEach((p) => { must(!s.grid[cellOf(s, p)], `${n} người: xuất phát trong tường`); const out = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, y]) => { const c = p.x + x; const r = p.y + y; return c >= 0 && r >= 0 && c < s.w && r < s.h && !s.grid[r * s.w + c]; }); must(out.length >= 2, "bí chỗ xuất phát"); });
      Object.entries(s.hide).forEach(([i, kind]) => { must(s.grid[i] === BRICK, "đồ ngoài gạch"); if (ITEMS[kind].rare) must(s.ps.every((p) => Math.abs(p.x - (i % s.w)) + Math.abs(p.y - Math.floor(i / s.w)) > 4), "đồ mạnh quá gần"); });
      must(!JSON.stringify(whole(s)).includes("pierce") && !JSON.stringify(whole(s)).includes("hide"), "lộ đồ giấu");
    }
  },
  "Bản đồ nào cũng cân đối, đi thông được khắp nơi, đặt quả đầu tiên thì có chỗ nấp"() {
    for (const map of Object.keys(MAPS)) for (let n = 2; n <= MAX_BOOM; n++) {
      const s = arena(Array.from({ length: n }, (_, i) => `p${i}`), { drop: "vua", roundSec: 60, map }); const { w, h, grid } = s; const at = `${map} ${n} người`;
      const hard = (c, r) => grid[r * w + c] === WALL; let open = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { must(grid[y * w + x] === grid[y * w + w - 1 - x] && grid[y * w + x] === grid[(h - 1 - y) * w + x], `${at}: lệch`); must(!hard(x, y) || (x && y && x < w - 1 && y < h - 1), `${at}: vật cứng ở mép`); if (!hard(x, y)) open++; }
      const walk = (from, stop) => { const seen = new Set([from]); for (const i of seen) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = (i % w) + x; const r = Math.floor(i / w) + y; if (c >= 0 && r >= 0 && c < w && r < h && !stop(grid[r * w + c])) seen.add(r * w + c); } return seen; };
      must(walk(0, (v) => v === WALL).size === open, `${at}: có ô bị bịt kín`);
      s.ps.forEach((p) => { const near = [...walk(cellOf(s, p), (v) => v)].map((i) => [i % w, Math.floor(i / w)]); must(near.some(([a, b]) => near.some(([x, y]) => (x !== a && y !== b) || Math.abs(x - a) + Math.abs(y - b) > p.fire)), `${at}: không có chỗ nấp`); });
    }
  },
  "Mỗi hiệp một bản đồ khác hiệp trước; chọn sẵn thì giữ nguyên"() {
    const g = openGame("boom", null, "ABCDE"); ["An", "Bình"].forEach((name) => g.addPlayer({ name })); const { id } = g.g.players[0]; g.act(id, "SETTINGS", { rounds: 3, map: "constructor", mode: "x" }); must(g.g.settings.map === RANDOM_MAP && g.g.settings.mode === "le", "nhận cài đặt lạ");
    g.act(id, "START"); let old = ""; for (let r = 0; r < 3; r++) { must(g.g.map !== old && g.s.map === g.g.map && whole(g.s).m === g.g.map, "trùng bản đồ"); old = g.g.map; now += 5001; g.tick(now); g.s.ps[1].alive = false; now += TICK; g.beat(now); now += 5001; g.tick(now); }
    g.act(id, "LOBBY"); g.act(id, "SETTINGS", { map: "ha-long" }); g.act(id, "START"); must(g.s.map === "ha-long" && g.s.w === WIDE && g.s.h === TALL, "sai bản đồ đã chọn");
  },
  "Tối đa 4 người: bot nhường chỗ cho người, phòng đông hơn thì không đổi sang được"() {
    const g = openGame("boom", null, "ABCDE"); const a = g.addPlayer({ name: "An" }); g.act(a.id, "BOTS", 9); must(g.g.players.length === 4, `có ${g.g.players.length} người`);
    for (const name of ["Bình", "Cường", "Dũng"]) must(g.addPlayer({ name }), "bot không nhường chỗ"); must(g.full() && !g.addPlayer({ name: "Em" }) && !g.g.players.some((p) => p.bot), "nhận người thứ năm");
    const w = openGame("wolf", null, "ABCDE"); for (let i = 0; i < 5; i++) w.addPlayer({ name: `N${i}` }); w.events = []; w.act(w.g.players[0].id, "GAME", "boom"); must(!w.events.some((e) => e.t === "game") && /tối đa 4/.test(w.g.error), "đổi game được dù quá đông");
    const x = openGame("wolf", null, "ABCDE"); x.addPlayer({ name: "An" }); x.act(x.g.players[0].id, "BOTS", 9); const y = openGame("boom", { schema: 0, g: structuredClone(x.g) }, "ABCDE"); must(y.g.players.length === 4 && !y.g.players[0].bot, "đổi game không bớt bot");
  },
  "Đội 2 đấu 2: cần đủ 4, chia đều, đổi đội, mỗi đội một bên"() {
    const g = openGame("boom", null, "ABCDE"); const [a, b, c] = ["An", "Bình", "Cường"].map((name) => g.addPlayer({ name })); g.act(a.id, "SETTINGS", { mode: "doi" }); g.act(a.id, "START"); must(g.g.phase === "LOBBY" && /đủ 4/.test(g.g.error), "thiếu người vẫn mở");
    g.act(a.id, "BOTS", 1); const even = () => g.g.players.filter((p) => p.team === 0).length === 2; must(even() && a.team !== b.team && a.team === c.team, "chia đội sai");
    g.act(b.id, "TEAM", a.id); must(a.team !== b.team && even(), "người thường đổi đội cho người khác"); g.act(b.id, "TEAM", b.id); must(a.team !== b.team && even(), "đổi được dù đội kia đủ người thật"); g.act(a.id, "TEAM", a.id); must(a.team === b.team && even(), "bot không nhường"); g.act(a.id, "TEAM", b.id); must(a.team !== b.team && even(), "chủ phòng không đổi được");
    g.act(a.id, "START"); must(g.g.phase === "COUNT", g.g.error); const side = (t) => new Set(g.s.ps.filter((p) => p.team === t).map((p) => p.x)); must(side(0).size === 1 && side(1).size === 1 && [...side(0)][0] !== [...side(1)][0], "đồng đội không cùng bên"); must(whole(g.s).tm.length === 4, "không gửi đội");
    now += 5001; g.tick(now); const [p, q] = [0, 1].map((t) => g.s.ps.filter((x) => x.team === t)); q[0].alive = false; p[0].alive = false; g.judge(); must(!g.judge(), "hết hiệp quá sớm"); q[1].alive = false; now += TICK; g.beat(now); must(g.g.phase === "SCORE" && g.g.show.team === 0 && g.g.show.by === null && g.g.players.filter((x) => x.team === 0).every((x) => x.rounds === 1) && g.g.players.filter((x) => x.team === 1).every((x) => !x.rounds), "cả đội phải được tính thắng");
    g.finish(); must(g.g.players.every((x) => x.won === (x.team === 0) && x.gain === (x.team === 0 ? 2 : 0)), `điểm đội ${g.g.players.map((x) => x.gain)}`);
  },
  "Đấu đội: rời hết một đội thì hết ván, người vào thay vào đúng đội thiếu"() {
    const g = openGame("boom", null, "ABCDE"); const all = ["An", "Bình", "Cường", "Dũng"].map((name) => g.addPlayer({ name })); g.act(all[0].id, "SETTINGS", { mode: "doi" }); g.act(all[0].id, "START"); const [x, y] = all.filter((p) => p.team === 1); g.leave(x.id); must(g.g.phase !== "END_GAME", "còn đồng đội mà đã hết"); const e = g.addPlayer({ name: "Em" }); must(e.team === 1, "vào nhầm đội"); g.leave(y.id); must(g.g.phase === "END_GAME", "mất cả đội mà chưa hết");
  },
  "Lửa đồng đội không gây hại; lửa của mình và của đối thủ thì có, kể cả khi cháy chung một ô"() {
    const duo = (...at) => { const s = field(...at); s.ps.forEach((p, i) => { p.team = i % 2; }); return s; };
    let s = duo([2, 0], [12, 10], [3, 0], [12, 8]); putBomb(s, s.ps[0]); s.ps[0].x = 8; run(s, HIT); must(!s.ps[2].trap, "đồng đội dính lửa"); s = duo([2, 0], [3, 0], [12, 10], [12, 8]); putBomb(s, s.ps[0]); s.ps[0].x = 8; run(s, HIT); must(held(s.ps[1]) && s.ps[1].by === 0, "đối thủ không sao");
    s = duo([2, 0], [12, 10], [12, 8], [6, 0]); putBomb(s, s.ps[0]); run(s, HIT); must(held(s.ps[0]) && s.ps[0].by === 0, "bom mình không hại mình");
    s = duo([2, 0], [6, 0], [4, 0], [12, 10]); putBomb(s, s.ps[0]); putBomb(s, s.ps[1]); s.ps[0].x = 12; s.ps[1].x = 12; s.ps[1].y = 4; run(s, HIT); must(held(s.ps[2]) && s.ps[2].by === 1, "cháy chung một ô");
  },
  "Bong bóng: đồng đội chạm thì thoát, đối thủ chạm thì bị loại, vừa bị nhốt thì chưa chạm vỡ được, đang bị nhốt thì không làm gì được"() {
    const make = (at) => { const s = field([4, 0], [12, 10], at, [0, 10]); s.ps.forEach((p, i) => { p.team = i % 2; }); s.fl[4] = { t: s.t + BURNT + 1, o: ["p1"] }; run(s, BURNT); must(held(s.ps[0]), "không bị nhốt"); return s; };
    let s = make([12, 0]); const p = s.ps[0]; p.d = 2; must(!putBomb(s, p) && !kickBomb(s, p), "bị nhốt vẫn đặt bom"); s.ps[2].x = 5; s.ps[2].d = 4; run(s, 5); must(p.alive && !p.trap && p.inv > s.t && !s.ps[1].kills, "đồng đội không cứu được");
    s = make([12, 0]); [s.ps[3].x, s.ps[3].y] = [4, 0]; step(s); must(held(s.ps[0]), "vừa nhốt đã vỡ"); const e = run(s, GRACE); must(!s.ps[0].alive && s.ps[3].kills === 1 && e.some((x) => x[0] === "d" && x[3] === 1), "đối thủ chạm không vỡ");
    s = make([12, 0]); [s.ps[3].x, s.ps[3].y, s.ps[2].x] = [4, 0, 4]; run(s, GRACE + 2); must(s.ps[0].alive && !s.ps[0].trap, "cùng tới thì cứu được trước");
    s = make([12, 0]); run(s, TRAP.doi); must(!s.ps[0].alive && s.ps[1].kills === 1, "hết giờ không ai cứu thì phải bị loại, tính cho người đặt bom");
  },
  "Đấu lẻ: mỗi hiệp tự thoát một lần, giờ tử thần thì không"() {
    const s = field([4, 0], [12, 10]); const p = s.ps[0]; const hit = () => { s.fl[4] = { t: s.t + BURNT + 1, o: ["p1"] }; run(s, BURNT); must(held(p), "không bị nhốt"); run(s, TRAP.le + 1); }; hit(); must(p.alive && !p.trap, "lần đầu không tự thoát"); s.t += 100; hit(); must(!p.alive && s.ps[1].kills === 1, "thoát hoài");
    const z = field([6, 4], [12, 10]); z.left = DEATH - 1; z.fl[4 * 13 + 6] = { t: z.t + BURNT + 1, o: ["p1"] }; z.ps[1].x = 8; z.ps[1].y = 6; run(z, TRAP.le + BURNT + 1); must(!z.ps[0].alive, "giờ tử thần vẫn tự thoát");
  },
  "Giờ tử thần: khép đúng giờ từng vòng, thiêu gạch và đồ, ai đứng trong lửa bị loại ngay, giữa bàn luôn còn chỗ và đi thông nhau"() {
    for (const map of Object.keys(MAPS)) {
      const s = arena(["a", "b"], { drop: "vua", roundSec: 60, map }); const { w, h } = s; Object.assign(s.ps[0], { x: 4, y: 4 }); s.grid[4 * w + 4] = 0; s.left = BURN[0] + 1; s.nx = 1e9;
      must(!run(s, 0).length && s.rings === 0, "cháy sớm"); step(s); must(s.ps[1].alive, "loại quá sớm"); run(s, BURNT - 1); must(s.rings === 1 && !s.ps[1].alive && s.ps[0].alive, `${map}: vòng ngoài`); s.ps[1].alive = true; Object.assign(s.ps[1], { x: 12, y: 4 }); s.grid[4 * w + 12] = 0;
      while (s.left > BURN[3]) step(s); must(s.rings === 4 && s.ps.every((p) => p.alive), `${map}: vòng trong`); s.grid.forEach((v, i) => must(v !== BRICK || ringOf(s, i) >= 4, `${map}: còn gạch trong lửa`));
      for (const n of BURN.keys()) if (n >= 3) {
        while (s.left > BURN[n]) step(s); const ok = s.grid.map((v, i) => i).filter((i) => s.grid[i] !== WALL && ringOf(s, i) > n); const seen = new Set([ok[0]]); for (const i of seen) for (const j of [i + 1, i - 1, i + w, i - w]) if (ok.includes(j)) seen.add(j); must(seen.size === ok.length && ok.length > 20, `${map}: giữa bàn bị cắt rời, ${seen.size}/${ok.length}`);
      }
      must(h === TALL, "cỡ");
    }
  },
  "Người bị loại: ném vào từ bốn phía, chờ mới ném tiếp, rơi vào ô trống ngoài tường lửa, không tự loại được ai"() {
    const s = field([4, 0], [12, 10], [0, 10]); const p = s.ps[0]; must(!throwBomb(s, p, 1, 2), "còn sống đã ném"); p.alive = false; p.ready = 0;
    for (let u = 0; u < lap(s); u += 0.37) for (let far = 1; far <= GHOST.far; far++) { const i = aim(s, u, far); must(i === -1 || !s.grid[i], "ném vào tường"); const q = perch(s, u); must(q.x < 0 || q.y < 0 || q.x > 12 || q.y > 10, "đứng trong bàn"); } s.left = BURN[1]; must(ringOf(s, aim(s, 6.5, 1)) >= 2, "ném vào tường lửa"); s.left = 2000;
    must(throwBomb(s, p, 8.5, 3) && !throwBomb(s, p, 8.5, 3), "ném liên tục"); const e = run(s, GHOST.fly + 1); must(e.some((x) => x[0] === "h") && s.bombs.length === 1 && s.bombs[0].x === 8 && s.bombs[0].y === 2, "rơi sai chỗ"); s.ps[1].x = 8; s.ps[1].y = 3; run(s, HIT); must(held(s.ps[1]) && s.ps[1].soft, "không dính"); run(s, TRAP.le + 2); must(s.ps[1].alive && !s.ps[1].trap && !s.ps[1].used && !p.kills, "bom ngoài bàn loại được người");
    p.gone = true; p.ready = 0; must(!throwBomb(s, p, 8.5, 3), "đã rời phòng vẫn ném");
  },
  "Đặc sản: bản đồ nào cũng có, báo trước đủ lâu, đối xứng, làm đúng việc, không xảy ra trong giờ tử thần"() {
    for (const map of Object.keys(MAPS)) for (let k = 0; k < 12; k++) {
      const s = arena(["a", "b", "c", "d"], { drop: "it", roundSec: 60, map }); s.ps.forEach((p) => { p.inv = 1e9; }); const flip = (i) => (s.h - 1 - Math.floor(i / s.w)) * s.w + s.w - 1 - (i % s.w);
      const e = []; let warn = null; while (!warn) { e.splice(0, 1e9, ...step(s)); warn = e.find((x) => x[0] === "w")?.[1]; must(s.t < 400, `${map}: không xảy ra`); } must(warn.at - s.t === WARN, `${map}: báo trước ${warn.at - s.t}`); if (Array.isArray(warn.a)) must(warn.a.length && warn.a.every((i) => s.grid[i] !== WALL && warn.a.includes(flip(i))), `${map}: không đối xứng`);
      const spot = s.grid.map((v, i) => i).filter((i) => !s.grid[i] && ringOf(s, i) > 0)[k]; s.bombs = [{ n: 1, x: spot % s.w, y: Math.floor(spot / s.w), o: "a", fuse: 1e9, r: 1, pi: false, v: 0 }]; const bricks = s.grid.filter((v) => v === BRICK).length; const was = [s.bombs[0].x, s.bombs[0].y]; const all = run(s, warn.end - s.t); const has = (x) => all.some((y) => y[0] === x);
      if (map === "cau-rong" || map === "hoi-an") must(has("f"), `${map}: không có lửa`); if (map === "ha-long") must(!s.bombs.length && has("q"), "sóng không cuốn bom"); if (map === "tay-bac") must(s.grid.filter((v) => v === BRICK).length > bricks, "không mọc"); if (map === "sai-gon") must(all.filter((x) => x[0] === "i").length > 0, "không rơi đồ");
      if (map === "cuu-long") { run(s, 12); const b = s.bombs[0]; must(Number.isInteger(b.x) && Number.isInteger(b.y) && !b.v && !s.grid[b.y * s.w + b.x], `bom trôi dừng ở ${b.x},${b.y}, từ ${was}`); }
      must(!s.sp, `${map}: không dứt`); while (s.left > 5) { step(s); must(!s.sp || s.left > DEATH, `${map}: còn đặc sản trong giờ tử thần`); }
    }
  },
  "Mạng nhanh chậm không đều: giữ đúng số nhịp máy kia đã đi"() {
    const s = field([2, 0], [12, 10]); const p = s.ps[0]; steer(s, p, 1, 2, 0); run(s, 5); steer(s, p, 2, 0, 7); run(s, 6); must(p.ack === 2 && near(p.x, 2 + 7 * paceOf(BASE.speed)), `đi ${(p.x - 2) / paceOf(BASE.speed)} nhịp`);
  },
  "Phím tới trễ: tính lùi đúng chỗ bấm, không vọt quá ngã rẽ, trễ quá thì chỉ lùi có hạn"() {
    for (const late of [1, 3, 6]) {
      const go = (wait) => { const s = field([2, 0], [12, 10]); const p = s.ps[0]; p.speed = 3; steer(s, p, 1, 2, 0); run(s, 9 + wait); steer(s, p, 2, 3, 9); run(s, 12 - wait); return p; };
      const [a, b] = [go(0), go(late)]; must(near(a.x, b.x) && near(a.y, b.y) && a.y > 1 && a.since === b.since, `trễ ${late}: ${b.x},${b.y} thay vì ${a.x},${a.y}`);
    }
    const s = field([2, 0], [12, 10]); const p = s.ps[0]; steer(s, p, 1, 2, 0); run(s, 30); const { x } = p; steer(s, p, 2, 0, 0); must(p.x < x && x - p.x < 7 * paceOf(0), `lùi ${x - p.x} ô`);
    const z = field([2, 0], [12, 10]); const q = z.ps[0]; steer(z, q, 1, 2, 0); run(z, 9); set(z, 2, 0, BRICK); steer(z, q, 2, 3, 3); must(Math.floor(q.x) > 2 || q.x === 3, `lùi vào gạch mọc lại ${q.x}`);
  },
  "Bấm đặt bom rồi chạy tiếp: tin tới trễ vẫn đặt đúng ô lúc bấm, không nhốt người đặt"() {
    const s = field([2, 0], [12, 10]); const p = s.ps[0]; p.speed = 3; steer(s, p, 1, 2, 0); run(s, 1); const spot = cellOf(s, p); run(s, 4); must(p.x > 2.95 && putBomb(s, p, spot) && s.bombs[0].x === 2, "bom sai ô"); run(s, 4); must(p.x > 4, "bị chặn"); p.trail = []; must(putBomb(s, { ...p, bomb: 9 }, 0) && s.bombs[1].x !== 0, "nhận ô ở quá xa");
  },
  "Đứng ở đâu cũng đi được ít nhất một hướng, không hướng nào làm lọt vào bom hay tường"() {
    for (let k = 0; k < 400; k++) {
      const s = arena(["a", "b"], { drop: "vua", roundSec: 180, map: Object.keys(MAPS)[k % 7] }); const p = s.ps[0]; p.bomb = 9; s.grid = s.grid.map((v) => (v === BRICK && Math.random() < 0.7 ? 0 : v));
      for (let i = 0; i < 120; i++) {
        if (Math.random() < 0.06) putBomb(s, p);
        const free = (d) => { const t = { ...p }; move(s, t, d, 0.3); return Math.abs(t.x - p.x) + Math.abs(t.y - p.y) > 1e-6; }; const inside = Math.abs(p.x - Math.round(p.x)) + Math.abs(p.y - Math.round(p.y)) > 1e-6; must(!inside || [1, 2, 3, 4].some(free), `kẹt ở ${p.x},${p.y}`);
        const before = s.bombs.filter((b) => Math.abs(b.x - p.x) < 0.9 && Math.abs(b.y - p.y) < 0.9); move(s, p, 1 + Math.floor(Math.random() * 4), paceOf(p.speed = k % 6)); must(s.bombs.every((b) => before.includes(b) || Math.abs(b.x - p.x) >= 0.9 || Math.abs(b.y - p.y) >= 0.9), `chui vào bom ở ${p.x},${p.y}`);
      }
    }
  },
  "Một ván trọn: hiệp, điểm, người thắng, về phòng chờ"() {
    const g = openGame("boom", null, "ABCDE"); ["An", "Bình", "Cường"].forEach((name) => g.addPlayer({ name })); const [a, b, c] = g.g.players;
    g.act(b.id, "START"); must(g.g.phase === "LOBBY", "người thường mở được ván"); g.act(a.id, "SETTINGS", { rounds: 2 }); g.act(a.id, "START"); must(g.g.phase === "COUNT" && g.picture().all.ids.length === 3, "chưa đếm ngược"); must(!g.live(a.id, { k: g.key(), b: 1 }) && !g.s.bombs.length, "đếm ngược đã đặt bom");
    for (let r = 1; r <= 2; r++) {
      now += 5001; g.tick(now); must(g.g.phase === "FIGHT" && g.pace() === TICK, "chưa đấu"); for (let i = 0; i < 40; i++) { now += TICK; g.beat(now); }
      must(g.s.t === 40, `chạy ${g.s.t} nhịp`); for (const x of g.s.ps) if (x.id !== a.id) x.alive = false; g.s.ps.find((x) => x.id === a.id).kills = 1; now += TICK; g.beat(now); must(g.g.phase === "SCORE" && g.g.show.by === a.id && g.pace() === 0, "không chốt hiệp"); now += 5001; g.tick(now);
    }
    must(g.g.phase === "END_GAME" && a.won && a.gain === 2 && b.gain === 0 && a.pts === 202, `điểm ${a.pts} ${a.gain}`); g.act(a.id, "LOBBY"); must(g.g.phase === "LOBBY" && !g.s && c.score === 0, "không về phòng chờ");
  },
  "Cùng chết là hòa, không ai được điểm hiệp"() { const g = openGame("boom", null, "ABCDE"); ["An", "Bình"].forEach((name) => g.addPlayer({ name })); g.act(g.g.players[0].id, "START"); now += 5001; g.tick(now); g.s.ps.forEach((p) => { p.alive = false; }); now += TICK; g.beat(now); must(g.g.show.by === null && g.g.show.why === "none" && g.g.players.every((p) => !p.rounds), "có người thắng"); },
  "Hết giờ: ai hạ nhiều hơn thì thắng, bằng nhau thì hòa"() { for (const [k, win] of [[1, true], [0, false]]) { const g = openGame("boom", null, "ABCDE"); ["An", "Bình"].forEach((name) => g.addPlayer({ name })); g.act(g.g.players[0].id, "START"); now += 5001; g.tick(now); g.s.left = 1; g.s.ps.forEach((p, i) => { p.x = i ? 12 : 4; p.y = 4; }); g.s.ps[0].kills = k; now += TICK; g.beat(now); must(!!g.g.show.by === win && g.g.show.why === "time", "sai"); } },
  "Lưu giữa trận rồi mở lại thì đấu tiếp; mất bàn đấu thì đấu lại hiệp đó"() {
    const g = openGame("boom", null, "ABCDE"); ["An", "Bình"].forEach((name) => g.addPlayer({ name })); g.act(g.g.players[0].id, "START"); now += 5001; g.tick(now); for (let i = 0; i < 30; i++) { now += TICK; g.beat(now); } const [x, y] = structuredClone([g.save(), g.saveInk()]);
    const f = openGame("boom", x, "ABCDE"); f.loadInk(y); f.woke(); now += 9000; f.beat(now); must(f.s.t === 31, `nhảy tới nhịp ${f.s.t}`); const h = openGame("boom", x, "ABCDE"); h.loadInk(null); h.woke(); must(h.g.phase === "COUNT" && h.g.round === 1 && h.s, "kẹt");
  },
  "Rời giữa trận: còn một người thì hết ván; vào giữa trận thì đấu từ hiệp sau"() {
    const g = openGame("boom", null, "ABCDE"); ["An", "Bình"].forEach((name) => g.addPlayer({ name })); g.act(g.g.players[0].id, "START"); now += 5001; g.tick(now); const c = g.addPlayer({ name: "Cường" }); must(!c.inGame && g.s.ps.length === 2, "vào ngang trận"); g.s.ps[0].alive = false; now += TICK; g.beat(now); now += 5001; g.tick(now); must(c.inGame && g.s.ps.length === 3, "hiệp sau không được đấu");
    g.leave(g.g.players[1].id); must(g.g.phase !== "END_GAME", "còn hai người mà đã hết"); g.leave(c.id); must(g.g.phase === "END_GAME", "còn một người mà chưa hết");
  },
  "Đổi game giữ người, bot và điểm"() { let g = openGame("wolf", null, "ABCDE"); g.addPlayer({ name: "An" }); g.act(g.g.players[0].id, "BOTS", 3); g.g.players[0].score = 5; const old = structuredClone(g.g); g = openGame("boom", { schema: 0, g: old }, "ABCDE"); must(g.g.players.length === 4 && g.g.players[0].score === 5 && g.g.settings.rounds === 3, "mất"); },
};

/** Nhiều ván toàn bot: không kẹt, ai cũng chơi ra trò. */
function bots(games) {
  const sum = { rounds: 0, secs: 0, time: 0, draw: 0, self: 0, kills: 0, broke: 0, got: 0, maxMs: 0, ms: 0, beats: 0 };
  for (let k = 0; k < games; k++) {
    const g = openGame("boom", null, "ABCDE"); g.addPlayer({ name: "Chủ" }); g.act(g.g.players[0].id, "BOTS", process.env.DOI ? 3 : 1 + (k % 3)); g.g.players[0].bot = { s: 0, key: "", todo: [], says: [], mem: {} }; g.g.players[0].host = true; const chu = g.g.players[0].id;
    g.act(chu, "SETTINGS", { mode: process.env.DOI || k % 3 === 2 ? "doi" : "le", roundSec: 120 });
    g.people = () => [g.g.players[0]];
    g.act(chu, "START");
    for (let i = 0; i < 20000 && g.g.phase !== "END_GAME"; i++) {
      now += TICK;
      if (g.g.phase === "FIGHT") { const t = performance.now(); g.judge = () => new Set(g.s.ps.filter((p) => p.alive).map((p) => p.team ?? p.id)).size < 2 || g.s.left <= 0; const { s } = g; g.beat(now); const d = performance.now() - t; sum.ms += d; sum.beats++; sum.maxMs = Math.max(sum.maxMs, d); if (g.g.phase === "SCORE") { sum.rounds++; sum.secs += s.t / 20; if (g.g.show.why === "time") sum.time++; if (!g.g.show.by && g.g.show.team === null) sum.draw++; } } else g.tick(now);
    }
    must(g.g.phase === "END_GAME", `ván ${k} kẹt ở ${g.g.phase}`);
    g.g.players.forEach((p) => { sum.self += p.st.self; sum.kills += p.st.kills; sum.broke += p.st.broke; sum.got += p.st.got; });
  }
  console.log(`  ${games} ván bot: ${sum.rounds} hiệp, trung bình ${(sum.secs / sum.rounds).toFixed(0)} giây, hết giờ ${sum.time}, hòa ${sum.draw}, hạ ${sum.kills}, tự hủy ${sum.self}, gạch ${sum.broke}, đồ ${sum.got}, mỗi nhịp ${(sum.ms / sum.beats).toFixed(3)} ms`);
  // Ít ván thì may rủi quá lớn, chỉ xét khi chạy nhiều ván.
  if (games >= 60) { must(sum.kills > sum.self, "bot tự hủy nhiều hơn hạ người"); must(sum.time < sum.rounds * 0.6, "bot nhát, toàn hết giờ"); }
}
let bad = 0;
for (const [name, f] of Object.entries(tests)) try { f(); console.log("  ĐẠT ", name); } catch (e) { bad++; console.log("  HỎNG", name, "-", e.message, e.stack.split("\n")[2]); }
try { bots(Number(process.env.VAN) || 33); } catch (e) { bad++; console.log("  HỎNG bot -", e.message); }
console.log(bad ? `HỎNG ${bad}` : "ĐẠT luật Đặt Boom");
process.exit(bad ? 1 : 0);
