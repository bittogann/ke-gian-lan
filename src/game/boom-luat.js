/*
 * Bàn đấu của Đặt Boom: bản đồ, đi lại, bom, lửa, vật phẩm. Chỉ là phép tính trên dữ liệu thường, không biết gì về phòng hay mạng.
 * Máy chủ chạy step() mỗi nhịp và là nơi duy nhất quyết định ai chết. Máy người chơi chỉ mượn move() để đi trước, khỏi chờ mạng.
 *
 * Tọa độ tính theo ô: tâm ô (cột 3, hàng 5) là x = 3, y = 5. Ô số i = hàng * w + cột.
 */
import { rnd, shuffle } from "./config.js";
import { BASE, DIR, DROPS, FLAME, FUSE, ITEMS, MAPS, SAFE, SLIDE, TALL, TOP, WIDE, paceOf, sec, things } from "./boom-config.js";

const FREE = 0; // ô trống
const WALL = 1; // tường cứng
const BRICK = 2; // gạch vỡ được
const LEFT = 0.9; // rời tâm quả bom chừng này là coi như đã bước ra hẳn

/** Bốn góc. Hai góc đầu chéo nhau, để hai người thì đứng xa nhau. */
const CORNERS = [[0, 0], [WIDE - 1, TALL - 1], [WIDE - 1, 0], [0, TALL - 1]];
/** Ai đứng góc nào. Đấu đội thì mỗi đội một bên, bên nào thì bốc thăm. */
function seats(ids, teams) {
  if (!teams) return shuffle(CORNERS.slice(0, ids.length));
  const flip = rnd(2);
  const side = [0, 1].map((t) => shuffle(CORNERS.filter(([x]) => (x === 0) === (t === flip))));
  return ids.map((_, i) => side[teams[i]].pop());
}

/** Dựng bàn cho các người chơi ids. teams: đội 0 hoặc 1 của từng người, bỏ trống là đấu lẻ. */
function arena(ids, { drop, roundSec, map, teams = null }) {
  const [w, h] = [WIDE, TALL];
  const at = seats(ids, teams);
  const gap = (list, c, r) => Math.min(...list.map(([x, y]) => Math.abs(x - c) + Math.abs(y - r)));
  const far = (c, r) => gap(at, c, r);
  const grid = Array(w * h).fill(FREE);
  things(map).forEach((t) => { for (let r = t.r; r < t.r + t.h; r++) for (let c = t.c; c < t.c + t.w; c++) grid[r * w + c] = WALL; });
  // Đồ vỡ được: bốc thăm cho một góc rồi lật sang ba góc kia, nên bàn gọn mắt và công bằng. Quanh chỗ xuất phát luôn trống, đủ để đặt quả đầu tiên rồi chạy.
  const bricks = []; const room = [];
  for (let r = 0; r <= h >> 1; r++) for (let c = 0; c <= w >> 1; c++) if (!grid[r * w + c] && gap(CORNERS, c, r) > 2) room.push([c, r]);
  for (const [c, r] of shuffle(room).slice(0, Math.round((room.length * MAPS[map].full) / 100))) {
    for (const i of new Set([r * w + c, r * w + w - 1 - c, (h - 1 - r) * w + c, (h - 1 - r) * w + w - 1 - c])) { grid[i] = BRICK; bricks.push(i); }
  }
  // Chia đồ đều cho các góc: mỗi góc lần lượt nhận một món, nên không ai xuất phát ở chỗ giàu hơn.
  const near = at.map(() => []);
  shuffle(bricks).forEach((i) => {
    const d = at.map(([x, y]) => Math.abs(x - (i % w)) + Math.abs(y - Math.floor(i / w)));
    near[d.indexOf(Math.min(...d))].push(i);
  });
  const hide = {};
  const bag = (rare) => { const list = Object.entries(ITEMS).filter(([, x]) => rare || !x.rare); let k = rnd(list.reduce((s, [, x]) => s + x.n, 0)); return list.find(([, x]) => (k -= x.n) < 0)[0]; };
  for (let n = Math.round(bricks.length * DROPS[drop][1]), q = 0; n > 0 && near.some((l) => l.length); q = (q + 1) % near.length) {
    const i = near[q].pop();
    if (i !== undefined) { hide[i] = bag(far(i % w, Math.floor(i / w)) > 4); n--; }
  }
  return {
    w, h, map, t: 0, left: sec(roundSec), grid, hide, items: {}, bombs: [], no: 0, fl: {},
    ps: ids.map((id, i) => { const [x, y] = at[i]; return { id, team: teams ? teams[i] : null, x, y, d: 0, face: y > h / 2 ? 1 : 3, alive: true, ...BASE, inv: 0, ack: 0, since: 0, next: null, kills: 0, broke: 0, got: 0, self: 0, wait: 0 }; }),
  };
}
/** Hai người khác nhau có cùng đội không. */
const mates = (p, q) => !!p && !!q && p !== q && p.team !== null && p.team === q.team;

