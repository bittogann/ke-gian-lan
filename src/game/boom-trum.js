/*
 * Đánh boss của Đặt Boom: bảy con trùm, mỗi con một cách đánh. Chỉ là phép tính, máy chủ gọi roam() và wound() mỗi nhịp từ step() trong boom-luat.js.
 * Hình vẽ ở ../ui/boom-trum.js. Tên, câu chữ và bàn đấu ở BOSSES trong boom-config.js.
 *
 * s.boss: { x, y: giữa thân, d: hướng mặt, hp, max, n: số người lúc đầu, act: đang làm gì, at, end: từ nhịp nào tới nhịp nào, mad: đã nổi điên, inv: tới nhịp này mới trúng đòn tiếp,
 *   marks: đòn sắp giáng, còn lại tùy con: path (vết bò), kids (đàn con), fakes (bóng giả), arms (xúc tu) }.
 * Thân rộng ba ô. Đòn nào cũng tô đỏ các ô trước rồi mới giáng, nên nhìn sàn là tránh được. Trùm giẫm lên đồ vỡ được thì đồ vỡ.
 */
import { rnd, shuffle } from "./config.js";
import { BOSSES, DIR, sec } from "./boom-config.js";
import { around, burn } from "./boom-dac-san.js";
import { BRICK, WALL, bombAt, cell, cellOf, free, move } from "./boom-luat.js";

const HURT = sec(0.6); // vừa trúng đòn thì chừng này sau mới trúng tiếp
const MOST = 3; // một loạt nổ trừ nhiều nhất chừng này máu, chưa kể nhân đôi
/** Đang choáng hoặc nghỉ: chạm vào không sao, trúng bom thì đau gấp đôi. */
const SOFT = ["choang", "met", "nghi"];
/** Đang ở dưới sàn, trên không hoặc vừa biến mất: không chạm được ai và không trúng đòn. */
const AWAY = ["lan", "rinh", "nhay", "bien", "hien"];
const soft = (z) => SOFT.includes(z.act);
const away = (z) => AWAY.includes(z.act);
const step3 = [-1, 0, 1];

