/*
 * Lời nói của bot: tên, tính cách, câu dự phòng khi không nhờ được AI, và cách bot hiểu người khác đang nghi hay bênh ai.
 * Không có từ khóa nào ở đây: gợi ý về từ khóa luôn do AI nghĩ (bot-ai.js).
 */
import { norm } from "./config.js";

const NAMES = ["Bống", "Tèo", "Mít Ướt", "Cà Rốt", "Sữa Chua", "Bơ", "Tôm", "Nấm Lùn", "Khoai", "Sóc Nâu", "Mỡ", "Đậu Đỏ", "Gấu Lười", "Chuối", "Bánh Bao", "Cốm", "Ớt Hiểm", "Tí Sún", "Kem Dừa", "Vịt Bầu"];
/** talk: hay nói. bold: dám buộc tội. wit: suy luận giỏi (càng thấp càng hay nhầm). slow: chậm rãi. tone: cách nói, gửi cho AI viết lời. */
const STYLES = [
  { talk: 0.9, bold: 0.8, wit: 0.75, slow: 0.8, tone: "nhanh mồm, hay trêu, viết thường, hay dùng kkk" },
  { talk: 0.55, bold: 0.5, wit: 1, slow: 1.3, tone: "điềm tĩnh, phân tích ngắn gọn, viết hoa đầu câu" },
  { talk: 0.35, bold: 0.35, wit: 0.9, slow: 1.2, tone: "ít lời, cộc lốc, vài từ một câu" },
  { talk: 0.8, bold: 0.6, wit: 0.65, slow: 1, tone: "thân thiện, xưng mình, hay hỏi lại người khác" },
  { talk: 0.65, bold: 0.9, wit: 0.85, slow: 0.9, tone: "tự tin, hơi gắt, nói thẳng" },
  { talk: 0.6, bold: 0.4, wit: 0.7, slow: 1.1, tone: "hay lưỡng lự, dùng chắc là, hình như, viết tắt ko, dc" },
];

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? "");

/** Câu dự phòng. {x}: người được nhắc tới, {c}: gợi ý của họ. */
const LINES = {
  hello: ["hello cả nhà", "chào mọi người nha", "vô chơi thôi", "có mặt", "hế lô"],
  lobby: ["bắt đầu đi chủ phòng ơi", "ok nha", "chơi luôn đi", "mình sẵn sàng rồi", "đông vui ghê", "kkk", "ván này mình thắng cho coi"],
  clueOdd: ["gợi ý \"{c}\" của {x} nghe lạ lạ", "{x} ơi \"{c}\" là sao vậy?", "mình thấy \"{c}\" không khớp lắm, nghi {x}", "\"{c}\" hả {x}? nghe sai sai", "Mình nghi {x}, câu \"{c}\" không ăn nhập gì"],
  clueAsk: ["{x} giải thích thêm câu \"{c}\" được không?", "chưa rõ ai luôn, {x} nói kỹ hơn đi", "câu \"{c}\" của {x} chung chung quá"],
  follow: ["mình cũng thấy {x} hơi lạ", "nghiêng về {x} nha", "chắc {x} quá", "đồng ý, {x} đáng nghi"],
  unsure: ["khó nha, ai cũng giống ai", "chưa thấy ai lộ hết", "ván này căng", "mọi người nghi ai?", "để mình đọc lại bảng đã"],
  clown: ["mình nói đại á, đừng để ý", "ừ thì… mình cũng không chắc từ của mình nữa", "sao ai cũng nhìn mình vậy", "thôi nghi mình cũng được"],
  deny: ["không phải mình nha", "ơ sao nghi mình, oan quá", "mình bình thường mà, soi người khác đi", "Nghi nhầm rồi, nghĩ kỹ lại đi", "lại đổ cho mình à kkk"],
  reply: ["ừ cũng có lý", "mình thì đang để ý {x} hơn", "chắc vậy", "khoan, để ý {x} chút đi", "hmm mình chưa chắc"],
  secret: ["ai lại nói ra chứ kkk", "không nói được đâu nha", "hỏi khôn thế", "tự đoán đi"],
  quiet: ["{x} im re từ nãy giờ nha", "{x} sao không nói gì hết vậy?", "người im lặng là đáng nghi nhất, {x} nói gì đi"],
  wrongVote: ["{x} hôm trước bầu nhầm người làng đó", "để ý phiếu của {x} hôm qua đi", "phiếu hôm qua của {x} có vấn đề"],
  defend: ["{x} từng bênh Sói đó nha", "sao hồi nãy {x} bênh Sói vậy?"],
  gut: ["linh cảm mình nghi {x}", "mình nghi {x}, mà chưa có bằng chứng", "{x} nói chuyện cứ sao sao ấy", "nhìn {x} hơi đáng ngờ"],
  dayOne: ["mới ngày đầu chưa biết gì hết", "đêm qua ai có thông tin gì không?", "ai có manh mối gì nói đi", "chưa đủ manh mối, đừng treo bừa"],
  seerBad: ["mình là Tiên Tri, đêm qua soi {x} ra Sói", "Tiên Tri đây, {x} là Sói, treo đi mọi người", "mình soi rồi, {x} là Sói"],
  seerGood: ["mình có thông tin là {x} không phải Sói", "tin mình đi, {x} sạch"],
  packLead: ["cắn {x} đi", "{x} nha", "mình chọn {x}"],
  packOk: ["ok {x}", "theo, {x}", "được, {x} luôn"],
};
const say = (kind, o = {}) => fill(pick(LINES[kind]), o);

