/*
 * BitParty qua mạng: phím bấm vào thế nào, gói tin ra thế nào. Máy chủ và máy người chơi dùng chung tệp này nên hai đầu luôn hiểu nhau.
 *
 * Vào: mỗi lần đổi hướng hoặc bấm nút là một lệnh có số thứ tự, kèm số nhịp đã giữ hướng cũ. Lệnh tới trễ thì máy chủ lùi người đó lại đúng lúc bấm rồi đi lại.
 * Ra: mỗi nhịp một dòng số cho từng người (đủ để máy người đó tính tiếp), và phần của sân (world) chỉ gửi trường nào vừa đổi.
 */
import { BOMB } from "./bit-config.js";
import { act, move, step } from "./bit-luat.js";

const LATE = 6; // phím tới trễ thì lùi nhiều nhất chừng này nhịp

/* ── Một dòng cho mỗi người ── */
/** Trường riêng của từng trò mà WALK hoặc TAP cần, và nhân lên bao nhiêu khi gửi. */
const OWN = { dua: [["ux", 1e4], ["uz", 1e4], ["fin", 1]], den: [["ux", 1e4], ["fin", 1]], tron: [["wait", 1], ["hoa", 1]], pha: [["wait", 1]], quan: [["wait", 1]], ghe: [["sit", 1], ["ban", 1]] };
const BASE = [["x", 1e3], ["z", 1e3], ["f", 1]]; // rồi tới cờ, ack, since
const REST = [["cool", 1], ["stun", 1], ["dash", 1], ["air", 1], ["kx", 1e4], ["kz", 1e4], ["run", 1e4, 1], ["load", 1]];
const cols = (key) => [...REST, ...(OWN[key] || [])];
const flags = (p) => (p.alive ? 1 : 0) + (p.d ? 2 : 0) + (p.inv > 0 ? 4 : 0) + (p.sick ? 8 : 0);
function line(key, p) {
  const out = [...BASE.map(([k, m]) => Math.round(p[k] * m)), flags(p), p.ack, p.since, ...cols(key).map(([k, m, zero = 0]) => Math.round(((p[k] || 0) - zero) * m))];
  while (out.length > 6 && !out[out.length - 1]) out.pop(); // số 0 ở đuôi thì khỏi gửi
  return out;
}
function unline(key, a) {
  const p = { alive: !!(a[3] & 1), go: !!(a[3] & 2), inv: !!(a[3] & 4), sick: a[3] & 8 ? 1 : 0, ack: a[4], since: a[5] };
  BASE.forEach(([k, m], i) => { p[k] = a[i] / m; });
  cols(key).forEach(([k, m, zero = 0], i) => { p[k] = (a[6 + i] || 0) / m + zero; });
  return p;
}

