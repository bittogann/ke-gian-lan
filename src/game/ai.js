/*
 * AI tạo từ khóa của Gián Điệp và từ để vẽ của Họa Sĩ Tay Mơ (makePair, makeWords), chạy trên máy chủ, không ai trong phòng thấy trước.
 * Có khóa Claude của chủ game thì nhờ Claude trước (claude.js), không thì nhờ AI của Cloudflare.
 * Khi hết lượt miễn phí trong ngày thì chủ phòng dùng key riêng (generatePair, generateWords): chạy trên máy họ, key không gửi lên máy chủ của game.
 */
import { MAX_WORDS, pairProblem, rnd, shuffle } from "./config.js";
import { cleanWords } from "./draw-config.js";

// Thử lần lượt: model bị khai tử (404) hoặc hết lượt (429) thì chuyển sang model kế tiếp.
const GROQ_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];
const CLOUDFLARE_MODELS = ["@cf/openai/gpt-oss-120b", "@cf/google/gemma-4-26b-a4b-it", "@cf/openai/gpt-oss-20b"];
const GEMINI_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

// Chỉ là BỐI CẢNH đời thường để AI đổi hướng mỗi ván, không phải dữ liệu từ khóa hay tên chủ đề.
const ANGLES = [
  "trong bếp", "ngoài chợ", "ở trường học", "trong văn phòng", "ở công viên", "trong phòng ngủ", "quán ăn vỉa hè",
  "đi biển", "đi cắm trại", "dưới quê", "trong siêu thị", "ở bệnh viện", "trên đường phố", "trong đám cưới", "ngày Tết",
  "sân thể thao", "tuổi thơ", "đồ công nghệ", "tủ quần áo", "trong phòng tắm", "ở sân bay", "ngoài vườn", "trong rừng",
  "dưới nước", "rạp phim và sân khấu", "công trường xây dựng", "làm đẹp", "đồ ngọt và ăn vặt",
];

class FriendlyError extends Error {
  constructor(message, { next = false, retry = false, empty = false } = {}) {
    super(message);
    this.empty = empty; // hết lượt miễn phí trong ngày
    this.next = next; // thử model khác
    this.retry = retry; // thử lại được
  }
}

const detectKey = (key) => {
  const k = String(key || "").trim();
  if (k.startsWith("gsk_")) return "groq";
  if (k.startsWith("AIza") || k.startsWith("AQ.")) return "gemini"; // AQ. là dạng key AI Studio cấp từ giữa năm 2026
  return null;
};

function buildPrompt({ hint, used, note }) {
  const angle = ANGLES[rnd(ANGLES.length)];
  const seed = Math.random().toString(36).slice(2, 10);
  return [
    "Bạn là người ra đề cho game suy luận tiếng Việt \"Kẻ Gian Lận\" (kiểu Undercover). Hãy nghĩ ra đúng 1 cặp từ khóa mới.",
    hint
      ? `CHỦ ĐỀ CHỦ PHÒNG YÊU CẦU: ${JSON.stringify(hint)}. Chọn cặp từ bám sát chủ đề này. Nếu nó dài hoặc mơ hồ, thu về một loại sự vật cụ thể nằm trong đó.`
      : `KHÔNG CÓ CHỦ ĐỀ: tự chọn một loại sự vật cụ thể, quen thuộc. Lấy gợi hứng từ "${angle}" để đổi loại cho mỗi ván, nhưng đừng đưa cụm này vào tên chủ đề.`,
    `ENTROPY SEED: ${seed}-${Math.random()}. Dùng seed này để đổi sang cặp ít gặp hơn, nhưng vẫn phải là thứ ai cũng quen.`,
    "QUY TẮC VÀNG:",
    "- Hai từ cùng trường nghĩa, có 60-70% đặc điểm chung để mô tả mập mờ được, nhưng khác nhau về bản chất.",
    `- Mỗi từ khóa CỰC NGẮN: tối đa ${MAX_WORDS} từ đếm theo dấu cách (ví dụ "a b c" là 3), ưu tiên 1 đến 2. Là danh từ thông dụng, người Việt nào cũng biết, không kèm tính từ hay giải thích.`,
    "- Từ khóa phải là thứ cụ thể: nhìn thấy, cầm nắm, ăn uống, ghé tới hoặc gặp được ngoài đời. Không dùng khái niệm trừu tượng, cảm xúc, hiện tượng chung chung.",
    `- Tên chủ đề tối đa ${MAX_WORDS} từ, là tên gọi thẳng của MỘT loại sự vật, đọc xong ai cũng biết đang nói về loại đồ, món, nơi chốn, con vật hay nghề gì. Không văn vẻ, ẩn dụ, không gọi theo tâm trạng, thời điểm hay tình huống.`,
    "- Độ rộng chủ đề vừa phải: kể được khoảng 10 đến 30 thứ quen thuộc thuộc loại đó, không rộng kiểu \"Đồ vật\", \"Cuộc sống\". Tự kiểm tra: câu \"[từ khóa] là một loại [chủ đề]\" phải đúng và tự nhiên với CẢ HAI từ. Không đạt thì đổi chủ đề hoặc đổi cặp từ.",
    "- Hai từ không đồng nghĩa, không chứa nhau, không phải tên riêng khó đoán.",
    "- Tránh các cặp kinh điển nhàm chán kiểu \"Phở - Bún\", \"Chó - Mèo\", \"Trà - Cà phê\".",
    "- Nội dung lành mạnh, không xúc phạm ai. Tên chủ đề không được chứa hay làm lộ hai từ khóa.",
    `DANH SÁCH CẤM (ĐÃ CHƠI): ${JSON.stringify(used)}. Tuyệt đối không dùng lại bất kỳ từ nào hoặc biến thể gần giống trong danh sách này.`,
    note || "",
    "Chỉ trả về duy nhất một JSON, không giải thích:",
    '{"topic": "Tên loại sự vật, ngắn và cụ thể", "civilianWord": "Từ cho Người Trung Thực", "impostorWord": "Từ cho Kẻ Gian Lận"}',
  ].filter(Boolean).join("\n");
}

