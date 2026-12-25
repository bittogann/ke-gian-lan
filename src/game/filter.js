/* Lọc lời xấu. */

// Chỉ gồm từ tục rõ ràng, so có dấu, để không chặn nhầm "lon", "các", "buổi", "óc chó"… Dùng chung cho giao diện và máy chủ.
const BAD_WORDS = ["địt", "đỵt", "djt", "đụ", "lồn", "l0n", "cặc", "kặc", "buồi", "đĩ", "đéo", "đm", "đmm", "đkm", "dkm", "dcm", "đcm", "vcl", "vkl", "clgt", "clm", "cmm", "đù má", "đù mẹ", "dit me", "djt me", "du ma", "đ mẹ", "mẹ mày", "má mày", "con điếm", "con đĩ", "chó đẻ", "hiếp dâm", "ấu dâm", "fuck", "fucking", "shit", "bitch", "cunt", "nigger", "nigga"];
// Bắt cả kiểu kéo dài chữ hoặc chèn dấu chấm: "địttt", "l.ồ.n".
const BAD_RE = new RegExp(`(^|[^\\p{L}\\p{N}])(${BAD_WORDS.map((w) => [...w].map((c) => (c === " " ? "\\s+" : `${c}+`)).join("[.*_\\-]*")).join("|")})(?![\\p{L}\\p{N}])`, "giu");
const censor = (text) => {
  const t = String(text ?? "").normalize("NFC");
  return t.replace(BAD_RE, (_, lead, word) => lead + "*".repeat(Math.min(5, [...word].length)));
};
const hasBad = (text) => censor(text) !== String(text ?? "").normalize("NFC");

export { censor, hasBad };
