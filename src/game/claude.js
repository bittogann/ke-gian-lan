/*
 * Phần Claude mà luật chơi cần: loại nào, giá bao nhiêu, và cách nhờ. Việc gọi mạng nằm ở ../online/claude.js.
 * Có khóa ANTHROPIC_API_KEY trên Cloudflare thì mọi việc cần AI nhờ Claude trước. Không có khóa, hết tiền, hết mức trong ngày
 * hoặc Claude lỗi thì dùng AI của Cloudflare như trước, nên ván chơi không bao giờ phải chờ Claude mới chạy được.
 */
import { FriendlyError } from "./ai.js";

/** Giá đô la cho một triệu token: vào, ra. Xem ngày 28/12/2026 ở platform.claude.com/docs/en/about-claude/pricing */
const CLAUDES = {
  "claude-haiku-5-5": { name: "Haiku 5.5", price: [0.1, 0.5] },
  "claude-sonnet-5-6": { name: "Sonnet 5.6", price: [2, 10] },
  "claude-opus-5-6": { name: "Opus 5.6", price: [4, 20] },
};
const LIMITS = [0.2, 0.5, 1, 2, 5]; // đô la mỗi ngày, quản trị chọn một
const START = { on: true, model: "claude-haiku-5-5", limit: 0.5 };
const readAi = (row) => {
  let v = {};
  try { v = JSON.parse(row?.v || "{}"); } catch { /* dùng mặc định */ }
  return { on: v.on !== false, model: Object.hasOwn(CLAUDES, v.model) ? v.model : START.model, limit: LIMITS.includes(v.limit) ? v.limit : START.limit };
};
/** Tiền tính bằng phần triệu đô la, số nguyên, để cộng dồn không bị lệch. */
const costOf = (model, tokensIn, tokensOut) => Math.ceil(tokensIn * CLAUDES[model].price[0] + tokensOut * CLAUDES[model].price[1]);

/** Phòng riêng chỉ để gọi Claude. Đặt ở Mỹ vì phòng ở châu Á có khi nằm tại Hồng Kông, nơi Claude không phục vụ. */
const deskOf = (env) => env.ROOMS.get(env.ROOMS.idFromName("claude"), { locationHint: "wnam" });

/** Nguồn AI cho think() trong ai.js, hoặc null nếu chưa có khóa. max: độ dài câu trả lời, tính bằng token. */
function claudeFor(env, { max, effort = "low" }) {
  if (!env.ANTHROPIC_API_KEY) return null;
  return {
    models: ["claude"], tries: 2,
    async ask(_, prompt) {
      const r = await deskOf(env).claude({ prompt, max, effort });
      if (typeof r.text !== "string") throw new FriendlyError("AI đang bận. Bấm thử lại nhé.", { next: true });
      return r.text;
    },
  };
}

export { CLAUDES, LIMITS, claudeFor, costOf, deskOf, readAi };
