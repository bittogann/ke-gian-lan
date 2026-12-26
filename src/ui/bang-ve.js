/*
 * Bảng vẽ của Họa Sĩ Tay Mơ: giữ bức tranh đang có, vẽ nó lên canvas, và gom nét của mình gửi đi.
 * Chỉ có một bảng cho cả trang. Màn hình nào cần thì gắn canvas của mình vào bằng mount(); gói tin từ máy chủ vào thẳng receive(), không qua React.
 *
 * Máy nào cũng vẽ trên cùng khổ BOARD rồi mới thu phóng, nên đổ màu ra giống nhau trên mọi máy.
 */
import { BOARD, COLORS, SIZES, ink } from "../game/draw-config.js";

const SEND_MS = 180; // gom nét chừng này mới gửi một gói, cho nhẹ máy chủ
const SLOW_MS = 500; // Thi Vẽ không ai xem trực tiếp nên gửi thưa hơn
const PACK = 3000; // số chữ tối đa của một gói, máy chủ không nhận gói quá 4.000
const NEAR = 5; // điểm sát nhau hơn chừng này thì bỏ

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Đổ màu từ một điểm, lan tới khi gặp màu khác hẳn. */
function flood(ctx, x0, y0, color) {
  const { w, h } = BOARD;
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  const at = (y0 * w + x0) * 4;
  const from = [px[at], px[at + 1], px[at + 2]];
  const to = rgb(color);
  if (from.every((v, i) => Math.abs(v - to[i]) < 3)) return;
  const same = (i) => Math.abs(px[i * 4] - from[0]) + Math.abs(px[i * 4 + 1] - from[1]) + Math.abs(px[i * 4 + 2] - from[2]) < 90;
  const done = new Uint8Array(w * h);
  const stack = [y0 * w + x0];
  while (stack.length) {
    let i = stack.pop();
    const row = i - (i % w);
    while (i > row && !done[i - 1] && same(i - 1)) i--;
    let up = false;
    let down = false;
    for (; i < row + w && !done[i] && same(i); i++) {
      done[i] = 1;
      const a = i - w;
      const b = i + w;
      if (a >= 0 && !done[a] && same(a)) { if (!up) stack.push(a); up = true; } else up = false;
      if (b < w * h && !done[b] && same(b)) { if (!down) stack.push(b); down = true; } else down = false;
    }
  }
  // Lan thêm một điểm ảnh vào mép nét để không hở viền trắng.
  for (let i = 0; i < done.length; i++) {
    const x = i % w;
    if (done[i] || (x > 0 && done[i - 1]) || (x < w - 1 && done[i + 1]) || (i >= w && done[i - w]) || (i + w < done.length && done[i + w])) {
      const k = i * 4;
      px[k] = to[0]; px[k + 1] = to[1]; px[k + 2] = to[2];
    }
  }
  ctx.putImageData(img, 0, 0);
}

