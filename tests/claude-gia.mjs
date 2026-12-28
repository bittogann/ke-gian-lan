/** Máy chủ Claude giả, nói đúng kiểu của api.anthropic.com. mode điều khiển câu trả lời. */
import { createServer } from "node:http";

export async function fakeClaude(port) {
  const c = { mode: "ok", asks: [], n: 0, usage: { input_tokens: 1000, output_tokens: 400 } };
  const fail = (status, type, message) => [status, { type: "error", error: { type, message } }];
  const answer = (q) => {
    if (c.mode === "key") return fail(401, "authentication_error", "invalid x-api-key");
    if (c.mode === "money") return fail(400, "invalid_request_error", "Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.");
    if (c.mode === "cap") return fail(400, "invalid_request_error", "You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.");
    if (c.mode === "place") return fail(403, "permission_error", "Request not allowed");
    if (c.mode === "busy") return fail(529, "overloaded_error", "Overloaded");
    const ask = q.messages[0].content;
    const k = ++c.n;
    let out = "Chào cả nhà, vào chơi thôi!";
    if (ask.includes("vẽ và đoán")) out = { words: ["mèo", "rùa", "thuyền", "bưởi", "kẹo", "giường", "nấm", "đèn", "chuông", "sóng", "răng", "khăn", "trống", "diều"].map((x, i) => `con ${x} ${"abcdefghik"[k % 10]}${"aeiou"[i % 5]}`) };
    else if (ask.includes('"goi_y"')) out = { goi_y: Array.from({ length: 26 }, (_, i) => ({ chu: `nhắc${i} mỗi${i} hôm${i}`, ro: 1 + (i % 5) })) };
    else if (ask.includes('"civilianWord"')) out = { topic: "Đồ bếp", civilianWord: `Khoai${k}`, impostorWord: `Sắn${k}` };
    else if (ask.includes("JSON")) out = { loi: ["ừ để xem"], hop: [5], tu_khac: "Xô", hoa: ["nhà ai cũng có"] };
    const text = typeof out === "string" ? out : JSON.stringify(out);
    return [200, { id: `msg_${k}`, type: "message", role: "assistant", model: q.model, stop_details: null, stop_sequence: null, usage: c.usage,
      stop_reason: c.mode === "refuse" ? "refusal" : c.mode === "cut" ? "max_tokens" : "end_turn",
      content: c.mode === "refuse" ? [] : [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text: c.mode === "junk" ? "không phải thứ bạn cần" : text }] }];
  };
  const srv = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => { body += d; });
    req.on("end", () => {
      const q = JSON.parse(body); c.asks.push({ url: req.url, headers: req.headers, q });
      const [status, data] = answer(q);
      setTimeout(() => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(data)); }, c.wait || 30);
    });
  });
  await new Promise((r) => { srv.listen(port, "127.0.0.1", r); });
  return Object.assign(c, { url: `http://127.0.0.1:${port}`, stop: () => { srv.closeAllConnections(); srv.close(); } });
}
