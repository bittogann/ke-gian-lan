/*
 * Giọng quản trò. Thêm câu: bỏ tệp mp3 vào nhac/, thêm một dòng vào LINES, rồi gọi Voice.say(tên) ở chỗ đổi chặng trong KeGianLan.jsx.
 * Giọng chỉ được đọc những điều cả bàn đều biết, và mọi máy đọc giống nhau: không đọc vai của ai, không đọc ai vừa làm gì.
 */
import { Music, PREFS, Sound } from "./chung.jsx";

const LINES = { night: "nhac/giong-dem.mp3" };
const START = 0.45; // giây kể từ lúc vào chặng, để cảnh kịp hiện
const LATE = 1.5; // vào chặng quá lâu rồi (tải lại trang, vừa có mạng lại) thì thôi, không đọc lệch với cả bàn

const Voice = {
  bufs: {},
  node: null,
  /** Tải sẵn từ lúc nhận vai, để tới đêm là đọc được ngay. */
  load(key) {
    this.bufs[key] = this.bufs[key] || (async () => {
      const res = await fetch(LINES[key]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100).decodeAudioData(await res.arrayBuffer());
    })().catch(() => { delete this.bufs[key]; return null; });
    return this.bufs[key];
  },
  loud() { return PREFS.voice ? PREFS.vol / 100 : 0; },
  /** Đọc một câu. view cho biết chặng đã bắt đầu được bao lâu, nhờ vậy các máy đọc gần như cùng lúc. */
  async say(key, view) {
    this.stop();
    const began = view.at - Math.max(0, view.total * 1000 - (view.remain ?? 0));
    const turn = (this.turn = {});
    if (!LINES[key] || !this.loud()) return;
    const buf = await this.load(key);
    const ctx = Sound.ctx;
    const gone = (Date.now() - began) / 1000;
    if (!buf || turn !== this.turn || gone > LATE || !this.loud() || document.hidden || ctx?.state !== "running") return;
    const wait = Math.max(0, START - gone);
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buf;
    gain.gain.value = this.loud();
    src.connect(gain).connect(ctx.destination);
    this.node = { src, gain };
    src.onended = () => { if (this.node?.src === src) { this.node = null; Music.duck(false); } };
    src.start(ctx.currentTime + wait);
    Music.duck(true);
  },
  /** Kéo âm lượng hoặc tắt giọng giữa câu thì nghe theo ngay. */
  sync() { if (this.node) this.node.gain.gain.setTargetAtTime(this.loud(), Sound.ctx.currentTime, 0.05); },
  stop() { this.turn = null; const { node } = this; this.node = null; if (node) { node.src.onended = null; try { node.src.stop(); } catch { /* đã dừng */ } Music.duck(false); } },
};

export { Voice };
