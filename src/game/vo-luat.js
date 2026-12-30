/*
 * Luật Võ Đài Loạn Đả. Không biết gì về mạng hay lưu trữ.
 *
 * tap() và move() tính riêng một người: di chuyển, ra đòn, né, bám mép. Máy chủ và máy người chơi chạy đúng cùng hai hàm này, nhờ vậy nhân vật của mình đi ngay khi bấm mà không lệch.
 * step() chỉ chạy trên máy chủ: trúng đòn, đồ bay, bẫy, vũ khí, chiêu cuối, mất mạng.
 *
 * p.act: 0 rảnh, 1 tới 5 là năm đòn (ĐÁNH, TỚI, LÊN, XUỐNG, TUYỆT CHIÊU), 6 chiêu cuối, 7 đánh bằng vũ khí nhặt, 8 né, 9 bám mép. p.at: đã được mấy nhịp.
 * Hướng d: (trái phải + 1) + (xuống lên + 1) x 3, nên 4 là buông tay. Nút: 1 đánh, 2 né, 4 nhảy, 8 tuyệt chiêu.
 */
import { ARENAS, BACK, BODY, DODGE, DROP, EDGE, FALL, G, HANG, HOLD, ITEM, KEYS_VO, LIVES, RAGE, SCHOOLS, SHOTS, SMOKE, TICK, TRAP, WEAPONS, WKEYS } from "./vo-config.js";

const IDLE = 4;
const BUTTON = { hit: 1, dodge: 2, jump: 4, skill: 8 };
const dx = (d) => (d % 3) - 1;
const dy = (d) => Math.floor(d / 3) - 1;
const kit = (p) => SCHOOLS[KEYS_VO[p.sk]];
const weapon = (p) => (p.wp ? WEAPONS[WKEYS[p.wp - 1]] : null);
/** Đòn người này đang ra, null nếu không phải đang đánh. */
const strikeOf = (p) => (p.act >= 1 && p.act <= 5 ? kit(p).moves[p.act - 1] : p.act === 7 ? weapon(p)?.m || null : null);
/** Lúc ra chiêu cuối thì người ra chiêu đứng thế trong bao nhiêu nhịp. */
const POSED = { gay: 40, vovi: 26, vat: 26, bua: 22, bep: 8, dep: 22, lan: 47, quat: 40 };
const span = (p) => { const m = strikeOf(p); return m ? m.w + m.a + m.r : p.act === 6 ? POSED[KEYS_VO[p.sk]] : p.act === 8 ? DODGE.len : p.act === 9 ? HANG.len : 0; };
const crouched = (p) => p.g > 0 && !p.act && !p.stun && dy(p.d) < 0;
const tall = (p) => (crouched(p) ? BODY.low : p.act === 8 ? 1.1 : BODY.tall);