/* ── Tính toán chung ── */
const fits = (s, x, y) => step3.every((a) => step3.every((b) => cell(s, x + a, y + b) !== WALL));
const square = (s, x, y, r = 1) => { const out = []; for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) if (i >= 0 && j >= 0 && i < s.w && j < s.h) out.push(j * s.w + i); return out; };
const gap = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const nodes = (s) => { const out = []; for (let y = 1; y < s.h - 1; y++) for (let x = 1; x < s.w - 1; x++) if (fits(s, x, y)) out.push({ x, y }); return out; };
const nearestFit = (s, p) => nodes(s).sort((a, b) => gap(a, p) - gap(b, p))[0];
/** Người đang bị nhắm: gần nhất trong những ai chạy nhảy được. */
const prey = (s, from = s.boss) => { const list = s.ps.filter(free); return (list.length ? list : s.ps.filter((p) => p.alive)).sort((a, b) => gap(a, from) - gap(b, from))[0] || { x: s.w >> 1, y: s.h >> 1 }; };
const someone = (s) => { const list = s.ps.filter(free); return list.length ? list[rnd(list.length)] : prey(s); };
/** Bước đầu tiên trên đường tới chỗ gần đích nhất. ok(x, y): đi được không, ban: hướng không được đi ngay. */
function route(s, x, y, goal, ok, ban = 0) {
  const seen = new Map([[y * s.w + x, 0]]); const line = [[x, y, 0]]; let best = [x, y, 0]; let top = Infinity;
  for (const [a, b, first] of line) {
    const far = Math.abs(a - goal.x) + Math.abs(b - goal.y);
    if (first && far < top) { top = far; best = [a, b, first]; }
    for (let d = 1; d < 5; d++) {
      if (!first && d === ban) continue;
      const u = a + DIR[d][0]; const v = b + DIR[d][1];
      if (seen.has(v * s.w + u) || !ok(u, v)) continue;
      seen.set(v * s.w + u, 1); line.push([u, v, first || d]);
    }
  }
  return best[2];
}
const back = (d) => (d ? ((d + 1) % 4) + 1 : 0);
/** Hướng từ trùm tới p: theo chiều lệch nhiều hơn. */
const facing = (z, p) => (Math.abs(p.x - z.x) > Math.abs(p.y - z.y) ? (p.x > z.x ? 2 : 4) : p.y > z.y ? 3 : 1);
/** Các ô thẳng trước mặt, rộng wide ô mỗi bên, tới khi gặp vật cứng. */
function beam(s, x, y, d, from, wide = 1, far = 20) {
  const [dx, dy] = DIR[d]; const out = [];
  for (let q = -wide; q <= wide; q++) for (let k = from; k <= far; k++) {
    const u = x + dx * k + (dy ? q : 0); const v = y + dy * k + (dx ? q : 0);
    if (cell(s, u, v) === WALL) break;
    out.push(v * s.w + u);
  }
  return out;
}
/** Phá đồ vỡ được ở các ô này. Đồ giấu bên trong thì rơi ra. */
function crush(s, ev, cells) {
  for (const i of cells) if (s.grid[i] === BRICK) {
    s.grid[i] = 0; ev.push(["g", i]);
    if (s.hide[i]) { s.items[i] = s.hide[i]; delete s.hide[i]; ev.push(["i", i, s.items[i]]); }
  }
}
/** Báo trước một đòn: wait nhịp nữa thì giáng xuống các ô cells. fx: lua cháy, dam đập, muc mực, doc nọc, da đá rơi thành vật chắn, huc đường húc. */
function mark(s, ev, wait, fx, cells) {
  const list = [...new Set(cells)].filter((i) => s.grid[i] !== WALL);
  const m = { at: s.t + wait, fx, cells: list };
  s.boss.marks.push(m); ev.push(["m", m]);
}
function strike(s, ev, { fx, cells }) {
  if (fx === "huc") return;
  if (fx === "da") {
    for (const i of cells) {
      const at = { x: i % s.w, y: Math.floor(i / s.w) };
      if (s.grid[i] || s.items[i] || bombAt(s, at.x, at.y) || s.ps.some((p) => p.alive && Math.abs(p.x - at.x) < 1 && Math.abs(p.y - at.y) < 1)) continue;
      s.grid[i] = BRICK; ev.push(["b", i]);
      if (!rnd(3)) s.hide[i] = ["bomb", "fire", "speed"][rnd(3)];
    }
    return;
  }
  crush(s, ev, cells);
  if (fx === "lua") burn(s, ev, cells); else { s.slam.push(...cells.map((i) => [i, s.t + 3])); ev.push(["y", cells, fx]); }
}
const begin = (s, z, act, dur) => { z.act = act; z.at = s.t; z.end = s.t + dur; };
/** Đi thêm một nhịp trong các lối rộng ba ô. turn(): chọn hướng mỗi khi tới giữa ô. Trả về false nếu bị chặn. */
function walk(s, ev, z, pace, turn) {
  let go = pace;
  while (go > 1e-9) {
    const mid = Math.abs(z.x - Math.round(z.x)) + Math.abs(z.y - Math.round(z.y)) < 1e-6;
    if (mid) {
      z.x = Math.round(z.x); z.y = Math.round(z.y);
      const d = turn();
      if (!d || !fits(s, z.x + DIR[d][0], z.y + DIR[d][1])) return false;
      z.d = d; crush(s, ev, square(s, z.x + DIR[d][0], z.y + DIR[d][1]));
    }
    const [a, da] = DIR[z.d][0] ? ["x", DIR[z.d][0]] : ["y", DIR[z.d][1]];
    const past = (((z[a] * da) % 1) + 1) % 1; const k = Math.min(go, past > 1 - 1e-6 || past < 1e-6 ? 1 : 1 - past);
    z[a] += da * k; go -= k;
    if (Math.abs(z[a] - Math.round(z[a])) < 1e-6) z[a] = Math.round(z[a]);
  }
  return true;
}
const chase = (s, z, ban = 0) => route(s, z.x, z.y, prey(s), (x, y) => fits(s, x, y), ban);
/** Trôi thẳng tới p, không vướng gì. */
function glide(s, z, p, pace) {
  const dx = p.x - z.x; const dy = p.y - z.y; const far = Math.hypot(dx, dy);
  if (far > pace) { z.x += (dx / far) * pace; z.y += (dy / far) * pace; } else { z.x = p.x; z.y = p.y; }
  z.x = Math.max(1, Math.min(s.w - 2, z.x)); z.y = Math.max(1, Math.min(s.h - 2, z.y));
}
const settle = (z) => { z.x = Math.round(z.x); z.y = Math.round(z.y); };