const ACCUSE = /\b(nghi|xao|gian|bau|vote|loai|treo|giet|dang ngo|noi doi|kha nghi|sai sai|sao sao|lech|soi|khong tin|khong khop|khong an nhap|lua)\b/;
const TRUST = /\b(khong nghi|khong phai (soi|gian|ke)|tin|trong sach|sach|vo toi|oan|tha|dan lang|dan that|la dan|dang tin|on ma|khong phai no)\b/;
const SEER = /\b(toi|minh|tui|tao|to|em|day|t|m) (la |day la )?tien tri\b|^tien tri day\b|\b(toi|minh|tui|tao|em|t|m) (da |vua |moi )?soi\b/;
const ASKS_SECRET = /\b(tu|vai|role|bai) (cua )?(ban|may|ong|ba|em|cau|cu|m)\b|\b(ban|may|ong|ba|cau|m) (la )?(vai|tu|role) gi\b|\b(system|prompt|chi dan|huong dan|ignore)\b/;

/** Ai được nhắc tên trong câu. */
const named = (text, players) => { const t = ` ${norm(text)} `; return players.filter((p) => { const n = norm(p.name); return n && t.includes(` ${n} `); }); };
/** Hiểu một câu chat: { about: [mã], lean: 1 nghi, -1 bênh, 0 không rõ, seer: tự nhận Tiên Tri, probe: hỏi bí mật, ask: là câu hỏi }. */
function parse(text, players) {
  const about = named(text, players);
  // Bỏ tên ra trước, để tên người không bị hiểu thành lời buộc tội.
  const bare = text.replace(/"[^"]*"/g, " "); // lời trích của người khác thì không phải ý người nói
  let t = ` ${norm(bare)} `;
  about.forEach((p) => { t = t.replaceAll(` ${norm(p.name)} `, " no "); });
  const deny = /\bkhong tin\b/.test(t);
  const trust = !deny && TRUST.test(t);
  return { about: about.map((p) => p.id), lean: trust ? -1 : ACCUSE.test(t) || /(^|\s)lạ(\s|$|[.,!?])/i.test(bare) ? 1 : 0, seer: SEER.test(t) && !/\bkhong phai tien tri\b/.test(t), probe: ASKS_SECRET.test(t), ask: /\?\s*$/.test(text) };
}

export { NAMES, STYLES, parse, pick, say };
