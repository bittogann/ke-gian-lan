/*
 * Đặc sản của từng bản đồ: rồng phun lửa, nước cuốn bom, bão cát... Máy chủ quyết định, báo trước WARN nhịp cho mọi người kịp tránh.
 * Lúc nào cũng đối xứng nên không ai chịu thiệt vì chỗ đứng. Không xảy ra trong giờ tử thần, để cuối hiệp không rối.
 *
 * s.sp: lần đang diễn ra { at: nhịp bắt đầu, end: nhịp kết thúc, a: ô, hướng hoặc hàng tùy bản đồ }. s.nx: nhịp sớm nhất của lần kế tiếp.
 */
import { rnd, shuffle } from "./config.js";
import { DEATH, DIR, FLAME, MAPS, WARN, sec } from "./boom-config.js";

const FIRST = sec(10); // vào hiệp chừng này mới có lần đầu
const EVERY = sec(11); // nghỉ giữa hai lần
const DRIFT = 2.4 / 20; // nước đẩy bom mấy ô mỗi nhịp

/** Bốn ô đối xứng với ô (c, r), không trùng nhau. */
const four = (s, c, r) => [...new Set([r * s.w + c, r * s.w + s.w - 1 - c, (s.h - 1 - r) * s.w + c, (s.h - 1 - r) * s.w + s.w - 1 - c])];
const quarter = (s) => { const list = []; for (let r = 0; r <= s.h >> 1; r++) for (let c = 0; c <= s.w >> 1; c++) list.push([c, r]); return shuffle(list); };
const near = (s, i, p) => Math.abs(p.x - (i % s.w)) < 1 && Math.abs(p.y - Math.floor(i / s.w)) < 1;
/** Đốt các ô này. Lửa không của ai, nên không ai được tính là hạ. */
function burn(s, ev, cells) {
  for (const i of cells) s.fl[i] = { t: s.t + FLAME, o: [...new Set(["", ...(s.fl[i]?.o || [])])] };
  cells.forEach((i) => { if (s.items[i]) { delete s.items[i]; ev.push(["x", i]); } });
  if (cells.length) ev.push(["f", cells, 0]);
}
const row = (s, r) => [...Array(s.w).keys()].map((c) => r * s.w + c);

/** plan: chọn chỗ lúc báo trước. go: lúc bắt đầu. tick: mỗi nhịp trong lúc diễn ra. */
const ACTS = {
  "cau-rong": {
    // Bốc trong ba hàng thoáng nhất, vì hàng kín gạch thì lửa không phun được bao xa.
    plan: (s) => { const open = (r) => row(s, r).filter((i) => !s.grid[i]).length; const r = [...Array((s.h >> 1) - 1).keys()].map((x) => x + 1).sort((x, y) => open(y) - open(x))[rnd(3)]; return [...row(s, r), ...row(s, s.h - 1 - r)].filter((i) => s.grid[i] !== 1); },
    go(s, ev, { a }) { const lit = a.filter((i) => !s.grid[i]); for (const r of new Set(lit.map((i) => Math.floor(i / s.w)))) burn(s, ev, lit.filter((i) => Math.floor(i / s.w) === r)); },
  },
  "hoi-an": {
    plan: (s) => quarter(s).filter(([c, r]) => !s.grid[r * s.w + c] && c < s.w >> 1 && r < s.h >> 1).slice(0, 2).flatMap(([c, r]) => four(s, c, r)),
    go(s, ev, { a }) { for (const i of a) burn(s, ev, around(s, i)); },
  },
  "sai-gon": {
    plan(s) { const r = 1 + rnd(s.h - 2); return [r * s.w + MAPS[s.map].lane[0], (s.h - 1 - r) * s.w + MAPS[s.map].lane[1]]; },
    tick(s, ev, { a, at, end }) {
      if (s.t !== at + Math.round((end - at) / 2)) return;
      const kind = ["bomb", "fire", "speed"][rnd(3)];
      for (const i of a) if (!s.grid[i] && !s.items[i] && !s.bombs.some((b) => near(s, i, b))) { s.items[i] = kind; ev.push(["i", i, kind]); }
    },
  },
  "cuu-long": { plan: () => 1 + rnd(4), tick(s, ev, { a }) { for (const b of s.bombs) if (!b.v) { b.v = a; b.slow = 1; } } },
  "ha-long": {
    plan: () => (rnd(2) ? 2 : 4),
    tick(s, ev, { a, at, end }) {
      const front = ((s.t - at) / (end - at)) * (s.w + 1) - 1;
      const [gone, left] = [[], []];
      for (const b of s.bombs) ((a === 2 ? b.x : s.w - 1 - b.x) <= front ? gone : left).push(b);
      s.bombs = left;
      gone.forEach((b) => ev.push(["q", Math.round(b.y) * s.w + Math.round(b.x)]));
    },
  },
  "mui-ne": { plan: () => 0 },
  "tay-bac": {
    plan: (s) => quarter(s).map(([c, r]) => four(s, c, r)).filter((l) => l.every((i) => !s.grid[i] && !s.items[i] && Math.min(i % s.w, s.w - 1 - (i % s.w)) + Math.min(Math.floor(i / s.w), s.h - 1 - Math.floor(i / s.w)) > 2)).slice(0, 2).flat(),
    go(s, ev, { a }) {
      for (const i of a) {
        if (s.grid[i] || s.items[i] || s.fl[i] || s.ps.some((p) => p.alive && near(s, i, p)) || s.bombs.some((b) => near(s, i, b)) || s.fly.some((b) => b.i === i)) continue;
        s.grid[i] = 2; ev.push(["b", i]);
        if (!rnd(4)) s.hide[i] = ["bomb", "fire", "speed"][rnd(3)];
      }
    },
  },
};
/** Ô i và bốn ô kề bên mà lửa lan tới được. */
function around(s, i) {
  const c = i % s.w; const r = Math.floor(i / s.w);
  return DIR.map(([x, y]) => [c + x, r + y]).filter(([x, y]) => x >= 0 && y >= 0 && x < s.w && y < s.h && !s.grid[y * s.w + x]).map(([x, y]) => y * s.w + x);
}

/** Một nhịp của đặc sản. Gọi trước khi bom trượt và nổ. */
function special(s, ev) {
  const act = ACTS[s.map];
  if (!s.sp) {
    if (s.t < s.nx || s.left < DEATH + WARN + sec(MAPS[s.map].show.secs)) return;
    s.sp = { at: s.t + WARN, end: s.t + WARN + sec(MAPS[s.map].show.secs), a: act.plan(s) };
    ev.push(["w", s.sp]);
    return;
  }
  const { sp } = s;
  if (s.t === sp.at) act.go?.(s, ev, sp);
  if (s.t >= sp.at) act.tick?.(s, ev, sp);
  if (s.t >= sp.end) { s.sp = null; s.nx = s.t + EVERY; }
}
/** Những ô sắp bị đặc sản đốt, để bot biết đường tránh như người thấy ô nhấp nháy. */
function scorch(s) {
  if (!s.sp || s.t >= s.sp.at) return [];
  if (s.map === "cau-rong") return s.sp.a;
  return s.map === "hoi-an" ? s.sp.a.flatMap((i) => around(s, i)) : [];
}
const flowing = (s) => s.map === "cuu-long" && !!s.sp && s.t >= s.sp.at;
const stormy = (s) => s.map === "mui-ne" && !!s.sp && s.t >= s.sp.at;

export { DRIFT, FIRST, around, burn, flowing, scorch, special, stormy };