/* ── Từng con ──
 * Mỗi hàm chạy một nhịp. over: việc đang làm vừa xong, phải chọn việc kế tiếp. Nổi điên (z.mad) thì ra đòn dày hơn.
 */
const ACT = {
  /* Bò như rắn săn mồi, không quay đầu ngay được. Dừng lại thì phun lửa về phía có người. */
  "cau-rong"(s, ev, z, over) {
    if (z.act === "bo") {
      walk(s, ev, z, (z.mad ? 3 : 2.4) / 20, () => {
        const ways = [1, 2, 3, 4].filter((d) => d !== back(z.d) && fits(s, z.x + DIR[d][0], z.y + DIR[d][1]));
        return (ways.length > 1 && !rnd(4) ? ways[rnd(ways.length)] : chase(s, z, back(z.d))) || back(z.d);
      });
      z.path.unshift([z.x, z.y]); z.path.length = Math.min(z.path.length, 70);
      if (!over || z.x % 1 || z.y % 1) return;
      z.d = facing(z, prey(s)); begin(s, z, "phun", sec(1.2));
      const side = z.mad ? [1, 2, 3, 4].filter((d) => d !== z.d && d !== back(z.d)).flatMap((d) => beam(s, z.x, z.y, d, 2, 0)) : [];
      mark(s, ev, sec(1.2), "lua", [...beam(s, z.x, z.y, z.d, 2), ...side]);
    } else if (z.act === "phun") { if (over) begin(s, z, "nghi", sec(1.6)); } else if (over) begin(s, z, "bo", sec(z.mad ? 3 : 4.2));
  },
  /* Rồ máy, húc thẳng tới mép bàn hoặc vật cứng, rồi choáng. */
  "sai-gon"(s, ev, z, over) {
    const rev = (dur) => {
      const run = (d) => { let k = 0; while (fits(s, z.x + DIR[d][0] * (k + 1), z.y + DIR[d][1] * (k + 1))) k++; return k; };
      const p = prey(s);
      const worth = (d) => { const [dx, dy] = DIR[d]; const ahead = (p.x - z.x) * dx + (p.y - z.y) * dy; const aside = Math.abs((p.x - z.x) * dy) + Math.abs((p.y - z.y) * dx); return run(d) < 2 ? -99 : (aside <= 1.6 && ahead > 0 ? 20 : 0) + ahead - aside; };
      z.d = [1, 2, 3, 4].sort((a, b) => worth(b) - worth(a))[0];
      begin(s, z, "no-may", dur); mark(s, ev, dur, "huc", beam(s, z.x, z.y, z.d, 1, 1, run(z.d) + 1));
    };
    if (z.act === "di") { const ok = walk(s, ev, z, 2.1 / 20, () => chase(s, z)); if (over && (!ok || !(z.x % 1 || z.y % 1))) { settle(z); z.left = z.mad ? 2 : 1; rev(sec(1)); } }
    else if (z.act === "no-may") { if (over) begin(s, z, "huc", sec(3)); }
    else if (z.act === "huc") { if (!walk(s, ev, z, 9.5 / 20, () => z.d)) { settle(z); ev.push(["y", [], "rung"]); if (--z.left > 0) rev(sec(0.7)); else begin(s, z, "choang", sec(2.8)); } }
    else if (over) begin(s, z, "di", sec(1.6));
  },
  /* Biến mất, hiện lại chỗ khác cùng bóng giả, thả đèn lửa xuống chỗ có người. Bay nên không vướng vật cứng. */
  "hoi-an"(s, ev, z, over) {
    const drop = (n) => {
      const cells = s.ps.filter(free).map((p) => cellOf(s, p));
      const more = shuffle([...s.grid.keys()].filter((i) => s.grid[i] !== WALL && s.ps.some((p) => p.alive && gap(p, { x: i % s.w, y: Math.floor(i / s.w) }) < 5)));
      const all = [...cells, ...more.slice(0, n)];
      mark(s, ev, sec(1.6), "lua", all.flatMap((i) => [i, ...around(s, i)]));
    };
    if (z.act === "troi") { glide(s, z, prey(s), 1.1 / 20); if (z.mad && s.t === z.at + sec(1.6)) drop(1); if (over) { z.fakes = []; begin(s, z, "bien", sec(0.7)); } }
    else if (z.act === "bien") {
      if (!over) return;
      const p = prey(s); const all = shuffle(nodes(s)).filter((q) => gap(q, p) > 3 && gap(q, p) < 11); const out = [];
      for (const q of all) if (out.length < (z.mad ? 4 : 3) && out.every((o) => gap(o, q) > 4)) out.push(q);
      Object.assign(z, out[0] || nodes(s)[0]); z.fakes = out.slice(1).map((q) => [q.x, q.y]); begin(s, z, "hien", sec(0.7));
    } else if (z.act === "hien") { if (over) { begin(s, z, "tha-den", sec(0.8)); drop(z.n); } } else if (over) begin(s, z, "troi", sec(3.8));
  },
  /* Lặn dưới sàn đuổi theo, vọt lên đớp, nằm thở, rồi quật đuôi và lặn tiếp. */
  "cuu-long"(s, ev, z, over) {
    if (z.act === "lan") {
      const p = prey(s); glide(s, z, p, (z.mad ? 4 : 3.3) / 20);
      if (!over && (s.t < z.at + sec(0.8) || gap(z, p) > 0.6)) return;
      const q = nearestFit(s, p); z.goal = [q.x, q.y]; begin(s, z, "rinh", sec(1)); mark(s, ev, sec(1), "dam", square(s, q.x, q.y));
    } else if (z.act === "rinh") { glide(s, z, { x: z.goal[0], y: z.goal[1] }, 0.25); if (over) { [z.x, z.y] = z.goal; z.d = 3; begin(s, z, "vot", sec(0.5)); } }
    else if (z.act === "vot") { if (over) { if (z.mad && !z.twice) { z.twice = true; begin(s, z, "lan", sec(1.2)); } else { z.twice = false; begin(s, z, "met", sec(2.8)); } } }
    else if (z.act === "met") { if (over) { begin(s, z, "quat", sec(1.1)); mark(s, ev, sec(1.1), "dam", square(s, z.x, z.y, 2)); } }
    else if (over) begin(s, z, "lan", sec(3));
  },
  /* Ngồi yên giữa bàn. Xúc tu quật từ mép vào, nằm lại một lúc: đánh vào xúc tu cũng mất máu. Lâu lâu phun mực quanh mình. */
  "ha-long"(s, ev, z, over) {
    z.arms = z.arms.filter((a) => s.t < a.end);
    if (!over) return;
    if (z.act === "ngoi") {
      if (++z.turns % 3 === 0) { begin(s, z, "muc", sec(1.2)); mark(s, ev, sec(1.2), "muc", square(s, z.x, z.y, 3).filter((i) => Math.abs((i % s.w) - z.x) + Math.abs(Math.floor(i / s.w) - z.y) < 6)); return; }
      const clear = (row, k) => ![...Array(row ? s.w : s.h).keys()].some((q) => cell(s, row ? q : k, row ? k : q) === WALL);
      const lanes = new Map(); const n = 3 + Math.ceil(z.n / 2) + (z.mad ? 2 : 0);
      for (let t = 0; t < 30 && lanes.size < n; t++) {
        const p = t < 6 ? someone(s) : { x: rnd(s.w), y: rnd(s.h) }; const [c, r] = [Math.round(p.x), Math.round(p.y)]; const row = rnd(2) === 0;
        if (row && clear(true, r)) { const d = c < z.x ? 2 : 4; lanes.set(`${d}${r}`, { c: d === 2 ? 0 : s.w - 1, r, d, n: Math.abs(r - z.y) < 2 ? 7 : 8 }); }
        else if (!row && clear(false, c)) { const d = r < z.y ? 3 : 1; lanes.set(`${d}${c}`, { c, r: d === 3 ? 0 : s.h - 1, d, n: Math.abs(c - z.x) < 2 ? 5 : 6 }); }
      }
      begin(s, z, "quat", sec(1)); z.next = [...lanes.values()];
      mark(s, ev, sec(1), "dam", z.next.flatMap((a) => beam(s, a.c, a.r, a.d, 0, 0, a.n - 1)));
    } else if (z.act === "quat") { z.arms = z.next.map((a) => ({ ...a, end: s.t + sec(2.2) })); z.next = []; begin(s, z, "nam", sec(2.2)); }
    else begin(s, z, "ngoi", sec(z.mad ? 0.4 : 0.9));
  },
  /* Đuổi theo người, chích từ xa, gọi đàn con. Bom chặn đường được đàn con. */
  "mui-ne"(s, ev, z, over) {
    if (z.act === "di") {
      walk(s, ev, z, (z.mad ? 2.2 : 1.6) / 20, () => chase(s, z));
      if (!over || z.x % 1 || z.y % 1) return;
      z.turns++;
      if (z.turns % 2 === 0) { begin(s, z, "goi-con", sec(1)); return; }
      const seen = new Set(); begin(s, z, "chich", sec(1.2)); z.d = facing(z, prey(s));
      for (let i = 0; i < (z.mad ? 3 : 1) + (z.n > 2 ? 1 : 0); i++) { const p = i ? someone(s) : prey(s); const at = cellOf(s, p); if (!seen.has(at)) { seen.add(at); mark(s, ev, sec(1.2), "doc", square(s, at % s.w, Math.floor(at / s.w))); } }
    } else if (z.act === "goi-con") {
      if (!over) return;
      const room = shuffle(square(s, z.x, z.y)).filter((i) => !s.grid[i]);
      for (let i = 0; i < 1 + z.n && z.kids.length < 3 + z.n; i++) z.kids.push({ n: ++z.no, id: "~con", x: room[i] % s.w, y: Math.floor(room[i] / s.w), d: 0, face: 3 });
      begin(s, z, "nghi", sec(1.8));
    } else if (over) { if (z.act === "chich") begin(s, z, "nghi", sec(1)); else begin(s, z, "di", sec(z.mad ? 2 : 3)); }
  },
  /* Nhảy tới dậm đất, sóng đất lan bốn hướng. Xen kẽ là đấm sàn cho đá rơi xuống chắn đường. */
  "tay-bac"(s, ev, z, over) {
    if (z.act === "di") {
      walk(s, ev, z, 1.4 / 20, () => chase(s, z));
      if (!over || z.x % 1 || z.y % 1) return;
      z.turns++; z.left = z.mad ? 2 : 1;
      if (z.turns % 3 === 0) {
        begin(s, z, "dam", sec(1.2)); mark(s, ev, sec(1.2), "dam", square(s, z.x, z.y, 2));
        const cells = shuffle([...s.grid.keys()].filter((i) => { const at = { x: i % s.w, y: Math.floor(i / s.w) }; return !s.grid[i] && !s.items[i] && gap(at, z) > 4 && s.ps.every((p) => !p.alive || gap(at, p) > 1.5); }));
        mark(s, ev, sec(1.2), "da", cells.slice(0, 7 + z.n)); return;
      }
      leap(s, ev, z);
    } else if (z.act === "nhay") {
      const k = (s.t - z.at) / (z.end - z.at); z.x = z.from[0] + (z.goal[0] - z.from[0]) * k; z.y = z.from[1] + (z.goal[1] - z.from[1]) * k;
      if (!over) return;
      [z.x, z.y] = z.goal; crush(s, ev, square(s, z.x, z.y)); ev.push(["y", [], "rung"]);
      mark(s, ev, sec(0.7), "dam", [1, 2, 3, 4].flatMap((d) => beam(s, z.x, z.y, d, 2, 0, 5)));
      if (--z.left > 0) begin(s, z, "thu", sec(0.8)); else begin(s, z, "nghi", sec(2.3));
    } else if (z.act === "thu") { if (over) leap(s, ev, z); } else if (over) begin(s, z, "di", sec(1.2));
  },
};
function leap(s, ev, z) { const q = nearestFit(s, prey(s)); z.from = [z.x, z.y]; z.goal = [q.x, q.y]; z.d = facing(z, q); begin(s, z, "nhay", sec(1.2)); mark(s, ev, sec(1.2), "dam", square(s, q.x, q.y)); }

