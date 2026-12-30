/*
 * Võ Đài Loạn Đả, phía máy người chơi. Cùng cách làm với bit-may.js: nhân vật của mình đi và ra đòn ngay khi bấm, bằng đúng hàm của máy chủ;
 * gói nào tới cũng lấy trạng thái máy chủ rồi đi lại những nhịp máy chủ chưa kịp nhận; chỗ hiện trên màn hình trượt dần về chỗ đúng. Người khác hiện trễ khoảng 0,1 giây cho mượt.
 */
import { ARENAS, TICK } from "../game/vo-config.js";
import { IDLE, move, tap } from "../game/vo-luat.js";
import { unline } from "../game/vo-mang.js";

const KEEP = 60; // nhớ bao nhiêu nhịp của mình
const FAR = 4; // lệch xa hơn chừng này là được đưa về sàn, nhảy luôn chứ không trượt

const Vo = {
  send() {}, // KeGianLan.jsx gắn vào
  onChange() {},
  me: "", on: false, k: "", s: null, fx: [], n: 0, want: IDLE, hit: 0, fixes: 0, snaps: [],

  use(me, on) { if (me !== this.me) { this.me = me; if (this.s) this.sit(); } this.on = on; if (!on) { this.want = IDLE; this.hit = 0; } },
  clear() { Object.assign(this, { k: "", s: null, fx: [], want: IDLE, hit: 0, on: false, snaps: [], mine: null }); },
  sit() { this.seat = this.s.ids.indexOf(this.me); this.mine = null; this.shown = null; },
  get last() { return this.snaps[this.snaps.length - 1]; },
  /** Đang đứng trên võ đài, bấm được. */
  get live() { const p = this.s && this.seat >= 0 && this.last?.p[this.seat]; return !!p && p.alive && !p.out; },

  receive(d, now = performance.now()) {
    if (d.all) {
      const { all: a } = d; this.k = d.k;
      this.s = { arena: a.arena, ids: a.ids, sk: a.sk, team: a.team, teams: a.teams, x: a.x, stamp: `${d.k}|${now}` };
      Object.assign(this, { snaps: [], off: null, late: 0, clock: null, lead: null, fx: [], gap: undefined });
      this.sit(); this.snap(a, now); this.onChange(); return;
    }
    if (!this.s || d.k !== this.k || !d.p) return;
    if (d.x) this.s.x = { ...this.s.x, ...d.x };
    (d.e || []).forEach((e) => { if (this.fx.length < 200) this.fx.push([d.t, ...e]); });
    this.snap(d, now); if (d.x?.i || d.e) this.onChange();
  },
  snap(d, now) {
    const { s, last } = this;
    this.seen = now; s.left = d.l; s.t = d.t;
    const o = now - d.t * TICK; // gói tới nhanh nhất là mốc, gói tới trễ thì người khác hiện lùi thêm một chút để không giật
    if (last && d.t <= last.t) this.snaps = [];
    if (this.off === null || Math.abs(o - this.off) > 1000) { this.off = o; this.late = 0; } else if (o < this.off) this.off = o; else this.off += (o - this.off) * 0.02;
    this.late = Math.max(o - this.off, this.late * 0.97);
    this.snaps.push({ t: d.t, p: d.p.map((a, i) => ({ ...unline(a), sk: s.sk[i] })), x: s.x });
    if (this.snaps.length > 12) this.snaps.shift();
    if (this.seat >= 0) this.settle(this.last.p[this.seat]);
  },

  /* Nhân vật của mình */
  settle(p) {
    const A = ARENAS[this.s.arena]; const m = this.mine; const body = () => ({ ...p });
    const restart = () => { this.mine = { p: body(), d: p.d, L: 0, start: { [p.ack]: -p.since }, turned: -p.since, hist: [{ p: body(), d: p.d, b: 0 }], dx: 0, dy: 0, acc: 0 }; this.n = Math.max(this.n, p.ack); };
    if (!m) { restart(); return; }
    if (!p.alive || p.out) { m.p = body(); m.dead = true; return; }
    if (m.dead) { restart(); return; }
    const next = Math.min(...Object.entries(m.start).filter(([n]) => n > p.ack).map(([, L]) => L));
    const i = m.start[p.ack] === undefined ? Infinity : m.start[p.ack] + p.since;
    const old = { x: m.p.x + m.dx, y: m.p.y + m.dy };
    if (i !== Infinity) this.gap = this.last.t - i;
    if (i > next) { if (i > next + 40) { restart(); this.ease(old); } return; } // máy chủ chưa nhận được lệnh kế tiếp, lát nữa nó tự tính lùi
    if (i > m.L && i < m.L + 4) while (m.L < i) this.stride(); // máy chủ nhanh hơn vài nhịp: đi theo cho kịp
    if (i > m.L || i < m.L - KEEP + 2) { restart(); this.ease(old); return; }
    // Lấy đúng trạng thái máy chủ ở nhịp i, rồi đi lại những nhịp sau đó.
    const at = m.hist.length - 1 - (m.L - i); const was = m.hist[at];
    if (was && Math.abs(was.p.x - p.x) + Math.abs(was.p.y - p.y) > 0.02) this.fixes++;
    const q = body(); m.hist[at] = { ...was, p: { ...q } };
    for (let j = at + 1; j < m.hist.length; j++) { const h = m.hist[j]; q.d = h.d; if (h.b) tap(q, h.b); move(q, A); m.hist[j] = { ...h, p: { ...q } }; }
    m.p = q; this.ease(old);
  },
  ease(old) { const m = this.mine; m.dx = old.x - m.p.x; m.dy = old.y - m.p.y; if (Math.hypot(m.dx, m.dy) > FAR) { m.dx = 0; m.dy = 0; } },
  /** Bấm là làm ngay ở khung kế tiếp, không đợi hết nhịp. Phần thời gian đi sớm được trả lại từ từ, để không chạy trước máy chủ mãi. */
  hurry() { const m = this.mine; if (m.acc >= TICK || (m.debt || 0) > TICK) return; m.debt = (m.debt || 0) + TICK - m.acc; m.acc = TICK; },
  steer(d) { const m = this.mine; if (d !== IDLE && m && m.d === IDLE && this.want === IDLE) { this.hurry(); this.nudge = d; } this.want = d; },
  /** Bấm nút b. Trả về đúng nếu đang chơi được. */
  press(b) { if (!this.on || !this.live || !this.mine) return false; this.hit |= b; this.hurry(); return true; },
  stride() {
    const m = this.mine; const d = this.want !== IDLE ? this.want : (m.d === IDLE && this.nudge) || IDLE; this.nudge = 0; const b = this.hit; this.hit = 0;
    if (d !== m.d || b) {
      this.send({ k: this.k, i: [++this.n, d, m.L - m.turned, b, Math.max(0, Math.round(this.clock || 0))] });
      m.d = d; m.start[this.n] = m.turned = m.L; delete m.start[this.n - 60];
    }
    m.p.d = d; if (b) tap(m.p, b); m.L++; move(m.p, ARENAS[this.s.arena]);
    m.hist.push({ p: { ...m.p }, d, b }); if (m.hist.length > KEEP) m.hist.shift();
  },
  /** Buông hết ngay: ẩn trang, mất tiêu điểm. */
  halt() { this.want = IDLE; this.nudge = 0; this.hit = 0; if (this.on && this.live && this.mine && this.mine.d !== IDLE) this.stride(); },

  /** Hình của một khung. T: nhịp đang hiện của người khác; N: nhịp mà phím bấm lúc này sẽ được tính, dùng cho đồ bay và biển báo: thấy sao thì né đúng vậy. */
  frame(now, dt) {
    const { s, snaps, mine: m } = this;
    if (!s || !snaps.length) return null;
    if (m && this.on && this.live) { const pay = Math.min(m.debt || 0, dt * 0.22); m.debt = (m.debt || 0) - pay; m.acc = dt > 400 ? 0 : m.acc + dt - pay; while (m.acc >= TICK) { m.acc -= TICK; this.stride(); } }
    const goal = (now - this.off) / TICK - 1.6 - Math.min(4, this.late / TICK); const gap = this.clock === null ? 99 : goal - this.clock;
    if (gap > 8 || gap < -12) this.clock = goal; else this.clock += (dt / TICK) * Math.max(0.6, Math.min(1.5, 1 + (gap - dt / TICK) * 0.25));
    this.clock = Math.min(this.clock, this.last.t);
    const T = this.clock; let i = snaps.length - 1; while (i > 0 && snaps[i - 1].t > T) i--;
    const b = snaps[i]; const a = snaps[Math.max(0, i - 1)]; const k = b.t > a.t ? Math.max(0, Math.min(1, (T - a.t) / (b.t - a.t))) : 1;
    const mid = (u, v, far = FAR) => (Math.abs(u - v) > far ? v : u + (v - u) * k);
    const lead = m && this.on && this.live && this.gap !== undefined ? m.L + m.acc / TICK + this.gap : T;
    this.lead = this.lead === null || !this.on || Math.abs(lead - this.lead) > 12 ? lead : this.lead + (dt / TICK) * Math.max(0.5, Math.min(1.6, 1 + (lead - this.lead - dt / TICK) * 0.12));
    const at = (u, v, q) => (u.act === v.act && v.at >= u.at ? u.at + (v.at - u.at) * q : v.at);
    const ps = b.p.map((p, j) => ({ ...p, x: mid(a.p[j].x, p.x), y: mid(a.p[j].y, p.y), at: at(a.p[j], p, k), me: j === this.seat }));
    if (m && this.seat >= 0) {
      const p = ps[this.seat]; const mode = this.on && this.live;
      if (mode && m.hist.length > 1) {
        const v = m.hist[m.hist.length - 1].p; const u = m.hist[m.hist.length - 2].p; const q = Math.min(1, m.acc / TICK);
        const fade = Math.exp(-dt / 80); m.dx *= fade; m.dy *= fade; const jump = Math.hypot(v.x - u.x, v.y - u.y) > FAR;
        Object.assign(p, v, { x: (jump ? v.x : u.x + (v.x - u.x) * q) + m.dx, y: (jump ? v.y : u.y + (v.y - u.y) * q) + m.dy, at: at(u, v, q), me: true });
      }
      if (this.shown && mode !== this.was) this.slip = [this.shown.x - p.x, this.shown.y - p.y];
      if (!this.slip || Math.hypot(...this.slip) > FAR) this.slip = [0, 0];
      this.was = mode; p.x += this.slip[0]; p.y += this.slip[1]; this.shown = { x: p.x, y: p.y }; this.slip = this.slip.map((v) => v * Math.exp(-dt / 80));
    }
    return { arena: s.arena, ps, a: a.x, b: b.x, k, mid, T, tick: this.last.t, N: Math.max(T, this.lead), left: s.left };
  },
};
export { Vo };
