/*
 * Việc chậm mà luật chơi nhờ máy chủ làm (gọi AI). Engine gửi sự kiện { t: "job", id, name, data }, phòng chạy runJob
 * rồi trả kết quả vào engine.done(id, kết quả). Thêm loại việc mới thì thêm vào đây, không phải sửa nền online.
 */
import { hasBad } from "./filter.js";
import { FriendlyError, makePair } from "./ai.js";

const DAY = 86400e3;
const DAILY = 30; // số ván dùng AI miễn phí mỗi ngày cho một mạng hoặc một tài khoản, để một nhóm không dùng hết phần của mọi người
const PAUSE = 10 * 60e3; // AI trục trặc thì cho dùng key riêng trong chừng này rồi thử lại AI miễn phí
const RECENT = 40; // số cặp từ gần đây của mọi phòng, để không gặp lại

const TIRED = "Chưa nghĩ ra từ cho ván này. Đợi một chút rồi chủ phòng bấm lại nhé."; // cả phòng cùng đọc nên không nói chuyện kỹ thuật

/** Lượt miễn phí của Cloudflare làm mới lúc 0 giờ UTC, tức 7 giờ sáng Việt Nam. */
const tomorrow = () => (Math.floor(Date.now() / DAY) + 1) * DAY;

const jobs = {
  /** Nghĩ cặp từ cho ván mới. Trả về { pair } hoặc { error, keyUntil }. */
  async pair({ hint, used }, { env, who, take }) {
    const day = Math.floor(Date.now() / DAY);
    for (const id of new Set([who.ip, who.uid].filter(Boolean)))
      if (!(await take(`w|${day}|${id}`, DAILY, DAY))) return { error: `Hôm nay nhóm mình đã chơi đủ ${DAILY} ván. Hẹn chơi tiếp sau 7 giờ sáng mai nhé!`, keyUntil: tomorrow() };
    const { results } = await env.DB.prepare("SELECT a, b FROM words ORDER BY id DESC LIMIT ?").bind(RECENT).all();
    const seen = [...results.reverse().flatMap((x) => [x.a, x.b]), ...used];
    try {
      let pair = await makePair(env.AI, { hint, used: seen });
      if (Object.values(pair).some(hasBad)) pair = await makePair(env.AI, { hint, used: seen });
      await env.DB.batch([
        env.DB.prepare("INSERT INTO words (a, b) VALUES (?, ?)").bind(pair.civilianWord, pair.impostorWord),
        env.DB.prepare("DELETE FROM words WHERE id < (SELECT MAX(id) FROM words) - 200"),
      ]);
      return { pair };
    } catch (e) {
      if (!(e instanceof FriendlyError)) throw e;
      if (e.empty) return { error: "Hôm nay game đã hết lượt chơi. Hẹn chơi tiếp sau 7 giờ sáng mai nhé!", keyUntil: tomorrow() };
      return { error: TIRED, keyUntil: Date.now() + PAUSE };
    }
  },
};

export async function runJob(name, data, tools) {
  try { return await jobs[name](data, tools); } catch (e) {
    console.error("job", name, e);
    return { error: TIRED, keyUntil: Date.now() + PAUSE, fault: String(e?.message || e) };
  }
}