const Ink = {
  k: "", // khóa của lượt, tranh lượt khác thì bỏ
  ops: [],
  ctx: null,
  at: { i: 0, n: 0, end: false }, // đã vẽ tới nét nào, tới điểm thứ mấy của nét đó
  raf: 0,
  out: [], // thao tác chưa gửi
  timer: 0,
  slow: false,
  send: () => {}, // đặt lúc vào phòng
  onChange: () => {}, // số nét đổi: để bật tắt nút bỏ nét

  /** Sang lượt mới thì bắt đầu tranh trắng. */
  use(k) { if (k !== this.k) { this.flushAll(); this.reset(k, []); } },
  reset(k, ops) {
    clearTimeout(this.timer);
    Object.assign(this, { k, ops, out: [], timer: 0, broken: true });
    this.redraw();
    this.onChange();
  },
  mount(canvas) {
    canvas.width = BOARD.w;
    canvas.height = BOARD.h;
    this.ctx = canvas.getContext("2d");
    this.redraw();
    return () => { if (this.ctx?.canvas === canvas) { this.ctx = null; cancelAnimationFrame(this.raf); this.raf = 0; } };
  },
  /** Gói từ máy chủ: { k, all } cả bức tranh, hoặc { k, l } các thao tác nối thêm. */
  receive(d) {
    if (!d || typeof d.k !== "string") return;
    if (d.all) { this.reset(d.k, d.all); return; }
    this.use(d.k);
    let again = false;
    (d.l || []).forEach((op) => { if (ink(this.ops, op) && (op.u || op.x)) again = true; });
    if (again) this.redraw(); else this.play();
    this.onChange();
  },
  /** Thao tác của chính mình: vẽ ngay, gom lại rồi gửi. */
  add(op) {
    if (!ink(this.ops, op)) return false;
    const last = this.out[this.out.length - 1];
    if (op.m && last?.m && last.m.length < 400) last.m.push(...op.m); else this.out.push(op.m ? { m: [...op.m] } : op);
    if (op.u || op.x) this.redraw(); else this.paint(Infinity);
    this.timer = this.timer || setTimeout(() => this.flush(), this.slow ? SLOW_MS : SEND_MS);
    this.onChange();
    return true;
  },
  flush() {
    clearTimeout(this.timer);
    this.timer = 0;
    if (this.out.length) {
      let n = 1;
      for (let size = JSON.stringify(this.out[0]).length; n < Math.min(60, this.out.length); n++) { size += JSON.stringify(this.out[n]).length; if (size > PACK) break; }
      this.send({ k: this.k, l: this.out.splice(0, n) });
    }
    if (this.out.length) this.timer = setTimeout(() => this.flush(), SEND_MS);
  },
  flushAll() { while (this.out.length) this.flush(); clearTimeout(this.timer); this.timer = 0; },
  /** Nhấc tay và gửi nốt, lúc hết giờ. */
  stop() { this.broken = true; this.flushAll(); },

  /* Bút của mình */
  broken: true, // tranh vừa bị thay, nét đang kéo dở phải bỏ
  last: null,
  down(x, y, s) { this.broken = !this.add({ s, p: [x, y] }); this.last = [x, y]; },
  move(list) {
    if (this.broken) return;
    const m = [];
    list.forEach(([x, y]) => { if (Math.hypot(x - this.last[0], y - this.last[1]) >= NEAR) { m.push(x, y); this.last = [x, y]; } });
    if (m.length && !this.add({ m })) this.up();
  },
  up() { if (!this.broken) this.add({ e: 1 }); this.broken = true; },

  /* Vẽ lên canvas */
  redraw() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.at = { i: 0, n: 0, end: false };
    if (!this.ctx) return;
    this.ctx.fillStyle = COLORS[0];
    this.ctx.fillRect(0, 0, BOARD.w, BOARD.h);
    this.paint(Infinity);
  },
  /** Nét người khác tới từng gói; vẽ rải ra cho mượt, càng dồn nhiều thì càng nhanh. */
  play() {
    if (this.raf || !this.ctx) return;
    let then = performance.now();
    const step = (now) => {
      this.raf = 0;
      const left = this.behind();
      this.paint(Math.max(1, Math.ceil((left * (now - then)) / 120)));
      then = now;
      if (this.behind()) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  },
  /** Còn bao nhiêu điểm chưa vẽ. */
  behind() {
    let n = 0;
    for (let i = this.at.i; i < this.ops.length; i++) { const o = this.ops[i]; n += (o.p ? o.p.length / 2 + (o.e ? 1 : 0) : 1) - (i === this.at.i ? this.at.n + (this.at.end ? 1 : 0) : 0); }
    return n;
  },
  paint(max) {
    const { ctx, at } = this;
    if (!ctx) return;
    for (let left = max; left > 0 && at.i < this.ops.length; left--) {
      const o = this.ops[at.i];
      if (o.f) { flood(ctx, o.f[0], o.f[1], COLORS[o.f[2]]); Object.assign(at, { i: at.i + 1, n: 0, end: false }); continue; }
      const { p } = o;
      const n = p.length / 2;
      const dot = (j) => [p[j * 2], p[j * 2 + 1]];
      const mid = (j) => [(p[j * 2] + p[j * 2 + 2]) / 2, (p[j * 2 + 1] + p[j * 2 + 3]) / 2];
      ctx.strokeStyle = ctx.fillStyle = COLORS[o.s[0]];
      ctx.lineWidth = SIZES[o.s[1]];
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (at.n < n) {
        const j = at.n++;
        ctx.beginPath();
        if (!j) { ctx.arc(...dot(0), SIZES[o.s[1]] / 2, 0, Math.PI * 2); ctx.fill(); continue; }
        ctx.moveTo(...(j === 1 ? dot(0) : mid(j - 2)));
        ctx.quadraticCurveTo(...dot(j - 1), ...mid(j - 1));
        ctx.stroke();
      } else if (o.e) {
        if (n > 1) { ctx.beginPath(); ctx.moveTo(...mid(n - 2)); ctx.lineTo(...dot(n - 1)); ctx.stroke(); }
        Object.assign(at, { i: at.i + 1, n: 0, end: false });
      } else if (at.i < this.ops.length - 1) Object.assign(at, { i: at.i + 1, n: 0, end: false });
      else break; // đang chờ nét này dài thêm
    }
  },

  /* Tranh đã vẽ trong ván, chỉ nhớ trên máy này để xem lại cuối ván */
  shots: [],
  gid: "",
  keep(gid, k, info) {
    if (gid !== this.gid) Object.assign(this, { gid, shots: [] });
    if (!this.ctx || !this.ops.length || this.shots.some((s) => s.k === k)) return;
    this.paint(Infinity);
    const small = document.createElement("canvas");
    small.width = 480;
    small.height = 400;
    small.getContext("2d").drawImage(this.ctx.canvas, 0, 0, 480, 400);
    this.shots.push({ k, ...info, url: small.toDataURL("image/jpeg", 0.8) });
  },
  /** Ghi thêm thông tin cho các tranh có khóa bắt đầu bằng k; info trả về null thì bỏ tranh đó. */
  label(k, info) { this.shots = this.shots.map((s) => { if (!s.k.startsWith(k)) return s; const more = info(s.k.slice(k.length)); return more && { ...s, ...more }; }).filter(Boolean); },
  drop(k) { this.shots = this.shots.filter((s) => s.k !== k); },
};

export { Ink };
