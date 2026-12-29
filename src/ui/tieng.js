/*
 * Tiếng động lấy từ tệp, cho Đặt Boom. Thêm một tiếng: bỏ tệp mp3 vào nhac/, thêm một dòng vào CLIPS, rồi gọi Clip.play(tên) ở chỗ cần.
 * Tệp chưa tải xong hoặc bị thiếu thì play() trả về false, để chỗ gọi dùng tiếng tạo sẵn trong Sound thay vào: Clip.play("ten") || Sound.boom().
 */
import { Music, PREFS, Sound } from "./chung.jsx";

/** Tên có chữ boss- đứng đầu thì chỉ phòng đánh boss mới tải. vol: to nhỏ so với mức chung. gap: bao nhiêu mili giây mới được lặp lại. duck: nhạc nền nhỏ xuống trong lúc phát. */
const CLIPS = {
  "boss-hien": { url: "nhac/boss-hien.mp3", vol: 1, gap: 2000, duck: true },
  "boss-danh": { url: "nhac/boss-danh.mp3", vol: 0.9, gap: 900 },
  "boss-dau": { url: "nhac/boss-dau.mp3", vol: 1, gap: 1300 },
  "boss-gian": { url: "nhac/boss-gian.mp3", vol: 1, gap: 2000, duck: true },
  "dat-bom": { url: "nhac/dat-bom.mp3", vol: 1, gap: 60 },
  "nhat-do": { url: "nhac/nhat-do.mp3", vol: 1, gap: 80 },
  "bi-nhot": { url: "nhac/bi-nhot.mp3", vol: 1, gap: 300 },
  "vo-bong": { url: "nhac/vo-bong.mp3", vol: 1, gap: 150 },
  "bi-loai": { url: "nhac/bi-loai.mp3", vol: 1, gap: 250 },
  thang: { url: "nhac/thang.mp3", vol: 1, gap: 2000, duck: true },
  thua: { url: "nhac/thua.mp3", vol: 1, gap: 2000, duck: true },
};
const BOSSY = Object.keys(CLIPS).filter((k) => k.startsWith("boss-")); // chỉ phòng đánh boss mới tải
const BASIC = Object.keys(CLIPS).filter((k) => !k.startsWith("boss-"));

const Clip = {
  bufs: {},
  last: {},
  on: {}, // lần phát gần nhất của từng tiếng, để tắt giữa chừng
  /** Tải sẵn những tiếng sắp cần. Tải hỏng thì lần sau thử lại. */
  load(...names) {
    return Promise.all(names.map((name) => {
      const c = CLIPS[name];
      c.wait = c.wait || (async () => {
        const res = await fetch(c.url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        this.bufs[name] = await new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100).decodeAudioData(await res.arrayBuffer());
      })().catch(() => { c.wait = null; });
      return c.wait;
    }));
  },
  /** Trả về false nếu không có tệp để phát. Vừa phát xong mà gọi lại ngay thì bỏ qua cho khỏi chồng tiếng. */
  play(name, soft = 1) {
    const now = performance.now();
    const c = CLIPS[name]; const buf = this.bufs[name]; const { ctx } = Sound;
    if (!buf) return false;
    if (now - (this.last[name] ?? -1e9) < c.gap || PREFS.vol <= 0 || document.hidden || ctx?.state !== "running") return true;
    this.last[name] = now;
    const src = ctx.createBufferSource(); const gain = ctx.createGain();
    src.buffer = buf; gain.gain.value = c.vol * soft * (PREFS.vol / 80);
    src.connect(gain).connect(ctx.destination);
    if (c.duck) { this.quiet = src; Music.duck(true); src.onended = () => { if (this.quiet === src) Music.duck(false); }; }
    src.start();
    this.on[name] = { src, gain };
    return true;
  },
  /** Tắt một tiếng dài khi chuyện đã qua, ví dụ vừa thoát khỏi bóng. */
  stop(name) {
    const x = this.on[name];
    if (!x) return;
    delete this.on[name];
    x.gain.gain.setTargetAtTime(0.0001, Sound.ctx.currentTime, 0.03); x.src.stop(Sound.ctx.currentTime + 0.15);
  },
};

export { BASIC, BOSSY, CLIPS, Clip };
