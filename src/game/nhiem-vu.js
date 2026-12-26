/*
 * Điểm danh và nhiệm vụ ngày. Giao diện và máy chủ dùng chung. Thêm nhiệm vụ: thêm vào QUESTS rồi ghi tên vào một nhóm trong POOLS.
 * Tiến độ chỉ được cộng khi ván đã kết thúc và vai đã công khai, nên không bao giờ làm lộ vai giữa ván.
 */

/** Xu của từng ngày điểm danh liên tiếp. Hết ngày cuối thì quay lại ngày đầu, bỏ một ngày cũng quay lại ngày đầu. */
const STREAK = [5, 5, 10, 10, 15, 15, 30];

/** of(x): một ván cộng thêm bao nhiêu. x: { game, role, won, hits: số lần góp phiếu loại đúng, alive: còn sống lúc hết ván, right: số hình đoán trúng, drew: số lượt đoán ra tranh mình vẽ }. */
const QUESTS = {
  choi2: { name: "Chơi xong 2 ván", goal: 2, coins: 10, of: () => 1 },
  choi3: { name: "Chơi xong 3 ván", goal: 3, coins: 15, of: () => 1 },
  song1: { name: "Sống tới cuối một ván", goal: 1, coins: 10, of: (x) => (x.alive ? 1 : 0) },
  thang1: { name: "Thắng một ván", goal: 1, coins: 10, of: (x) => (x.won ? 1 : 0) },
  thang2: { name: "Thắng 2 ván", goal: 2, coins: 20, of: (x) => (x.won ? 1 : 0) },
  bau1: { name: "Bầu trúng kẻ gian hoặc Sói", goal: 1, coins: 10, of: (x) => x.hits },
  bau3: { name: "Bầu trúng kẻ gian hoặc Sói 3 lần", goal: 3, coins: 20, of: (x) => x.hits },
  soi: { name: "Thắng một ván làm Sói", goal: 1, coins: 25, of: (x) => (x.won && x.role === "wolf" ? 1 : 0) },
  lang: { name: "Thắng một ván phe Dân Làng", goal: 1, coins: 20, of: (x) => (x.won && x.game === "wolf" && x.role !== "wolf" ? 1 : 0) },
  gian: { name: "Thắng một ván làm Kẻ Gian Lận", goal: 1, coins: 25, of: (x) => (x.won && x.role === "cheat" ? 1 : 0) },
  that: { name: "Thắng một ván làm Người Trung Thực", goal: 1, coins: 15, of: (x) => (x.won && x.role === "honest" ? 1 : 0) },
  doan: { name: "Đoán trúng 4 hình vẽ", goal: 4, coins: 15, of: (x) => x.right || 0 },
  ve: { name: "Vẽ cho 4 lượt người đoán ra", goal: 4, coins: 20, of: (x) => x.drew || 0 },
};
/** Mỗi ngày lấy một nhiệm vụ của mỗi nhóm, cả game giống nhau. Hai nhóm đầu làm được ở game nào cũng được; nhóm cuối đổi qua lại các game. */
const POOLS = [["choi2", "song1", "choi3"], ["thang1", "bau1", "thang2", "bau3"], ["soi", "that", "doan", "lang", "gian", "ve"]];
const questsOf = (day) => [POOLS[0][day % 3], POOLS[1][(day + Math.floor(day / 4)) % 4], POOLS[2][day % 6]];

/** Đang ở ngày thứ mấy của chuỗi (0 tới 6) nếu điểm danh hôm nay. inDay, inRun: lần điểm danh gần nhất. */
const streakAt = (day, inDay, inRun) => (inDay === day - 1 ? inRun % STREAK.length : 0);

export { QUESTS, STREAK, questsOf, streakAt };
