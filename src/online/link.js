/*
 * NỀN ONLINE, phía người chơi: giữ kết nối tới phòng.
 * Tự nối lại khi đổi Wi-Fi/4G, tắt màn hình, máy chủ cập nhật; thao tác gửi lúc chập chờn không mất và không bị tính hai lần.
 */

const BEAT_MS = 12000; // hỏi thăm máy chủ mỗi chừng này
const QUIET_MS = 6000; // hỏi mà không thấy trả lời thì coi là đứt
const HELLO_MS = 8000;
const KEEP_MS = 15000; // thao tác chưa được xác nhận thì gửi lại trong khoảng này
const WAITS = [200, 800, 1500, 3000, 5000];

/** Mã giữ chỗ ngẫu nhiên. Ai có mã này mới ngồi lại được đúng chỗ. */
const newSeat = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");

class RoomLink {
  /** on: { welcome(id), state(v, me), photo(k, data), live(d): nét vẽ, score(s), offline(bool), reject(why, gone), build(mã bản game đang chạy trên máy chủ) } */
  constructor({ api, code, seat, who, joined, on }) {
    Object.assign(this, { api, code, seat, who, on, joined: !!joined, closed: false, fails: 0, n: 0, queue: [], asked: 0, beatAt: 0 });
    this.wake = () => { if (!document.hidden) this.check(); };
    document.addEventListener("visibilitychange", this.wake);
    window.addEventListener("online", this.wake);
    window.addEventListener("pageshow", this.wake);
    this.beat = setInterval(() => {
      if (this.asked && Date.now() - this.asked > QUIET_MS) this.lost();
      else if (Date.now() - this.beatAt > BEAT_MS) this.ping();
    }, 2000);
    if (this.joined) this.tell();
    this.connect();
  }
  ping() { if (this.ready && !this.asked) { this.asked = this.beatAt = Date.now(); try { this.ws.send("ping"); } catch { this.lost(); } } }
  /** Vừa mở lại màn hình hoặc vừa có mạng: kiểm tra ngay thay vì đợi nhịp sau. */
  check() { if (this.closed) return; if (this.ready) this.ping(); else if (this.retry) this.connect(); }
  connect() {
    if (this.closed) return;
    clearTimeout(this.retry);
    this.retry = 0;
    this.drop();
    let ws;
    try { ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}${this.api}/room?code=${this.code}`); } catch { this.lost(); return; }
    this.ws = ws;
    const mine = () => !this.closed && this.ws === ws;
    this.guard = setTimeout(() => { if (mine()) this.lost(); }, HELLO_MS);
    ws.onopen = () => { if (mine()) ws.send(JSON.stringify({ t: "HELLO", seat: this.seat, name: this.who.name, avatar: this.who.avatar })); };
    ws.onclose = () => { if (mine()) this.lost(); };
    ws.onmessage = ({ data }) => {
      if (!mine()) return;
      this.asked = 0;
      if (data === "pong") return;
      let m;
      try { m = JSON.parse(data); } catch { return; }
      this.receive(m);
    };
  }
  receive(m) {
    const { on } = this;
    if (m.t === "WELCOME") {
      clearTimeout(this.guard);
      Object.assign(this, { ready: true, joined: true, fails: 0, n: Math.max(this.n, m.seq) });
      this.queue = this.queue.filter((x) => x.n > m.seq && Date.now() - x.at < KEEP_MS);
      this.queue.forEach((x) => this.ws.send(x.text));
      this.id = m.id;
      on.welcome(m.id);
      this.told = clearTimeout(this.told);
      on.offline(false);
      on.build(m.build);
    } else if (m.t === "STATE") { on.state(m.v, m.me); on.build(m.v.build); }
    else if (m.t === "ACK") this.queue = this.queue.filter((x) => x.n > m.n);
    else if (m.t === "PHOTO") on.photo(m.k, m.data);
    else if (m.t === "LIVE") on.live(m.d);
    else if (m.t === "SCORE") on.score(m);
    else if (m.t === "REJECT") { this.close(false); on.reject(m.why, !!m.gone); }
  }
  /** Gửi một thao tác. Rớt mạng giữa chừng thì gửi lại khi nối được. */
  act(type, data) {
    if (this.closed) return;
    const n = ++this.n;
    const x = { n, at: Date.now(), text: JSON.stringify({ t: "ACT", n, type, data }) };
    this.queue = [...this.queue, x].slice(-20);
    if (this.ready) try { this.ws.send(x.text); } catch { this.lost(); }
  }
  /** Gửi nét vẽ. Không xếp hàng: rớt mạng thì lúc nối lại máy chủ gửi về cả bức tranh. */
  live(d) { if (this.ready) try { this.ws.send(JSON.stringify({ t: "LIVE", d })); } catch { this.lost(); } }
  /** Đổi tên, ảnh hoặc tài khoản: nối lại để máy chủ nhận đúng người. */
  update(who) { this.who = who; if (!this.closed) this.connect(); }
  drop() {
    clearTimeout(this.guard);
    const { ws } = this;
    this.ws = null;
    this.ready = false;
    this.asked = 0;
    if (ws) { ws.onopen = null; ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch { /* đã đóng */ } }
  }
  lost() {
    if (this.closed || this.retry) return;
    this.drop();
    if (!this.joined && this.fails >= 3) { this.close(false); this.on.reject("Không nối được máy chủ. Hãy kiểm tra mạng rồi thử lại."); return; }
    if (this.joined) this.tell();
    const wait = WAITS[Math.min(this.fails++, WAITS.length - 1)];
    // Lệch nhau một chút để cả phòng không cùng ập vào một lúc.
    this.retry = setTimeout(() => this.connect(), wait * (0.7 + Math.random() * 0.6));
  }
  /** Chỉ báo mất mạng khi đứt hơn một giây, để những lần nối lại nhanh không làm chớp màn hình. */
  tell() { this.told = this.told || setTimeout(() => this.on.offline(true), 1200); }
  close(leave = true) {
    if (this.closed) return;
    if (leave && this.ready) try { this.ws.send(JSON.stringify({ t: "LEAVE" })); } catch { /* đã đứt */ }
    this.closed = true;
    clearInterval(this.beat);
    clearTimeout(this.retry);
    clearTimeout(this.told);
    document.removeEventListener("visibilitychange", this.wake);
    window.removeEventListener("online", this.wake);
    window.removeEventListener("pageshow", this.wake);
    this.drop();
  }
}

export { RoomLink, newSeat };