async function post(url, headers, body) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30000);
  try {
    const res = await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctl.signal,
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* máy chủ trả về nội dung lạ */ }
    return { status: res.status, ok: res.ok, data, text };
  } catch (e) {
    if (e?.name === "AbortError") throw new FriendlyError("AI phản hồi quá lâu. Mạng có thể đang chập chờn, bạn thử lại nhé.", { next: true });
    throw new FriendlyError("Không gọi được máy chủ AI. Kiểm tra Wi-Fi hoặc 4G rồi thử lại.", { retry: true });
  } finally {
    clearTimeout(timer);
  }
}

function explainHttp(r, who) {
  const raw = r.text || "";
  if (/ACCESS_TOKEN_TYPE_UNSUPPORTED/.test(raw))
    return new FriendlyError("Google chưa chấp nhận key này. Hãy tạo key mới trong AI Studio, hoặc dùng key Groq (gsk_…).");
  if (r.status === 401 || /API_KEY_INVALID|invalid_api_key|API key expired/i.test(raw))
    return new FriendlyError(`API Key ${who} không đúng hoặc đã bị thu hồi. Hãy sao chép lại key rồi dán lần nữa.`);
  if (r.status === 403) return new FriendlyError(`Key ${who} chưa được cấp quyền, hoặc khu vực của bạn bị chặn. Thử key khác nhé.`, { next: true });
  if (r.status === 404 || /model_decommissioned|model_not_found/.test(raw)) return new FriendlyError(`${who} đã đổi model. Thử lại sau hoặc dùng key của bên còn lại.`, { next: true });
  if (r.status === 429) return new FriendlyError(`Key ${who} vừa hết lượt miễn phí. Đợi khoảng 1 phút rồi thử lại.`, { next: true });
  if (r.status >= 500) return new FriendlyError(`Máy chủ ${who} đang quá tải. Thử lại sau vài giây nhé.`, { next: true });
  return new FriendlyError(`${who} từ chối yêu cầu (mã ${r.status}). Thử lại nhé.`, { next: true });
}

async function askGroq(key, model, prompt) {
  const r = await post("https://api.groq.com/openai/v1/chat/completions", { Authorization: `Bearer ${key}` }, {
    model,
    messages: [{ role: "user", content: prompt }],
    temperature: 1.1,
    max_completion_tokens: 3000,
    response_format: { type: "json_object" },
    ...(model.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
  });
  if (!r.ok) throw explainHttp(r, "Groq");
  return r.data?.choices?.[0]?.message?.content;
}

async function askGemini(key, model, prompt) {
  // Key đi trong header để không lộ trên URL hay lịch sử truy cập.
  const r = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { "x-goog-api-key": key }, {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 1.1, responseMimeType: "application/json" },
  });
  if (!r.ok) throw explainHttp(r, "Gemini");
  return (r.data?.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
}