/* ── Phần của sân ── */
const c2 = (v) => Math.round(v * 100);
const mil = (v) => Math.round(v * 1000);
/** Số liệu của từng người hiện trên màn hình, ít đổi nên đi chung với sân. */
const INFO = { mua: ["tim"], xu: ["pts"], bong: ["team", "fast", "big"], quan: ["pts", "has"], keo: ["team", "pts"], nhay: ["pts", "way"], dua: ["fin"], den: ["fin"], duong: ["pts", "side"], vit: ["pts"], chuot: ["pts"], dep: ["tim", "has"], pha: ["job"], tron: [] };
const WORLD = {
  sap: (s) => ({ g: s.tiles.map((v) => (v < 0 ? 2 : v ? 1 : 0)).join("") }),
  bom: (s) => ({ b: s.hold < 0 ? [-1, 0, 0] : [s.hold, s.t + s.fuse, BOMB.fuse[Math.min(Math.max(0, s.no - 1), BOMB.fuse.length - 1)]] }),
  mua: (s) => ({ r: s.rain.map(([id, k, x, z, left, all]) => [id, k, c2(x), c2(z), s.t + left, all]) }),
  tron: (s) => ({ q: s.seek, h: s.ps.map((p) => p.hoa) }),
  pha: (s) => ({ m: s.may.map((v) => (v < 0 ? 2 : v ? 1 : 0)), b: s.shown, g: s.goal, w: s.vote ? Math.ceil(s.vote / 20) : 0, c: s.vote ? s.votes.map((v) => (v === -1 ? 0 : 1)) : 0, u: s.rest <= 0 ? 1 : 0, j: s.ps.map((p) => (p.rang ? 1 : 0)) }),
  xu: (s) => ({ c: s.coins.map(([id, x, z]) => [id, c2(x), c2(z)]) }),
  bong: (s) => ({ b: [mil(s.ball.x), mil(s.ball.z), mil(s.ball.vx), mil(s.ball.vz)], g: s.goals, o: s.box ? [c2(s.box.x), c2(s.box.z)] : 0, l: s.peel.map(([id, x, z, t]) => [id, c2(x), c2(z), t]), w: s.wait > 0 ? 1 : 0 }),
  quan: (s) => ({ o: s.pots.map(([a, b]) => [a, a === 1 || a === 2 ? s.t + b : 0]), k: s.seats.map(([a, b]) => [a, a ? s.t + b : 0]), n: s.sold }),
  keo: (s) => ({ r: mil(s.rope), w: s.wins, a: s.rest > 0 ? 0 : s.t - s.at }),
  nhay: (s) => ({ h: mil(s.ph) }),
  dua: (s) => ({ w: s.wait > 0 ? 1 : 0, o: s.ps.map((p) => Math.max(0, Math.floor((p.go / (2 * Math.PI)) * 100))) }),
  den: (s) => ({ d: s.den }),
  duong: (s) => ({ c: s.cars.map(([id, k, lane, , x, t]) => [id, k, lane, c2(x), t]) }),
  vit: (s) => ({ d: s.ducks.map(([id, x, z, gold]) => [id, c2(x), c2(z), gold]) }),
  chuot: (s) => ({ u: s.up.map((v, k) => (v <= 0 ? 0 : k === s.king ? 2 : 1)).join("") }),
  dep: (s) => ({ s: s.shoes.map(([id, x, z, , , , fly]) => [id, c2(x), c2(z), fly > 0 ? 1 : 0]) }),
  ghe: (s) => ({ c: s.chairs.map(([x, z, who]) => [c2(x), c2(z), who]), p: s.play > 0 ? 1 : 0 }),
};
const world = (s) => ({ ...(WORLD[s.key]?.(s) || {}), ...(INFO[s.key]?.length && { i: s.ps.map((p) => INFO[s.key].map((k) => (k === "fast" || k === "big" ? (p[k] > 0 ? 1 : 0) : p[k] ?? 0))) }) });

/** Trọn cả sân, cho người vừa vào hoặc vừa nối lại. */
function whole(s) { return { key: s.key, ids: s.ps.map((p) => p.id), t: s.t, l: s.left, p: s.ps.map((p) => line(s.key, p)), x: world(s), ...(s.key === "to" && { o: s.own.map((v) => v + 1).join("") }), ...(s.key === "den" && { a: s.ps.map((p) => p.lane) }) }; }
/** Một nhịp: seen là bản đã gửi lần trước, { trường: chữ }, sửa ngay tại chỗ. */
function pack(s, e, seen) {
  const x = {}; let any = false;
  Object.entries(world(s)).forEach(([k, v]) => { const text = JSON.stringify(v); if (seen[k] !== text) { seen[k] = text; x[k] = v; any = true; } });
  const d = { t: s.t, l: s.left, p: s.ps.map((p) => line(s.key, p)) };
  if (any) d.x = x; if (e.length) d.e = e;
  if (s.key === "to") { const o = []; const now = s.own; const was = seen.own || Array(now.length).fill(-1); now.forEach((v, i) => { if (v !== was[i]) o.push(i, v); }); seen.own = [...now]; if (o.length) d.o = o; }
  return d;
}
/** Coi như cả phòng vừa nhận whole(s). */
function primed(s) { const seen = {}; Object.entries(world(s)).forEach(([k, v]) => { seen[k] = JSON.stringify(v); }); if (s.key === "to") seen.own = [...s.own]; return seen; }

/**
 * Giấu điều mà người ngồi ghế i không được biết. d: gói chung, all: phần trọn sân nếu có. Trả về chính d nếu không có gì phải giấu.
 * Trốn Tìm: người đi tìm chỉ thấy món đồ, không biết là ai, và chưa mở mắt thì không thấy gì. Kẻ Phá Hoại: chỉ kẻ phá biết mình là kẻ phá.
 */
