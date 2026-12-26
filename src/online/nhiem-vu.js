/*
 * NỀN ONLINE: điểm danh và nhiệm vụ ngày. Danh sách và số xu ở ../game/nhiem-vu.js.
 * Nhiệm vụ do award() trong data.js cộng tiến độ và trả xu ngay lúc ghi điểm. Ở đây chỉ để xem và điểm danh.
 */
import { QUESTS, STREAK, questsOf, streakAt } from "../game/nhiem-vu.js";
import { dayOf } from "./data.js";

/** at: ngày thứ mấy trong chuỗi, tính từ 0. ready: hôm nay chưa điểm danh. */
const checkIn = (me, day) => (me.in_day >= day ? { ready: false, at: (me.in_run - 1) % STREAK.length } : { ready: true, at: streakAt(day, me.in_day, me.in_run) });

/** tools: { Bad, say, need } của worker.js. */
function dailyRoutes({ Bad, say, need }) {
  const list = async (db, me, day) => {
    const { results } = await db.prepare("SELECT k, n FROM quests WHERE uid = ? AND day = ?").bind(me.id, day).all();
    return questsOf(day).map((k) => ({ k, n: Math.min(QUESTS[k].goal, results.find((r) => r.k === k)?.n || 0) }));
  };
  return {
    /** Khách cũng xem được hôm nay có nhiệm vụ gì. */
    async "GET /api/daily"({ db, me }) {
      const day = dayOf(Date.now());
      if (!me) return say(200, { quests: questsOf(day).map((k) => ({ k, n: 0 })), checkin: null });
      return say(200, { quests: await list(db, me, day), checkin: checkIn(me, day), coins: me.coins });
    },
    async "POST /api/daily"({ db, me }) {
      need(me);
      const day = dayOf(Date.now());
      const { ready, at } = checkIn(me, day);
      // Điều kiện in_day trong lệnh ghi giữ cho hai máy cùng bấm cũng chỉ nhận một lần.
      const r = ready && await db.prepare("UPDATE users SET coins = coins + ?1, in_day = ?2, in_run = ?3 WHERE id = ?4 AND in_day = ?5 RETURNING coins, in_day, in_run").bind(STREAK[at], day, at + 1, me.id, me.in_day).first();
      if (!r) throw new Bad(400, "Hôm nay bạn đã điểm danh rồi.");
      return say(200, { quests: await list(db, me, day), checkin: checkIn(r, day), coins: r.coins, got: STREAK[at] });
    },
  };
}

export { dailyRoutes };
