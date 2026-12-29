/*
 * Luật mười bốn trò sau của BitParty. Mỗi trò: open dựng thêm đồ cho bàn đấu, step chạy một nhịp, press khi bấm nút (không có thì là lướt),
 * over cho biết vòng đã ngã ngũ chưa, marks là thành tích từng người (càng lớn càng tốt), prizes khi điểm không chia theo thứ hạng (đấu đội, kẻ phá hoại).
 * WALK: kiểu đi riêng, chạy cả ở máy người chơi nên chỉ được dùng những gì nằm trong p.
 */
import { BALL, DASH, DISGUISE, HOLES, HOMES, JUMP, KITCHEN, KNOCK, LANES, MACHINES, PACE, PEN, POLES, RAD, ROUND, RUNWAY, TRACK, penFace, sec } from "./bit-config.js";
import { dirOf, dist, gone, hold, toDir } from "./bit-goc.js";

const OVER = 1e6;
const near = (p, [x, z], r) => Math.hypot(p.x - x, p.z - z) < r;
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const alive = (s) => s.ps.filter((p) => p.alive);
const spot = (rnd, key, pad = 0.6, wide = 9.2, tall = 5.1) => { const q = { x: (rnd() * 2 - 1) * wide, z: (rnd() * 2 - 1) * tall }; hold(key, q, pad); return q; };
/** Trúng đòn: mất tim, choáng, rồi được miễn một lúc. Hết tim thì bị loại. */
function hurt(s, i, e, n, x = 0, z = 0) {
  const p = s.ps[i]; if (!p.alive || p.inv > 0) return false;
  p.tim -= n; Object.assign(p, { inv: sec(1.6), stun: 9, dash: 0, kx: x, kz: z }); e.push(["hurt", i]); if (p.tim <= 0) gone(s, i, e); return true;
}
const byHeart = (s) => s.ps.map((p) => (p.alive ? OVER + p.tim : p.out));
const byPts = (s) => s.ps.map((p) => (p.alive ? p.pts : -1));
/** Hai đội xen kẽ theo ghế, bên nào thì bốc thăm. Đội ít người hơn được mạnh hơn một chút. */
function teams(s, rnd) { const flip = rnd() < 0.5 ? 0 : 1; s.ps.forEach((p, i) => { p.team = (i + flip) % 2; }); s.size = [0, 1].map((t) => s.ps.filter((p) => p.team === t).length); }
/** Điểm đấu đội: thắng 5, hòa 2, thua 0. a, b: kết quả của hai đội. */
const teamPrize = (s, [a, b]) => s.ps.map((p) => (!p.alive ? 0 : a === b ? 2 : (p.team ? b > a : a > b) ? 5 : 0));

/* ── Kiểu đi riêng ── */
/** Đẩy điểm p nằm trong (inside) hoặc ngoài khung chữ nhật bo góc [a, b, r]. */
function round(p, [a, b, r], inside, pad) {
  const qx = Math.abs(p.x) - (a - r); const qz = Math.abs(p.z) - (b - r); const sx = p.x < 0 ? -1 : 1; const sz = p.z < 0 ? -1 : 1;
  const ox = Math.max(qx, 0); const oz = Math.max(qz, 0); const l = Math.hypot(ox, oz); const d = l + Math.min(0, Math.max(qx, qz)) - r; // âm là ở trong
  let nx; let nz; if (l > 1e-9) { nx = ox / l; nz = oz / l; } else if (qx > qz) { nx = 1; nz = 0; } else { nx = 0; nz = 1; }
  const k = inside ? Math.max(0, d + pad) : Math.min(0, d - pad); p.x -= nx * sx * k; p.z -= nz * sz * k;
}
const fade = (p) => { p.kx *= KNOCK.fade; p.kz *= KNOCK.fade; if (Math.abs(p.kx) + Math.abs(p.kz) < 0.004) { p.kx = 0; p.kz = 0; } };
const HAY = [[-8.35, 0, 0.55], [8.35, 0, 0.55], [2.8, -4.1, 0.5], [-3, 4.2, 0.5]]; // kiện rơm trên đường đua
const WALK = {
  /** Trâu: có đà, quẹo từ từ. ux, uz là vận tốc. */
  dua(p, d) {
    if (p.stun > 0) { p.stun--; d = 0; }
    const [x, z] = dirOf(d); if (d) p.f = d; const mud = TRACK.mud.some((m) => near(p, m, m[2])); const v = TRACK.speed * (p.run || 1) * (mud ? 0.45 : 1) * (p.dash > 0 ? 1.5 : 1); if (p.dash > 0) p.dash--;
    p.ux += (x * v - p.ux) * TRACK.turn; p.uz += (z * v - p.uz) * TRACK.turn;
    if (!d && Math.abs(p.ux) + Math.abs(p.uz) < 0.004) { p.ux = 0; p.uz = 0; }
    const ox = p.x; const oz = p.z; p.x += p.ux + p.kx; p.z += p.uz + p.kz; fade(p);
    for (const [hx, hz, r] of HAY) { const q = Math.hypot(p.x - hx, p.z - hz); if (q < r + 0.5) { const k = q || 1; p.x = hx + ((p.x - hx) / k) * (r + 0.5); p.z = hz + ((p.z - hz) / k) * (r + 0.5); } }
    round(p, TRACK.out, true, 0.55); round(p, TRACK.in, false, 0.5);
    p.ux = p.ux * 0.35 + (p.x - ox - p.kx) * 0.65; p.uz = p.uz * 0.35 + (p.z - oz - p.kz) * 0.65; // đụng thành thì mất đà theo hướng đó
  },
  /** Chạy trong làn, chỉ tới hoặc lui. Có đà nên phải nhả tay sớm; bấm nút là đứng khựng. */
  den(p, d) {
    if (p.stun > 0) { p.stun--; d = 0; }
    const x = dirOf(d)[0]; const go = p.dash > 0 ? 0 : Math.abs(x) > 0.35 ? Math.sign(x) : 0; if (p.dash > 0) { p.dash--; p.ux *= 0.4; }
    p.ux += (go * 0.064 - p.ux) * 0.16; if (!go && Math.abs(p.ux) < 0.006) p.ux = 0; if (go) p.f = go > 0 ? 5 : 13;
    p.x = Math.max(RUNWAY.from, Math.min(RUNWAY.to + 0.6, p.x + p.ux)); p.z = p.lane;
  },
  nhay(p, d) {
    let vx = 0; let vz = 0; if (p.stun > 0) p.stun--; else if (d) { const [x, z] = dirOf(d); vx = x * PACE * 0.8; vz = z * PACE * 0.8; p.f = d; }
    p.x = Math.max(-POLES.end, Math.min(POLES.end, p.x + vx + p.kx)); p.z = Math.max(-POLES.z + RAD, Math.min(POLES.z - RAD, p.z + vz + p.kz)); fade(p);
  },
  keo(p) { if (p.stun > 0) p.stun--; },
  /** Lúc nhạc chưa tắt thì không được vào vòng ghế; đã ngồi thì ngồi yên. */
  ghe(p, d) {
    if (p.sit) return; let vx = 0; let vz = 0;
    if (p.stun > 0) p.stun--; else if (p.dash > 0) { const [x, z] = dirOf(p.f); vx = x * DASH.speed; vz = z * DASH.speed; p.dash--; } else if (d) { const [x, z] = dirOf(d); vx = x * PACE; vz = z * PACE; p.f = d; }
    p.x += vx + p.kx; p.z += vz + p.kz; fade(p);
    if (p.ban) { const q = Math.hypot(p.x, p.z) || 1e-6; if (q < 4) { p.x *= 4 / q; p.z *= 4 / q; } }
    hold("ghe", p);
  },
  /** Đang hóa đồ vật, đang làm máy, đang thái rau thì đứng yên. */
  tron(p, d) { stay("tron", p, d, p.hoa || p.wait > 0); }, pha(p, d) { stay("pha", p, d, p.wait > 0); }, quan(p, d) { stay("quan", p, d, p.wait > 0); },
};
function stay(key, p, d, still) {
  if (p.wait > 0) p.wait--;
  if (p.stun > 0) { p.stun--; return; } if (still || !d) return;
  const [x, z] = dirOf(d); const v = PACE * (p.run || 1); p.x += x * v; p.z += z * v; p.f = d; hold(key, p);
}