function parsePair(raw) {
  const m = String(raw || "").match(/\{[\s\S]*\}/);
  let o = null;
  try { o = JSON.parse(m?.[0]); } catch { return null; }
  const s = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 40) : "");
  const pair = { topic: s(o?.topic), civilianWord: s(o?.civilianWord), impostorWord: s(o?.impostorWord) };
  return pair.topic && pair.civilianWord && pair.impostorWord ? pair : null;
}

/** Chọn nguồn AI theo loại key. */
function pickAI(key) {
  const kind = detectKey(key);
  if (!kind) throw new FriendlyError(key ? "Không nhận ra loại key. Key Groq bắt đầu bằng gsk_, key Gemini bắt đầu bằng AIza hoặc AQ." : "Chưa có API Key. Dán key miễn phí của Groq hoặc Gemini để AI tạo từ khóa.");
  return {
    models: kind === "groq" ? GROQ_MODELS : GEMINI_MODELS,
    ask: (model, prompt) => (kind === "groq" ? askGroq : askGemini)(key.trim(), model, prompt),
  };
}

/** AI của Cloudflare, gọi từ máy chủ. ai là env.AI. count(usage): báo số token đã dùng. */
const askCloudflare = (ai, { max = 2000, count } = {}) => async (model, prompt) => {
  let r;
  try {
    r = await ai.run(model, {
      messages: [{ role: "user", content: prompt }],
      temperature: 1,
      max_completion_tokens: max,
      ...(model.includes("gpt-oss") ? { reasoning_effort: "low" } : { chat_template_kwargs: { enable_thinking: false } }),
    }, { signal: AbortSignal.timeout(25000) });
  } catch (e) {
    console.error(model, e);
    const why = `${e?.name} ${e?.message}`;
    if (/3036|4006|daily free|neurons/i.test(why)) throw new FriendlyError("Hết lượt AI miễn phí hôm nay.", { empty: true });
    throw new FriendlyError("AI đang bận. Bấm thử lại nhé.", { next: true });
  }
  count?.(r?.usage);
  const out = r?.choices?.[0]?.message?.content ?? r?.response ?? r?.output_text ?? r?.output?.flatMap((x) => x.content || []).map((x) => x.text || "").join("");
  return typeof out === "string" ? out : JSON.stringify(out || "");
};

/** Nhờ Claude trước nếu có (claude lấy từ claudeFor), không được thì nhờ AI của Cloudflare. Mỗi bên làm lại đề từ đầu. */
async function thinkBoth(claude, ai, max, task) {
  if (claude) try { return await think({ ...claude, ...task() }); } catch (e) { if (!(e instanceof FriendlyError)) console.error("claude", e); }
  return think({ models: CLOUDFLARE_MODELS, ask: askCloudflare(ai, { max }), ...task() });
}
/** used là các từ đã chơi, từ cũ tới mới. */
const makePair = (ai, { hint, used }, claude) => thinkBoth(claude, ai, 2000, () => pairTask({ hint, used, shown: 80 }));
/** Từ cho cả một ván vẽ, chỉ một lần gọi. n: xin chừng này từ, need: ít nhất phải có. */
const makeWords = (ai, task, claude) => thinkBoth(claude, ai, 3000, () => wordTask({ ...task, shown: 120 }));

/** Dùng key riêng của chủ phòng. */
async function generatePair({ hint, key, used, remember }) {
  const pair = await think({ ...pickAI(key), ...pairTask({ hint, used, shown: 400 }) });
  remember([...used, pair.civilianWord, pair.impostorWord]);
  return pair;
}
async function generateWords({ key, ...task }) { return think({ ...pickAI(key), ...wordTask({ ...task, shown: 200 }) }); }

