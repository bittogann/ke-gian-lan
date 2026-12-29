/*
 * Bàn đấu của Đặt Boom: bản đồ, đi lại, bom, lửa, vật phẩm. Chỉ là phép tính trên dữ liệu thường, không biết gì về phòng hay mạng.
 * Máy chủ chạy step() mỗi nhịp và là nơi duy nhất quyết định ai chết. Máy người chơi chỉ mượn move() để đi trước, khỏi chờ mạng.
 *
 * Tọa độ tính theo ô: tâm ô (cột 3, hàng 5) là x = 3, y = 5. Ô số i = hàng * w + cột.
 */
import { rnd, shuffle } from "./config.js";
import { BASE, BURN, DEATH, DIR, DROPS, FLAME, FUSE, GHOST, GRACE, ITEMS, LIVES, MAPS, REACH, SAFE, SLIDE, TALL, TOP, TRAP, TRAP_BOSS, WIDE, paceOf, sec, things } from "./boom-config.js";
import { DRIFT, FIRST, flowing, special } from "./boom-dac-san.js";
import { hits, roam, summon, wire, wound } from "./boom-trum.js";

const FREE = 0; // ô trống
const WALL = 1; // tường cứng
const BRICK = 2; // gạch vỡ được
const LATE = 6; // phím tới trễ vì mạng nghẽn thì được tính lùi nhiều nhất chừng này nhịp
const BURNT = 3; // đứng trong lửa liền chừng này nhịp mới dính, để người vừa kịp bước ra không bị oan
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

