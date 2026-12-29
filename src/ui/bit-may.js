/*
 * BitParty, phía máy người chơi: giữ bản sao của sân, đi trước cho nhân vật của mình, và làm mượt mọi người khác. Cùng cách làm với boom-may.js.
 * Chỉ có một sân cho cả trang. Gói tin từ máy chủ vào thẳng receive(), không qua React. Màn hình gọi frame() mỗi khung hình.
 *
 * Nhân vật của mình đi ngay khi bấm, bằng đúng hàm move() của máy chủ. Gói nào tới cũng lấy trạng thái máy chủ rồi đi lại những nhịp máy chủ chưa kịp nhận;
 * chỗ hiện trên màn hình thì trượt dần về chỗ đúng nên không thấy giật. Người khác hiện trễ khoảng 0,1 giây cho mượt.
 */
import { move, tap } from "../game/bit-luat.js";
import { unline } from "../game/bit-mang.js";
import { TICK } from "../game/bit-config.js";

const KEEP = 60; // nhớ bao nhiêu nhịp đi của mình
const FAR = 2.2; // lệch xa hơn chừng này là bị đưa đi chỗ khác, nhảy luôn chứ không trượt

const Bit = {
  send() {}, // KeGianLan.jsx gắn vào
  onChange() {}, // có gì trên bảng thông tin đổi thì gọi
  me: "", on: false, k: "", s: null, fx: [], n: 0, want: 0, hit: 0, fixes: 0,

  use(me, on) { if (me !== this.me) { this.me = me; if (this.s) this.sit(); } this.on = on; if (!on) { this.want = 0; this.hit = 0; } },
  clear() { Object.assign(this, { k: "", s: null, fx: [], want: 0, hit: 0, on: false, snaps: [], mine: null }); },
  sit() { this.seat = this.s.ids.indexOf(this.me); this.mine = null; this.shown = null; },
  get last() { return this.snaps[this.snaps.length - 1]; },
  /** Đang chơi được. */
  get live() { return !!this.s && this.seat >= 0 && !!this.last?.p[this.seat]?.alive; },

  receive(d, now = performance.now()) {
    if (d.all) {
      const { all: a } = d;
      this.k = d.k;
      this.s = { key: a.key, ids: a.ids, lane: a.a || null, x: a.x, own: a.o ? Int8Array.from(a.o, (v) => Number(v) - 1) : null, stamp: `${d.k}|${now}`, bad: 0, t0: a.t };
      Object.assign(this, { snaps: [], off: null, late: 0, clock: null, lead: null, fx: [] });
      this.sit(); this.snap(a, now); this.onChange();
      return;
    }
    if (!this.s || d.k !== this.k || !d.p) return;
    if (d.o && this.s.own) for (let i = 0; i < d.o.length; i += 2) this.s.own[d.o[i]] = d.o[i + 1];
    if (d.x) this.s.x = { ...this.s.x, ...d.x };
    (d.e || []).forEach((e) => { if (this.fx.length < 200) this.fx.push([d.t, ...e]); });
    this.snap(d, now);
    if (d.x || d.e) this.onChange();
  },
  snap(d, now) {
    const { s, last } = this;
    this.seen = now; s.left = d.l; s.t = d.t; if (d.bad) s.bad = d.bad; s.mask = d.m || null;
    const o = now - d.t * TICK; // gói tới nhanh nhất là mốc, gói tới trễ thì người khác được hiện lùi thêm một chút để không giật
    if (last && d.t <= last.t) this.snaps = [];
    if (this.off === null || Math.abs(o - this.off) > 1000) { this.off = o; this.late = 0; } else if (o < this.off) this.off = o; else this.off += (o - this.off) * 0.02;
    this.late = Math.max(o - this.off, this.late * 0.97);
    this.snaps.push({ t: d.t, p: d.p.map((a) => ({ ...unline(s.key, a), hid: !!(a[3] & 16) })), x: s.x, m: d.m || null });
    if (this.snaps.length > 12) this.snaps.shift();
    if (this.seat >= 0) this.settle(this.last.p[this.seat]);
  },

  /* Nhân vật của mình */
  settle(p) {
    const { key, lane } = this.s;
    const body = () => ({ ...p, ...(lane && { lane: lane[this.seat] }) });
    const m = this.mine;
    const restart = () => { this.mine = { id: this.me, p: body(), d: p.go ? p.f : 0, L: 0, start: { [p.ack]: -p.since }, turned: -p.since, hist: [{ p: body(), d: 0, b: 0 }], dx: 0, dz: 0, acc: 0 }; this.n = Math.max(this.n, p.ack); };
    if (!m) { restart(); return; }
    if (!p.alive) { m.p = body(); m.dead = true; return; }
    if (m.dead) { restart(); return; }
    const next = Math.min(...Object.entries(m.start).filter(([n]) => n > p.ack).map(([, L]) => L));
    const i = m.start[p.ack] === undefined ? Infinity : m.start[p.ack] + p.since;
    const old = { x: m.p.x + m.dx, z: m.p.z + m.dz };
    if (i !== Infinity) this.gap = this.last.t - i;
    if (i > next) { if (i > next + 40) { restart(); this.ease(old); } return; } // máy chủ chưa nhận được lệnh kế tiếp, lát nữa nó tự tính lùi
    if (i > m.L && i < m.L + 4) while (m.L < i) this.stride(); // máy chủ nhanh hơn vài nhịp: đi theo cho kịp
    if (i > m.L || i < m.L - KEEP + 2) { restart(); this.ease(old); return; }
    // Lấy đúng trạng thái máy chủ ở nhịp i, rồi đi lại những nhịp sau đó.
    const at = m.hist.length - 1 - (m.L - i); const was = m.hist[at];
    if (was && Math.abs(was.p.x - p.x) + Math.abs(was.p.z - p.z) > 0.02) this.fixes++;
    const q = body(); m.hist[at] = { ...was, p: { ...q } };
    for (let j = at + 1; j < m.hist.length; j++) { const h = m.hist[j]; if (h.b) tap(key, q); move(key, q, h.d); m.hist[j] = { ...h, p: { ...q } }; }
    m.p = q;
    this.ease(old);
  },
  /** Chỗ đang hiện trượt dần về chỗ đúng, không nhảy cóc. */
  ease(old) { const m = this.mine; m.dx = old.x - m.p.x; m.dz = old.z - m.p.z; if (Math.hypot(m.dx, m.dz) > FAR) { m.dx = 0; m.dz = 0; } },
  steer(d) { const m = this.mine; if (d && m && !m.d && !this.want) { m.acc = Math.max(m.acc, TICK); this.nudge = d; } this.want = d; },
  /** Bấm nút. Trả về đúng nếu đang chơi được, để màn hình phản hồi ngay. */
  press() { if (!this.on || !this.live || !this.mine) return false; this.hit = 1; this.mine.acc = Math.max(this.mine.acc, TICK); return true; },
  /** Đi một nhịp. */
  stride() {
    const m = this.mine; const { key } = this.s;
    const d = this.want || (!m.d && this.nudge) || 0; this.nudge = 0; const b = this.hit; this.hit = 0;
    if (d !== m.d || b) {
      this.send({ k: this.k, i: [++this.n, d, m.L - m.turned, b, Math.max(0, Math.round(this.beat || 0))] });
      m.d = d; m.start[this.n] = m.turned = m.L; delete m.start[this.n - 60];
    }
    if (b) tap(key, m.p);
    m.L++; move(key, m.p, d);
    m.hist.push({ p: { ...m.p }, d, b }); if (m.hist.length > KEEP) m.hist.shift();
  },
  /** Buông hết ngay: ẩn trang, mất tiêu điểm. */
  halt() { this.want = 0; this.nudge = 0; this.hit = 0; if (this.on && this.live && this.mine?.d) this.stride(); },
  /** Bỏ phiếu: ghế người bị nghi, -2 là bỏ qua. */
  vote(seat) { this.send({ k: this.k, v: seat }); },

  /**
   * Hình của một khung. ps: mọi người đang ở đâu; a, b, k: hai gói tin quanh thời điểm đang hiện và nằm ở phần nào giữa chúng, cho đồ vật của sân.
   * T: nhịp đang hiện của người khác. N: nhịp mà phím bấm lúc này sẽ được tính, dùng cho xe, sào, đồ rơi, trống: thấy sao thì né đúng vậy.
   */
  frame(now, dt) {
    const { s, snaps, mine: m } = this;
    if (!s || !snaps.length) return null;
    if (m && this.on && this.live) { m.acc = dt > 400 ? 0 : m.acc + dt; while (m.acc >= TICK) { m.acc -= TICK; this.stride(); } }
    const goal = (now - this.off) / TICK - 1.6 - Math.min(4, this.late / TICK);
    const gap = this.clock === null ? 99 : goal - this.clock;
    if (gap > 8 || gap < -12) this.clock = goal; else this.clock += (dt / TICK) * Math.max(0.6, Math.min(1.5, 1 + (gap - dt / TICK) * 0.25));
    this.clock = Math.min(this.clock, this.last.t); // hết tin thì đứng đợi, có tin lại thì đi tiếp từ đó, không bao giờ lùi
    const T = this.clock;
    let i = snaps.length - 1;
    while (i > 0 && snaps[i - 1].t > T) i--;
    const b = snaps[i]; const a = snaps[Math.max(0, i - 1)];
    const k = b.t > a.t ? Math.max(0, Math.min(1, (T - a.t) / (b.t - a.t))) : 1;
    const mid = (u, v, far = FAR) => (Math.abs(u - v) > far ? v : u + (v - u) * k);
    // Nhịp của mình: chỉ trôi đều, sửa từ từ.
    const lead = m && this.on && this.live && this.gap !== undefined ? m.L + m.acc / TICK + this.gap : T;
    this.lead = this.lead === null || !this.on || Math.abs(lead - this.lead) > 12 ? lead : this.lead + (dt / TICK) * Math.max(0.5, Math.min(1.6, 1 + (lead - this.lead - dt / TICK) * 0.12));
    this.beat = this.lead;
    const ps = b.p.map((p, j) => ({ ...p, x: a.p[j].hid ? p.x : mid(a.p[j].x, p.x), z: a.p[j].hid ? p.z : mid(a.p[j].z, p.z), walk: p.go && Math.abs(a.p[j].x - p.x) + Math.abs(a.p[j].z - p.z) > 0.004, me: j === this.seat }));
    if (m && this.seat >= 0) {
      const p = ps[this.seat];
      if (this.on && this.live && m.hist.length > 1) {
        const v = m.hist[m.hist.length - 1].p; const u = m.hist[m.hist.length - 2].p; const q = Math.min(1, m.acc / TICK);
        const fade = Math.exp(-dt / 90); m.dx *= fade; m.dz *= fade;
        const jump = Math.hypot(v.x - u.x, v.z - u.z) > FAR;
        Object.assign(p, v, { x: (jump ? v.x : u.x + (v.x - u.x) * q) + m.dx, z: (jump ? v.z : u.z + (v.z - u.z) * q) + m.dz, walk: Math.abs(v.x - u.x) + Math.abs(v.z - u.z) > 0.004, me: true });
      }
      // Vừa bị loại: trượt tới chỗ máy chủ báo, không nhảy.
      const mode = this.on && this.live;
      if (this.shown && mode !== this.was) this.slip = [this.shown.x - p.x, this.shown.z - p.z];
      if (!this.slip || Math.hypot(...this.slip) > FAR) this.slip = [0, 0];
      this.was = mode; p.x += this.slip[0]; p.z += this.slip[1]; this.shown = { x: p.x, z: p.z };
      this.slip = this.slip.map((v) => v * Math.exp(-dt / 80));
    }
    return { key: s.key, ps, a: a.x, b: b.x, k, mid, T, N: Math.max(T, this.beat), mask: b.m, left: s.left - (this.on ? Math.min(6, (now - this.seen) / TICK) : 0) };
  },
};

export { Bit };
