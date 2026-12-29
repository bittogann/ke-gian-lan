/*
 * Đặt Boom, phía máy người chơi: giữ bản sao của bàn đấu, đi trước cho nhân vật của mình, và làm mượt mọi người khác.
 * Chỉ có một bàn cho cả trang. Gói tin từ máy chủ vào thẳng receive(), không qua React. Màn hình gọi frame() mỗi khung hình.
 *
 * Nhân vật của mình đi ngay khi bấm, bằng đúng hàm move() của máy chủ. Mỗi lần đổi hướng gửi kèm số thứ tự và số nhịp đã giữ hướng cũ,
 * nên máy chủ đi lại đúng như vậy, kể cả khi phím tới trễ một chút; lệch thì lấy vị trí của máy chủ rồi đi lại những nhịp sau đó. Người khác hiện trễ khoảng 0,1 giây cho mượt.
 * Máy chủ mới là nơi quyết định nổ trúng ai.
 */
import { STATS, aim, bombAt, cell, lap, move, perch } from "../game/boom-luat.js";
import { FUSE, GHOST, TICK, paceOf } from "../game/boom-config.js";

const GHOST_MS = 1000; // quả bom vừa bấm hiện ngay, chờ máy chủ xác nhận trong chừng này
const TELL_MS = 150; // đứng ngoài bàn mà đi thì báo chỗ mới thưa thôi, vì không ảnh hưởng gì tới trận đấu
const KEEP = 120; // nhớ bao nhiêu nhịp đi của mình