/* ── Xe chạy trên đường ── */
const CARS = { xe1: [0.95, 0.4], xe2: [0.95, 0.4], xe3: [0.95, 0.4], oto: [1.45, 0.7], oto2: [1.45, 0.7] };
const KART = Object.keys(CARS);
/* ── Đồ rơi: bán kính trúng, mất mấy tim ── */
const RAIN = { dep: [0.62, 1], dep2: [0.62, 1], dua: [0.6, 1], hau: [0.82, 1], sau: [0.86, 2] };

/** Nhịp trống của trò kéo co: nhịp thứ n rơi vào lúc nào kể từ đầu lượt kéo. Nhanh dần. */
const drumAt = (n) => { let t = 0; for (let k = 0; k < n; k++) t += Math.max(9, 14 - Math.floor(k / 5)); return t + 20; };
/** Cặp sào thứ k đang khép không. ph chạy từ 0 tới 1 mỗi nhịp sào, hai cặp cạnh nhau lệch nửa nhịp. */
const shut = (ph, k) => (ph + (k % 2) / 2) % 1 >= 0.66;

/** Phần của cú bấm nút chỉ đổi chính người bấm, nên máy người chơi tính trước được. Trả về có bấm được không. */
const ready = (p) => p.cool <= 0 && p.stun <= 0;
const TAP = {
  dua(p) { if (!ready(p) || p.fin) return false; p.dash = 16; p.cool = sec(4); return true; },
  den(p) { if (!ready(p) || p.fin) return false; p.dash = 6; p.cool = sec(0.6); return true; },
  vit(p) { if (!ready(p)) return false; p.cool = sec(1.8); return true; },
  chuot(p) { if (!ready(p)) return false; p.cool = sec(0.42); return true; },
  ghe(p) { if (!ready(p) || p.sit) return false; p.dash = DASH.ticks; p.cool = DASH.wait; return true; },
};

