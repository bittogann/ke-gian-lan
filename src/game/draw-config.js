/* Hằng số và hàm nhỏ của Họa Sĩ Tay Mơ. Giao diện và máy chủ dùng chung, nên không được đụng tới window hay mạng. */
import { hasBad } from "./filter.js";
import { MAX_WORDS, norm } from "./config.js";

const MIN_DRAW = 2; // số người tối thiểu
const MIN_RATE = 3; // Thi Vẽ cần thêm một người, để mỗi tranh có ít nhất hai người chấm
/** Hai chế độ: guess một người vẽ cả phòng đoán, rate cả phòng cùng vẽ một từ rồi chấm sao tranh của nhau. */
const MODES = { guess: "Đoán Tranh", rate: "Thi Vẽ" };
/** Nút chọn nhanh chủ đề. Chỉ là tên chủ đề gửi cho AI, từ để vẽ luôn do AI nghĩ. */
const TOPICS = ["Con vật", "Đồ ăn", "Đồ trong nhà", "Nghề nghiệp", "Thể thao", "Xe cộ", "Thiên nhiên", "Truyện cổ tích"];
const STARS = 5;
/** Giây của từng chặng. Thời gian vẽ chỉnh được trong phòng chờ. */
const DT = { pick: 15, show: 8, hang: 3, rate: 10, result: 12 };
const AWAY_MS = 12000; // người vẽ mất kết nối quá chừng này thì sang lượt người khác
const DRAW_SECONDS = [20, 30, 40, 60, 80, 100, 120, 180];
const FAST = 40; // vẽ trong chừng này giây trở xuống thì nhờ AI nghĩ từ thật dễ vẽ
const MAX_ROUNDS = 5;
const MAX_HINTS = 3;
const CHOICES = 3; // số từ người vẽ được chọn
const DRAW_DEFAULTS = { mode: "guess", rounds: 2, drawSec: 80, hints: 2, open: true };
const WORD_CHARS = 20;
const GUESS_CHARS = 40;
const GUESS_GAP = 500; // mỗi người cách nhau chừng này giữa hai lần đoán

/* ── Bảng vẽ ──
 * Tranh là danh sách nét, tọa độ nguyên trên khổ BOARD, nên máy nào cũng vẽ lại y hệt.
 * Nét bút: { s: [màu, cỡ], p: [x, y, x, y, …], e: 1 khi đã nhấc tay }. Đổ màu: { f: [x, y, màu] }.
 * Gói gửi đi là các thao tác nối vào danh sách đó, xem ink().
 */
const BOARD = { w: 1200, h: 1000 };
/** Màu đầu tiên là màu giấy, cục tẩy cũng dùng màu này. Chỉ thêm vào cuối, vì tranh lưu số thứ tự màu. */
const COLORS = ["#FFFFFF", "#0B0B0F", "#8B95A5", "#EF4444", "#F97316", "#FFD84D", "#22C55E", "#0B7A55", "#38BDF8", "#0A56C2", "#8B5CF6", "#F472B6", "#8A4B21", "#F7C9A3"];
const COLOR_NAMES = ["Trắng", "Đen", "Xám", "Đỏ", "Cam", "Vàng", "Xanh lá", "Xanh lá đậm", "Xanh da trời", "Xanh dương", "Tím", "Hồng", "Nâu", "Màu da"];
const SIZES = [10, 24, 52, 100]; // cỡ cuối dành cho cục tẩy
const INK_MAX = { ops: 500, fills: 40, nums: 24000 };

const inside = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const points = (p) => Array.isArray(p) && p.length > 0 && p.length <= 800 && p.length % 2 === 0 && p.every((v, i) => inside(v, i % 2 ? BOARD.h : BOARD.w));
const nums = (ops) => ops.reduce((n, o) => n + (o.p?.length || 0), 0);
/**
 * Nối một thao tác vào tranh: { s, p } nét mới, { m: [điểm] } kéo dài nét đang vẽ, { e: 1 } nhấc tay, { f } đổ màu, { u: 1 } bỏ nét cuối, { x: 1 } xóa hết.
 * Máy chủ và máy người chơi cùng chạy hàm này nên luôn giữ cùng một bức tranh. Trả về false nếu thao tác không hợp lệ hoặc tranh đã quá nặng.
 */
function ink(ops, op) {
  if (!op || typeof op !== "object") return false;
  const last = ops[ops.length - 1];
  if (op.x) { ops.length = 0; return true; }
  if (op.u) return !!ops.pop();
  if (op.e) { if (!last?.p || last.e) return false; last.e = 1; return true; }
  if (op.m) {
    if (!last?.p || last.e || !points(op.m) || nums(ops) + op.m.length > INK_MAX.nums) return false;
    last.p.push(...op.m);
    return true;
  }
  if (ops.length >= INK_MAX.ops) return false;
  if (op.f) {
    if (!Array.isArray(op.f) || !inside(op.f[0], BOARD.w - 1) || !inside(op.f[1], BOARD.h - 1) || !inside(op.f[2], COLORS.length - 1) || ops.filter((o) => o.f).length >= INK_MAX.fills) return false;
    ops.push({ f: op.f.slice(0, 3) });
    return true;
  }
  if (!Array.isArray(op.s) || !inside(op.s[0], COLORS.length - 1) || !inside(op.s[1], SIZES.length - 1) || !points(op.p) || nums(ops) + op.p.length > INK_MAX.nums) return false;
  ops.push({ s: op.s.slice(0, 2), p: [...op.p] });
  return true;
}

