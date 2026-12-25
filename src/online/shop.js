/*
 * NỀN ONLINE: ví xu, kho đồ và cửa hàng. Chỉ dành cho người có tài khoản. Xu chỉ có được khi chơi, không liên quan tiền thật.
 * Tên, giá và số cái mỗi gói nằm ở TOSSES trong ../game/config.js. Ném thì trừ kho qua việc "pay" trong ../game/jobs.js.
 * Kho và xu chỉ đổi ở đây, ở "pay" và ở award() trong data.js; máy người chơi chỉ được xem.
 */
import { GIFT, HAVE_MAX, TOSSES } from "../game/config.js";

const purse = async (db, uid) => {
  const [u, bag] = await db.batch([db.prepare("SELECT coins FROM users WHERE id = ?").bind(uid), db.prepare("SELECT k, n FROM items WHERE uid = ? AND n > 0").bind(uid)]);
  return { coins: u.results[0]?.coins || 0, items: Object.fromEntries(bag.results.map((x) => [x.k, x.n])) };
};
/** Quà cho tài khoản mới, bằng đúng phần tài khoản cũ nhận trong migrations/0007_xu.sql. */
const giveGift = (db, uid) => Object.entries(GIFT).map(([k, n]) => db.prepare("INSERT INTO items (uid, k, n) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").bind(uid, k, n));
const dropItems = (db, uid) => [db.prepare("DELETE FROM items WHERE uid = ?").bind(uid)];

/** tools: { Bad, say, need } của worker.js. */
function shopRoutes({ Bad, say, need }) {
  return {
    async "GET /api/shop"({ db, me }) { return say(200, await purse(db, need(me).id)); },
    /** Mua một gói: { k }. Trả về ví và kho mới. */
    async "POST /api/shop/buy"({ db, me, body }) {
      need(me);
      const k = String(body.k || "");
      const it = Object.hasOwn(TOSSES, k) ? TOSSES[k] : null;
      if (!it?.price) throw new Bad(400, "Cửa hàng không có món này.");
      const old = await purse(db, me.id);
      const full = (old.items[k] || 0) + it.pack > HAVE_MAX;
      // Hai lệnh nằm trong một giao dịch và cùng điều kiện đủ xu: hoặc vừa có hàng vừa trừ xu, hoặc không có gì xảy ra.
      const paid = full ? null : (await db.batch([
        db.prepare("INSERT INTO items (uid, k, n) SELECT id, ?2, ?3 FROM users WHERE id = ?1 AND coins >= ?4 ON CONFLICT (uid, k) DO UPDATE SET n = n + excluded.n").bind(me.id, k, it.pack, it.price),
        db.prepare("UPDATE users SET coins = coins - ?2 WHERE id = ?1 AND coins >= ?2 RETURNING coins").bind(me.id, it.price),
      ]))[1].results.length;
      const now = paid ? await purse(db, me.id) : old;
      if (!paid) throw new Bad(400, full ? `Mỗi món giữ tối đa ${HAVE_MAX} cái. Dùng bớt rồi mua tiếp nhé.` : "Bạn chưa đủ xu. Chơi thêm một ván nhé.");
      return say(200, now);
    },
  };
}

export { dropItems, giveGift, purse, shopRoutes };