/* ── Một người ── */
/** Bấm nút: ghi lại ý định, làm ngay khi rảnh tay, chờ được 5 nhịp. */
function tap(p, b) {
  const X = dx(p.d); const Y = dy(p.d); let want = 0;
  if (b & BUTTON.jump) want = Y < 0 && p.g > 1 ? 11 : 10;
  if (b & BUTTON.hit) want = Y > 0 ? 3 : Y < 0 ? 4 : p.wp ? 7 : X ? 2 : 1;
  if (b & BUTTON.skill) want = p.rage >= RAGE.full ? 6 : 5;
  if (b & BUTTON.dodge) want = 8;
  if (want) { p.buf = want; p.bt = 5; }
}
function begin(p, want) {
  const X = dx(p.d);
  if (want === 10) {
    if (p.act === 9) { p.act = 0; p.hc = 14; p.vy = kit(p).jump; p.vx = p.f * 0.2; p.jp = 1; return true; }
    if (p.g) { p.vy = kit(p).jump; p.g = 0; p.jp = 1; return true; }
    if (p.jp >= 2) return false;
    p.jp = 2; p.vy = kit(p).jump * 0.92; if (X) p.vx = X * Math.max(Math.abs(p.vx), kit(p).run * 0.8); return true;
  }
  if (want === 11) { p.drop = 6; p.g = 0; p.vy = -0.2; p.jp = 1; return true; }
  if (want === 8) {
    if (p.dcd > 0 || (!p.g && p.ad)) return false;
    if (X) p.f = X; if (!p.g) p.ad = 1;
    Object.assign(p, { act: 8, at: 0, dcd: DODGE.cd, inv: Math.max(p.inv, DODGE.inv), vx: X * DODGE.v, vy: p.g ? 0 : 0.12, hc: 10 }); return true;
  }
  if (want === 5 && (p.cd > 0 || (p.away && kit(p).moves[4].shoot === "dep"))) return false;
  if (want === 6 && p.rage < RAGE.full) return false;
  if (want === 7 && !p.wp) want = X ? 2 : 1;
  if (p.act === 9) { p.hc = 14; p.jp = 1; }
  if (X) p.f = X;
  Object.assign(p, { act: want, at: 0, chk: 0, mask: 0, fresh: 1 });
  if (want === 7) p.use--;
  if (want === 5) p.cd = kit(p).moves[4].cd || 60;
  if (want === 6) Object.assign(p, { rage: 0, hold: HOLD, inv: Math.max(p.inv, 6) });
  return true;
}
const toward = (v, to, k) => v + (to - v) * k;
/** Một nhịp của một người trên võ đài A. */
function move(p, A) {
  if (p.hold > 0) { p.hold--; return; }
  for (const k of ["cd", "dcd", "inv", "hc", "drop", "slow"]) if (p[k] > 0) p[k]--;
  const X = dx(p.d); const Y = dy(p.d);
  if (p.stun > 0) {
    p.stun--;
    if (p.g) p.vx *= 0.82; else { p.vx = p.vx * 0.957 + X * 0.007; p.vy = Math.max(-FALL, p.vy - G * 0.9); }
    slide(p, A, true); return;
  }
  if (p.buf) { if ((!p.act || p.act === 9) && begin(p, p.buf)) p.buf = 0; else if (--p.bt <= 0) p.buf = 0; }
  if (p.hold > 0) return;
  const K = kit(p); const run = K.run * (p.slow > 0 ? 0.6 : 1); const m = strikeOf(p);
  let fall = Y < 0 && p.vy < 0 ? DROP : weapon(p)?.float && p.vy < 0 ? weapon(p).float : FALL; let pull = G;
  if (p.act === 9) {
    p.at++; p.vx = p.vy = 0;
    if (Y > 0 && p.at > 3) begin(p, 10); else if ((Y < 0 && p.at > 2) || p.at >= HANG.len) { p.act = 0; p.hc = 24; p.jp = 1; } else return;
  } else if (m) {
    const t = ++p.at;
    if (m.dash && t >= m.dash[0] && t <= m.dash[1]) { p.vx = p.f * m.dash[2]; if (!p.g && !m.rise) { p.vy = 0; pull = 0; } } else if (p.g) p.vx *= 0.62; else p.vx = toward(p.vx, X * run * 0.75, 0.12);
    if (m.rise && t === m.w + 1) { p.vy = p.lift ? Math.max(p.vy, 0.16) : m.rise; p.g = 0; p.jp = Math.max(p.jp, 1); p.lift = 1; }
    if (m.dive) {
      if (t === 1) { if (p.g) { p.vy = 0.34; p.g = 0; p.jp = Math.max(p.jp, 1); p.hop = 1; } else { p.vy = Math.max(p.vy, 0.06); p.hop = 0; } }
      if (t > m.w && t <= m.w + m.a) {
        if (p.g) p.at = m.w + m.a; else { p.vy = -m.dive; fall = m.dive; if (t === m.w + m.a && p.y > -1.2) p.at--; }
      }
    }
    if (p.at >= m.w + m.a + m.r) end(p);
  } else if (p.act === 6) {
    const k = KEYS_VO[p.sk]; p.at++; pull = 0; p.vx *= 0.6; if (!p.g) p.vy *= 0.6; else pull = G;
    if (k === "vovi" && p.at > 2) { p.vx = p.f * 0.66; p.vy = Y * 0.2; p.g = 0; pull = 0; p.jp = 1; }
    if (k === "lan") { p.vx = p.vy = 0; if (p.at >= span(p)) { end(p); p.vy = 0.3; p.jp = 1; p.g = 0; } return; } // chỗ đứng do máy chủ đặt
    if (p.at >= span(p)) end(p);
  } else if (p.act === 8) { p.at++; if (p.at > DODGE.inv) p.vx *= 0.6; if (!p.g) pull = G * 0.35; if (p.at >= DODGE.len) end(p); }
  else {
    if (X) p.f = X;
    if (p.g) p.vx = Y < 0 ? p.vx * 0.5 : toward(p.vx, X * run, 0.5); else p.vx = toward(p.vx, X * run, Math.abs(p.vx) > run * 1.3 ? 0.07 : 0.24);
    if (p.g > 1 && Y < 0) { if (++p.dn > 8) { p.dn = 0; p.drop = 6; p.g = 0; p.jp = 1; } } else p.dn = 0;
  }
  if (!p.g) p.vy = Math.max(-fall, p.vy - pull);
  slide(p, A, false);
}
function end(p) { if (p.act === 7 && p.use <= 0) p.wp = 0; p.act = 0; p.at = 0; }
/** Dời chỗ, đáp xuống sàn, chạm thành võ đài, bám mép. */
function slide(p, A, limp) {
  const { plat } = A; const y0 = p.y; const [mx, , mw] = plat[0];
  p.x += p.vx;
  if (p.g) { // đang đứng: bước ra khỏi mép thì rơi
    const [cx, cy, w] = plat[p.g - 1]; p.y = cy; p.vy = 0;
    if (Math.abs(p.x - cx) > w + 0.12) { p.g = 0; p.jp = Math.max(p.jp, 1); }
    return;
  }
  p.y += p.vy;
  if (p.vy <= 0) for (let i = 0; i < plat.length; i++) {
    const [cx, cy, w] = plat[i];
    if (y0 < cy - 0.001 || p.y > cy || Math.abs(p.x - cx) > w + 0.12 || (i && p.drop > 0)) continue;
    if (limp && p.vy < -0.34) { p.y = cy; p.vy = -p.vy * 0.42; p.vx *= 0.7; return; } // văng mạnh thì nảy lên
    Object.assign(p, { y: cy, vy: 0, g: i + 1, jp: 0, lift: 0, ad: 0, dn: 0 }); return;
  }
  // Thành của sàn chính là vật chắc: không đi xuyên từ bên cạnh.
  const side = p.x < mx ? -1 : 1; const reach = mw + 0.12;
  if (p.y < -0.05 && p.y > -2.6 && Math.abs(p.x - mx) < reach + BODY.half) { p.x = mx + side * (reach + BODY.half); if (p.vx * side < 0) p.vx = 0; }
  if (limp || p.hc > 0 || p.vy > 0.12 || dy(p.d) < 0 || (p.act && p.act !== 3 && p.act !== 5) || p.y > -0.6 || p.y < -2 || Math.abs(p.x - mx) > reach + 0.95) return;
  Object.assign(p, { act: 9, at: 0, x: mx + side * (reach + BODY.half), y: -1.35, vx: 0, vy: 0, f: -side, jp: 0, lift: 0, ad: 0, inv: Math.max(p.inv, HANG.inv), buf: 0 });
}

