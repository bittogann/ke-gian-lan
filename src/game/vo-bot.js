/*
 * Người máy của Võ Đài Loạn Đả. Bấm đúng những phím người thật có: đổi hướng và tap(). Nhìn mọi thứ trễ vài nhịp như mắt người, và có lúc đánh hụt.
 * Mỗi người máy có sổ riêng p.ai, không gửi cho ai.
 */
import { ARENAS, EDGE, KEYS_VO, RAGE, SHOTS } from "./vo-config.js";
import { BUTTON, IDLE, foes, kit, signX, span, strikeOf, tap, weapon } from "./vo-luat.js";

const code = (x, y) => x + 1 + (y + 1) * 3;
const inside = (box, X, Y, lead) => X > box[0] - 0.25 - lead && X < box[1] + 0.25 + lead * 0.5 && Y + 1.5 > box[2] && Y < box[3];

/** skill: 0 là lơ mơ, 1 là phản xạ hết mức. */
function drive(s, ids, rnd = Math.random, skill = 0.55) {
  if (s.hold || s.done) return;
  const A = ARENAS[s.arena]; const [mx, , mw] = A.plat[0];
  s.ps.forEach((p, i) => {
    if (!ids.includes(p.id) || !p.alive || p.out) return;
    const M = (p.ai = p.ai || { think: 0, who: -1, want: 0, mood: 0, moodT: 0, seen: {} }); const list = foes(s, i);
    if (p.stun > 0) { p.d = code(p.x > mx ? -1 : 1, 0); M.think = 2; return; }
    // Ngoài mép: việc đầu tiên là về lại sàn.
    const off = Math.abs(p.x - mx) > mw + 0.1; const home = p.x > mx ? -1 : 1;
    if (p.act === 9) { if (p.at > 5 + (1 - skill) * 14 * rnd()) { p.d = code(p.f, 0); tap(p, BUTTON.jump); } return; }
    if (off && !p.g) {
      p.d = code(home, 0); if (p.act) return;
      if (p.vy < 0.02 && p.y < 1.2) { if (p.jp < 2) { if (rnd() < 0.35 + skill * 0.5) tap(p, BUTTON.jump); } else if (!p.lift && p.y < -0.4) { p.d = code(home, 1); if (rnd() < 0.3 + skill * 0.6) tap(p, BUTTON.hit); } }
      return;
    }
    if (p.act && p.at < span(p) - 2) { if (p.act === 6 && KEYS_VO[p.sk] === "vovi" && list[0]) p.d = code(p.f, Math.sign(Math.round(list[0].y - p.y))); return; }
    if (--M.think > 0) return; M.think = 1 + Math.floor((1 - skill) * 5 * rnd() + rnd() * 2);
    if (!list.length) { p.d = IDLE; return; }
    // Chọn đối thủ: gần, hoặc đang bị thương nặng; thỉnh thoảng đổi người.
    if (!list.includes(s.ps[M.who]) || rnd() < 0.05) M.who = s.ps.indexOf([...list].sort((a, b) => Math.hypot(a.x - p.x, (a.y - p.y) * 1.5) - a.pct / 60 - (Math.hypot(b.x - p.x, (b.y - p.y) * 1.5) - b.pct / 60) + (rnd() - 0.5) * 3)[0]);
    const v = s.ps[M.who]; const old = v.past[Math.min(v.past.length - 1, Math.round((1 - skill) * 5))] || [v.x, v.y];
    const X = old[0] - p.x; const Y = old[1] - p.y; const side = Math.sign(X) || 1; const far = Math.abs(X); const K = kit(p);
    // Né: biển báo, dấu sét, đồ bay tới, đòn đang giáng xuống mình.
    const bien = signX(s); if (bien !== null && bien - p.x > 0 && bien - p.x < 7 && p.y > 1.2 && rnd() < 0.5 + skill / 2) { p.d = code(0, -1); M.think = 1; return; }
    const m0 = strikeOf(v); const hot = m0?.box && v.at <= m0.w && far < m0.box[1] + 0.6 && Math.abs(Y) < 2 && v.f === -side;
    const shot = s.shots.some((q) => s.ps[q.by].team !== p.team && q.k !== "khoi" && Math.abs(q.y - p.y - 0.8) < 1.1 && (p.x - q.x) * q.vx > 0 && Math.abs(p.x - q.x) < 2.6 + SHOTS[q.k].v);
    const mark = s.zones.some((z) => s.ps[z.by].team !== p.team && ((z.k === "bua" && z.pts.some(([x, , t]) => z.t < t + 10 && Math.abs(x - p.x) < 1.4)) || (["bep", "gay"].includes(z.k) && Math.hypot(s.ps[z.by].x - p.x, s.ps[z.by].y - p.y) < 3.6)));
    if ((hot || shot || mark) && rnd() < 0.12 + skill * 0.4) {
      const turn = K.moves.findIndex((m) => (m.turn && shot) || m.guard); if (turn >= 0 && rnd() < 0.5 && !mark) { p.d = code(side, 0); tap(p, turn === 4 ? BUTTON.skill : BUTTON.hit); return; }
      const run = mark ? (Math.sign(p.x - (s.zones[0]?.pts.at(-1)?.[0] ?? s.ps[s.zones[0].by].x)) || 1) : rnd() < 0.5 ? side : -side; const safe = Math.abs(p.x + run * 3 - mx) < mw ? run : -run;
      p.d = code(safe, 0); if (rnd() < 0.75) tap(p, BUTTON.dodge); else tap(p, BUTTON.jump); return;
    }
    // Chiêu cuối khi có người ở chỗ hợp.
    if (p.rage >= RAGE.full && rnd() < 0.1 + skill * 0.35) {
      const k = KEYS_VO[p.sk]; const ok = { gay: far < 3.4 && Math.abs(Y) < 2, vovi: far < 8 && far > 1 && Math.abs(Y) < 1.2, vat: far < 6 && Math.abs(Y) < 0.8 && p.g > 0, bua: true, bep: far < 3.2, dep: far > 1 && far < 8, lan: true, quat: far < 4.5 && Math.abs(v.x) > 1.5 }[k];
      if (ok) { p.d = code(side, 0); tap(p, BUTTON.skill); return; }
    }
    // Đòn nào chạm được thì ra đòn đó.
    if (v.inv < 5 && rnd() < 0.35 + skill * 0.55) {
      const can = []; const w = weapon(p); const lx = (v.x - old[0]) * 0; const sx = Math.abs(X + lx);
      const test = (m, id, dir, btn) => {
        if (id === 5 && (p.cd > 0 || (p.away && m.shoot === "dep"))) return;
        if (m.shoot) { const Q = SHOTS[m.shoot === "bay" ? "bua" : m.shoot]; const reach = m.shoot === "bay" ? 1.6 : m.shoot === "lua" ? 3 : m.shoot === "gio" ? 3.4 : m.shoot === "sau" ? 5 : Q.v * Q.life * 0.8; if (sx < reach && sx > (m.shoot === "bay" ? 0 : 0.7) && Math.abs(Y) < (m.shoot === "sau" ? 1.6 : 0.9) && (m.shoot !== "bay" || p.g)) can.push([m.d * (sx > 1.8 ? 1.5 : 0.8), dir, btn]); return; }
        if (m.dive && !p.g && sx < 0.9 && Y < -0.3 && Math.abs(p.x - mx) < mw - 0.3) { can.push([m.d * 1.6, dir, btn]); return; }
        const lead = m.dash ? m.dash[2] * Math.max(0, Math.min(m.dash[1], m.w + m.a) - m.dash[0]) : 0; const rise = m.rise && !p.lift ? 0.6 : 0;
        if (m.dash && Math.abs(p.x + side * lead * 1.3 - mx) > mw + 0.4) return;
        if (inside([m.box[0], m.box[1], m.box[2], m.box[3] + rise], sx, Y, lead)) can.push([m.d * (0.6 + rnd() * 0.8) * (id === 1 ? 1.15 : 1) / (1 + m.w * 0.06) * (v.pct > 70 ? 0.7 + m.g * 1.6 : 1), dir, btn]);
      };
      if (w) test(w.m, 7, code(side, 0), BUTTON.hit); else { test(K.moves[0], 1, IDLE, BUTTON.hit); test(K.moves[1], 2, code(side, 0), BUTTON.hit); }
      test(K.moves[2], 3, code(0, 1), BUTTON.hit); test(K.moves[3], 4, code(0, -1), BUTTON.hit); test(K.moves[4], 5, code(side, 0), BUTTON.skill);
      const best = can.sort((a, b) => b[0] - a[0])[rnd() < 0.7 ? 0 : Math.floor(rnd() * can.length)];
      if (best) { if (p.f !== side) p.f = p.act ? p.f : side; p.d = best[1]; tap(p, best[2]); M.think = 1 + Math.floor((1 - skill) * 5 * rnd()); M.after = 1; return; }
    }
    // Không với tới: tiến lại, hoặc giữ khoảng cách nếu phái đánh xa, hoặc đi nhặt vũ khí.
    if (--M.moodT <= 0) { M.moodT = 6 + rnd() * 14; M.mood = rnd() < 0.16 + K.stat[2] * 0.03 ? -1 : 1; }
    const loot = !p.wp && s.drops.find((q) => Math.abs(q.x - p.x) < 5 && Math.abs(q.to - p.y) < 0.8); let goX = v.x; let goY = v.y;
    if (loot && far > 2) { goX = loot.x; goY = loot.to; } else if (M.mood < 0 && far < 3.5) goX = Math.abs(p.x - side * 3 - mx) < mw - 0.8 ? p.x - side * 3 : p.x;
    if (Math.abs(goX - mx) > mw - 0.5) goX = mx + Math.sign(goX - mx) * (mw - 0.6); // không đuổi ra khỏi sàn
    const go = Math.abs(goX - p.x) < 0.45 ? 0 : Math.sign(goX - p.x); p.d = code(go, 0);
    if (goY > p.y + 1.1 && p.vy < 0.12 && rnd() < 0.5) { const up = A.plat.slice(1).filter(([, y]) => y > p.y + 0.5).sort((a, b) => Math.abs(a[0] - p.x) - Math.abs(b[0] - p.x))[0]; if (up && Math.abs(up[0] - p.x) > up[2]) p.d = code(Math.sign(up[0] - p.x), 0); tap(p, BUTTON.jump); } else if (goY < p.y - 1.1 && p.g > 1) { p.d = code(go, -1); if (rnd() < 0.5) tap(p, BUTTON.jump); } else if (p.g && far < 4 && rnd() < 0.05) tap(p, BUTTON.jump);
  });
}
export { drive };