const cell = (s, c, r) => (c < 0 || r < 0 || c >= s.w || r >= s.h ? WALL : s.grid[r * s.w + c]);
const cellOf = (s, p) => Math.round(p.y) * s.w + Math.round(p.x);
const bombAt = (s, c, r) => s.bombs.find((b) => Math.abs(b.x - c) < 0.95 && Math.abs(b.y - r) < 0.95);
/** Người p có bị chặn ở ô này không. Quả bom mình còn đang đứng lên thì chưa chặn. */
function blocked(s, p, c, r) {
  if (cell(s, c, r)) return true;
  const b = bombAt(s, c, r);
  return !!b && !b.pass.includes(p.id);
}
/**
 * Đi một đoạn dist theo hướng d. Người luôn nằm giữa một hàng hoặc một cột; muốn rẽ mà còn lệch thì tự trượt về giữa lối đi gần nhất,
 * nên chạy nhanh cũng không vướng góc tường.
 */
function move(s, p, d, dist) {
  if (!d) return;
  const [dx, dy] = DIR[d];
  const [a, b, da] = dx ? ["x", "y", dx] : ["y", "x", dy];
  const wall = (along, across) => (dx ? blocked(s, p, along, across) : blocked(s, p, across, along));
  p.face = d;
  const lane = Math.round(p[b]);
  const off = p[b] - lane;
  let go = dist;
  if (Math.abs(off) > 1e-6) {
    const here = Math.round(p[a]);
    const side = lane + Math.sign(off);
    const to = !wall(here + da, lane) ? lane : !wall(here + da, side) && !wall(here, side) ? side : null;
    if (to === null) return;
    const gap = to - p[b];
    const k = Math.min(go, Math.abs(gap));
    p[b] += Math.sign(gap) * k;
    go -= k;
    if (Math.abs(p[b] - to) < 1e-6) p[b] = to; else return;
  }
  while (go > 1e-9) {
    const here = Math.round(p[a]);
    const past = (p[a] - here) * da; // đã qua tâm ô bao xa
    if (past >= -1e-9 && wall(here + da, p[b])) return;
    const k = Math.min(go, past < -1e-9 ? -past : 1 - past);
    p[a] += da * k;
    if (Math.abs(p[a] - Math.round(p[a])) < 1e-6) p[a] = Math.round(p[a]);
    go -= k;
  }
}

/** Các ô bị lửa của bom b quét tới, và gạch bị phá. Tường cứng chặn hẳn; gạch thì vỡ rồi chặn, trừ khi có đồ xuyên gạch. */
function rays(s, b) {
  const c = Math.round(b.x); const r = Math.round(b.y);
  const cells = [r * s.w + c]; const bricks = [];
  for (const [dx, dy] of DIR.slice(1)) for (let k = 1; k <= b.r; k++) {
    const what = cell(s, c + dx * k, r + dy * k);
    if (what === WALL) break;
    const i = (r + dy * k) * s.w + c + dx * k;
    cells.push(i);
    if (what === BRICK) { bricks.push(i); if (!b.pi) break; }
  }
  return { cells, bricks };
}