/** Hai loại đề. build(note): lời nhờ AI; read(raw): { value } nếu dùng được, không thì { note } để nhắc AI ở lần sau. */
const pairTask = ({ hint, used, shown }) => ({
  build: (note) => buildPrompt({ hint, used: used.slice(-shown), note }),
  read(raw) {
    const pair = parsePair(raw);
    const problem = pair ? pairProblem(pair, used) : "Lần trước bạn trả về sai định dạng. Chỉ trả về JSON hợp lệ.";
    return problem ? { note: problem } : { value: pair };
  },
  tired: "AI chưa nghĩ ra cặp từ đủ mới và đủ ngắn. Bấm thử lại, hoặc đổi chủ đề gợi ý.",
});
function wordTask({ hint, fast, used, n, need, shown }) {
  const got = []; // gom qua các lần hỏi, thiếu bao nhiêu xin thêm bấy nhiêu
  return {
    build: (note) => buildWords({ hint, fast, used: [...used.slice(-shown), ...got], n: Math.max(6, n - got.length), note }),
    read(raw) {
      const m = String(raw || "").match(/\{[\s\S]*\}/);
      let list = null;
      try { list = JSON.parse(m?.[0]).words; } catch { /* sai định dạng */ }
      if (!Array.isArray(list)) return { note: "Lần trước bạn trả về sai định dạng. Chỉ trả về JSON hợp lệ." };
      got.push(...cleanWords(list, [...used, ...got]));
      return got.length >= need ? { value: got } : { note: "Nhiều từ vừa rồi quá dài, bị trùng hoặc có ký tự lạ. Hãy nghĩ các từ khác." };
    },
    tired: "AI chưa nghĩ đủ từ để vẽ. Bấm thử lại, hoặc đổi chủ đề gợi ý.",
  };
}
function buildWords({ hint, fast, used, n, note }) {
  return [
    `Bạn là người ra đề cho trò chơi vẽ và đoán bằng tiếng Việt: một người vẽ bằng ngón tay trên điện thoại trong ${fast ? "vài chục giây" : "khoảng một phút"}, những người khác nhìn hình đoán từ. Hãy nghĩ ra đúng ${n} từ.`,
    hint ? `CHỦ ĐỀ CHỦ PHÒNG YÊU CẦU: ${JSON.stringify(hint)}. Mọi từ phải thuộc hoặc gắn chặt với chủ đề này.`
      : `KHÔNG CÓ CHỦ ĐỀ: trải đều nhiều loại khác nhau. Lấy gợi hứng từ các bối cảnh: ${shuffle(ANGLES).slice(0, 8).join(", ")}. Mỗi bối cảnh vài từ, đừng dồn vào một loại.`,
    `ENTROPY SEED: ${Math.random()}. Dùng seed này để ra bộ từ khác hẳn mọi lần.`,
    "QUY TẮC VÀNG:",
    "- Từ phải VẼ RA ĐƯỢC và NHÌN HÌNH ĐOÁN ĐƯỢC: con vật, đồ vật, món ăn, cây cối, xe cộ, nơi chốn, nghề nghiệp, thời tiết, bộ phận cơ thể, hoặc một hành động dễ diễn tả bằng hình.",
    "- Không dùng khái niệm trừu tượng, cảm xúc khó vẽ, tên riêng, nhãn hiệu, từ chuyên môn, từ tiếng nước ngoài.",
    `- Mỗi từ tối đa ${MAX_WORDS} chữ đếm theo dấu cách và không quá 18 ký tự. Người Việt nào cũng biết. Viết thường, đúng dấu, không số, không dấu gạch, không giải thích. Gọi đúng như người Việt hay gọi, có loại từ nếu thường nói kèm.`,
    fast ? "- Thời gian rất ngắn: chỉ chọn từ vẽ được bằng vài nét đơn giản, nhìn là nhận ra ngay." : "- Trộn độ khó: khoảng một nửa rất dễ, một phần ba vừa, còn lại khó hơn chút như hành động hoặc cảnh.",
    "- Các từ khác hẳn nhau, không đồng nghĩa, không có hai từ vẽ ra giống hệt nhau.",
    "- Nội dung lành mạnh, không bạo lực, không nhạy cảm, không xúc phạm ai.",
    `DANH SÁCH CẤM (ĐÃ CHƠI): ${JSON.stringify(used)}. Không dùng lại từ nào trong danh sách này.`,
    note || "",
    "Chỉ trả về duy nhất một JSON, không giải thích:",
    '{"words": ["từ thứ nhất", "từ thứ hai"]}',
  ].filter(Boolean).join("\n");
}

/** Hỏi AI tới khi có kết quả dùng được, hoặc ném FriendlyError. Không có bộ từ dự phòng nào trong code. */
async function think({ models, ask, build, read, tired, tries = 6 }) {
  let mi = 0;
  let note = "";
  let last = null;
  for (let attempt = 0; attempt < tries && mi < models.length; attempt++) {
    try {
      const r = read(await ask(models[mi], build(note)));
      if (r.value) return r.value;
      note = "LƯU Ý: " + r.note;
      last = new FriendlyError(tired);
      if (attempt >= 3) mi++;
    } catch (e) {
      last = e instanceof FriendlyError ? e : new FriendlyError("Có lỗi lạ khi gọi AI. Thử lại nhé.");
      if (last.next) mi++;
      else if (last.retry && attempt < 2) await new Promise((r) => setTimeout(r, 1200));
      else throw last;
    }
  }
  throw last;
}

export { FriendlyError, askCloudflare, detectKey, generatePair, generateWords, makePair, makeWords };