/* ── Từ để vẽ và lời đoán ── */

/** Lọc danh sách từ AI trả về: ngắn, chỉ có chữ, không tục, không trùng nhau và không trùng từ đã chơi. */
function cleanWords(list, used = []) {
  const seen = new Set(used.map(norm));
  return (Array.isArray(list) ? list : []).filter((w) => typeof w === "string").map((w) => w.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase()).filter((w) => {
    const k = norm(w);
    if (!/^\p{L}[\p{L} ]*$/u.test(w) || w.length < 2 || w.length > WORD_CHARS || w.split(" ").length > MAX_WORDS || hasBad(w) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// Loại từ đứng đầu, viết không dấu. Các chữ cùng nhóm coi như một: "trái cam" là "quả cam".
const KINDS = [["con"], ["cai", "chiec"], ["qua", "trai"], ["cay"], ["bong", "hoa"], ["ngoi", "can"], ["quyen", "cuon"]];
/** Bỏ dấu, và coi "mì" với "mỳ" là một. */
const plain = (text) => norm(text).replace(/y/g, "i");
const split = (text) => {
  const [first, ...rest] = norm(text).split(" ");
  const kind = rest.length ? KINDS.findIndex((g) => g.includes(first)) : -1;
  return { kind, core: plain(kind < 0 ? text : rest.join(" ")) };
};
/** Số chữ cái phải sửa để từ này thành từ kia. */
function gap(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/**
 * Lời đoán đúng tới đâu: "yes", "near" (gần đúng, hoặc có chứa đáp án), hay "".
 * Không xét dấu và hoa thường vì gõ dấu trên điện thoại chậm; thiếu hoặc thừa loại từ ("voi" và "con voi") vẫn là đúng.
 */
function judge(word, said) {
  const a = plain(word);
  const b = plain(said);
  if (!b) return "";
  const x = split(word);
  const y = split(said);
  if (norm(word) === norm(said) || (x.core === y.core && (x.kind === y.kind || x.kind < 0 || y.kind < 0))) return "yes";
  if (x.core === y.core || ` ${b} `.includes(` ${x.core} `)) return "near";
  const [p, q] = [x.core.replace(/ /g, ""), y.core.replace(/ /g, "")];
  if (a.replace(/ /g, "") === b.replace(/ /g, "")) return "yes";
  return p.length >= 3 && gap(p, q) <= (p.length >= 8 ? 2 : 1) ? "near" : "";
}
/** Ô chữ cho người đoán: "_" là chữ chưa lộ. shown: vị trí các chữ đã mở. */
const maskOf = (word, shown = []) => [...word].map((c, i) => (c === " " || shown.includes(i) ? c : "_")).join("");
/** Số chữ được mở cho từ này: từ ngắn thì mở ít hơn, để không lộ gần hết. */
const hintCount = (word, max) => Math.min(max, Math.floor([...word.replace(/ /g, "")].length / 3));

/** Số sao của một bức tranh. Từ 5 người chấm trở lên thì bỏ một điểm cao nhất và một điểm thấp nhất, để một người chấm ác ý không kéo lệch được. */
function average(stars) {
  const list = [...stars].sort((a, b) => a - b);
  const kept = list.length >= 5 ? list.slice(1, -1) : list;
  return kept.length ? kept.reduce((s, n) => s + n, 0) / kept.length : 0;
}
/** 4.25 thành "4,3". */
const starText = (n) => (Math.round(n * 10) / 10).toString().replace(".", ",");

/** Danh hiệu cuối ván. */
const DRAW_TITLES = {
  eye: { name: "Mắt Thần", say: (n) => `Đoán trúng ${n} hình` },
  flash: { name: "Nhanh Như Chớp", say: (n) => `Đoán ra đầu tiên ${n} lần` },
  master: { name: "Họa Sĩ Thật", say: (n) => `${n} lượt đoán ra tranh` },
  riddle: { name: "Nét Vẽ Bí Ẩn", say: (n) => (n > 1 ? `${n} tranh không ai hiểu` : "Có tranh không ai hiểu") },
  gold: { name: "Cây Cọ Vàng", say: (n) => `${n} lần có tranh đẹp nhất` },
  sweet: { name: "Dễ Tính", say: (n) => `Chấm trung bình ${starText(n)} sao` },
  strict: { name: "Khó Tính", say: (n) => `Chấm trung bình ${starText(n)} sao` },
};

export { AWAY_MS, BOARD, CHOICES, COLORS, COLOR_NAMES, DRAW_DEFAULTS, DRAW_SECONDS, DRAW_TITLES, DT, FAST, GUESS_CHARS, GUESS_GAP, INK_MAX, MAX_HINTS, MAX_ROUNDS, MIN_DRAW, MIN_RATE, MODES, SIZES, STARS, TOPICS, average, cleanWords, hintCount, ink, judge, maskOf, starText };