const Boom = {
  send() {}, // KeGianLan.jsx gắn vào
  onChange() {}, // có gì trên bảng thông tin đổi thì gọi
  me: "",
  on: false, // đang trong lúc đấu
  k: "",
  s: null, // bàn đấu theo máy chủ: { w, h, grid, bombs, ids, stats, alive, items, left }
  fx: [], // việc vừa xảy ra, để màn hình vẽ và phát tiếng
  n: 0,
  want: [0, 0],

  /** Màn hình mở ra: ai đang chơi, và có đang trong lúc đấu không. */
  use(me, on) {
    if (me !== this.me) { this.me = me; if (this.s) this.sit(); }
    this.on = on;
    if (!on) this.want = [0, 0];
  },
  clear() { Object.assign(this, { k: "", s: null, fx: [], want: [0, 0], on: false, snaps: [], ghosts: [], out: null }); },
  sit() { this.seat = this.s.ids.indexOf(this.me); this.mine = null; },
  /** Đang chạy nhảy được. */
  get live() { return !!this.s && this.seat >= 0 && this.s.alive[this.seat] && !this.s.traps[this.seat]; },
  /** Đang bị nhốt trong bóng: { left: còn mấy nhịp, slips: hết giờ thì tự thoát }. */
  get stuck() { return (this.s && this.seat >= 0 && this.s.traps[this.seat]) || null; },
  /** Đã bị loại, đang đứng ngoài bàn và ném bom vào được. */
  get outside() { return !!this.s && this.seat >= 0 && !!this.s.outs[this.seat]; },
  get stats() { return this.s && this.seat >= 0 ? Object.fromEntries(STATS.map((x, i) => [x, this.s.stats[this.seat][i]])) : null; },

  receive(d, now = performance.now()) {
    if (d.all) {
      const a = d.all;
      const fresh = d.k !== this.k;
      this.k = d.k;
      this.s = { w: a.w, h: a.h, map: a.m, teams: a.tm || null, grid: Array.from(a.g, Number), bombs: [], ids: a.ids, stats: a.c, alive: a.p.map((p) => !!(p[3] & 1)), items: Object.fromEntries(a.i), left: a.l, traps: [], outs: [], sp: a.sp || null, boss: a.zz ? { ...a.zz } : null, lives: [], fly: [], key: fresh ? d.k : `${d.k}|${now}` };
      Object.assign(this, { snaps: [], ghosts: [], off: null, late: 0, clock: null, gap: null, shown: null, last: null, was: false, slip: [0, 0], fx: [], out: null });
      this.sit();
      this.snap(a, now);
      this.onChange();
      return;
    }
    if (!this.s || d.k !== this.k || !d.p) return;
    (d.e || []).forEach((e) => this.event(e, now));
    this.snap(d, now);
  },
  event(e, now) {
    const { s } = this;
    const [what, a, b, c] = e;
    if (what === "g") s.grid[a] = 0;
    else if (what === "b") s.grid[a] = 2;
    else if (what === "w") s.sp = a;
    else if (what === "m") s.boss?.marks.push(a);
    else if (what === "k!" && s.boss) s.boss.marks = [];
    else if (what === "h") s.fly.push({ seat: a, u: b / 100, i: c, at: now });
    else if (what === "i") s.items[a] = b;
    else if (what === "x") delete s.items[a];
    else if (what === "c") s.stats[a] = b;
    else if (what === "d") s.alive[a] = false;
    if (this.fx.length < 200) this.fx.push(e);
    if ("cdtr".includes(what)) this.calls = true; // đợi chép xong cả gói rồi mới báo màn hình
  },
  snap(d, now) {
    const { s } = this;
    this.seen = now;
    s.left = d.l;
    s.alive = d.p.map((p) => !!(p[3] & 1));
    s.traps = d.p.map((p) => (p[3] & 8 ? { left: p[6], slips: !!p[7] } : null));
    s.outs = d.p.map((p) => (p[3] & 16 ? { u: p[6] / 100, wait: p[7] } : null));
    if (s.sp && d.t >= s.sp.end) s.sp = null;
    if (d.z && s.boss) { if (s.boss.marks.some((m) => m.at <= d.t && m.fx !== "da")) this.fx.push(["a"]); s.boss.marks = s.boss.marks.filter((m) => m.at > d.t); s.boss.hp = d.z[3]; [s.lives] = d.z.slice(-1); }
    s.fly = s.fly.filter((x) => now - x.at < GHOST.fly * TICK + 60);
    if (this.outside && !this.out) this.out = { u: s.outs[this.seat].u, far: 3, told: 0, sent: s.outs[this.seat].u, acc: 0, cool: 0 };
    if (this.calls) { this.calls = false; this.onChange(); }
    // Đồng hồ: gói tới nhanh nhất là mốc, gói tới trễ thì người khác được hiện lùi thêm một chút để không giật.
    const o = now - d.t * TICK;
    const last = this.snaps[this.snaps.length - 1];
    if (last && d.t <= last.t) this.snaps = [];
    if (this.off === null || Math.abs(o - this.off) > 1000) { this.off = o; this.late = 0; } else if (o < this.off) this.off = o; else this.off += (o - this.off) * 0.02;
    this.late = Math.max(o - this.off, this.late * 0.97);
    this.snaps.push({ t: d.t, p: d.p.map(([x, y, face, f]) => ({ x: x / 1000, y: y / 1000, face, safe: !!(f & 2), go: !!(f & 4) })), b: d.b, outs: s.outs, z: d.z });
    if (this.snaps.length > 12) this.snaps.shift();
    this.ghosts = this.ghosts.filter((g) => {
      const real = d.b.find((b) => b[3] === this.seat && Math.round(b[1] / 1000) === g.x && Math.round(b[2] / 1000) === g.y);
      return !real && now - g.at < GHOST_MS;
    });
    s.bombs = d.b.map(([n, x, y, o2, fuse]) => ({ n, x: x / 1000, y: y / 1000, o: s.ids[o2], fuse }));
    if (this.seat >= 0) this.settle(d.p[this.seat]);
  },

  /* Nhân vật của mình */
  /** So vị trí máy chủ vừa báo với chỗ mình đã đi qua ở đúng nhịp đó. */
  settle([x, y, face, f, ack, since]) {
    const at = { x: x / 1000, y: y / 1000 };
    const m = this.mine;
    const restart = () => { this.shown = null; this.mine = { id: this.me, ...at, face, d: f & 4 ? face : 0, L: 0, start: { [ack]: -since }, turned: -since, hist: [{ ...at, face, d: 0 }], dx: 0, dy: 0, acc: 0 }; this.n = Math.max(this.n, ack); };
    if (!m) { restart(); return; }
    if (!(f & 1) || f & 8) { Object.assign(m, at, { d: 0, dx: 0, dy: 0, shut: true }); return; }
    if (m.shut) { restart(); return; } // vừa ra khỏi bóng
    // Máy chủ chưa nhận được lần đổi hướng kế tiếp nên còn đi quá theo hướng cũ: lát nữa nó tự tính lùi, giờ so thì chỉ kéo mình giật lại.
    const next = Math.min(...Object.entries(m.start).filter(([n]) => n > ack).map(([, L]) => L));
    const i = m.start[ack] === undefined ? Infinity : m.start[ack] + since;
    const old = { x: m.x + m.dx, y: m.y + m.dy };
    if (i !== Infinity) this.gap = this.snaps[this.snaps.length - 1].t - i; // nhịp máy chủ trừ nhịp máy mình
    if (i > next) { if (i > next + 40) { restart(); this.ease(old); } return; } // hai giây mà vẫn chưa nhận thì coi như mất tin
    if (i > m.L && i < m.L + 4) { while (m.L < i) this.stride(); this.ease(old); } // máy chủ nhanh hơn vài nhịp: đi theo cho kịp
    if (i > m.L || i < m.L - KEEP + 2) { restart(); this.ease(old); return; } // máy mình vừa ngủ dậy, hoặc máy chủ vừa nạp lại bàn đấu
    const was = m.hist[m.hist.length - 1 - (m.L - i)];
    if (!was || Math.abs(was.x - at.x) + Math.abs(was.y - at.y) < 0.02) return;
    Object.assign(m, at);
    m.hist = m.hist.slice(0, m.hist.length - (m.L - i)).concat(m.hist.slice(m.hist.length - (m.L - i)).map(({ d }, j) => { move(this.world(i + 1 + j), m, d, this.pace()); return { x: m.x, y: m.y, face: m.face, d }; }));
    m.hist[m.hist.length - 1 - (m.L - i)] = { ...was, ...at };
    this.ease(old);
    this.fixes = (this.fixes || 0) + 1;
  },
  /** Chỗ đang hiện trên màn hình trượt dần về chỗ đúng, không nhảy cóc. */
  ease(old) { const m = this.mine; m.dx = old.x - m.x; m.dy = old.y - m.y; if (Math.abs(m.dx) + Math.abs(m.dy) > 1.6) { m.dx = 0; m.dy = 0; } },
  /** Bàn đấu ở nhịp L của máy mình: quả bom nào tới lúc đó đã nổ thì không còn chặn đường. */
  world(L = this.mine.L) {
    const { s } = this;
    const ahead = this.gap === null ? 0 : L + this.gap - this.snaps[this.snaps.length - 1].t;
    const bombs = s.bombs.filter((b) => b.fuse >= ahead);
    return { w: s.w, h: s.h, grid: s.grid, bombs: this.ghosts.length ? [...bombs, ...this.ghosts] : bombs };
  },
  pace() { return paceOf(this.stats.speed); },
  /** Hướng đang giữ; also: hướng phụ khi giữ chéo: hướng chính bị chặn thì đi hướng phụ, tới ngã rẽ tự rẽ. */
  steer(d, also = 0) {
    const m = this.mine;
    // Đang đứng yên mà bấm thì đi ngay ở khung hình tới, không đợi hết nhịp. Chạm rất nhanh rồi buông cũng nhích được một nhịp.
    if (d && m && !m.d && !this.want[0]) { m.acc = TICK; this.tap = d; }
    this.want = [d, also];
  },
  /** Đi một nhịp. */
  stride() {
    const m = this.mine;
    const w = this.world(m.L + 1);
    let [d, also] = this.want;
    if (!d && this.tap && !m.d) d = this.tap;
    this.tap = 0;
    if (d && also) { const t = { ...m }; move(w, t, d, this.pace()); if (Math.abs(t.x - m.x) + Math.abs(t.y - m.y) < 1e-4) d = also; }
    if (d !== m.d) this.turn(d);
    m.L++;
    move(w, m, d, this.pace());
    m.hist.push({ x: m.x, y: m.y, face: m.face, d });
    if (m.hist.length > KEEP) m.hist.shift();
  },
  turn(d) {
    const m = this.mine;
    this.send({ k: this.k, i: [++this.n, d, m.L - m.turned] });
    m.d = d;
    m.start[this.n] = m.turned = m.L;
    delete m.start[this.n - 60];
  },
  /** Buông hết ngay: ẩn trang, mất tiêu điểm. */
  halt() { this.want = [0, 0]; this.tap = 0; if (this.on && this.live && this.mine?.d) this.turn(0); },
  /** Đặt bom ở ô đang đứng. Trả về true nếu đặt được, để màn hình phát tiếng ngay. */
  drop(now = performance.now()) {
    if (!this.on || !this.live || !this.mine) return false;
    const { mine: m, s } = this;
    const at = this.shown || m; // ô người chơi đang nhìn thấy mình đứng, không phải ô sắp tới
    const x = Math.round(at.x); const y = Math.round(at.y); const w = this.world();
    if (cell(w, x, y) || bombAt(w, x, y) || w.bombs.filter((b) => b.o === this.me).length >= this.stats.bomb) return false;
    this.ghosts.push({ n: -now, x, y, o: this.me, fuse: FUSE, at: now });
    this.send({ k: this.k, b: y * s.w + x + 1 });
    return true;
  },
  /* Đứng ngoài bàn */
  /** Đi quanh bàn dt mili giây. Hướng dọc theo mép thì đi, hướng vào trong hoặc ra ngoài thì ném xa hơn hoặc gần hơn. */
  prowl(now, dt) {
    const { s, out: o } = this; const L = lap(s);
    const before = o.far;
    o.acc += dt;
    for (const d of new Set(this.want.filter(Boolean))) {
      const inward = perch(s, o.u).d; const along = { 1: 4, 2: 1, 3: 2, 4: 3 }[inward]; const back = (x) => ((x + 1) % 4) + 1;
      if (d === along) o.u += (dt / TICK) * GHOST.pace; else if (d === back(along)) o.u -= (dt / TICK) * GHOST.pace;
      else if (o.acc > 170) o.far = Math.max(1, Math.min(GHOST.far, o.far + (d === inward ? 1 : -1)));
    }
    if (o.far !== before || !this.want[0]) o.acc = this.want[0] ? 0 : 171;
    o.u = ((o.u % L) + L) % L;
    if (Math.abs(o.u - o.sent) > 0.05 && now - o.told > TELL_MS) { o.sent = o.u; o.told = now; this.send({ k: this.k, o: Math.min(L * 100 - 1, Math.round(o.u * 100)) }); }
  },
  /** Còn mấy nhịp nữa mới được ném. */
  get cool() { return this.outside ? Math.max(this.s.outs[this.seat].wait, this.out?.cool > performance.now() ? 1 : 0) : 0; },
  /** Ném bom vào bàn. */
  toss(now = performance.now()) {
    const { out: o, s } = this;
    if (!this.on || !this.outside || !o || this.cool || aim(s, o.u, o.far) < 0) return false;
    o.cool = now + GHOST_MS;
    this.send({ k: this.k, h: [Math.min(lap(s) * 100 - 1, Math.round(o.u * 100)), o.far] });
    return true;
  },
  kick() { if (this.on && this.live && this.stats.kick) this.send({ k: this.k, q: 1 }); },

  /** Trùm và đồ của nó ở giữa hai gói tin a và b, xếp như wire() ở boom-trum.js. */
  foe(a, b, mid, T) {
    const at = (u, v) => ({ x: mid(u[0] / 1000, v[0] / 1000), y: mid(u[1] / 1000, v[1] / 1000) });
    const kids = new Map(a[9].map((k) => [k[0], k]));
    const { max, marks } = this.s.boss;
    return { ...at(a, b), d: b[2], hp: this.s.boss.hp, max, act: b[4], k: Math.max(0, Math.min(1, (T - b[5]) / Math.max(1, b[6] - b[5]))), mad: !!(b[7] & 1), soft: !!(b[7] & 4), away: !!(b[7] & 8), T, marks,
      segs: b[8].map((v, i) => at(a[8][i] || v, v)), kids: b[9].map((k) => ({ ...at((kids.get(k[0]) || k).slice(1), k.slice(1)), n: k[0], d: k[3] })), fakes: b[10], arms: b[11].map(([c, r, d, n, end]) => ({ c, r, d, n, left: end - T })) };
  },

  /** Hình của một khung: mọi người, bom và đồ đang ở đâu. */
  frame(now, dt) {
    const { s, snaps, mine: m } = this;
    if (!s || !snaps.length) return null;
    if (m && this.on && this.live) {
      m.acc = dt > 400 ? 0 : m.acc + dt;
      while (m.acc >= TICK) { m.acc -= TICK; this.stride(); }
    }
    if (this.out && this.on && this.outside) this.prowl(now, Math.min(dt, 200));
    // Đồng hồ để hiện người khác chỉ chạy tới, nhanh chậm một chút cho kịp mạng, không bao giờ lùi: lùi thì họ giật ngược lại.
    const goal = (now - this.off) / TICK - 1.6 - Math.min(4, this.late / TICK);
    const gap = this.clock === null ? 99 : goal - this.clock;
    if (gap > 8 || gap < -12) this.clock = goal; else this.clock += (dt / TICK) * Math.max(0.6, Math.min(1.5, 1 + (gap - dt / TICK) * 0.25));
    this.clock = Math.min(this.clock, snaps[snaps.length - 1].t); // hết tin thì đứng đợi, có tin lại thì đi tiếp từ đó
    const T = this.clock;
    let i = snaps.length - 1;
    while (i > 0 && snaps[i - 1].t > T) i--;
    const b = snaps[i]; const a = snaps[Math.max(0, i - 1)];
    const k = b.t > a.t ? Math.max(0, Math.min(1, (T - a.t) / (b.t - a.t))) : 1;
    const mid = (u, v) => (Math.abs(u - v) > 1.3 ? v : u + (v - u) * k);
    const ps = b.p.map((p, j) => ({ x: mid(a.p[j].x, p.x), y: mid(a.p[j].y, p.y), face: p.face, alive: s.alive[j], walk: p.go, blink: p.safe, me: j === this.seat, trap: s.traps[j], out: null }));
    b.outs.forEach((o, j) => { if (o) { const u = j === this.seat && this.out ? this.out.u : o.u; const from = a.outs[j]?.u ?? u; const gap = u - from; ps[j].out = perch(s, j === this.seat || Math.abs(gap) > 3 ? u : from + gap * k); } });
    if (m && this.seat >= 0) {
      const p = ps[this.seat];
      if (this.on && this.live && m.hist.length > 1) {
        const v = m.hist[m.hist.length - 1]; const u = m.hist[m.hist.length - 2]; const q = Math.min(1, m.acc / TICK);
        const fade = Math.exp(-dt / 100);
        m.dx *= fade; m.dy *= fade;
        this.shown = { x: u.x + (v.x - u.x) * q, y: u.y + (v.y - u.y) * q };
        Object.assign(p, { x: this.shown.x + m.dx, y: this.shown.y + m.dy, face: v.face, walk: Math.abs(v.x - u.x) + Math.abs(v.y - u.y) > 1e-4 });
      }
      // Vừa bị nhốt, bị loại hoặc vừa thoát ra: trượt tới chỗ máy chủ báo, không nhảy.
      const mode = this.on && this.live;
      if (this.last && mode !== this.was) this.slip = [this.last.x - p.x, this.last.y - p.y];
      if (Math.abs(this.slip[0]) + Math.abs(this.slip[1]) > 1.6) this.slip = [0, 0];
      this.was = mode;
      p.x += this.slip[0]; p.y += this.slip[1]; this.last = { x: p.x, y: p.y };
      this.slip = this.slip.map((v) => v * Math.exp(-dt / 80));
    }
    const from = new Map(a.b.map((x) => [x[0], x]));
    const still = new Set(s.bombs.map((x) => x.n));
    const bombs = b.b.filter((x) => still.has(x[0])).map((x) => { const o = from.get(x[0]) || x; return { x: mid(o[1] / 1000, x[1] / 1000), y: mid(o[2] / 1000, x[2] / 1000), fuse: x[4] / FUSE, seat: x[3] }; });
    // Quả vừa đặt thì hiện luôn, không đợi tới lượt khung hình trễ.
    s.bombs.forEach((x) => { if (!b.b.some((y) => y[0] === x.n)) bombs.push({ x: x.x, y: x.y, fuse: x.fuse / FUSE, seat: s.ids.indexOf(x.o) }); });
    this.ghosts.forEach((g) => bombs.push({ x: g.x, y: g.y, fuse: 1, seat: this.seat }));
    const beat = snaps[snaps.length - 1].t + Math.min(6, (now - this.seen) / TICK); // nhịp hiện tại của máy chủ, ước chừng
    return { ps, bombs, beat, boss: b.z && s.boss ? this.foe(a.z || b.z, b.z, mid, T) : null, left: s.left - (this.on ? Math.min(6, (now - this.seen) / TICK) : 0), sp: s.sp, aim: this.on && this.outside && this.out && !this.cool ? aim(s, this.out.u, this.out.far) : -1,
      fly: s.fly.map((x) => ({ ...x, k: Math.min(1, (now - x.at) / (GHOST.fly * TICK)), from: perch(s, x.u) })), items: Object.entries(s.items).map(([c, kind]) => [Number(c), kind]) };
  },
};

export { Boom };