/* ── Phần chung ── */
/** Đưa trùm vào bàn. n: số người. */
function summon(s, n) {
  const max = Math.round(BOSSES[s.map].hp * [0, 1, 1.7, 2.35, 3][n]);
  s.slam = [];
  s.boss = { x: s.w >> 1, y: s.h >> 1, d: 3, hp: max, max, n, act: "chao", at: 0, end: sec(1.5), mad: false, inv: 0, marks: [], turns: 0, no: 0, left: 0, path: [], kids: [], fakes: [], arms: [], next: [] };
  if (s.map !== "cau-rong") return;
  // Thân rồng nằm sẵn dọc lối đi sau lưng, chỗ đó không có đồ vỡ.
  const [x, y] = [s.w >> 1, s.h >> 1];
  s.boss.path = Array.from({ length: 70 }, (_, i) => { const far = i * 0.12; return far <= 2 ? [x, y - far] : [Math.min(s.w - 2, x + far - 2), y - 2]; });
  crush(s, [], s.boss.path.flatMap(([a, b]) => square(s, Math.round(a), Math.round(b))));
}
const FIRST = { "cau-rong": "nghi", "sai-gon": "choang", "hoi-an": "troi", "cuu-long": "quat", "ha-long": "nam", "mui-ne": "nghi", "tay-bac": "nghi" };
/** Các khúc thân của Rồng Thép, cách đều nhau trên vết bò. */
const tailOf = (z) => (z.path.length ? Array.from({ length: 7 }, (_, i) => z.path[Math.min(z.path.length - 1, Math.round(((i + 1.25) * 0.85) / (2.4 / 20)))]) : []);