/** Dựng bàn cho các người chơi ids. teams: đội 0 hoặc 1 của từng người, bỏ trống là đấu lẻ. boss: đánh trùm, mọi người cùng phe. */
function arena(ids, { drop, roundSec, map, teams = null, boss = false }) {
  const [w, h] = [WIDE, TALL];
  const at = seats(ids, boss ? null : teams);
  const gap = (list, c, r) => Math.min(...list.map(([x, y]) => Math.abs(x - c) + Math.abs(y - r)));
  const far = (c, r) => gap(at, c, r);
  const grid = Array(w * h).fill(FREE);
  things(map, boss).forEach((t) => { for (let r = t.r; r < t.r + t.h; r++) for (let c = t.c; c < t.c + t.w; c++) grid[r * w + c] = WALL; });
  // Đồ vỡ được: bốc thăm cho một góc rồi lật sang ba góc kia, nên bàn gọn mắt và công bằng. Quanh chỗ xuất phát luôn trống, đủ để đặt quả đầu tiên rồi chạy.
  const bricks = []; const room = [];
  for (let r = 0; r <= h >> 1; r++) for (let c = 0; c <= w >> 1; c++) if (!grid[r * w + c] && gap(CORNERS, c, r) > 2 && (boss ? Math.abs(c - (w >> 1)) > 2 || Math.abs(r - (h >> 1)) > 2 : !MAPS[map].lane?.includes(c))) room.push([c, r]);
  for (const [c, r] of shuffle(room).slice(0, Math.round((room.length * (boss ? 30 : MAPS[map].full)) / 100))) {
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
  for (let n = Math.round(bricks.length * (boss ? 0.6 : DROPS[drop][1])), q = 0; n > 0 && near.some((l) => l.length); q = (q + 1) % near.length) {
    const i = near[q].pop();
    if (i !== undefined) { hide[i] = bag(far(i % w, Math.floor(i / w)) > 4); n--; }
  }
  const s = {
    w, h, map, t: 0, left: sec(roundSec), grid, hide, items: {}, bombs: [], no: 0, fl: {}, rings: 0, sp: null, nx: FIRST, fly: [],
    ps: ids.map((id, i) => { const [x, y] = at[i]; return { id, team: teams ? teams[i] : null, x, y, d: 0, face: y > h / 2 ? 1 : 3, alive: true, ...BASE, inv: 0, ack: 0, since: 0, next: null, kills: 0, broke: 0, got: 0, self: 0, wait: 0, trap: 0, soft: false, by: -1, caught: 0, hot: 0, trail: [], used: false, gone: false, u: 0, ready: 0 }; }),
  };
  if (boss) { s.ps.forEach((p) => { p.team = 0; p.lives = LIVES[ids.length]; }); summon(s, ids.length); }
  return s;
}
/** Hai người khác nhau có cùng đội không. */
const mates = (p, q) => !!p && !!q && p !== q && p.team !== null && p.team === q.team;

const cell = (s, c, r) => (c < 0 || r < 0 || c >= s.w || r >= s.h ? WALL : s.grid[r * s.w + c]);
const cellOf = (s, p) => Math.round(p.y) * s.w + Math.round(p.x);
const bombAt = (s, c, r) => s.bombs.find((b) => Math.abs(b.x - c) < 0.95 && Math.abs(b.y - r) < 0.95);
/** Ô i thuộc vòng thứ mấy tính từ mép, mép ngoài cùng là 0. */
const ringOf = (s, i) => Math.min(i % s.w, s.w - 1 - (i % s.w), Math.floor(i / s.w), s.h - 1 - Math.floor(i / s.w));
/** Còn left nhịp thì mấy vòng ngoài đã thành tường lửa. */
const ringsAt = (left) => BURN.filter((b) => left <= b).length;
/** Như trên, nhưng đánh boss thì không có tường lửa. */
const fireOf = (s) => (s.boss ? 0 : ringsAt(s.left));
/** Đang chạy nhảy được: còn sống và không bị nhốt trong bóng. */
const free = (p) => p.alive && !p.trap;

/* Người bị loại đi vòng quanh bàn. u: chỗ đứng, đếm theo ô từ góc trên bên trái, thuận chiều kim đồng hồ. */
const lap = (s) => 2 * (s.w + s.h);
/** Chỗ đứng u nằm ở đâu, và ném vào theo hướng nào. */
function perch(s, u) {
  const { w, h } = s; const v = ((u % lap(s)) + lap(s)) % lap(s);
  const mid = (x, n) => Math.min(n - 1, Math.max(0, x - 0.5));
  if (v < w) return { x: mid(v, w), y: -0.72, d: 3 };
  if (v < w + h) return { x: w - 0.28, y: mid(v - w, h), d: 4 };
  if (v < 2 * w + h) return { x: mid(2 * w + h - v, w), y: h - 0.28, d: 1 };
  return { x: -0.72, y: mid(lap(s) - v, h), d: 2 };
}
/** Ném từ u xa far ô thì rơi vào ô nào: ô đó vướng thì lấy ô gần nhất trên đường ném, không còn ô nào thì -1. */
function aim(s, u, far) {
  const p = perch(s, u); const [dx, dy] = DIR[p.d];
  const c = dx ? (dx > 0 ? -1 : s.w) : Math.round(p.x); const r = dy ? (dy > 0 ? -1 : s.h) : Math.round(p.y);
  const ok = (k) => { const x = c + dx * k; const y = r + dy * k; return !cell(s, x, y) && !bombAt(s, x, y) && ringOf(s, y * s.w + x) >= fireOf(s) && y * s.w + x; };
  for (let gap = 0; gap <= GHOST.far; gap++) for (const k of [far + gap, far - gap]) if (k > 0 && k <= GHOST.far + 1) { const i = ok(k); if (i !== false) return i; }
  return -1;
}
/** Người đã bị loại ném một quả bom vào bàn. Lửa của nó yếu, và không tính là hạ được ai. */
function throwBomb(s, p, u, far) {
  if (p.alive || p.gone || s.t < p.ready) return false;
  const i = aim(s, u, far);
  if (i < 0) return false;
  p.u = u; p.ready = s.t + GHOST.wait;
  s.fly.push({ i, at: s.t + GHOST.fly, o: p.id });
  s.toss = [...(s.toss || []), ["h", s.ps.indexOf(p), Math.round(u * 100), i]];
  return true;
}
/** Người p có đang đứng lên quả bom b không. Chỉ dựa vào khoảng cách, nên máy chủ và máy người chơi lúc nào cũng nghĩ giống nhau. */
const onBomb = (p, b) => Math.abs(p.x - b.x) < LEFT && Math.abs(p.y - b.y) < LEFT;
/** Người p có bị chặn ở ô này không. Quả bom mình còn đang đứng lên thì chưa chặn, bước ra hẳn rồi mới chặn. */
function blocked(s, p, c, r) {
  if (cell(s, c, r)) return true;
  const b = bombAt(s, c, r);
  return !!b && !onBomb(p, b);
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
  if (!p || !free(p)) return false;
  // Tin đặt bom tới trễ vài nhịp thì người đó đã đi tiếp: vẫn đặt đúng ô họ nhìn thấy lúc bấm, không nhảy sang ô kế bên.
  const near = at >= 0 && [[p.x, p.y], ...p.trail].some(([x, y]) => onBomb({ x, y }, { x: at % s.w, y: Math.floor(at / s.w) }));
  const c = near ? at % s.w : Math.round(p.x); const r = near ? Math.floor(at / s.w) : Math.round(p.y);
  if (cell(s, c, r) || bombAt(s, c, r) || s.bombs.filter((b) => b.o === p.id).length >= p.bomb) return false;
  s.bombs.push({ n: ++s.no, x: c, y: r, o: p.id, fuse: FUSE, r: p.fire, pi: !!p.pierce, v: 0 });
  return true;
}
/** Đá quả bom ngay trước mặt, hoặc quả đang đứng lên. */
function kickBomb(s, p) {
  if (!p || !free(p) || !p.kick) return false;
  const [dx, dy] = DIR[p.face];
  const c = Math.round(p.x); const r = Math.round(p.y);
  const b = [bombAt(s, c + dx, r + dy), bombAt(s, c, r)].find((x) => x && !x.v && open(s, x, p.face));
  if (!b) return false;
  b.v = p.face;
  return true;
}
/** Quả bom có trượt được sang ô kế theo hướng d không. */
function open(s, b, d) {
  const [dx, dy] = DIR[d];
  const c = Math.round(b.x) + dx; const r = Math.round(b.y) + dy;
  return !cell(s, c, r) && !s.bombs.some((x) => x !== b && Math.abs(x.x - c) < 0.95 && Math.abs(x.y - r) < 0.95) && !s.ps.some((p) => p.alive && Math.abs(p.x - c) < 0.95 && Math.abs(p.y - r) < 0.95);
}

/**
 * Ghi hướng đi mới. n: số thứ tự của máy gửi; held: máy đó đã giữ hướng cũ bao nhiêu nhịp, để máy chủ giữ đúng bấy nhiêu.
 * Phím tới trễ thì lùi về chỗ đứng lúc bấm rồi đi lại theo hướng mới, nên máy chủ khớp với máy người chơi chứ không kéo họ giật lại.
 */
function steer(s, p, n, d, held) {
  if (p.next) apply(p, p.next);
  // Tới sớm hơn vì mạng nhanh chậm khác nhau: đợi thêm nhiều nhất hai nhịp.
  const wait = p.d ? Math.min(2, Math.max(0, held - p.since)) : 0; // đang đứng yên thì đi luôn
  if (wait) { p.next = { n, d, wait }; return; }
  let late = Math.min(LATE, p.trail.length, Math.max(0, p.since - Math.max(0, held)));
  const solid = ([x, y]) => cell(s, Math.floor(x), Math.floor(y)) || cell(s, Math.ceil(x), Math.ceil(y));
  while (late && solid(p.trail[late - 1])) late--; // chỗ cũ vừa mọc gạch lại thì không lùi vào đó
  if (late) [p.x, p.y] = p.trail[late - 1];
  apply(p, { n, d });
  p.trail = p.trail.slice(late);
  for (; p.since < late; p.since++) { p.trail.unshift([p.x, p.y]); move(s, p, d, paceOf(p.speed)); }
}
function apply(p, { n, d }) { p.d = d; p.ack = n; p.since = 0; p.next = null; }

/**
 * Một nhịp. Thứ tự cố định: đi lại, bom trượt, bom nổ (cả chuỗi nổ trong cùng nhịp), gạch vỡ, người trúng lửa, nhặt đồ.
 * Trúng lửa thì bị nhốt trong bóng: đồng đội chạm vào là ra, đối thủ chạm vào hoặc hết giờ là bị loại. Riêng tường lửa cuối hiệp thì loại ngay.
 * Ai bị loại trong cùng một nhịp thì cùng bị loại, nên máy nào cũng thấy một kết quả. Trả về danh sách việc vừa xảy ra.
 */
function step(s) {
  const ev = s.toss || [];
  s.toss = null;
  s.t++;
  s.left--;
  for (const p of s.ps) {
    if (p.next && --p.next.wait < 0) apply(p, p.next);
    p.since++;
    if (free(p)) { p.trail.unshift([p.x, p.y]); p.trail.length = Math.min(LATE, p.trail.length); move(s, p, p.d, paceOf(p.speed)); } else p.trail = [];
  }
  if (s.boss) roam(s, ev); else special(s, ev);
  // Bom ném từ ngoài vào vừa chạm đất.
  s.fly = s.fly.filter((f) => {
    if (s.t < f.at) return true;
    const c = f.i % s.w; const r = Math.floor(f.i / s.w);
    if (cell(s, c, r) || bombAt(s, c, r)) ev.push(["q", f.i]);
    else s.bombs.push({ n: ++s.no, x: c, y: r, o: f.o, g: 1, fuse: FUSE, r: GHOST.fire, pi: false, v: 0 });
    return false;
  });
  // Tường lửa khép thêm một vòng: thiêu gạch và đồ trong vòng đó.
  for (; s.rings < fireOf(s); s.rings++) for (let i = 0; i < s.grid.length; i++) if (ringOf(s, i) === s.rings) {
    delete s.hide[i];
    if (s.grid[i] === BRICK) { s.grid[i] = FREE; ev.push(["g", i]); }
    if (s.items[i]) { delete s.items[i]; ev.push(["x", i]); }
  }
  const inferno = (x) => ringOf(s, cellOf(s, x)) < s.rings;
  for (const b of s.bombs) {
    b.fuse--;
    if (b.v) {
      const [dx, dy] = DIR[b.v];
      const a = dx ? "x" : "y"; const da = dx || dy;
      let go = b.slow ? DRIFT : SLIDE;
      while (go > 1e-9 && b.v) {
        const past = (b[a] - Math.round(b[a])) * da;
        if (past >= -1e-9 && (!open(s, b, b.v) || (b.slow && past < 1e-6 && !flowing(s)))) { b[a] = Math.round(b[a]); b.v = 0; b.slow = 0; break; }
        const k = Math.min(go, past < -1e-9 ? -past : 1 - past);
        b[a] += da * k; go -= k;
        if (Math.abs(b[a] - Math.round(b[a])) < 1e-6) b[a] = Math.round(b[a]);
      }
    }
  }
  Object.keys(s.fl).forEach((i) => { if (s.fl[i].t <= s.t) delete s.fl[i]; });

  // Nổ. Bom nằm trong vùng lửa của quả khác thì nổ theo ngay trong nhịp này.
  const queue = s.bombs.filter((b) => b.fuse <= 0 || s.fl[cellOf(s, b)] || inferno(b));
  const broken = new Map();
  const lit = {};
  const blown = [];
  for (let q = 0; q < queue.length; q++) {
    const b = queue[q];
    const { cells, bricks } = rays(s, b); // gạch chỉ biến mất sau khi cả chuỗi nổ xong, nên hai quả nổ cùng lúc cùng bị chặn
    for (const i of cells) { (lit[i] = lit[i] || new Set()).add(b.g ? `~${b.o}` : b.o); for (const x of s.bombs) if (!queue.includes(x) && cellOf(s, x) === i) queue.push(x); }
    bricks.forEach((i) => { if (!broken.has(i)) broken.set(i, b.o); });
    ev.push(["f", cells, b.n]);
    blown.push({ b, cells });
  }
  if (queue.length) {
    s.bombs = s.bombs.filter((b) => !queue.includes(b));
    // Lửa đốt luôn đồ đang nằm trên sàn. Đồ vừa rơi ra từ gạch thì chưa bị.
    Object.keys(lit).forEach((i) => { if (s.items[i] && !broken.has(Number(i))) { delete s.items[i]; ev.push(["x", Number(i)]); } });
    broken.forEach((by, i) => {
      s.grid[i] = FREE;
      ev.push(["g", i]);
      const p = s.ps.find((x) => x.id === by); if (p) p.broke++;
      if (s.hide[i] && ringOf(s, i) >= s.rings) { s.items[i] = s.hide[i]; delete s.hide[i]; ev.push(["i", i, s.items[i]]); }
    });
    // Nhớ lửa của những ai, vì lửa đồng đội không gây hại. Ô còn cháy từ trước thì cộng dồn.
    Object.entries(lit).forEach(([i, o]) => { s.fl[i] = { t: s.t + FLAME, o: [...new Set([...o, ...(s.fl[i]?.o || [])])] }; });
  }
  if (s.boss) wound(s, ev, blown);
  /** Loại khỏi hiệp. how: 0 không ai cứu kịp, 1 bị đối thủ chạm vỡ bóng, 2 tường lửa. by: ai được tính là hạ, -1 là không ai. */
  const fall = (k, by, how) => {
    const p = s.ps[k];
    Object.assign(p, { alive: false, trap: 0, d: 0, next: null, u: nearest(s, p), ready: s.t + GHOST.wait / 2 });
    if (by === k) p.self++; else if (by >= 0) s.ps[by].kills++;
    ev.push(["d", k, by, how]);
  };
  const out = []; // xét hết mọi người rồi mới loại, để cùng nhịp thì cùng chịu
  s.ps.forEach((p, k) => {
    if (!p.alive) return;
    if (inferno(p) && s.t >= p.inv) {
      if (!p.trap && ++p.hot < BURNT) return;
      p.hot = 0;
      if (p.shield && !p.trap) { p.shield = 0; p.inv = s.t + SAFE; ev.push(["s", k], stat(p, k)); } else out.push([k, p.trap ? p.by : -1, 2]);
      return;
    }
    if (p.trap) {
      const by = (ok) => s.ps.findIndex((q) => q !== p && free(q) && Math.abs(q.x - p.x) < REACH && Math.abs(q.y - p.y) < REACH && ok(q));
      const pal = by((q) => mates(p, q));
      const foe = s.t >= p.caught + GRACE ? by((q) => !mates(p, q)) : -1;
      if (pal >= 0) release(s, k, pal, ev);
      else if (foe >= 0) out.push([k, foe, 1]);
      else if (s.t >= p.trap) { if (slips(s, p)) { if (s.boss) p.lives--; else if (!p.soft) p.used = true; release(s, k, -1, ev); } else out.push([k, p.by, 0]); }
      return;
    }
    const hit = s.boss ? hits(s, p) : 0; // 2: chạm vào trùm, dính ngay; 1: đòn giáng xuống sàn, tính như lửa
    const f = hit ? { o: [""] } : s.fl[cellOf(s, p)];
    if (!f || s.t < p.inv) { p.hot = 0; return; }
    // Chủ của lửa: mã người chơi, có dấu ~ đứng trước là bom ném từ ngoài vào, rỗng là lửa của bản đồ.
    const who = (o) => s.ps.find((x) => x.id === o.replace("~", ""));
    const from = f.o.filter((o) => !mates(p, who(o)));
    if (!from.length) { p.hot = 0; return; }
    if (hit < 2 && ++p.hot < BURNT) return;
    p.hot = 0;
    if (p.shield) { p.shield = 0; p.inv = s.t + SAFE; ev.push(["s", k], stat(p, k)); return; }
    const own = from.filter((o) => o && o[0] !== "~").map(who).filter(Boolean);
    const by = s.ps.indexOf(own.find((q) => q !== p) || own[0]); // trúng cả lửa của mình lẫn của đối thủ thì tính cho đối thủ
    Object.assign(p, { trap: s.t + (s.boss ? TRAP_BOSS[s.ps.length > 1 ? 1 : 0] : TRAP[p.team === null ? "le" : "doi"]), caught: s.t, by, soft: from.every((o) => o[0] === "~"), d: 0, next: null });
    ev.push(["t", k, by]);
  });
  out.forEach((a) => fall(...a));
  for (const i of Object.keys(s.items)) {
    // Hai người cùng tới: ai gần tâm ô hơn thì được.
    const c = i % s.w; const r = Math.floor(i / s.w);
    const d = (p) => Math.abs(p.x - c) + Math.abs(p.y - r);
    const p = s.ps.filter((x) => free(x) && cellOf(s, x) === Number(i)).sort((x, y) => d(x) - d(y))[0];
    if (!p) continue;
    const kind = s.items[i];
    p[kind] = Math.min(TOP[kind], p[kind] + 1); p.got++;
    delete s.items[i];
    ev.push(["x", Number(i)], ["n", s.ps.indexOf(p), kind], stat(p, s.ps.indexOf(p)));
  }
  return ev;
}
/** Đánh boss thì mỗi lần không ai cứu mất một mạng, còn mạng thì vẫn thoát. Hết giờ mà không ai chạm thì bóng này tự vỡ cho thoát, không bị loại: do bom ném từ ngoài vào, hoặc đấu lẻ lần đầu và chưa tới giờ tử thần. */
const slips = (s, p) => (s.boss ? p.lives > 1 : p.soft || (p.team === null && !p.used && s.left > DEATH));
/** Ra khỏi bóng. by: người cứu, -1 là tự thoát. */
function release(s, k, by, ev) { Object.assign(s.ps[k], { trap: 0, soft: false, by: -1, inv: Math.max(s.ps[k].inv, s.t + (s.boss ? SAFE * 1.5 : SAFE)) }); ev.push(["r", k, by]); }
/** Vừa bị loại thì đứng ở chỗ ngoài bàn gần nhất. */
function nearest(s, p) {
  const { w, h } = s; const { x, y } = p;
  return [[y, x + 0.5], [w - 1 - x, w + y + 0.5], [h - 1 - y, 2 * w + h - x - 0.5], [x, lap(s) - y - 0.5]].sort((a, b) => a[0] - b[0])[0][1];
}
const STATS = Object.keys(BASE);
const stat = (p, k) => ["c", k, STATS.map((x) => p[x])];

/* Gói gửi cho máy người chơi. Đồ còn giấu trong gạch không bao giờ được gửi đi. */
const cm = (v) => Math.round(v * 1000);
/** Hai số cuối chỉ có khi cần: đang bị nhốt thì [còn mấy nhịp, có tự thoát được không]; ở ngoài bàn thì [chỗ đứng, còn mấy nhịp mới được ném]. */
const line = (s, p) => [cm(p.x), cm(p.y), p.face, (p.alive ? 1 : 0) + (s.t < p.inv ? 2 : 0) + (p.d ? 4 : 0) + (p.trap ? 8 : 0) + (!p.alive && !p.gone ? 16 : 0), p.ack, p.since,
  ...(p.trap ? [p.trap - s.t, slips(s, p) ? 1 : 0] : !p.alive && !p.gone ? [Math.round(p.u * 100), Math.max(0, p.ready - s.t)] : [])];
const bombLine = (s, b) => [b.n, cm(b.x), cm(b.y), s.ps.findIndex((p) => p.id === b.o), b.fuse];
const pack = (s, e) => ({ t: s.t, l: s.left, p: s.ps.map((p) => line(s, p)), b: s.bombs.map((b) => bombLine(s, b)), e, ...(s.boss && { z: wire(s) }) });
const whole = (s) => ({ ...pack(s, []), w: s.w, h: s.h, m: s.map, sp: s.sp, ...(s.boss && { zz: { max: s.boss.max, marks: s.boss.marks } }), g: s.grid.join(""), i: Object.entries(s.items).map(([i, k]) => [Number(i), k]), ids: s.ps.map((p) => p.id), tm: s.boss || s.ps[0]?.team === null ? null : s.ps.map((p) => p.team), c: s.ps.map((p) => STATS.map((x) => p[x])) });

export { BRICK, BURNT, FREE, STATS, WALL, aim, arena, bombAt, blocked, cell, cellOf, free, kickBomb, mates, lap, move, pack, perch, putBomb, rays, ringOf, ringsAt, step, steer, throwBomb, whole };