/** Đặt bom ở ô at mà máy người chơi thấy mình đang đứng, miễn là đúng sát chỗ họ đứng trên máy chủ; không thì ở ô đang đứng. */
function putBomb(s, p, at = -1) {
  if (!p?.alive) return false;
  const near = at >= 0 && Math.abs(p.x - (at % s.w)) < LEFT && Math.abs(p.y - Math.floor(at / s.w)) < LEFT;
  const c = near ? at % s.w : Math.round(p.x); const r = near ? Math.floor(at / s.w) : Math.round(p.y);
  if (cell(s, c, r) || bombAt(s, c, r) || s.bombs.filter((b) => b.o === p.id).length >= p.bomb) return false;
  s.bombs.push({ n: ++s.no, x: c, y: r, o: p.id, fuse: FUSE, r: p.fire, pi: !!p.pierce, v: 0, pass: s.ps.filter((q) => q.alive && Math.abs(q.x - c) < LEFT && Math.abs(q.y - r) < LEFT).map((q) => q.id) });
  return true;
}
/** Đá quả bom ngay trước mặt, hoặc quả đang đứng lên. */
function kickBomb(s, p) {
  if (!p?.alive || !p.kick) return false;
  const [dx, dy] = DIR[p.face];
  const c = Math.round(p.x); const r = Math.round(p.y);
  const b = [bombAt(s, c + dx, r + dy), bombAt(s, c, r)].find((x) => x && !x.v && open(s, x, p.face));
  if (!b) return false;
  b.v = p.face;
  b.pass = [];
  return true;
}
/** Quả bom có trượt được sang ô kế theo hướng d không. */
function open(s, b, d) {
  const [dx, dy] = DIR[d];
  const c = Math.round(b.x) + dx; const r = Math.round(b.y) + dy;
  return !cell(s, c, r) && !s.bombs.some((x) => x !== b && Math.abs(x.x - c) < 0.95 && Math.abs(x.y - r) < 0.95) && !s.ps.some((p) => p.alive && Math.abs(p.x - c) < 0.95 && Math.abs(p.y - r) < 0.95);
}

/** Ghi hướng đi mới. n: số thứ tự của máy gửi; held: máy đó đã giữ hướng cũ bao nhiêu nhịp, để máy chủ giữ đúng bấy nhiêu. */
function steer(p, n, d, held) {
  if (p.next) apply(p, p.next);
  // Tới sớm hơn vì mạng nhanh chậm khác nhau: đợi thêm nhiều nhất hai nhịp.
  const wait = Math.min(2, Math.max(0, held - p.since));
  if (wait) p.next = { n, d, wait }; else apply(p, { n, d });
}
function apply(p, { n, d }) { p.d = d; p.ack = n; p.since = 0; p.next = null; }

/**
 * Một nhịp. Thứ tự cố định: đi lại, bom trượt, bom nổ (cả chuỗi nổ trong cùng nhịp), gạch vỡ, người trúng lửa, nhặt đồ.
 * Mọi người trúng lửa trong cùng một nhịp cùng bị hạ, nên máy nào cũng thấy một kết quả. Trả về danh sách việc vừa xảy ra.
 */
