/*
 * Võ Đài Loạn Đả qua mạng: phím bấm vào thế nào, gói tin ra thế nào. Máy chủ và máy người chơi dùng chung tệp này. Cùng cách làm với bit-mang.js.
 *
 * Vào: mỗi lần đổi hướng hoặc bấm nút là một lệnh có số thứ tự, kèm số nhịp đã giữ hướng cũ. Lệnh tới trễ thì máy chủ lùi người đó lại đúng lúc bấm rồi đi lại.
 * Ra: mỗi nhịp một dòng số cho từng người (đủ để máy người đó tính tiếp), phần của sân chỉ gửi trường nào vừa đổi.
 */
import { ARENAS, SHOTS } from "./vo-config.js";
import { move, step, tap } from "./vo-luat.js";

const LATE = 6; // phím tới trễ thì lùi nhiều nhất chừng này nhịp
/** Mọi thứ move() và tap() cần, và nhân lên bao nhiêu khi gửi. Trường hay bằng 0 để cuối cho gói ngắn. */
const FIELDS = [["x", 1e3], ["y", 1e3], ["vx", 1e4], ["vy", 1e4], ["f", 1], ["d", 1], ["g", 1], ["rage", 10], ["act", 1], ["at", 1], ["inv", 1], ["stun", 1], ["hold", 1], ["cd", 1], ["dcd", 1], ["jp", 1], ["hc", 1], ["lift", 1], ["ad", 1], ["buf", 1], ["bt", 1], ["wp", 1], ["use", 1], ["away", 1], ["drop", 1], ["dn", 1], ["slow", 1]];
const NAMES = FIELDS.map(([k]) => k);
const HEAD = 3; // cờ, ack, since
const SKIND = Object.keys(SHOTS);
function line(p) {
  const out = [(p.alive ? 1 : 0) + (p.out ? 2 : 0), p.ack, p.since, ...FIELDS.map(([k, m]) => (k === "rage" ? Math.floor(p.rage * m) : Math.round(p[k] * m)))];
  while (out.length > HEAD + 8 && !out[out.length - 1]) out.pop();
  return out;
}
function unline(a) {
  const p = { alive: !!(a[0] & 1), out: a[0] & 2 ? 1 : 0, ack: a[1], since: a[2] };
  FIELDS.forEach(([k, m], i) => { p[k] = (a[HEAD + i] || 0) / m; }); return p;
}
const c2 = (v) => Math.round(v * 100);
const FROM = (s, t) => s.t - t; // đổi "đã được mấy nhịp" thành "từ nhịp nào", để trường không đổi thì khỏi gửi
/** Phần của sân. Đồ vật ghi nhịp bắt đầu, máy người chơi tự tính tiếp. */
const world = (s) => ({
  i: s.ps.map((p) => [Math.floor(p.pct), p.lives, p.st.ko]),
  s: s.shots.map((q) => [q.id, SKIND.indexOf(q.k), c2(q.x), c2(q.y), c2(q.vx), c2(q.vy), q.by]),
  b: s.traps.map((q) => [q.id, q.by, c2(q.x), c2(q.y), FROM(s, q.t)]), m: s.smoke.map((q) => [q.id, c2(q.x), c2(q.y), FROM(s, q.t)]),
  z: s.zones.map((q) => [q.id, q.k, q.by, FROM(s, q.t) + s.hold, c2(q.x), c2(q.y), q.f, q.pts.map(([x, y, t]) => [c2(x), c2(y), t])]),
  o: s.drops.map((q) => [q.id, q.k, c2(q.x), c2(q.to), FROM(s, q.t)]), h: s.hold, q: s.pause || 0,
});
function whole(s) { return { arena: s.arena, ids: s.ps.map((p) => p.id), sk: s.ps.map((p) => p.sk), team: s.ps.map((p) => p.team), teams: s.teams, t: s.t, l: s.left, p: s.ps.map(line), x: world(s) }; }
/** Một nhịp: seen là bản đã gửi lần trước, sửa ngay tại chỗ. */
function pack(s, e, seen) {
  const x = {}; let any = false;
  Object.entries(world(s)).forEach(([k, v]) => { const text = JSON.stringify(v); if (seen[k] !== text) { seen[k] = text; x[k] = v; any = true; } });
  const d = { t: s.t, l: s.left, p: s.ps.map(line) }; if (any) d.x = x; if (e.length) d.e = e; return d;
}
const primed = (s) => Object.fromEntries(Object.entries(world(s)).map(([k, v]) => [k, JSON.stringify(v)]));

/* ── Phím bấm ── */
const shot = (p) => Object.fromEntries(NAMES.map((k) => [k, p[k]]));
const seat = (p) => Object.assign(p, { ack: 0, since: 0, next: null, trail: [] });
/** Một lệnh của ghế i: n số thứ tự, d hướng mới, held đã giữ hướng cũ mấy nhịp, btn nút nào, seen: đang nhìn thấy người khác ở nhịp nào. */
function input(s, i, [n, d, held, btn, seen]) {
  const p = s.ps[i];
  if (p.next) apply(s, i, p.next, 0);
  const wait = Math.min(2, Math.max(0, held - p.since)); // tới sớm vì mạng nhanh chậm khác nhau: đợi cho đúng nhịp
  const cmd = { n, d, btn, seen };
  if (wait) { p.next = { ...cmd, wait }; return; }
  apply(s, i, cmd, Math.min(LATE, p.trail.length, Math.max(0, p.since - Math.max(0, held))));
}
function apply(s, i, { n, d, btn, seen }, late) {
  const p = s.ps[i]; const old = [p.act, p.chk, p.mask];
  if (late) { Object.assign(p, p.trail[late - 1]); p.trail = p.trail.slice(late); }
  Object.assign(p, { d, ack: n, since: 0, next: null });
  if (btn) { tap(p, btn); p.lag = Math.max(0, Math.min(LATE, seen ? s.t - seen : 0)); }
  for (; p.since < late; p.since++) { p.trail.unshift(shot(p)); move(p, ARENAS[s.arena]); }
  if (late && old[0] && p.act === old[0]) { p.chk = old[1]; p.mask = old[2]; } // cùng một đòn thì không được trúng hai lần
}
const near = (a, b) => Math.abs(a - b) < 1e-6;
/** Một nhịp của sân, có tính phím bấm. */
function run(s, rnd) {
  const A = ARENAS[s.arena];
  const was = s.ps.map((p, i) => { if (p.next && --p.next.wait < 0) apply(s, i, p.next, 0); p.since++; return p.alive && !p.out && p.trail ? shot(p) : null; });
  const ghosts = was.map((w) => { if (!w) return null; const q = { ...w }; q.sk = 0; return q; });
  s.ps.forEach((p, i) => { if (ghosts[i]) { ghosts[i].sk = p.sk; move(ghosts[i], A); } });
  const e = step(s, rnd);
  s.ps.forEach((p, i) => {
    const q = ghosts[i]; if (!p.trail) return;
    // Vừa trúng đòn, bị đưa đi chỗ khác, dừng hình: xóa vết, để phím tới trễ không gỡ được chuyện đó.
    if (!q || !p.alive || p.out || !near(p.x, q.x) || !near(p.y, q.y) || !near(p.vx, q.vx) || !near(p.vy, q.vy) || p.stun !== q.stun || p.hold !== q.hold || p.act !== q.act) { p.trail = []; return; }
    p.trail.unshift(was[i]); p.trail.length = Math.min(LATE, p.trail.length);
  });
  return e;
}
export { SKIND, input, line, pack, primed, run, seat, unline, whole };