/* ── Cả sân, chỉ trên máy chủ ── */
const SPAWN = { cho: [-4.6, 4.6, -1.6, 1.6], dinh: [-5, 5, -1.8, 1.8], xe: [-4.8, 4.8, -1.7, 1.7] };
/** who: [{ id, sk: phái, team }]. */
function open(arena, who, { minutes = 3, items = true, teams = false } = {}) {
  return {
    arena, t: 0, left: minutes * 60000 / TICK, hold: 0, items, teams, done: false, no: 0, shots: [], traps: [], smoke: [], zones: [], drops: [], next: ITEM.first, order: [],
    ps: who.map(({ id, sk, team }, i) => { const x = SPAWN[arena][teams ? [0, 1, 2, 3][i] : i]; return { id, sk, team: teams ? team : i, alive: true, x, y: 0, vx: 0, vy: 0, f: x < 0 ? 1 : -1, g: 1, d: IDLE, jp: 0, lift: 0, ad: 0, act: 0, at: 0, buf: 0, bt: 0, stun: 0, hold: 0, inv: 0, cd: 0, dcd: 0, hc: 0, drop: 0, dn: 0, slow: 0, rage: 0, wp: 0, use: 0, pct: 0, lives: LIVES, out: 0, combo: 0, away: 0, by: -1, byT: 0, lag: 0, chk: 0, mask: 0, past: [], st: { ko: 0, dmg: 0, ult: 0, self: 0, block: 0, got: 0 } }; }),
  };
}
const foes = (s, i) => s.ps.filter((q, j) => j !== i && q.team !== s.ps[i].team && q.alive && !q.out);
const there = (s, i) => s.ps[i]?.alive && !s.ps[i].out;
/** Chỗ người v đứng cách đây lag nhịp, đúng như người đánh đang nhìn thấy. */
const was = (v, lag) => (lag > 0 && v.past.length ? v.past[Math.min(lag, v.past.length) - 1] : [v.x, v.y]);
const facing = (v, x) => Math.sign(x - v.x) === v.f || Math.abs(x - v.x) < 0.2;
const guarding = (v) => { const m = strikeOf(v); return !!m?.guard && v.at > 1 && v.at <= m.w + m.a; };
const tough = (v) => { if (v.act === 6) return 2; const m = strikeOf(v); return m?.tough && v.at > 2 && v.at <= m.w + m.a ? 1 : 0; };

