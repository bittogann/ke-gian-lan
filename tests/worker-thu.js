/** Máy chủ thử: y như thật, chỉ thay AI của Cloudflare bằng AI giả. Không có trong bản đưa lên mạng. */
import worker, { Room as RealRoom } from "../src/online/worker.js";

let k = 0;
const nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** Chủ đề ván điều khiển AI giả: "het luot", "hong", "cham". */
const AI = {
  async run(model, { messages }) {
    const ask = messages[0].content;
    if (ask.includes("het luot")) throw Object.assign(new Error("3036: you have used up your daily free allocation of 10,000 neurons"), { name: "AiError" });
    if (ask.includes("hong") || (ask.includes("doi model") && model.includes("120b"))) throw new Error("3040: Capacity temporarily exceeded");
    if (ask.includes("vẽ và đoán")) {
      await nap(300);
      const [a, b] = [["con", "cái", "quả", "cây"], ["mèo", "rùa", "thuyền", "bưởi", "kẹo", "giường", "nấm", "đèn", "chuông", "lửa", "sóng", "răng", "khăn", "trống", "diều"]];
      const words = b.map((x, i) => `${a[i % 4]} ${x} ${"abcdefghiklmnopq"[k % 16]}${"aeiou"[(k >> 4) % 5]}`); k++;
      return { response: `Đây: ${JSON.stringify({ words: [...words, "một từ quá dài so với quy định", "x1"] })}` };
    }
    // Bot nhờ AI: gợi ý, đọc bảng, viết lời.
    const reply = (o) => ({ response: JSON.stringify(o), usage: { prompt_tokens: 700, completion_tokens: 150 } });
    if (ask.includes('"goi_y"')) return reply({ goi_y: Array.from({ length: 26 }, (_, i) => ({ chu: `${["dùng", "thấy", "mua", "để", "cầm"][i % 5]}${i} mỗi${i} ngày${i}`, ro: 1 + (i % 5) })) });
    if (ask.includes('"tu_khac"')) return reply({ hop: Array(40).fill(6), tu_khac: "Xô", hoa: ["nhà ai cũng có", "hay để góc nhà", "có nhiều màu"] });
    if (ask.includes('"loi"')) { await nap(600); return reply({ loi: ["mình thấy hơi lạ nha", "ừ để xem đã", "nghe cũng có lý", "khó đoán ghê", "ai nói thêm đi"].sort(() => Math.random() - 0.5) }); }
    await nap(ask.includes("cham") ? 2500 : 300);
    k++;
    const content = JSON.stringify({ topic: "Đồ dùng", civilianWord: `Lành${k}`, impostorWord: `Gian${k}` });
    return model.includes("gemma") ? { response: content } : { choices: [{ message: { content: `Đây: ${content}` } }] };
  },
};
export class Room extends RealRoom { constructor(ctx, env) { super(ctx, { ...env, AI }); } }
/** Chỉ có ở máy chủ thử: đặt số xu cho một tài khoản, để thử mua đồ mà không phải chơi hàng chục ván. */
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname !== "/api/thu/xu") return worker.fetch(req, env, ctx);
    const r = await env.DB.prepare("UPDATE users SET coins = ? WHERE user = ? RETURNING coins").bind(Number(url.searchParams.get("n")), url.searchParams.get("user")).all();
    return Response.json(r.results);
  },
};