function lens(s, i, d) {
  if (s.key === "pha") return i === s.bad ? { ...d, bad: 1 + Math.ceil(s.ps[i].sab / 20) } : d;
  if (s.key !== "tron" || i !== s.seek || !s.ps[i].alive) return d;
  const blind = s.ps[i].wait > 0; const masked = (p, k) => k !== i && p.alive && (blind || p.hoa);
  const { h, ...x } = d.x || {}; const shy = s.t - (s.shyAt ?? -99) < 16 ? s.ps[s.shy] : null;
  return { ...d, x, p: d.p.map((a, k) => (masked(s.ps[k], k) ? [0, 0, 1, 1 + 16, 0, 0] : a)), ...(d.e && { e: d.e.filter((v) => v[0] !== "morph" && v[0] !== "itch") }),
    m: blind ? [] : s.ps.filter((p, k) => masked(p, k)).map((p) => [p.hoa, c2(p.x), c2(p.z), p === shy ? 1 : 0]).sort((a, b) => a[1] - b[1]) };
}

/* ── Phím bấm ── */
const FIELDS = (key) => [...BASE, ...cols(key)].map(([k]) => k);
const shot = (key, p) => Object.fromEntries(FIELDS(key).map((k) => [k, p[k]]));
const seat = (p) => Object.assign(p, { ack: 0, since: 0, next: null, trail: [] });

/** Một lệnh của ghế i: n số thứ tự, d hướng mới, held đã giữ hướng cũ mấy nhịp, btn có bấm nút không, seen: người đó đang nhìn thấy nhịp nào. */
function input(s, i, [n, d, held, btn, seen], ev, rnd) {
  const p = s.ps[i];
  if (p.next) apply(s, i, p.next, 0, ev, rnd);
  const wait = p.d || btn ? Math.min(2, Math.max(0, held - p.since)) : 0; // tới sớm vì mạng nhanh chậm khác nhau: đợi cho đúng nhịp
  const cmd = { n, d, btn, seen };
  if (wait) { p.next = { ...cmd, wait }; return; }
  apply(s, i, cmd, Math.min(LATE, p.trail.length, Math.max(0, p.since - Math.max(0, held))), ev, rnd);
}
function apply(s, i, { n, d, btn, seen }, late, ev, rnd) {
  const p = s.ps[i];
  if (late) { Object.assign(p, p.trail[late - 1]); p.trail = p.trail.slice(late); }
  Object.assign(p, { d, ack: n, since: 0, next: null });
  if (btn) act(s, i, ev, rnd, Math.max(late, seen ? s.t - seen : 0));
  for (; p.since < late; p.since++) { p.trail.unshift(shot(s.key, p)); move(s.key, p, d); }
}
/** Một nhịp của sân, có tính phím bấm. ev: việc xảy ra giữa hai nhịp (bấm nút) được góp vào. */
function run(s, ev, rnd) {
  const was = s.ps.map((p, i) => { if (p.next && --p.next.wait < 0) apply(s, i, p.next, 0, ev, rnd); p.since++; return p.alive ? shot(s.key, p) : null; });
  const ghosts = s.ps.map((p, i) => { if (!was[i] || !p.trail) return null; const q = { ...p }; move(s.key, q, q.d); return q; });
  const e = step(s, rnd);
  s.ps.forEach((p, i) => {
    const q = ghosts[i]; if (!q) return;
    // Vừa bị húc, bị choáng, bị đưa đi chỗ khác: xóa vết, để phím tới trễ không gỡ được cú đó.
    if (!p.alive || Math.abs(p.x - q.x) + Math.abs(p.z - q.z) > 0.15 || p.stun !== q.stun || p.dash !== q.dash || p.kx !== q.kx || p.kz !== q.kz || (p.wait || 0) !== (q.wait || 0) || p.sit !== q.sit || p.ban !== q.ban) { p.trail = []; return; }
    p.trail.unshift(was[i]); p.trail.length = Math.min(LATE, p.trail.length);
  });
  return e;
}

export { INFO, LATE, input, lens, pack, primed, run, seat, shot, unline, whole };