const CLIMAX = new Set(["xoay", "rong", "da", "sam", "chao", "mua", "dam", "sen"]); // đòn của chiêu cuối
/** Người v trúng đòn của ghế by (-1 là tai nạn). dir: văng về phía nào. */
function hurt(s, e, v, by, d, b, g, to, dir, kind, x = v.x, y = v.y + 0.9) {
  if (v.inv > 0 || !v.alive || v.out) return false;
  const i = s.ps.indexOf(v); const a = by >= 0 ? s.ps[by] : null; const pow = a ? kit(a).pow * (CLIMAX.has(kind) ? kit(a).ult.k : 1) : 1;
  v.combo = v.stun > 0 ? v.combo + 1 : 0;
  const D = d * pow * 0.88 ** v.combo; v.pct = Math.min(999, v.pct + D);
  if (a) { a.rage = Math.min(RAGE.full, a.rage + D * RAGE.give); a.st.dmg += D; v.by = by; v.byT = s.t; }
  v.rage = Math.min(RAGE.full, v.rage + D * RAGE.take);
  const T = tough(v); let k = ((b + (g * v.pct) / 100) * (0.75 + 0.25 * pow)) / kit(v).heavy;
  if (T === 2 || (T && k < 0.62)) { e.push(["hit", by, i, Math.round(x * 100), Math.round(y * 100), Math.round(k * 60), kind]); return true; }
  k = Math.min(1.5, k); const n = Math.hypot(...to);
  Object.assign(v, { vx: (dir * to[0] * k) / n, vy: (to[1] * k) / n, stun: Math.min(26, Math.round(3 + k * 22)), act: 0, at: 0, buf: 0, dn: 0, ad: 0, lift: 0 });
  if (v.vy > 0.05 || !v.g) { v.g = 0; v.jp = Math.min(v.jp, 1) || 1; }
  if (v.combo >= 4) { v.inv = v.stun + 12; v.combo = 0; } // bị nối đòn mãi thì được thoát ra
  e.push(["hit", by, i, Math.round(x * 100), Math.round(y * 100), Math.round(k * 100), kind]);
  return true;
}
/** Vùng đánh của ghế i chạm những ai. */
function strike(s, e, i, m) {
  const p = s.ps[i]; const [b0, b1, y0, y1] = m.box; const x0 = p.x + (p.f > 0 ? b0 : -b1); const x1 = p.x + (p.f > 0 ? b1 : -b0); const n = p.at - m.w; const last = m.multi && n > m.a - m.multi;
  if (m.multi && (n - 1) % m.multi === 0) p.mask = 0;
  s.ps.forEach((v, j) => {
    if (j === i || v.team === p.team || !v.alive || v.out || p.mask & (1 << j)) return;
    const [vx, vy] = was(v, p.lag);
    if (vx + BODY.half < x0 || vx - BODY.half > x1 || vy + tall(v) < p.y + y0 || vy > p.y + y1) return;
    p.mask |= 1 << j; const cx = Math.max(x0, Math.min(x1, vx)); const cy = Math.max(p.y + y0, Math.min(p.y + y1, vy + 0.9));
    if (guarding(v) && facing(v, p.x) && !m.grab && v.inv <= 0) { v.pct += m.d * 0.2; v.vx = p.f * 0.12; v.st.block++; p.vx = -p.f * 0.22; e.push(["block", j, i, Math.round(cx * 100), Math.round(cy * 100)]); return; }
    const weak = p.away > 0 && p.act <= 4 ? 0.6 : 1; const [b, g] = last && m.last ? m.last : [m.b, m.g];
    if (m.grab && v.inv <= 0) { v.x = p.x - p.f * 0.4; v.y = Math.max(v.y, p.y + 0.9); v.g = 0; }
    if (hurt(s, e, v, i, m.d * weak, b * (weak < 1 ? 0.8 : 1), g * weak, m.to, m.out && !m.grab ? Math.sign(vx - p.x) || p.f : p.f, p.act === 7 ? "vk" : m.multi ? "lua" : p.act, cx, cy) && m.grab) e.push(["nem", i, j]);
  });
}
const floorBelow = (A, x, y) => A.plat.filter(([cx, cy, w]) => cy <= y + 0.1 && Math.abs(x - cx) <= w).sort((a, b) => b[1] - a[1])[0];
function shoot(s, e, i, k, m, more = {}) {
  const p = s.ps[i]; const Q = SHOTS[k];
  if (k === "bay") { // bẫy bùa dán xuống sàn ngay dưới chân
    const f = floorBelow(ARENAS[s.arena], p.x + p.f * 0.8, p.y) || floorBelow(ARENAS[s.arena], p.x, p.y); if (!f) return;
    const mine = s.traps.filter((q) => q.by === i); if (mine.length >= TRAP.max) s.traps = s.traps.filter((q) => q !== mine[0]);
    s.traps.push({ id: ++s.no, by: i, x: Math.max(f[0] - f[2] + 0.4, Math.min(f[0] + f[2] - 0.4, p.x + p.f * 0.8)), y: f[1], t: 0 }); return;
  }
  for (let n = 0; n < (Q.n || 1); n++) s.shots.push({ id: ++s.no, k, by: i, x: p.x + p.f * 0.7, y: p.y + Q.y, vx: p.f * (Q.v + (Q.spread || 0) * n), vy: (Q.up || 0) * (1 - n * 0.22), t: 0, mask: 0, back: 0, d: m.d, b: m.b, g: m.g, to: m.to, ...more });
  if (k === "dep") p.away = 1;
}
function burst(s, e, q) { // sầu riêng nổ, văng gai ra bốn phía
  e.push(["no", Math.round(q.x * 100), Math.round(q.y * 100)]);
  const R = SHOTS.sau.boom; s.ps.forEach((v, j) => { if (j !== q.by && v.team !== s.ps[q.by].team && there(s, j) && Math.hypot(v.x - q.x, v.y + 0.8 - q.y) < R) hurt(s, e, v, q.by, q.d, q.b, q.g, q.to, Math.sign(v.x - q.x) || 1, "sau"); });
  const { v, d, b, k } = SHOTS.gai; for (let n = 0; n < 6; n++) { const a = (n / 6) * 2 * Math.PI + 0.3; s.shots.push({ id: ++s.no, k: "gai", by: q.by, x: q.x, y: q.y + 0.2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, mask: 0, back: 0, d, b, g: k, to: [1, 0.6] }); }
}
function fly(s, e) {
  const A = ARENAS[s.arena];
  s.shots = s.shots.filter((q) => {
    const Q = SHOTS[q.k]; const o = s.ps[q.by]; q.t++;
    if (Q.back) {
      if (!q.back && q.t >= Q.life) { q.back = 1; q.mask = 0; }
      if (q.back) { const X = o.x - q.x; const Y = o.y + 0.9 - q.y; const n = Math.hypot(X, Y) || 1; const v = Math.min(0.8, 0.2 + (q.t - Q.life) * 0.05); q.vx = (X / n) * v; q.vy = (Y / n) * v; if (n < 0.9 || !there(s, q.by) || q.t > 70) { if (q.k === "dep") o.away = 0; return false; } } else q.vx *= 0.955;
    } else if (q.t >= Q.life) { if (Q.cloud) s.smoke.push({ id: ++s.no, by: q.by, x: q.x, y: q.y, t: 0 }); if (Q.boom) burst(s, e, q); return false; }
    if (Q.g) q.vy -= Q.g; const y0 = q.y; q.x += q.vx; q.y += q.vy;
    if (["sau", "mua", "lua"].includes(q.k) && q.vy < 0 && A.plat.some(([cx, cy, w]) => y0 >= cy && q.y <= cy + 0.12 && Math.abs(q.x - cx) <= w)) { if (Q.boom) burst(s, e, q); return false; }
    if (Math.abs(q.x) > EDGE.x + 2 || q.y < EDGE.low) return Q.back === 1 && q.k === "dep";
    if (Q.cloud) return true;
    let gone = false;
    s.ps.forEach((v, j) => {
      if (gone || q.mask & (1 << j) || v.team === s.ps[q.by].team || !there(s, j)) return;
      const cy = v.y + tall(v) / 2; if (Math.abs(q.x - v.x) > Q.r + BODY.half || Math.abs(q.y - cy) > Q.r + tall(v) / 2) return;
      const m = strikeOf(v);
      if (m?.turn && v.at >= 1 && v.at <= m.w + m.a && q.k !== "gio") { // Quạt Lụa gạt trả
        if (q.k === "dep") o.away = 0; Object.assign(q, { by: j, mask: 0, vx: v.f * Math.max(0.5, Math.abs(q.vx) * 1.2), vy: Q.g ? 0.2 : 0, t: 0, back: 0, k: Q.back ? "dep2" : q.k, d: q.d * 1.2 }); v.st.block++; e.push(["gat", j, Math.round(q.x * 100), Math.round(q.y * 100)]); return;
      }
      if ((guarding(v) || (weapon(v)?.guard && !v.stun && v.act !== 8)) && facing(v, q.x - q.vx * 2) && v.inv <= 0) { v.st.block++; e.push(["block", j, q.by, Math.round(q.x * 100), Math.round(q.y * 100)]); if (Q.back) q.t = Math.max(q.t, Q.life); q.mask |= 1 << j; gone = !Q.back && !Q.pass; return; }
      if (v.inv > 0) return; q.mask |= 1 << j;
      if (Q.boom) { burst(s, e, q); gone = true; return; }
      hurt(s, e, v, q.by, q.d, q.b, q.g, q.to, Math.sign(q.vx) || (v.x < q.x ? -1 : 1), q.k, q.x, q.y); gone = !Q.back && !Q.pass;
    });
    return !gone;
  });
  s.traps = s.traps.filter((q) => {
    q.t++; if (q.t > TRAP.life || !s.ps[q.by].alive) return false; if (q.t < TRAP.arm) return true;
    const v = foes(s, q.by).find((x) => x.inv <= 0 && Math.abs(x.x - q.x) < TRAP.r && x.y > q.y - 0.3 && x.y < q.y + 0.7); if (!v) return true;
    const m = SCHOOLS.bua.moves[4]; e.push(["set", Math.round(q.x * 100), Math.round(q.y * 100)]); hurt(s, e, v, q.by, m.d, m.b, m.g, m.to, Math.sign(v.x - q.x) || 1, "bay"); return false;
  });
  s.smoke = s.smoke.filter((q) => { if (q.t++ > SMOKE.life) return false; if (q.t % 3 === 0) foes(s, q.by).forEach((v) => { if (Math.hypot(v.x - q.x, v.y + 0.8 - q.y) < SMOKE.r) { v.slow = 10; if (q.t % SMOKE.every === 0 && v.inv <= 0) { v.pct += SMOKE.d; v.by = q.by; v.byT = s.t; } } }); return true; });
}