const MORE = {
  mua: {
    open(s) { s.ps.forEach((p) => { p.tim = 3; }); Object.assign(s, { rain: [], id: 0, next: sec(2) }); },
    step(s, e, rnd) {
      if (--s.next <= 0) {
        const hard = Math.min(1, s.t / ROUND); s.next = Math.round(8 - hard * 6); const live = alive(s); const who = rnd() < 0.45 && live.length ? pick(rnd, live) : null; const k = pick(rnd, Object.keys(RAIN)); const v = who ? dirOf(who.d) : [0, 0];
        const q = who ? { x: who.x + v[0] * 2 + (rnd() - 0.5) * 2, z: who.z + v[1] * 2 + (rnd() - 0.5) * 2 } : spot(rnd, "mua", 0.3); hold("mua", q, 0.3); const wait = Math.round(24 - hard * 9); s.rain.push([++s.id, k, q.x, q.z, wait, wait]);
      }
      s.rain = s.rain.filter((r) => { if (--r[4] > 0) return true; e.push(["land", r[0], r[1], r[2], r[3]]); s.ps.forEach((p, i) => { const [far, n] = RAIN[r[1]]; const q = Math.hypot(p.x - r[2], p.z - r[3]) || 1e-6; if (p.alive && q < far + RAD * 0.55) hurt(s, i, e, n, ((p.x - r[2]) / q) * 0.2, ((p.z - r[3]) / q) * 0.2); }); return false; });
    },
    over: (s) => alive(s).length < 2, marks: byHeart,
  },
  tron: {
    open(s, rnd) { s.seek = Math.floor(rnd() * s.ps.length); s.itch = sec(14); s.last = 0; s.ps.forEach((p, i) => Object.assign(p, { hoa: 0, wait: 0, got: 0, run: i === s.seek ? 1.12 : 1 })); const p = s.ps[s.seek]; Object.assign(p, { x: 0, z: 0.4, wait: sec(7) }); s.ps.forEach((q, i) => { if (i !== s.seek) hold("tron", q); }); },
    press(s, p, i, e, rnd) {
      if (p.stun > 0 || p.cool > 0) return false;
      if (i !== s.seek) { p.hoa = p.hoa ? 0 : 1 + Math.floor(rnd() * DISGUISE.length); p.cool = sec(0.5); e.push(["morph", i, p.hoa]); return true; }
      if (p.wait > 0) return false;
      const [x, z] = dirOf(p.f); const hit = s.ps.map((q, k) => [k, dist(p, q)]).filter(([k, d]) => k !== i && s.ps[k].alive && d < 1.75 && ((s.ps[k].x - p.x) * x + (s.ps[k].z - p.z) * z) / (d || 1) > 0.35).sort((a, b) => a[1] - b[1])[0];
      p.cool = sec(0.7); if (hit) this.grab(s, hit[0], e); else { p.stun = 12; p.cool = sec(1.3); e.push(["miss", i]); } return true;
    },
    grab(s, k, e) { s.ps[k].hoa = 0; s.ps[s.seek].got++; s.last = s.t; e.push(["grab", k]); gone(s, k, e); },
    step(s, e, rnd) {
      const p = s.ps[s.seek]; if (!p.alive) return; if (p.wait > 0) return;
      s.ps.forEach((q, i) => { if (q.alive && i !== s.seek && !q.hoa && dist(p, q) < RAD * 2 + 0.1) this.grab(s, i, e); });
      if (--s.itch <= 0) { s.itch = s.left < sec(22) ? sec(2.4) : sec(5); const list = s.ps.flatMap((q, i) => (q.alive && q.hoa ? [i] : [])); if (list.length) { s.shy = pick(rnd, list); s.shyAt = s.t; e.push(["itch", s.shy]); } } // đồ vật ngứa ngáy nhúc nhích, người tìm tinh mắt sẽ thấy
    },
    over: (s) => !s.ps[s.seek].alive || !s.ps.some((p, i) => p.alive && i !== s.seek),
    // Người tìm xếp trên mọi người mình bắt được, dưới những ai còn trốn. Bắt hết thì đứng đầu.
    marks: (s) => s.ps.map((p, i) => (i === s.seek ? (!p.alive ? -1 : p.got ? (allFound(s) ? OVER * 2 : OVER / 2) : 0) : p.alive ? OVER : p.out)),
  },
  pha: {
    open(s, rnd) { const n = s.ps.length; s.bad = Math.floor(rnd() * n); s.may = MACHINES.map(() => 0); s.shown = 0; s.hong = []; s.bar = 0; s.goal = Math.round((n - 1) * 10); s.vote = 0; s.meet = [sec(32), sec(62)]; s.rest = sec(15); s.votes = []; s.res = -1; s.ps.forEach((p) => Object.assign(p, { wait: 0, job: -1, sab: 0, rang: 0 })); s.ps[s.bad].sab = sec(9); },
    /** May: 0 dùng được, số dương là đang nghỉ mấy nhịp nữa, -1 là hỏng. */
    press(s, p, i, e) {
      if (s.vote || p.wait > 0 || p.stun > 0) return false;
      const k = MACHINES.findIndex((m) => near(p, m, 1.55)); if (k >= 0 && s.may[k] <= 0) { p.wait = sec(2.2); p.job = k; e.push(["work", i, k]); return true; }
      if (near(p, [0, 0.4], 1.9) && !p.rang && s.rest <= 0) { p.rang = 1; this.call(s, e, i); return true; } return false;
    },
    call(s, e, by) { Object.assign(s, { vote: sec(14), votes: s.ps.map(() => -1), rest: sec(18) }); const list = alive(s); list.forEach((p, k) => { const a = (k / list.length) * Math.PI * 2; Object.assign(p, { x: Math.sin(a) * 2.3, z: 0.4 + Math.cos(a) * 2, wait: sec(14) + 1, job: -1, f: toDir(-Math.sin(a), -Math.cos(a)) }); }); e.push(["meet", by]); },
    /** Bỏ phiếu: j là ghế người bị nghi, -2 là bỏ qua. */
    choose(s, i, j) { if (!s.vote || !s.ps[i]?.alive || s.votes[i] !== -1 || !(j === -2 || (s.ps[j]?.alive && j !== i))) return false; s.votes[i] = j; return true; },
    step(s, e) {
      if (s.vote) {
        if (--s.vote > 0 && s.ps.some((p, i) => p.alive && s.votes[i] === -1)) return; s.vote = 0; s.ps.forEach((p) => { p.wait = 0; });
        const n = s.ps.map((_, i) => s.votes.filter((v) => v === i).length); const skip = s.votes.filter((v) => v < 0 && v === -2).length; const top = Math.max(...n); const who = n.indexOf(top); const out = top > skip && n.filter((v) => v === top).length === 1 ? who : -1;
        e.push(["verdict", out, out === s.bad ? 1 : 0]); if (out >= 0) gone(s, out, e); return;
      }
      if (s.rest > 0) s.rest--; if (s.meet[0] <= s.t) { s.meet.shift(); if (s.rest <= sec(12)) { this.call(s, e, -1); return; } }
      s.may.forEach((v, k) => { if (v > 0) s.may[k]--; }); if (s.t % sec(6) === 0) s.shown = s.bar; // thanh nhiệm vụ chỉ cập nhật mỗi 6 giây, để không lộ ngay ai làm giả
      s.hong = s.hong.filter(([k, at]) => { if (s.t < at) return true; s.may[k] = -1; s.bar = Math.max(0, s.bar - 3); e.push(["break", k]); return false; });
      s.ps.forEach((p, i) => {
        if (p.sab > 0) p.sab--; if (!p.alive || p.job < 0) return; const k = p.job;
        if (p.d || s.may[k] > 0) { p.job = -1; p.wait = 0; return; } if (p.wait > 0) return; p.job = -1;
        if (i === s.bad) { if (p.sab <= 0 && !s.hong.some((h) => h[0] === k)) { p.sab = sec(6); s.hong.push([k, s.t + sec(2.5)]); s.clue = [...(s.clue || []), s.ps.flatMap((q, j) => (q.alive && near(q, MACHINES[k], 3.4) ? [j] : []))]; } if (s.may[k] >= 0) s.may[k] = sec(4); e.push(["done", i, k]); return; } // máy chập điện trễ một lúc, nên phải nhớ ai vừa đứng đó
        if (s.may[k] === 0) s.bar++; s.may[k] = sec(4); e.push(["done", i, k]);
      });
    },
    calm: (s) => s.vote > 0,
    win(s) { return !s.ps[s.bad].alive || s.bar >= s.goal ? 1 : alive(s).length < 3 || s.left <= 0 ? 0 : -1; },
    over(s) { return this.win(s) >= 0; },
    marks(s) { const w = this.win(s) === 1; return s.ps.map((p, i) => (i === s.bad ? (w ? 0 : 2) : w ? (p.alive ? 2 : 1) : 0)); },
    prizes(s) { const w = this.win(s) === 1; return s.ps.map((p, i) => (i === s.bad ? (w ? 0 : 6) : w ? (p.alive ? 4 : 3) : 0)); },
  },
  bong: {
    open(s, rnd) { teams(s, rnd); Object.assign(s, { goals: [0, 0], ball: { x: 0, z: 0, vx: 0, vz: 0 }, wait: sec(1.5), box: null, next: sec(6), peel: [], id: 0 }); s.ps.forEach((p) => { p.fast = 0; p.big = 0; }); this.line(s); },
    line(s) { const k = [0, 0]; s.ps.forEach((p) => { const n = k[p.team]++; const x = [3.4, 5.6, 8.2][n]; Object.assign(p, { x: p.team ? x : -x, z: s.size[p.team] === 1 ? 0 : [-1.9, 1.9, 0][n], kx: 0, kz: 0, dash: 0, stun: 0, f: p.team ? 13 : 5 }); }); Object.assign(s.ball, { x: 0, z: 0, vx: 0, vz: 0 }); },
    step(s, e, rnd) {
      const b = s.ball; if (s.wait > 0) { s.wait--; if (s.wait === 0) this.line(s); else if (s.fresh) s.ps.forEach((p) => { p.stun = Math.max(p.stun, 1); }); if (s.fresh) { b.x += b.vx; b.z += b.vz; b.vx *= 0.8; b.vz *= 0.8; } if (s.wait === 0) s.fresh = 0; return; }
      s.ps.map((_, i) => (s.t % 2 ? i : s.ps.length - 1 - i)).forEach((i) => { const p = s.ps[i]; // đổi thứ tự mỗi nhịp để không ghế nào luôn chạm bóng sau cùng
        if (!p.alive) return; p.run = (p.fast > 0 ? 1.4 : 1) * (s.size[p.team] < s.size[1 - p.team] ? 1.12 : 1); if (p.fast > 0) p.fast--; if (p.big > 0) p.big--;
        const dx = b.x - p.x; const dz = b.z - p.z; const d = Math.hypot(dx, dz) || 1e-6; const kick = p.dash > 0;
        if (d < BALL.r + RAD + (kick ? 0.12 : 0)) {
          const nx = dx / d; const nz = dz / d; const [fx, fz] = dirOf(p.f);
          if (kick && fx * nx + fz * nz > 0.2) { const v = p.big ? 0.8 : 0.62; b.vx = (nx * 0.55 + fx * 0.45) * v; b.vz = (nz * 0.55 + fz * 0.45) * v; p.dash = 0; s.by = i; e.push(["kick", i]); } else { const v = b.vx * nx + b.vz * nz; const w = p.d && p.stun <= 0 ? Math.max(0, dirOf(p.d)[0] * nx + dirOf(p.d)[1] * nz) * PACE * p.run * 1.05 : 0; if (v < w) { b.vx += (w - v) * nx; b.vz += (w - v) * nz; s.by = i; } }
          const gap = Math.max(0, BALL.r + RAD - d); b.x += nx * gap * 0.6; b.z += nz * gap * 0.6; p.x -= nx * gap * 0.4; p.z -= nz * gap * 0.4; hold("bong", p);
        }
        const k = s.peel.findIndex((q) => q[3] !== p.team && near(p, [q[1], q[2]], 0.75)); if (k >= 0) { const [x, z] = dirOf(p.f); Object.assign(p, { stun: 18, dash: 0, kx: x * 0.2, kz: z * 0.2 }); e.push(["slip", i, s.peel[k][0]]); s.peel.splice(k, 1); }
        if (s.box && near(p, [s.box.x, s.box.z], 0.85)) { const g = pick(rnd, ["nhanh", "manh", "chuoi"]); if (g === "nhanh") p.fast = sec(5); else if (g === "manh") p.big = sec(7); else { const [x, z] = dirOf(p.f); for (const a of [-1, 0, 1]) { const q = { x: p.x - x * 1.3 + a * z * 1.3, z: p.z - z * 1.3 - a * x * 1.3 }; hold("bong", q, 0.4); s.peel.push([++s.id, q.x, q.z, p.team]); } } s.box = null; s.next = sec(6); e.push(["gift", i, g]); }
      });
      b.x += b.vx; b.z += b.vz; b.vx *= 0.976; b.vz *= 0.976; const v = Math.hypot(b.vx, b.vz); if (v > 0.8) { b.vx *= 0.8 / v; b.vz *= 0.8 / v; }
      const lim = 6 - BALL.r; if (Math.abs(b.z) > lim) { b.z = Math.sign(b.z) * lim; b.vz *= -0.7; } if (Math.abs(b.z) > lim - 0.5) b.vz -= Math.sign(b.z) * 0.012; if (Math.abs(b.x) > 8.4 && Math.abs(b.z) > BALL.goal) { b.vx -= Math.sign(b.x) * 0.012; b.vz -= Math.sign(b.z) * 0.006; } // biên hơi dốc vào trong để bóng không nằm chết ở góc
      if (Math.abs(b.x) > BALL.x - BALL.r * 0.35 && Math.abs(b.z) < BALL.goal) { const t = b.x > 0 ? 0 : 1; s.goals[t]++; s.wait = sec(2); s.fresh = 1; e.push(["goal", t, s.by ?? -1]); return; }
      const mouth = Math.abs(b.z) < BALL.goal - 0.35; if (Math.abs(b.x) > 10.2 - BALL.r && !mouth) { b.x = Math.sign(b.x) * (10.2 - BALL.r); b.vx *= -0.7; }
      if (!s.box && --s.next <= 0) { s.box = { x: (rnd() * 2 - 1) * 4, z: (rnd() < 0.5 ? -1 : 1) * (2.5 + rnd() * 2) }; e.push(["box"]); }
    },
    over: () => false, marks: (s) => s.ps.map((p) => s.goals[p.team] - s.goals[1 - p.team]), prizes: (s) => teamPrize(s, s.goals),
  },
  quan: {
    open(s) { Object.assign(s, { pots: KITCHEN.pots.map(() => [0, 0, -1]), seats: KITCHEN.seats.map((_, i) => [0, 20 + i * 34]), sold: 0 }); s.ps.forEach((p) => Object.assign(p, { has: 0, wait: 0, cut: 0 })); }, // has: 0 tay không, 1 thịt, 2 rau, 3 phở, 4 gỏi cuốn. pots: [0 trống, 1 đang nấu, 2 chín, 3 khét; còn mấy nhịp; ai nấu]. seats: [khách muốn món 3 hay 4, 0 là trống; còn mấy nhịp]
    press(s, p, i, e) {
      if (p.wait > 0 || p.stun > 0) return false; const say = (k) => { e.push([k, i, p.has]); return true; };
      if (p.has > 2) { const k = KITCHEN.seats.map((q, n) => [n, Math.hypot(p.x - q[0], p.z - q[1])]).filter(([n, d]) => d < 1.7 && s.seats[n][0] === p.has).sort((a, b) => a[1] - b[1])[0]; if (k) { s.seats[k[0]] = [0, sec(2.5)]; p.has = 0; p.pts += 3; s.sold++; e.push(["serve", i, k[0]]); return true; } }
      const pot = KITCHEN.pots.map((q, n) => [n, Math.hypot(p.x - q[0], p.z - q[1])]).filter(([, d]) => d < 1.6).sort((a, b) => a[1] - b[1]).map(([n]) => n);
      if (p.has === 1) { const n = pot.find((k) => s.pots[k][0] === 0); if (n !== undefined) { s.pots[n] = [1, sec(3), i]; p.has = 0; return say("cook"); } }
      if (p.has === 2 && near(p, KITCHEN.board, 1.75)) { p.wait = sec(1.3); p.cut = 1; return say("chop"); }
      if (!p.has) {
        const n = pot.find((k) => s.pots[k][0] >= 2); if (n !== undefined) { const [st, , by] = s.pots[n]; s.pots[n] = [0, 0, -1]; if (st === 2) { p.has = 3; if (by >= 0) s.ps[by].pts++; } return say(st === 2 ? "take" : "clean"); }
        if (near(p, KITCHEN.meat, 1.6)) { p.has = 1; return say("take"); } if (near(p, KITCHEN.herb, 1.6)) { p.has = 2; return say("take"); } return false;
      }
      p.has = 0; return say("drop"); // cầm nhầm thì bấm ở chỗ trống để bỏ
    },
    step(s, e, rnd) {
      s.ps.forEach((p, i) => { if (p.cut && p.wait <= 0) { p.cut = 0; p.has = 4; e.push(["take", i, 4]); } });
      s.pots.forEach((q, k) => { if (q[0] === 1 && --q[1] <= 0) { q[0] = 2; q[1] = sec(9); e.push(["ready", k]); } else if (q[0] === 2 && --q[1] <= 0) { q[0] = 3; e.push(["burn", k]); } });
      s.seats.forEach((q, k) => { if (--q[1] > 0) return; if (q[0]) { e.push(["leave", k]); s.seats[k] = [0, sec(2.5)]; } else s.seats[k] = [rnd() < 0.55 ? 3 : 4, sec(22)]; });
    },
    over: () => false, marks: byPts,
  },
  keo: {
    open(s, rnd) { teams(s, rnd); Object.assign(s, { wins: [0, 0], rope: 0, pull: 0, beat: 0, at: 0, rest: sec(2) }); const k = [0, 0]; s.ps.forEach((p) => { p.spot = (p.team ? 1 : -1) * (3.3 + 1.7 * k[p.team]++); Object.assign(p, { x: p.spot, z: 0.3, f: p.team ? 13 : 5, did: -1 }); }); },
    /** Bấm càng sát nhịp trống kéo càng mạnh; mỗi nhịp chỉ tính một lần, bấm sai thì trượt chân mất nhịp kế. */
    press(s, p, i, e, rnd, late) {
      if (s.rest > 0 || p.stun > 0) return false; const t = s.at - Math.max(0, Math.min(6, late)); let n = s.beat; while (n > 0 && Math.abs(drumAt(n - 1) - t) < Math.abs(drumAt(n) - t)) n--; while (Math.abs(drumAt(n + 1) - t) < Math.abs(drumAt(n) - t)) n++;
      const off = Math.abs(drumAt(n) - t); if (p.did >= n) return false; if (off > 4) { p.stun = 8; e.push(["slip", i]); return true; }
      p.did = n; const k = off <= 1 ? 1 : off <= 2 ? 0.8 : 0.45; s.pull += ((p.team ? 1 : -1) * k * 0.05 * 3) / s.size[p.team]; if (off <= 1) p.pts++; e.push(["heave", i, off <= 1 ? 2 : 1]); return true;
    },
    step(s, e) {
      if (s.rest > 0) { if (--s.rest === 0) Object.assign(s, { rope: 0, pull: 0, beat: 0, at: 0 }), s.ps.forEach((p) => { p.did = -1; p.x = p.spot; }); return; }
      s.at++; while (drumAt(s.beat) < s.at) s.beat++; if (drumAt(s.beat) === s.at) e.push(["drum", s.beat]);
      s.rope += s.pull; s.pull *= 0.86; s.ps.forEach((p) => { p.x = p.spot + s.rope; p.f = p.team ? 13 : 5; });
      if (Math.abs(s.rope) > 2.4) { const t = s.rope > 0 ? 1 : 0; s.wins[t]++; s.rest = sec(2.5); e.push(["mud", 1 - t]); }
    },
    calm: () => true, over: (s) => Math.max(...s.wins) > 1, marks(s) { const k = this.score(s); return s.ps.map((p) => k[p.team] - k[1 - p.team]); },
    score: (s) => (s.wins[0] !== s.wins[1] || Math.abs(s.rope) < 0.25 || s.rest > 0 ? s.wins : s.rope > 0 ? [0, 1] : [1, 0]), // hết giờ mà đang hòa thì xét bên nào đang kéo được dây
    prizes(s) { return teamPrize(s, this.score(s)); },
  },
  nhay: {
    open(s, rnd, turn) { const n = s.ps.length; s.ph = 0; s.ps.forEach((p, i) => { const k = (i + turn) % n; Object.assign(p, { x: -7.2, z: n < 2 ? 0 : -2.9 + (5.8 * k) / (n - 1), f: 5, to: 0, way: 1 }); }); },
    step(s, e) {
      const was = s.ph; s.ph += 1 / (34 - 14 * Math.min(1, s.t / ROUND)); POLES.x.forEach((_, k) => { if (shut(s.ph, k) && !shut(was, k)) e.push(["clap", k]); });
      s.ps.forEach((p, i) => {
        if (!p.alive) return; const k = POLES.x.findIndex((x, n) => shut(s.ph, n) && Math.abs(p.x - x) < POLES.wide);
        if (k >= 0 && p.air <= 0 && p.stun <= 0) { const w = p.way; p.x = POLES.x[k] - w * (POLES.wide + 0.05); Object.assign(p, { stun: 16, kx: -w * 0.05, kz: 0 }); e.push(["pinch", i]); return; }
        const x = POLES.x[p.to]; if ((p.x - x) * p.way > POLES.wide + 0.1) { p.pts++; e.push(["cross", i]); if (p.way > 0 ? p.to === POLES.x.length - 1 : p.to === 0) p.way = -p.way; else p.to += p.way; }
      });
    },
    calm: () => true, over: () => false, marks: byPts,
  },
  dua: {
    open(s, rnd, turn) { const n = s.ps.length; s.end = 0; s.ps.forEach((p, i) => { const k = (i + turn) % n; Object.assign(p, { x: 1.1 + (k >> 1) * 1.25, z: k % 2 ? 4.65 : 3.2, f: 13, ux: 0, uz: 0, go: 0, ang: null, fin: 0, stun: 2 }); p.ang = Math.atan2(p.x / 1.75, p.z); p.go = -p.ang; }); s.wait = sec(2.5); },
    press(s, p, i, e) { if (!TAP.dua(p)) return false; e.push(["whip", i]); return true; },
    step(s, e) {
      if (s.wait > 0) { s.wait--; s.ps.forEach((p, i) => { p.stun = s.wait > 0 ? 2 : 0; if (!s.wait && !i) e.push(["start"]); }); return; }
      s.ps.forEach((p, i) => { if (!p.alive || p.fin) return; const a = Math.atan2(p.x / 1.75, p.z); let k = p.ang - a; if (k > Math.PI) k -= 2 * Math.PI; if (k < -Math.PI) k += 2 * Math.PI; const lap = Math.floor(p.go / (2 * Math.PI)); p.go += k; p.ang = a; if (Math.floor(p.go / (2 * Math.PI)) > lap && lap >= 0) e.push(["lap", i, lap + 1]);
        if (p.go >= TRACK.laps * 2 * Math.PI) { p.fin = s.t; e.push(["finish", i]); s.end = s.end || s.t + sec(10); } });
      const best = Math.max(...s.ps.filter((p) => p.alive).map((p) => p.go)); s.ps.forEach((p) => { p.run = p.fin ? 0.5 : 1 + Math.min(0.09, (best - p.go) * 0.018); }); // người đi sau được thúc nhẹ cho cuộc đua sát nút
    },
    over: (s) => (s.end && s.t >= s.end) || s.ps.every((p) => !p.alive || p.fin), marks: (s) => s.ps.map((p) => (!p.alive ? -1 : p.fin ? OVER - p.fin : p.go)),
  },
  den: {
    open(s, rnd, turn) { const n = s.ps.length; s.ps.forEach((p, i) => { p.lane = RUNWAY.lane((i + turn) % n); Object.assign(p, { x: RUNWAY.from, z: p.lane, ux: 0, f: 5, fin: 0, best: 0 }); }); Object.assign(s, { den: 0, next: sec(2), end: 0 }); }, // den: 0 đỏ lúc chờ, 1 xanh, 2 vàng, 3 đỏ
    press(s, p, i, e) { if (!TAP.den(p)) return false; e.push(["brake", i]); return true; },
    step(s, e, rnd) {
      if (s.den === 0) s.ps.forEach((p) => { p.x = RUNWAY.from; p.ux = 0; });
      if (--s.next <= 0) { s.den = s.den === 1 ? 2 : s.den === 2 ? 3 : 1; s.next = s.den === 1 ? sec(1 + rnd() * 2.2) : s.den === 2 ? sec(0.55) : sec(1.3 + rnd() * 1.1); s.red = s.den === 3 ? s.t : 0; e.push(["light", s.den]); }
      s.ps.forEach((p, i) => {
        if (!p.alive || p.fin) return;
        if (s.den === 3 && s.t - s.red > 7 && Math.abs(p.ux) > 0.02 && p.stun <= 0) { p.x = RUNWAY.from; p.ux = 0; p.stun = 10; e.push(["caught", i]); return; } // đèn đỏ được châm chước 0,35 giây cho mạng chậm
        p.best = Math.max(p.best, p.x); if (p.x >= RUNWAY.to) { p.fin = s.t; e.push(["finish", i]); if (s.ps.filter((q) => q.alive && !q.fin).length < 2) s.end = 1; }
      });
    },
    calm: () => true, over: (s) => s.end || s.ps.every((p) => !p.alive || p.fin), marks: (s) => s.ps.map((p) => (!p.alive ? -100 : p.fin ? OVER - p.fin : p.x)),
  },
  duong: {
    open(s, rnd, turn) { const n = s.ps.length; s.ps.forEach((p, i) => { const k = (i + turn) % n; Object.assign(p, { x: n < 2 ? 0 : -8.4 + (16.8 * k) / (n - 1), z: -5.3, f: 1, side: -1 }); hold("duong", p); }); Object.assign(s, { cars: [], id: 0, gap: LANES.map(() => 0) }); LANES.forEach(([, w, v], k) => { for (let x = -11 + rnd() * 3; x < 11; x += 4.8 + rnd() * 4) this.add(s, k, x * w, rnd); void v; }); },
    add(s, k, x, rnd) { const kind = pick(rnd, KART); s.cars.push([++s.id, kind, k, x, x, s.t]); s.gap[k] = 4.6 + rnd() * (4.4 - 2.2 * Math.min(1, s.t / ROUND)); },
    step(s, e, rnd) {
      const up = 1 + 0.25 * Math.min(1, s.t / ROUND); s.up = up; s.cars.forEach((c) => { const [, w, v] = LANES[c[2]]; c[3] += w * v * up; }); s.cars = s.cars.filter((c) => c[3] * LANES[c[2]][1] < 13.5);
      LANES.forEach(([, w], k) => { const mine = s.cars.filter((c) => c[2] === k); const back = Math.min(...mine.map((c) => c[3] * w), 99); if (back > -13 + s.gap[k]) this.add(s, k, -13 * w, rnd); });
      s.ps.forEach((p, i) => {
        if (!p.alive) return; if (p.back > 0 && --p.back === 0) { Object.assign(p, { z: p.side * 5.3, stun: 0, kx: 0, kz: 0, inv: sec(1) }); hold("duong", p); e.push(["back", i]); }
        if (p.side < 0 ? p.z > 4.55 : p.z < -4.35) { p.side = -p.side; p.pts++; e.push(["cross", i]); }
        if (p.inv > 0 || p.back > 0) return; const c = s.cars.find((q) => { const [a, b] = CARS[q[1]]; return Math.abs(p.z - LANES[q[2]][0]) < b + 0.26 && Math.abs(p.x - q[3]) < a + 0.24; }); if (c) { Object.assign(p, { stun: 22, dash: 0, kx: LANES[c[2]][1] * 0.24, kz: 0, back: 20 }); e.push(["crash", i, c[0]]); }
      });
    },
    over: () => false, marks: byPts,
  },
  vit: {
    open(s, rnd) { s.ducks = []; s.id = 0; for (let k = 0; k < 13; k++) this.add(s, rnd, k > 11); s.pens = s.ps.map(() => 0); s.next = sec(3); s.ps.forEach((p, i) => { const h = HOMES[i]; const f = penFace(h); Object.assign(p, { x: h[0] + f[0] * 2, z: h[1] + f[1] * 2 }); hold("vit", p); }); },
    add(s, rnd, gold) { const a = rnd() * 6.283; const r = Math.sqrt(rnd()); s.ducks.push([++s.id, Math.sin(a) * r * 4.6, Math.cos(a) * r * 2, gold ? 1 : 0, rnd() * 6.283, 0]); }, // [số, x, z, vịt vàng, hướng, còn hoảng mấy nhịp]
    press(s, p, i, e) { if (!TAP.vit(p)) return false; s.ducks.forEach((q) => { const d = Math.hypot(q[1] - p.x, q[2] - p.z); if (d < 3) { q[4] = Math.atan2(q[1] - p.x, q[2] - p.z); q[5] = 12; } }); e.push(["boo", i]); return true; },
    step(s, e, rnd) {
      s.ducks.forEach((q) => {
        let x = 0; let z = 0; let scared = q[5] > 0; if (q[5] > 0) { q[5]--; x = Math.sin(q[4]); z = Math.cos(q[4]); }
        else { s.ps.forEach((p) => { if (!p.alive) return; const d = Math.hypot(q[1] - p.x, q[2] - p.z) || 1e-6; if (d < 2.3) { scared = true; const k = (2.3 - d) / d; x += (q[1] - p.x) * k; z += (q[2] - p.z) * k; } }); }
        if (scared) { x += Math.max(0, -8.9 - q[1]) * 1.2 - Math.max(0, q[1] - 8.9) * 1.2; z += Math.max(0, -5 - q[2]) * 1.2 - Math.max(0, q[2] - 5) * 1.2; } else { if (rnd() < 0.03) q[4] += (rnd() - 0.5) * 2.4; if (Math.hypot(q[1] / 9, q[2] / 5) > 0.92) q[4] = Math.atan2(-q[1], -q[2]); x = Math.sin(q[4]); z = Math.cos(q[4]); }
        s.ducks.forEach((o) => { const d = Math.hypot(q[1] - o[1], q[2] - o[2]); if (o !== q && d < 0.6 && d > 1e-6) { x += ((q[1] - o[1]) / d) * 0.6; z += ((q[2] - o[2]) / d) * 0.6; } });
        const l = Math.hypot(x, z) || 1; const v = q[5] > 0 ? 0.25 : scared ? 0.15 : 0.022; const at = { x: q[1] + (x / l) * v, z: q[2] + (z / l) * v }; if (scared && q[5] <= 0) q[4] = Math.atan2(x, z); hold("vit", at, 0.26); q[1] = at.x; q[2] = at.z;
      });
      s.ducks = s.ducks.filter((q) => { const i = s.ps.findIndex((p, k) => { const [hx, hz] = HOMES[k]; const [fx, fz] = penFace(HOMES[k]); const dx = q[1] - hx; const dz = q[2] - hz; const deep = dx * fx + dz * fz; const side = Math.abs(fx ? dz : dx); return p.alive && side < PEN.half && Math.abs(deep) < PEN.deep * 0.62; }); if (i < 0) return true; s.pens[i]++; s.ps[i].pts += q[3] ? 3 : 1; e.push(["pen", i, q[0], q[3]]); return false; });
      if (--s.next <= 0) { s.next = sec(1.1); if (s.ducks.length < 13) this.add(s, rnd, rnd() < 0.13); }
    },
    over: () => false, marks: byPts,
  },
  chuot: {
    open(s, rnd, turn) { const n = s.ps.length; s.up = HOLES.map(() => 0); s.king = -1; s.next = sec(1.5); s.last = -1; s.ps.forEach((p, i) => { const k = (i + turn) % n; Object.assign(p, { x: -7.5 + (15 * (k + 0.5)) / n, z: k % 2 ? 1.75 : -1.75 }); hold("chuot", p); }); }, // up: chuột còn thò lên mấy nhịp
    press(s, p, i, e) {
      if (!TAP.chuot(p)) return false; const [x, z] = dirOf(p.f);
      const k = HOLES.map((h, n) => [n, Math.hypot(h[0] - p.x, h[1] - p.z), ((h[0] - p.x) * x + (h[1] - p.z) * z)]).filter(([n, d, f]) => s.up[n] !== 0 && d < 1.65 && f > -0.2).sort((a, b) => a[1] - b[1])[0];
      if (!k) { p.stun = 5; e.push(["whiff", i]); return true; } const gold = s.king === k[0]; p.pts += gold ? 5 : 1; s.up[k[0]] = 0; if (gold) s.king = -1; e.push(["bonk", i, k[0], gold ? 1 : 0]); return true;
    },
    step(s, e, rnd) {
      s.up.forEach((v, k) => { if (v < 0) { if (++s.up[k] === 0 && s.king === k) s.king = -1; } else if (v > 0 && --s.up[k] === 0) { s.up[k] = -5; e.push(["duck", k]); } }); // số âm: vừa thụt xuống, đập thêm được một chút để bù cho mạng chậm
      if (--s.next <= 0) { const hard = Math.min(1, s.t / ROUND); s.next = Math.round(13 - 7 * hard); const free = HOLES.flatMap((_, k) => (s.up[k] === 0 && k !== s.last ? [k] : [])); if (free.length > 6) { const k = pick(rnd, free); s.last = k; const gold = s.king < 0 && s.t > sec(8) && rnd() < 0.1; s.up[k] = Math.round((gold ? 32 : 44) - 12 * hard); if (gold) s.king = k; e.push(["pop", k, gold ? 1 : 0]); } }
    },
    over: () => false, marks: byPts,
  },
  dep: {
    open(s, rnd) { s.ps.forEach((p) => Object.assign(p, { tim: 4, has: 0 })); s.id = 0; s.shoes = Array.from({ length: s.ps.length + 4 }, () => { const q = spot(rnd, "dep"); return [++s.id, q.x, q.z, 0, 0, -1, 0]; }); }, // [số, x, z, vận tốc x, z, ai ném, còn bay mấy nhịp]
    press(s, p, i, e) {
      if (!p.has || p.stun > 0 || p.cool > 0) return false; let a = Math.atan2(...dirOf(p.f)); const foe = s.ps.filter((q) => q !== p && q.alive).map((q) => [Math.atan2(q.x - p.x, q.z - p.z), dist(p, q)]).map(([b, d]) => [Math.atan2(Math.sin(b - a), Math.cos(b - a)), d]).filter(([b, d]) => Math.abs(b) < 0.34 && d < 9).sort((u, v) => Math.abs(u[0]) - Math.abs(v[0]))[0]; if (foe) a += foe[0]; // ngắm giùm một chút khi đã quay gần đúng hướng
      p.has = 0; p.cool = sec(0.5); s.shoes.push([++s.id, p.x + Math.sin(a) * 0.6, p.z + Math.cos(a) * 0.6, Math.sin(a) * 0.42, Math.cos(a) * 0.42, i, 26]); e.push(["throw", i, s.id]); return true;
    },
    step(s, e) {
      s.shoes = s.shoes.filter((q) => {
        if (q[6] > 0) {
          q[6]--; const at = { x: q[1] + q[3], z: q[2] + q[4] }; const want = { ...at }; hold("dep", at, 0.12); const stop = Math.hypot(at.x - want.x, at.z - want.z) > 0.01; q[1] = at.x; q[2] = at.z;
          const k = s.ps.findIndex((p, i) => p.alive && i !== q[5] && p.inv <= 0 && near(p, [q[1], q[2]], RAD + 0.24)); if (k >= 0) { s.ps[k].by = q[5]; s.ps[q[5]].pts++; hurt(s, k, e, 1, q[3] * 0.6, q[4] * 0.6); q[6] = 0; } else if (stop) q[6] = 0; if (q[6] === 0) { q[3] = q[4] = 0; q[5] = -1; const w = { x: q[1], z: q[2] }; hold("dep", w, 0.5); q[1] = w.x; q[2] = w.z; } return true;
        }
        const k = s.ps.findIndex((p) => p.alive && !p.has && p.stun <= 0 && near(p, [q[1], q[2]], RAD + 0.35)); if (k < 0) return true; s.ps[k].has = 1; e.push(["take", k, q[0]]); return false;
      });
      const need = alive(s).length + 3 - s.shoes.length - s.ps.filter((p) => p.alive && p.has).length; if (need > 0 && s.t % 20 === 0) { const q = spot(() => { s.salt = ((s.salt || 7) * 16807) % 2147483647; return s.salt / 2147483647; }, "dep"); s.shoes.push([++s.id, q.x, q.z, 0, 0, -1, 0]); }
    },
    over: (s) => alive(s).length < 2, marks: (s) => s.ps.map((p) => (p.alive ? OVER + p.tim * 1000 + p.pts : p.out)),
  },
  ghe: {
    open(s, rnd) { s.chairs = []; this.music(s, rnd); },
    music(s, rnd) { const live = alive(s); const n = Math.max(1, live.length - 1); const a = rnd() * 6.283; s.play = sec(3 + rnd() * 4); s.rush = 0; s.chairs = Array.from({ length: n }, (_, k) => { const t = a + (k / n) * 6.283; const r = n < 2 ? 0 : 2.1; return [Math.sin(t) * r * 1.12, Math.cos(t) * r * 0.95, -1]; }); s.ps.forEach((p) => { p.sit = 0; p.ban = 1; }); },
    press: (s, p) => TAP.ghe(p),
    step(s, e, rnd) {
      if (s.play > 0) { if (--s.play === 0) { s.rush = sec(5); s.ps.forEach((p) => { p.ban = 0; }); e.push(["hush"]); } return; }
      if (s.calm > 0) { if (--s.calm === 0) { this.music(s, rnd); e.push(["music"]); } return; }
      s.chairs.forEach((c, k) => { if (c[2] >= 0) return; const who = s.ps.map((p, i) => [i, Math.hypot(p.x - c[0], p.z - c[1])]).filter(([i, d]) => s.ps[i].alive && !s.ps[i].sit && s.ps[i].stun <= 0 && d < 0.62).sort((a, b) => a[1] - b[1])[0]; if (!who) return; c[2] = who[0]; Object.assign(s.ps[who[0]], { sit: k + 1, x: c[0], z: c[1], dash: 0, kx: 0, kz: 0 }); e.push(["sit", who[0], k]); });
      if (--s.rush <= 0 || s.chairs.every((c) => c[2] >= 0)) { s.ps.forEach((p, i) => { if (p.alive && !p.sit) gone(s, i, e); }); s.calm = sec(1.6); }
    },
    over: (s) => alive(s).length < 2, marks: (s) => s.ps.map((p) => (p.alive ? OVER : p.out)),
  },
};
/** Người tìm đã bắt hết chưa. */
const allFound = (s) => !s.ps.some((p, i) => i !== s.seek && p.alive);
/** Xe c đang ở đâu vào nhịp t. */
const carAt = (c, t) => { const n = t - c[5]; return c[4] + LANES[c[2]][1] * LANES[c[2]][2] * (n + (0.25 / ROUND) * (c[5] * n + (n * (n + 1)) / 2)); };
export { CARS, HAY, MORE, RAIN, TAP, WALK, carAt, drumAt, shut };
