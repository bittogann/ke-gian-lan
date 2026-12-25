/* Hằng số và hàm nhỏ của Ma Sói. Giao diện và máy chủ dùng chung, nên không được đụng tới window hay mạng. */

const MIN_WOLF = 5; // số người tối thiểu
/** Giây của từng chặng. Đêm, tranh luận và bỏ phiếu chỉnh được trong phòng chờ. */
const WT = { reveal: 20, night: 30, witch: 20, dawn: 9, shot: 7, hunt: 20, resolve: 9 };
const NIGHT_SECONDS = [20, 30, 45, 60];
/** wolves: 0 là tự tính theo số người. */
const WOLF_DEFAULTS = { wolves: 0, minutes: 3, voteSec: 30, nightSec: WT.night, open: true, reveal: true, seer: true, guard: true, witch: true, hunter: true };
const SKIP = "skip"; // lá phiếu "không treo ai"

/**
 * Các vai. side: phe thắng cùng. min: từ mấy người mới có vai này. Thêm vai mới thì thêm vào đây, xử lý việc của vai trong wolf.js
 * và vẽ hình trong ui/vai.jsx.
 */
const ROLES = {
  wolf: { name: "Sói", side: "wolf", job: "Mỗi đêm cùng bầy chọn một người để cắn.", tip: "Ban ngày hãy giả làm dân làng." },
  villager: { name: "Dân Làng", side: "village", job: "Không có phép gì, chỉ có cái đầu và lá phiếu.", tip: "Nghe kỹ, hỏi nhiều, bầu cho đúng." },
  seer: { name: "Tiên Tri", side: "village", min: 5, job: "Mỗi đêm soi một người để biết họ có phải Sói không.", tip: "Đừng lộ mình quá sớm, Sói sẽ tìm bạn." },
  guard: { name: "Bảo Vệ", side: "village", min: 5, job: "Mỗi đêm che chở một người khỏi bị Sói cắn, kể cả chính mình.", tip: "Không được che cùng một người hai đêm liền." },
  witch: { name: "Phù Thủy", side: "village", min: 6, job: "Có một bình cứu người bị Sói cắn và một bình độc để giết một người.", tip: "Mỗi bình chỉ dùng được một lần trong cả ván." },
  hunter: { name: "Thợ Săn", side: "village", min: 7, job: "Khi chết được bắn một người chết theo.", tip: "Để dành nghi ngờ của bạn cho phát súng cuối." },
};
const SPECIALS = ["seer", "guard", "witch", "hunter"];
const SIDE_NAME = { wolf: "Phe Sói", village: "Phe Dân Làng" };

/** Nhiều Sói nhất mà bầy vẫn chưa thắng ngay sau đêm đầu. */
const maxWolves = (n) => Math.max(1, Math.min(4, Math.ceil((n - 1) / 2) - 1));
const usualWolves = (n) => (n <= 6 ? 1 : n <= 9 ? 2 : 3);
const wolfCount = (n, set) => Math.min(maxWolves(n), set.wolves || usualWolves(n));
const hasRole = (role, n, set) => !!set[role] && n >= ROLES[role].min;
/** Số lá của từng vai cho n người: { wolf: 2, seer: 1, … }. */
function deckOf(n, set) {
  const deck = { wolf: wolfCount(n, set) };
  let left = n - deck.wolf;
  SPECIALS.forEach((k) => { if (left > 0 && hasRole(k, n, set)) { deck[k] = 1; left--; } });
  if (left > 0) deck.villager = left;
  return deck;
}

/** Danh hiệu cuối ván. */
const WOLF_TITLES = {
  savior: { name: "Cứu Tinh", say: (n) => `Cứu được ${n} mạng` },
  detective: { name: "Thám Tử", say: (n) => `Bầu trúng Sói ${n} lần` },
  hunch: { name: "Linh Cảm", say: (n) => `Đêm nghi trúng ${n} lần` },
  actor: { name: "Diễn Sâu", say: (n) => `Sói thoát ${n} lần bầu` },
  framed: { name: "Oan Ức", say: (n) => `Vô tội, ${n} phiếu` },
  lost: { name: "Lạc Hướng", say: (n) => `Bầu nhầm ${n} lần` },
};

export { MIN_WOLF, WT, NIGHT_SECONDS, WOLF_DEFAULTS, SKIP, ROLES, SPECIALS, SIDE_NAME, WOLF_TITLES, maxWolves, usualWolves, wolfCount, hasRole, deckOf };