/* Chiêu cuối. z: { k, by, t, x, y, f }, chạy sau khi mọi người hết dừng hình. Trả về true khi xong. */
const near = (v, x, y, rx, ry) => Math.abs(v.x - x) < rx && Math.abs(v.y + 0.8 - y) < ry;
const ULT = {
  gay(s, z, e, p, i) {
    foes(s, i).forEach((v) => {
      if (v.inv > 0 || !near(v, p.x, p.y + 1.6, 4.2, 3.6)) return; const D = p.x - v.x;
      v.x += Math.max(-0.17, Math.min(0.17, D * 0.12)); if (Math.abs(D) > 1.7) return;
      if (v.y < p.y + 2.2) { v.g = 0; v.vy = Math.max(v.vy, 0.09); } if (z.t % 6 === 0 && z.t < 36) { hurt(s, e, v, i, 3, 0.05, 0, [0.1, 1], Math.sign(D) || 1, "xoay"); v.combo = 0; v.stun = 8; }
    });
    if (z.t === 37) foes(s, i).forEach((v) => { if (near(v, p.x, p.y + 1.8, 2.5, 3.2)) { v.combo = 0; hurt(s, e, v, i, 12, 0.5, 0.42, [0.4, 1], Math.sign(v.x - p.x) || 1, "xoay"); } });
    return z.t >= 40;
  },
  vovi(s, z, e, p, i) {
    if (p.act !== 6) return true; if (z.t < 3) return false;
    const v = foes(s, i).find((q) => q.inv <= 0 && near(q, p.x + p.f * 0.5, p.y + 0.8, 1.25, 1.35)); if (!v) return z.t > 25;
    hurt(s, e, v, i, 24, 0.55, 0.5, [1, 0.62], p.f, "rong"); Object.assign(p, { act: 0, at: 0, vx: -p.f * 0.15, vy: 0.35, inv: 10, jp: 1, lift: 0 }); return true;
  },
  vat(s, z, e, p, i) {
    const k = (z.t - 5) / 3; if (Number.isInteger(k) && k >= 0 && k < 7) for (const q of [-1, 1]) { const x = z.x + q * (1.1 + k * 1.3); if (!floorAt(s, x, z.y)) continue;
      foes(s, i).forEach((v) => { if (Math.abs(v.x - x) < 0.95 && v.y > z.y - 0.3 && v.y < z.y + 1.9 && !(z.mask & (1 << s.ps.indexOf(v))) && hurt(s, e, v, i, 17, 0.44, 0.44, [0.35, 1], q, "da")) z.mask |= 1 << s.ps.indexOf(v); }); }
    return z.t >= 40;
  },
  bua(s, z, e, p, i) {
    if ([1, 8, 15].includes(z.t)) { const list = foes(s, i); const n = z.pts.length; const v = list[n % Math.max(1, list.length)]; const x = v ? v.x : z.x + z.f * (2 + n * 2); const f = floorBelow(ARENAS[s.arena], x, v ? v.y : 9); z.pts.push([x, f ? f[1] : v?.y ?? 0, z.t]); }
    z.pts.forEach(([x, y, t]) => { if (z.t === t + 10) foes(s, i).forEach((v) => { if (Math.abs(v.x - x) < 1.15 && v.y > y - 0.6) hurt(s, e, v, i, 15, 0.4, 0.42, [0.45, 1], Math.sign(v.x - x) || 1, "sam"); }); });
    return z.t >= 32;
  },
  bep(s, z, e, p, i) {
    if (!there(s, i)) return true;
    foes(s, i).forEach((v) => { const j = s.ps.indexOf(v); if ((z.wait[j] || 0) > z.t || v.inv > 0) return; const X = (v.x - p.x) / 2.7; const Y = (v.y + 0.8 - p.y - 1) / 1.7; if (X * X + Y * Y < 1) { z.wait[j] = z.t + 15; hurt(s, e, v, i, 9, 0.32, 0.32, [1, 0.6], Math.sign(v.x - p.x) || 1, "chao"); } });
    return z.t >= 70;
  },
  dep(s, z, e, p, i, rnd) {
    if (z.t % 2 === 0 && z.t < 56) { const x = z.x + z.f * (0.4 + rnd() * 9); const w = ARENAS[s.arena].plat[0][2] + 1.2; const m = SHOTS.mua; if (Math.abs(x) < w) s.shots.push({ id: ++s.no, k: "mua", by: i, x, y: 9.2, vx: z.f * 0.03, vy: m.up, t: 0, mask: 0, back: 0, d: m.d, b: m.b, g: m.k, to: [0.5, 0.8] }); }
    return z.t >= 60;
  },
  lan(s, z, e, p, i) {
    if (p.act !== 6) return true; const u = (z.t - 1) % 15; const n = Math.floor((z.t - 1) / 15);
    p.inv = Math.max(p.inv, 2); if (n >= 3) return true;
    if (u === 0) { const list = foes(s, i); z.who = list.length ? s.ps.indexOf(list[n % list.length]) : -1; z.from = [p.x, p.y]; }
    const v = there(s, z.who) ? s.ps[z.who] : null; if (u <= 7) z.to = v ? [v.x, v.y] : [p.x, p.y];
    const w = ARENAS[s.arena].plat[0][2]; const tx = Math.max(-w, Math.min(w, z.to[0])); const f = floorBelow(ARENAS[s.arena], tx, z.to[1] + 0.3); const ty = f ? f[1] : 0; const q = Math.min(1, (u + 1) / 9);
    if (Math.abs(tx - p.x) > 0.1) p.f = Math.sign(tx - p.x);
    if (u <= 9) { p.x = z.from[0] + (tx - z.from[0]) * q; p.y = z.from[1] + (ty + 2.6 - z.from[1]) * q + Math.sin(q * Math.PI) * 0.9; } else if (u <= 12) { p.x = tx; p.y = ty + 2.6 * (1 - (u - 9) / 3); }
    p.g = 0; p.vx = p.vy = 0;
    if (u === 12) { e.push(["dam", Math.round(p.x * 100), Math.round(p.y * 100)]); foes(s, i).forEach((x) => { if (near(x, p.x, p.y + 0.8, 1.6, 1.3)) hurt(s, e, x, i, 13, 0.4, 0.4, [0.55, 1], Math.sign(x.x - p.x) || p.f, "dam"); }); }
    return false;
  },
  quat(s, z, e, p, i) {
    foes(s, i).forEach((v) => { const D = v.x - p.x; if (v.inv > 0 || !near(v, p.x, p.y + 1.6, 7.5, 4.4)) return; v.x += (Math.sign(D) || 1) * (z.t < 38 ? 0.13 : 0); if (z.t % 7 === 0 && z.t < 36) { hurt(s, e, v, i, 2.5, 0.12, 0.05, [1, 0.6], Math.sign(D) || 1, "sen"); v.combo = 0; } });
    if (z.t === 37) foes(s, i).forEach((v) => { if (near(v, p.x, p.y + 1.6, 5.4, 4)) { v.combo = 0; hurt(s, e, v, i, 10, 0.46, 0.44, [1, 0.62], Math.sign(v.x - p.x) || 1, "sen"); } });
    return z.t >= 40;
  },
};
const floorAt = (s, x, y) => ARENAS[s.arena].plat.some(([cx, cy, w]) => Math.abs(cy - y) < 0.2 && Math.abs(x - cx) <= w);

