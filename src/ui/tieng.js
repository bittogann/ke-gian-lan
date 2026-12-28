/*
 * Tiếng động lấy từ tệp, cho Đặt Boom. Thêm một tiếng: bỏ tệp mp3 vào nhac/, thêm một dòng vào CLIPS, rồi gọi Clip.play(tên) ở chỗ cần.
 * Tệp chưa tải xong hoặc bị thiếu thì play() trả về false, để chỗ gọi dùng tiếng tạo sẵn trong Sound thay vào: Clip.play("ten") || Sound.boom().
 */
import { Music, PREFS, Sound } from "./chung.jsx";

/** vol: to nhỏ so với mức chung. gap: bao nhiêu mili giây mới được lặp lại. duck: nhạc nền nhỏ xuống trong lúc phát. */
const CLIPS = {
  "boss-hien": { url: "nhac/boss-hien.mp3", vol: 1, gap: 2000, duck: true },
  "boss-danh": { url: "nhac/boss-danh.mp3", vol: 0.9, gap: 900 },
};

const Clip = {
  bufs: {},
  last: {},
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
  play(name, now = performance.now()) {
    const c = CLIPS[name]; const buf = this.bufs[name]; const { ctx } = Sound;
    if (!buf) return false;
    if (now - (this.last[name] ?? -1e9) < c.gap || PREFS.vol <= 0 || document.hidden || ctx?.state !== "running") return true;
    this.last[name] = now;
    const src = ctx.createBufferSource(); const gain = ctx.createGain();
    src.buffer = buf; gain.gain.value = c.vol * (PREFS.vol / 80);
    src.connect(gain).connect(ctx.destination);
    if (c.duck) { Music.duck(true); src.onended = () => Music.duck(false); }
    src.start();
    return true;
  },
};

export { CLIPS, Clip };