/** Một nhịp của trùm và đàn con. */
function roam(s, ev) {
  const z = s.boss;
  s.slam = s.slam.filter(([, end]) => end > s.t); // đòn còn hiệu lực ba nhịp, ai kịp bước ra ngay thì thoát
  if (z.hp <= 0) return;
  const due = z.marks.filter((m) => m.at <= s.t);
  z.marks = z.marks.filter((m) => m.at > s.t);
  due.forEach((m) => strike(s, ev, m));
  if (z.act === "chao") { if (s.t >= z.end) { z.act = FIRST[s.map]; z.at = z.end = s.t; } return; }
  ACT[s.map](s, ev, z, s.t >= z.end);
  for (const k of z.kids) {
    if (Math.abs(k.x - Math.round(k.x)) + Math.abs(k.y - Math.round(k.y)) < 0.06) {
      const x = Math.round(k.x); const y = Math.round(k.y); const ok = (a, b) => !cell(s, a, b) && !bombAt(s, a, b);
      const ways = [1, 2, 3, 4].filter((d) => ok(x + DIR[d][0], y + DIR[d][1]));
      if (k.was !== y * s.w + x || !k.d) { k.was = y * s.w + x; k.d = (rnd(4) ? route(s, x, y, prey(s, k), ok) : 0) || ways[rnd(ways.length)] || 0; }
    }
    move(s, k, k.d, 1.9 / 20);
  }
}
/** 2: người p đang chạm vào trùm hoặc đồ của trùm. 1: đang đứng trong đòn vừa giáng. 0: không sao. */
function hits(s, p) {
  const z = s.boss; const at = cellOf(s, p);
  const slam = s.slam.some(([i]) => i === at) ? 1 : 0;
  if (z.hp <= 0) return slam;
  const near = (x, y, r) => Math.abs(p.x - x) < r && Math.abs(p.y - y) < r;
  if (!away(z) && !soft(z) && z.act !== "chao" && near(z.x, z.y, 1.3)) return 2;
  if (!soft(z) && tailOf(z).some(([x, y]) => near(x, y, 0.8))) return 2;
  return z.kids.some((k) => near(k.x, k.y, 0.6)) || z.arms.some((a) => armCells(s, a).includes(at)) ? 2 : slam;
}
const armCells = (s, a) => beam(s, a.c, a.r, a.d, 0, 0, a.n - 1);
/** Các ô mà lửa quét tới thì trùm mất máu. */
function body(s) {
  const z = s.boss;
  if (away(z) || z.hp <= 0) return [];
  return [...square(s, Math.round(z.x), Math.round(z.y)), ...tailOf(z).map(([x, y]) => Math.round(y) * s.w + Math.round(x)), ...z.arms.flatMap((a) => armCells(s, a))];
}
/** blown: những quả vừa nổ trong nhịp này [{ b, cells }]. Trừ máu trùm, đốt bóng giả và đàn con. */
function wound(s, ev, blown) {
  const z = s.boss;
  const lit = (x, y) => s.fl[Math.round(y) * s.w + Math.round(x)]?.o.some((o) => o);
  z.kids = z.kids.filter((k) => { if (!lit(k.x, k.y)) return true; ev.push(["k", Math.round(k.x), Math.round(k.y)]); return false; });
  if (z.act !== "hien") z.fakes = z.fakes.filter(([x, y]) => { if (!square(s, x, y).some((i) => s.fl[i]?.o.some((o) => o))) return true; ev.push(["k", x, y]); return false; });
  if (!blown.length || s.t < z.inv) return;
  const me = body(s); const hit = blown.filter(({ cells }) => cells.some((i) => me.includes(i)));
  if (!hit.length) return;
  const twice = soft(z) ? 2 : 1; const n = Math.min(z.hp, Math.min(MOST, hit.length) * twice); const was = z.hp;
  z.hp -= n; z.inv = s.t + HURT;
  hit.slice(0, MOST).forEach(({ b }) => { const p = s.ps.find((q) => q.id === b.o); if (p) p.kills += twice; });
  ev.push(["z", n, twice]);
  // Mỗi khi mất thêm một phần tư máu thì rơi đồ.
  if (z.hp > 0) for (let q = Math.ceil((was / z.max) * 4) - 1; q >= Math.ceil((z.hp / z.max) * 4); q--) {
    const room = shuffle(square(s, Math.round(z.x), Math.round(z.y), 3)).filter((i) => !s.grid[i] && !s.items[i] && !me.includes(i) && !s.fl[i]);
    room.slice(0, 1 + Math.ceil(z.n / 2)).forEach((i) => { s.items[i] = ["bomb", "fire", "speed", "shield"][rnd(4)]; ev.push(["i", i, s.items[i]]); });
  }
  if (z.hp <= 0) { Object.assign(z, { marks: [], kids: [], fakes: [], arms: [] }); ev.push(["k!", Math.round(z.x), Math.round(z.y)]); } else if (!z.mad && z.hp <= z.max * 0.4) { z.mad = true; ev.push(["v"]); }
}
/** Ô nào sắp nguy hiểm, để bot tránh như người nhìn thấy sàn đỏ: { ô: còn mấy nhịp }. */
function threats(s) {
  const z = s.boss; const out = {};
  z.marks.forEach((m) => { if (m.fx !== "da") m.cells.forEach((i) => { out[i] = Math.min(out[i] ?? 1e9, Math.max(0, m.at - s.t)); }); });
  return out;
}
/** Ô đang có trùm, đàn con hoặc xúc tu, kể cả sát bên. */
function keepOff(s) {
  const z = s.boss; const out = new Set();
  if (z.hp <= 0) return out;
  if (!away(z) && !soft(z)) square(s, Math.round(z.x), Math.round(z.y), 2).forEach((i) => out.add(i));
  if (!soft(z)) tailOf(z).forEach(([x, y]) => square(s, Math.round(x), Math.round(y)).forEach((i) => out.add(i)));
  z.kids.forEach((k) => [cellOf(s, k), Math.round(k.y + DIR[k.d][1]) * s.w + Math.round(k.x + DIR[k.d][0])].forEach((i) => out.add(i)));
  z.arms.forEach((a) => armCells(s, a).forEach((i) => out.add(i)));
  return out;
}

/* Gói gửi cho máy người chơi, mỗi nhịp một lần. */
const cm = (v) => Math.round(v * 1000);
const wire = (s) => { const z = s.boss; return [cm(z.x), cm(z.y), z.d, z.hp, z.act, z.at, z.end, (z.mad ? 1 : 0) + (soft(z) ? 4 : 0) + (away(z) ? 8 : 0), tailOf(z).map(([x, y]) => [cm(x), cm(y)]), z.kids.map((k) => [k.n, cm(k.x), cm(k.y), k.face]), z.fakes, z.arms.map((a) => [a.c, a.r, a.d, a.n, a.end]), s.ps.map((p) => p.lives)]; };

export { body, hits, keepOff, roam, summon, threats, wire, wound };
