/*
 * Đặt Boom, phía máy người chơi: giữ bản sao của bàn đấu, đi trước cho nhân vật của mình, và làm mượt mọi người khác.
 * Chỉ có một bàn cho cả trang. Gói tin từ máy chủ vào thẳng receive(), không qua React. Màn hình gọi frame() mỗi khung hình.
 *
 * Nhân vật của mình đi ngay khi bấm, bằng đúng hàm move() của máy chủ. Mỗi lần đổi hướng gửi kèm số thứ tự và số nhịp đã giữ hướng cũ,
 * nên máy chủ đi lại đúng như vậy; lệch thì lấy vị trí của máy chủ rồi đi lại những nhịp sau đó. Người khác hiện trễ khoảng 0,1 giây cho mượt.
 * Máy chủ mới là nơi quyết định nổ trúng ai.
 */
import { STATS, bombAt, cell, move } from "../game/boom-luat.js";
import { FUSE, TICK, paceOf } from "../game/boom-config.js";

const GHOST_MS = 700; // quả bom vừa bấm hiện ngay, chờ máy chủ xác nhận trong chừng này
const LEFT = 0.9; // giống boom-luat.js: xa tâm bom chừng này là đã bước ra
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
  clear() { Object.assign(this, { k: "", s: null, fx: [], want: [0, 0], on: false, snaps: [], ghosts: [] }); },
  sit() { this.seat = this.s.ids.indexOf(this.me); this.mine = null; },
  get live() { return !!this.s && this.seat >= 0 && this.s.alive[this.seat]; },
  get stats() { return this.s && this.seat >= 0 ? Object.fromEntries(STATS.map((x, i) => [x, this.s.stats[this.seat][i]])) : null; },

  receive(d, now = performance.now()) {
    if (d.all) {
      const a = d.all;
      const fresh = d.k !== this.k;
      this.k = d.k;
      this.s = { w: a.w, h: a.h, map: a.m, teams: a.tm || null, grid: Array.from(a.g, Number), bombs: [], ids: a.ids, stats: a.c, alive: a.p.map((p) => !!(p[3] & 1)), items: Object.fromEntries(a.i), left: a.l, key: fresh ? d.k : `${d.k}|${now}` };
      Object.assign(this, { snaps: [], ghosts: [], off: null, late: 0, fx: [], passed: {} });
      this.sit();
      this.snap(a, now);
      this.onChange();
      return;
    }
    if (!this.s || d.k !== this.k || !d.p) return;
    (d.e || []).forEach((e) => this.event(e));
    this.snap(d, now);
  },
  event(e) {
    const { s } = this;
    const [what, a, b] = e;
    if (what === "g") s.grid[a] = 0;
    else if (what === "i") s.items[a] = b;
    else if (what === "x") delete s.items[a];
    else if (what === "c") s.stats[a] = b;
    else if (what === "d") s.alive[a] = false;
    if (this.fx.length < 200) this.fx.push(e);
    if (what === "c" || what === "d") this.onChange();
  },
  snap(d, now) {
    const { s } = this;
    s.left = d.l;
    s.alive = d.p.map((p) => !!(p[3] & 1));
    // Đồng hồ: gói tới nhanh nhất là mốc, gói tới trễ thì người khác được hiện lùi thêm một chút để không giật.
    const o = now - d.t * TICK;
    const last = this.snaps[this.snaps.length - 1];
    if (last && d.t <= last.t) this.snaps = [];
    if (this.off === null || Math.abs(o - this.off) > 1000) { this.off = o; this.late = 0; } else if (o < this.off) this.off = o; else this.off += (o - this.off) * 0.02;
    this.late = Math.max(o - this.off, this.late * 0.97);
    this.snaps.push({ t: d.t, p: d.p.map(([x, y, face, f]) => ({ x: x / 1000, y: y / 1000, face, safe: !!(f & 2), go: !!(f & 4) })), b: d.b });
    if (this.snaps.length > 12) this.snaps.shift();
    this.ghosts = this.ghosts.filter((g) => {
      const real = d.b.find((b) => b[3] === this.seat && Math.round(b[1] / 1000) === g.x && Math.round(b[2] / 1000) === g.y);
      if (real) this.passed[real[0]] = !g.pass.length;
      return !real && now - g.at < GHOST_MS;
    });
    s.bombs = d.b.map(([n, x, y, o2, fuse, pass]) => ({ n, x: x / 1000, y: y / 1000, o: s.ids[o2], fuse, pass: pass.includes(this.seat) && !this.passed[n] ? [this.me] : [] }));
    if (this.seat >= 0) this.settle(d.p[this.seat]);
  },

  /* Nhân vật của mình */
  /** So vị trí máy chủ vừa báo với chỗ mình đã đi qua ở đúng nhịp đó. */
  settle([x, y, face, f, ack, since]) {
    const at = { x: x / 1000, y: y / 1000 };
    const m = this.mine;
    const restart = () => { this.mine = { id: this.me, ...at, face, d: f & 4 ? face : 0, L: 0, start: { [ack]: -since }, turned: -since, hist: [{ ...at, face, d: 0 }], dx: 0, dy: 0, acc: 0 }; this.n = Math.max(this.n, ack); };
    if (!m) { restart(); return; }
    if (!(f & 1)) { Object.assign(m, at, { d: 0, dx: 0, dy: 0 }); return; }
    const i = m.start[ack] === undefined ? Infinity : m.start[ack] + since;
    const old = { x: m.x + m.dx, y: m.y + m.dy };
    if (i > m.L && i < m.L + 4) { while (m.L < i) this.stride(); this.ease(old); } // máy chủ nhanh hơn vài nhịp: đi theo cho kịp
    if (i > m.L || i < m.L - KEEP + 2) { restart(); this.ease(old); return; } // máy mình vừa ngủ dậy, hoặc máy chủ vừa nạp lại bàn đấu
    const was = m.hist[m.hist.length - 1 - (m.L - i)];
    if (!was || Math.abs(was.x - at.x) + Math.abs(was.y - at.y) < 0.02) return;
    Object.assign(m, at);
    m.hist = m.hist.slice(0, m.hist.length - (m.L - i)).concat(m.hist.slice(m.hist.length - (m.L - i)).map(({ d }) => { move(this.world(), m, d, this.pace()); return { x: m.x, y: m.y, face: m.face, d }; }));
    m.hist[m.hist.length - 1 - (m.L - i)] = { ...was, ...at };
    this.ease(old);
    this.fixes = (this.fixes || 0) + 1;
  },
  /** Chỗ đang hiện trên màn hình trượt dần về chỗ đúng, không nhảy cóc. */
  ease(old) { const m = this.mine; m.dx = old.x - m.x; m.dy = old.y - m.y; if (Math.abs(m.dx) + Math.abs(m.dy) > 1.6) { m.dx = 0; m.dy = 0; } },
  world() { const { s } = this; return { w: s.w, h: s.h, grid: s.grid, bombs: this.ghosts.length ? [...s.bombs, ...this.ghosts] : s.bombs }; },
  pace() { return paceOf(this.stats.speed); },
  /** Hướng đang giữ; also: hướng phụ khi giữ chéo: hướng chính bị chặn thì đi hướng phụ, tới ngã rẽ tự rẽ. */
  steer(d, also = 0) { this.want = [d, also]; },
  /** Đi một nhịp. */
  stride() {
    const m = this.mine;
    const w = this.world();
    let [d, also] = this.want;
    if (d && also) { const t = { ...m }; move(w, t, d, this.pace()); if (Math.abs(t.x - m.x) + Math.abs(t.y - m.y) < 1e-4) d = also; }
    if (d !== m.d) this.turn(d);
    m.L++;
    move(w, m, d, this.pace());
    m.hist.push({ x: m.x, y: m.y, face: m.face, d });
    if (m.hist.length > KEEP) m.hist.shift();
    for (const b of [...this.s.bombs, ...this.ghosts]) if (b.pass.length && (Math.abs(b.x - m.x) >= LEFT || Math.abs(b.y - m.y) >= LEFT)) { b.pass = []; if (b.n > 0) this.passed[b.n] = true; }
  },
  turn(d) {
    const m = this.mine;
    this.send({ k: this.k, i: [++this.n, d, m.L - m.turned] });
    m.d = d;
    m.start[this.n] = m.turned = m.L;
    delete m.start[this.n - 60];
  },
  /** Buông hết ngay: ẩn trang, mất tiêu điểm. */
  halt() { this.want = [0, 0]; if (this.on && this.live && this.mine?.d) this.turn(0); },
  /** Đặt bom ở ô đang đứng. Trả về true nếu đặt được, để màn hình phát tiếng ngay. */
  drop(now = performance.now()) {
    if (!this.on || !this.live || !this.mine) return false;
    const { mine: m, s } = this;
    const x = Math.round(m.x); const y = Math.round(m.y); const w = this.world();
    if (cell(w, x, y) || bombAt(w, x, y) || w.bombs.filter((b) => b.o === this.me).length >= this.stats.bomb) return false;
    this.ghosts.push({ n: -now, x, y, o: this.me, fuse: FUSE, pass: [this.me], at: now });
    this.send({ k: this.k, b: y * s.w + x + 1 });
    return true;
  },
  kick() { if (this.on && this.live && this.stats.kick) this.send({ k: this.k, q: 1 }); },

  /** Hình của một khung: mọi người, bom và đồ đang ở đâu. */
  frame(now, dt) {
    const { s, snaps, mine: m } = this;
    if (!s || !snaps.length) return null;
    if (m && this.on && this.live) {
      m.acc = dt > 400 ? 0 : m.acc + dt;
      while (m.acc >= TICK) { m.acc -= TICK; this.stride(); }
    }
    const T = (now - this.off) / TICK - 1.6 - Math.min(4, this.late / TICK);
    let i = snaps.length - 1;
    while (i > 0 && snaps[i - 1].t > T) i--;
    const b = snaps[i]; const a = snaps[Math.max(0, i - 1)];
    const k = b.t > a.t ? Math.max(0, Math.min(1, (T - a.t) / (b.t - a.t))) : 1;
    const mid = (u, v) => (Math.abs(u - v) > 1.3 ? v : u + (v - u) * k);
    const ps = b.p.map((p, j) => ({ x: mid(a.p[j].x, p.x), y: mid(a.p[j].y, p.y), face: p.face, alive: s.alive[j], walk: p.go, blink: p.safe, me: false }));
    if (m && this.seat >= 0) {
      const p = ps[this.seat];
      p.me = true;
      if (this.on && this.live && m.hist.length > 1) {
        const v = m.hist[m.hist.length - 1]; const u = m.hist[m.hist.length - 2]; const q = Math.min(1, m.acc / TICK);
        const fade = Math.exp(-dt / 70);
        m.dx *= fade; m.dy *= fade;
        Object.assign(p, { x: u.x + (v.x - u.x) * q + m.dx, y: u.y + (v.y - u.y) * q + m.dy, face: v.face, walk: Math.abs(v.x - u.x) + Math.abs(v.y - u.y) > 1e-4 });
      }
    }
    const from = new Map(a.b.map((x) => [x[0], x]));
    const still = new Set(s.bombs.map((x) => x.n));
    const bombs = b.b.filter((x) => still.has(x[0])).map((x) => { const o = from.get(x[0]) || x; return { x: mid(o[1] / 1000, x[1] / 1000), y: mid(o[2] / 1000, x[2] / 1000), fuse: x[4] / FUSE }; });
    // Quả vừa đặt thì hiện luôn, không đợi tới lượt khung hình trễ.
    s.bombs.forEach((x) => { if (!b.b.some((y) => y[0] === x.n)) bombs.push({ x: x.x, y: x.y, fuse: x.fuse / FUSE }); });
    this.ghosts.forEach((g) => bombs.push({ x: g.x, y: g.y, fuse: 1 }));
    return { ps, bombs, items: Object.entries(s.items).map(([c, kind]) => [Number(c), kind]) };
  },
};

export { Boom };