function step(s) {
  const ev = [];
  s.t++;
  s.left--;
  for (const p of s.ps) {
    if (p.next && --p.next.wait < 0) apply(p, p.next);
    p.since++;
    if (p.alive) move(s, p, p.d, paceOf(p.speed));
  }
  for (const b of s.bombs) {
    b.fuse--;
    if (b.v) {
      const [dx, dy] = DIR[b.v];
      const a = dx ? "x" : "y"; const da = dx || dy;
      let go = SLIDE;
      while (go > 1e-9 && b.v) {
        const past = (b[a] - Math.round(b[a])) * da;
        if (past >= -1e-9 && !open(s, b, b.v)) { b[a] = Math.round(b[a]); b.v = 0; break; }
        const k = Math.min(go, past < -1e-9 ? -past : 1 - past);
        b[a] += da * k; go -= k;
        if (Math.abs(b[a] - Math.round(b[a])) < 1e-6) b[a] = Math.round(b[a]);
      }
    }
    b.pass = b.pass.filter((id) => { const p = s.ps.find((q) => q.id === id); return p?.alive && Math.abs(p.x - b.x) < LEFT && Math.abs(p.y - b.y) < LEFT; });
  }
  Object.keys(s.fl).forEach((i) => { if (s.fl[i].t <= s.t) delete s.fl[i]; });

  // Nổ. Bom nằm trong vùng lửa của quả khác thì nổ theo ngay trong nhịp này.
  const queue = s.bombs.filter((b) => b.fuse <= 0 || s.fl[cellOf(s, b)]);
  const broken = new Map();
  const lit = {};
  for (let q = 0; q < queue.length; q++) {
    const b = queue[q];
    const { cells, bricks } = rays(s, b); // gạch chỉ biến mất sau khi cả chuỗi nổ xong, nên hai quả nổ cùng lúc cùng bị chặn
    for (const i of cells) { (lit[i] = lit[i] || new Set()).add(b.o); for (const x of s.bombs) if (!queue.includes(x) && cellOf(s, x) === i) queue.push(x); }
    bricks.forEach((i) => { if (!broken.has(i)) broken.set(i, b.o); });
    ev.push(["f", cells, b.n]);
  }
  if (queue.length) {
    s.bombs = s.bombs.filter((b) => !queue.includes(b));
    // Lửa đốt luôn đồ đang nằm trên sàn. Đồ vừa rơi ra từ gạch thì chưa bị.
    Object.keys(lit).forEach((i) => { if (s.items[i] && !broken.has(Number(i))) { delete s.items[i]; ev.push(["x", Number(i)]); } });
    broken.forEach((by, i) => {
      s.grid[i] = FREE;
      ev.push(["g", i]);
      const p = s.ps.find((x) => x.id === by); if (p) p.broke++;
      if (s.hide[i]) { s.items[i] = s.hide[i]; delete s.hide[i]; ev.push(["i", i, s.items[i]]); }
    });
    // Nhớ lửa của những ai, vì lửa đồng đội không gây hại. Ô còn cháy từ trước thì cộng dồn.
    Object.entries(lit).forEach(([i, o]) => { s.fl[i] = { t: s.t + FLAME, o: [...new Set([...o, ...(s.fl[i]?.o || [])])] }; });
  }
  s.ps.forEach((p, k) => {
    const f = p.alive && s.fl[cellOf(s, p)];
    if (!f || s.t < p.inv) return;
    const from = f.o.map((id) => s.ps.find((x) => x.id === id)).filter((q) => !mates(p, q));
    if (!from.length) return;
    if (p.shield) { p.shield = 0; p.inv = s.t + SAFE; ev.push(["s", k], stat(p, k)); return; }
    p.alive = false; p.d = 0;
    const by = s.ps.indexOf(from.find((q) => q && q !== p) || from[0]); // trúng cả lửa của mình lẫn của đối thủ thì tính cho đối thủ
    if (by === k) p.self++; else if (by >= 0) s.ps[by].kills++;
    ev.push(["d", k, by]);
  });
  for (const i of Object.keys(s.items)) {
    // Hai người cùng tới: ai gần tâm ô hơn thì được.
    const c = i % s.w; const r = Math.floor(i / s.w);
    const d = (p) => Math.abs(p.x - c) + Math.abs(p.y - r);
    const p = s.ps.filter((x) => x.alive && cellOf(s, x) === Number(i)).sort((x, y) => d(x) - d(y))[0];
    if (!p) continue;
    const kind = s.items[i];
    p[kind] = Math.min(TOP[kind], p[kind] + 1); p.got++;
    delete s.items[i];
    ev.push(["x", Number(i)], ["n", s.ps.indexOf(p), kind], stat(p, s.ps.indexOf(p)));
  }
  return ev;
}
const STATS = Object.keys(BASE);
const stat = (p, k) => ["c", k, STATS.map((x) => p[x])];

/* Gói gửi cho máy người chơi. Đồ còn giấu trong gạch không bao giờ được gửi đi. */
const cm = (v) => Math.round(v * 1000);
const line = (s, p) => [cm(p.x), cm(p.y), p.face, (p.alive ? 1 : 0) + (s.t < p.inv ? 2 : 0) + (p.d ? 4 : 0), p.ack, p.since];
const bombLine = (s, b) => [b.n, cm(b.x), cm(b.y), s.ps.findIndex((p) => p.id === b.o), b.fuse, b.pass.map((id) => s.ps.findIndex((p) => p.id === id))];
const pack = (s, e) => ({ t: s.t, l: s.left, p: s.ps.map((p) => line(s, p)), b: s.bombs.map((b) => bombLine(s, b)), e });
const whole = (s) => ({ ...pack(s, []), w: s.w, h: s.h, m: s.map, g: s.grid.join(""), i: Object.entries(s.items).map(([i, k]) => [Number(i), k]), ids: s.ps.map((p) => p.id), tm: s.ps[0]?.team === null ? null : s.ps.map((p) => p.team), c: s.ps.map((p) => STATS.map((x) => p[x])) });

export { BRICK, FREE, STATS, WALL, arena, bombAt, blocked, cell, cellOf, kickBomb, mates, move, pack, putBomb, rays, step, steer, whole };
