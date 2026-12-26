/*
 * Bot học từ các ván đã chơi. Mỗi game có một bộ trọng số: dấu hiệu nào hay đi kèm kẻ gian. Hết ván, khi vai đã công khai, máy chủ so
 * dấu hiệu của từng người với vai thật rồi chỉnh trọng số một chút (hồi quy logistic). Ván sau, bot của mọi phòng dùng bộ mới.
 * Chỉ cất các con số này, không cất tên, tài khoản hay lời nhắn của ai.
 */
/** lech: gợi ý lệch từ; bo: bỏ lượt; im: ít nói; nham: bầu người tốt; trung: bầu trúng kẻ gian; vu: tố người tốt; benh: bênh kẻ gian; bi: bị nhiều người nghi. */
const START = {
  spy: { goc: -1, lech: 5, bo: 0.6, im: 0.3, nham: 0.5, trung: -1, vu: 0.4, benh: 0.6, bi: 0.6 },
  wolf: { goc: -0.9, lech: 0, bo: 0, im: 0.4, nham: 0.9, trung: -1.6, vu: 0.8, benh: 1.2, bi: 0.7 },
};
const LEVELS = { 1: [1.2, 3], 2: [2, 3], 3: [2, 3], 4: [1.4, 3], 5: [0.8, 3] }; // độ rõ của gợi ý: [số lần được yên, số lần dùng], khởi điểm coi như 3 lần
const FAR = 2.5; // không đi xa bộ khởi đầu quá chừng này, để một nhóm cố tình phá cũng không dạy hư được bot
const fresh = (game) => ({ n: 0, w: { ...START[game] }, muc: structuredClone(LEVELS) });

const sigmoid = (z) => 1 / (1 + Math.exp(-z));
const logit = (w, x) => Object.entries(x).reduce((s, [k, v]) => s + (w[k] || 0) * v, w.goc);

/** rows: [{ x: dấu hiệu, y: 1 nếu là kẻ gian, bot }]. levels: [{ lv, ok: gợi ý đó có được yên không }]. */
function learn(game, old, { rows, levels }) {
  const b = { ...fresh(game), ...old, w: { ...START[game], ...old?.w }, muc: { ...structuredClone(LEVELS), ...old?.muc } };
  for (const { x, y, bot } of rows) {
    const rate = bot ? 0.01 : 0.05; // học từ người thật là chính
    const miss = y - sigmoid(logit(b.w, x));
    for (const [k, v] of Object.entries({ goc: 1, ...x })) {
      const base = START[game][k];
      if (base === undefined || !v) continue;
      const next = b.w[k] + rate * (miss * v - 0.01 * (b.w[k] - base));
      b.w[k] = Math.round(Math.max(base - FAR, Math.min(base + FAR, next)) * 1e4) / 1e4;
    }
  }
  for (const { lv, ok } of levels) {
    const [s, n] = b.muc[lv] || [1, 2];
    b.muc[lv] = [s * 0.98 + (ok ? 1 : 0), n * 0.98 + 1].map((v) => Math.round(v * 100) / 100); // ván cũ phai dần
  }
  b.n++;
  return b;
}
/** Chọn độ rõ của gợi ý theo những gì từng có hiệu quả, vẫn thỉnh thoảng thử mức khác. */
function level(muc) {
  let best = 3; let top = -1;
  for (const [lv, [s, n]] of Object.entries(muc || LEVELS)) { const v = s / n + Math.random() * 0.9 / Math.sqrt(n); if (v > top) { top = v; best = Number(lv); } }
  return best;
}
export { START, fresh, learn, level, logit, sigmoid };
