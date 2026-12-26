/*
 * NỀN ONLINE: Chơi nhanh. Tìm một phòng công khai đang chờ người; không có thì mở một phòng công khai mới để người bấm sau vào cùng.
 * Danh sách trong bảng rooms có thể cũ vài giây, nên luôn hỏi lại chính phòng đó trước khi đưa người vào.
 */
import { newCode } from "../game/config.js";
import { blockedAmong } from "./friends.js";
import { forget, list, openRooms } from "./data.js";

const HOUR = 3600e3;
const LOOK = 8; // hỏi tối đa chừng này phòng mỗi lần

/** tools: { Bad, say, limit, roomOf } của worker.js. */
function quickRoutes({ Bad, say, limit, roomOf }) {
  /** Phòng này nhận được người này không. */
  const fits = async (db, env, me, code) => {
    const r = await roomOf(env, code).waiting(me?.id || "").catch(() => null);
    return !!r && !(me && (await blockedAmong(db, me.id, r.pids)));
  };
  return {
    /** { skip: [mã phòng vừa rời hoặc vừa vào hụt], settings }. Trả về { code, made: vừa mở phòng mới }. */
    async "POST /api/quick"({ db, body, ip, env, me }) {
      await limit(db, `q|${ip}`, 200, HOUR);
      const skip = (Array.isArray(body.skip) ? body.skip : []).slice(0, 20);
      const open = async () => (await openRooms(db)).filter((x) => !x.playing && !skip.includes(x.code));
      // Phòng đông người nhất trước, vì sắp đủ để bắt đầu.
      for (const x of (await open()).sort((a, b) => b.n - a.n).slice(0, LOOK)) if (await fits(db, env, me, x.code)) return say(200, { code: x.code, made: false });

      let code = "";
      for (let i = 0; i < 6 && !code; i++) { const c = newCode(); if (await roomOf(env, c).create(c, { open: true }, "spy")) code = c; }
      if (!code) throw new Bad(503, "Chưa mở được phòng. Hãy thử lại.");
      // Treo tin ngay, trước cả khi vào, để hai người bấm cùng lúc gặp được nhau: ai cũng chọn phòng treo sớm hơn mình, hoặc phòng đã có người ngồi.
      await list(db, code, JSON.stringify({ game: "spy", host: "người mới", avatar: 0, n: 0, playing: false }));
      const { results } = await db.prepare("SELECT code FROM rooms WHERE at > ?1 AND (at <= (SELECT at FROM rooms WHERE code = ?2) OR info ->> 'n' > 0) ORDER BY at, code LIMIT 20").bind(Date.now() - 10e3, code).all();
      for (const x of results) {
        if (x.code === code) continue;
        if (skip.includes(x.code) || !(await fits(db, env, me, x.code))) continue;
        await forget(db, code);
        return say(200, { code: x.code, made: false });
      }
      return say(200, { code, made: true });
    },
  };
}

export { quickRoutes };