/** Vừa bấm chiêu cuối: cả võ đài dừng lại để cùng xem. */
function flare(s, e) {
  s.ps.forEach((p, i) => {
    if (!p.fresh) return; p.fresh = 0; if (p.act !== 6 || !there(s, i)) return;
    p.st.ult++; s.hold = HOLD; s.ps.forEach((q) => { q.hold = HOLD; q.past = []; });
    const f = floorBelow(ARENAS[s.arena], p.x, p.y);
    s.zones.push({ id: ++s.no, k: KEYS_VO[p.sk], by: i, t: 0, x: p.x, y: f ? f[1] : 0, f: p.f, mask: 0, pts: [], wait: {} }); e.push(["ult", i, p.sk]);
  });
}
function fallOut(s, e, p, i) {
  const by = s.t - p.byT < 160 && p.by >= 0 && p.by !== i ? p.by : -1;
  if (by >= 0) s.ps[by].st.ko++; else p.st.self++;
  p.lives--; e.push(["ko", i, by, Math.round(p.x * 100), Math.round(p.y * 100)]);
  Object.assign(p, { pct: 0, out: BACK.wait, act: 0, at: 0, stun: 0, buf: 0, vx: 0, vy: 0, wp: 0, use: 0, g: 0, by: -1, combo: 0, slow: 0, away: 0, cd: 0, past: [] });
  if (p.lives <= 0) { p.alive = false; s.order.push(i); }
}
function signs(s, e) { // biển báo quét ngang nóc xe
  const S = ARENAS[s.arena].sign; if (!S) return; const u = (s.t - (s.pause || 0)) % S.every;
  if (u === S.every - S.warn) { e.push(["bien"]); s.signMask = 0; }
  const x = signX(s); if (x === null) return;
  s.ps.forEach((v, j) => { if (!there(s, j) || s.signMask & (1 << j) || v.inv > 0 || Math.abs(v.x - x) > S.half + BODY.half || v.y + tall(v) < S.y[0] || v.y > S.y[1]) return; s.signMask |= 1 << j; hurt(s, e, v, -1, 13, 0.42, 0.34, [1, 0.45], -1, "bien"); });
}
/** Biển báo đang ở đâu, null là chưa tới. */
const signX = (s) => { const S = ARENAS[s.arena].sign; if (!S || s.t - (s.pause || 0) < S.every) return null; const x = 15 - ((s.t - (s.pause || 0)) % S.every) * S.speed; return x < -15 ? null : x; };
function items(s, e, rnd) {
  const A = ARENAS[s.arena];
  if (s.items && s.t >= s.next) { s.next = s.t + ITEM.every; if (s.drops.length < ITEM.max) { const [cx, cy, w] = A.plat[Math.floor(rnd() * A.plat.length)]; s.drops.push({ id: ++s.no, k: Math.floor(rnd() * WKEYS.length), x: cx + (rnd() * 2 - 1) * (w - 0.6), y: 8.5, to: cy, t: 0 }); } }
  s.drops = s.drops.filter((q) => {
    q.t++; q.y = Math.max(q.to, q.y - 0.24); if (q.t > ITEM.life) return false;
    const i = s.ps.findIndex((p, j) => there(s, j) && !p.wp && !p.stun && p.act !== 6 && Math.abs(p.x - q.x) < 0.7 && q.y > p.y - 0.4 && q.y < p.y + 1.5); if (i < 0) return true;
    Object.assign(s.ps[i], { wp: q.k + 1, use: WEAPONS[WKEYS[q.k]].use }); s.ps[i].st.got++; e.push(["nhat", i, q.k]); return false;
  });
}
/** Một nhịp của cả sân. Trả về các việc vừa xảy ra. */
function step(s, rnd) {
  const e = []; const A = ARENAS[s.arena]; if (s.done) return e;
  flare(s, e);
  if (s.hold > 0) { s.hold--; s.t++; s.ps.forEach((p) => { if (p.hold > 0) p.hold--; }); s.pause = (s.pause || 0) + 1; return e; }
  s.t++; s.left--;
  s.ps.forEach((p, i) => {
    if (!p.alive) return;
    if (p.out) { if (--p.out === 0) Object.assign(p, { x: [-2.4, 2.4, -0.8, 0.8][i], y: 7.4, vx: 0, vy: 0, f: i % 2 ? -1 : 1, inv: BACK.inv, jp: 1, lift: 0, ad: 0, d: p.d }); return; }
    p.past.unshift([p.x, p.y]); if (p.past.length > 6) p.past.pop();
    move(p, A);
    if (p.stun <= 0 && p.g) p.combo = 0;
  });
  s.ps.forEach((p, i) => {
    const m = there(s, i) && !p.stun ? strikeOf(p) : null; if (!m) return; const a = m.w + 1; const z = m.w + m.a;
    if (p.at >= a && p.chk < z) { if (m.shoot) { if (p.chk < a) shoot(s, e, i, m.shoot, m); } else strike(s, e, i, m); }
    p.chk = p.at >= z && !(m.dive && !p.g && p.y > -1.2) ? z : Math.min(p.at, z - 1);
  });
  fly(s, e); s.zones = s.zones.filter((z) => { z.t++; return !ULT[z.k](s, z, e, s.ps[z.by], z.by, rnd); });
  signs(s, e); items(s, e, rnd);
  s.ps.forEach((p, i) => { if (there(s, i) && (Math.abs(p.x) > EDGE.x || p.y < EDGE.low || (p.y > EDGE.top && p.stun > 0))) fallOut(s, e, p, i); });
  if (s.left <= 0 || new Set(s.ps.filter((p) => p.alive).map((p) => p.team)).size < 2) s.done = true;
  return e;
}
/** Bảng cuối trận: mỗi người đứng thứ mấy. Còn nhiều mạng hơn, rồi ít bị thương hơn; đã bị loại thì ai trụ lâu hơn đứng trên. */
function places(s) {
  const mark = (i) => { const p = s.ps[i]; return p.alive ? 1e6 + p.lives * 1e4 - Math.min(9999, p.pct) : s.order.indexOf(i); };
  const ids = s.ps.map((_, i) => i);
  if (s.teams) { const of = (t) => Math.max(...ids.filter((i) => s.ps[i].team === t).map(mark)); const sum = (t) => ids.filter((i) => s.ps[i].team === t && s.ps[i].alive).reduce((n, i) => n + s.ps[i].lives * 1e4 - Math.min(9999, s.ps[i].pct), 0); const v = (t) => sum(t) || of(t) / 1e3; return ids.map((i) => (v(s.ps[i].team) >= v(1 - s.ps[i].team) ? 1 : 2)); }
  return ids.map((i) => 1 + ids.filter((j) => mark(j) > mark(i)).length);
}

export { BUTTON, IDLE, begin, crouched, dx, dy, floorBelow, foes, kit, move, open, places, signX, span, step, strikeOf, tall, tap, there, weapon };
