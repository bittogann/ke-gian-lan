/*
 * NỀN ONLINE: ví xu, kho đồ, đồ trang trí và cửa hàng. Chỉ dành cho người có tài khoản. Xu chỉ có được khi chơi, không liên quan tiền thật.
 * Tên, giá và số cái mỗi gói nằm ở TOSSES trong ../game/config.js. Ném thì trừ kho qua việc "pay" trong ../game/jobs.js.
 * Đồ trang trí ở DECOR trong ../game/trang-tri.js: mua một lần, nằm chung bảng items với n = 1; đang đeo món nào thì ghi ở cột worn.
 * Quản trị tặng hoặc trừ xu cũng ở đây, ghi ở bảng gifts; không tính vào mức xu tối đa mỗi ngày, không đụng tới điểm.
 * Kho và xu chỉ đổi ở đây, ở "pay", ở award() trong data.js và lúc điểm danh; máy người chơi chỉ được xem.
 */
import { GIFT, HAVE_MAX, TOSSES } from "../game/config.js";
import { DECOR, isDecor, wearText } from "../game/trang-tri.js";
import { dayOf } from "./data.js";

const purse = async (db, uid) => {
  const [u, bag] = await db.batch([db.prepare("SELECT coins, worn, in_day FROM users WHERE id = ?").bind(uid), db.prepare("SELECT k, n FROM items WHERE uid = ? AND n > 0").bind(uid)]);
  const me = u.results[0];
  // checkin: hôm nay còn điểm danh được, để màn hình chính nhắc.
  return { coins: me?.coins || 0, worn: me?.worn || "", checkin: !!me && me.in_day < dayOf(Date.now()), items: Object.fromEntries(bag.results.map((x) => [x.k, x.n])) };
};
/** Quà cho tài khoản mới, bằng đúng phần tài khoản cũ nhận trong migrations/0007_xu.sql. */
const giveGift = (db, uid) => Object.entries(GIFT).map(([k, n]) => db.prepare("INSERT INTO items (uid, k, n) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").bind(uid, k, n));
const dropItems = (db, uid) => ["items", "quests", "gifts"].map((t) => db.prepare(`DELETE FROM ${t} WHERE uid = ?`).bind(uid));

/** Mua một món trang trí rồi đeo luôn. Món đã có thì không trừ xu lần nữa, dù bấm dồn dập hay bấm từ hai máy. */
async function buyDecor(db, me, k, Bad) {
  const { price } = DECOR[k];
  // Cả ba lệnh nằm trong một giao dịch: giữ chỗ bằng n = -1 nếu đủ xu và chưa có, trừ xu, rồi mới thành hàng thật.
  const got = (await db.batch([
    db.prepare("INSERT INTO items (uid, k, n) SELECT id, ?2, -1 FROM users WHERE id = ?1 AND coins >= ?3 ON CONFLICT (uid, k) DO NOTHING").bind(me.id, k, price),
    db.prepare("UPDATE users SET coins = coins - ?3, worn = ?4 WHERE id = ?1 AND EXISTS (SELECT 1 FROM items WHERE uid = ?1 AND k = ?2 AND n = -1)").bind(me.id, k, price, wearText(me.worn, k, true)),
    db.prepare("UPDATE items SET n = 1 WHERE uid = ? AND k = ? AND n = -1 RETURNING n").bind(me.id, k),
  ]))[2].results.length;
  const now = await purse(db, me.id);
  if (!got && !now.items[k]) throw new Bad(400, "Bạn chưa đủ xu. Chơi thêm một ván hoặc làm nhiệm vụ nhé.");
  return now;
}

const GRANT_MAX = 100000; // mỗi lần tặng hoặc trừ
const tidyGifts = (db, now) => db.prepare("DELETE FROM gifts WHERE at < ?").bind(now - 90 * 86400e3);
/** Xu quản trị vừa tặng mà người này chưa được báo. Chỉ trả về một lần. */
const newGift = async (db, uid) => (await db.prepare("UPDATE gifts SET seen = 1 WHERE uid = ? AND seen = 0 RETURNING n").bind(uid).all()).results.reduce((sum, x) => sum + x.n, 0);

/** tools: { Bad, say, need, boss } của worker.js. */
function shopRoutes({ Bad, say, need, boss }) {
  return {
    /** gift: số xu quản trị mới tặng, có thì màn hình báo. */
    async "GET /api/shop"({ db, me }) { const gift = await newGift(db, need(me).id); return say(200, { ...(await purse(db, me.id)), ...(gift > 0 && { gift }) }); },
    /** Quản trị: { id, uid, n }. n âm là trừ, trừ tới 0 thì dừng. Trả về số xu thật sự đã đổi và số xu hiện có. Gửi lại cùng id thì chỉ trả về kết quả cũ. */
    async "POST /api/admin/coins"({ db, me, body }) {
      boss(me);
      const { id, n } = body;
      const uid = String(body.uid || "");
      if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) throw new Bad(400, "Yêu cầu không hợp lệ.");
      if (!Number.isInteger(n) || !n || Math.abs(n) > GRANT_MAX) throw new Bad(400, "Số xu phải từ 1 tới 100.000.");
      const dots = (x) => `replace(printf('%,d', ${x}), ',', '.')`;
      // Cả năm lệnh nằm trong một giao dịch, và chỉ có tác dụng khi dòng gifts còn done = 0.
      const r = (await db.batch([
        db.prepare("INSERT INTO gifts (id, uid, n, at, seen) SELECT ?1, id, MAX(?3, -coins), ?4, ?5 FROM users WHERE id = ?2 AND (?3 > 0 OR coins > 0) ON CONFLICT (id) DO NOTHING").bind(id, uid, n, Date.now(), uid === me.id ? 1 : 0),
        db.prepare("UPDATE users SET coins = coins + g.n FROM (SELECT uid, n FROM gifts WHERE id = ? AND done = 0) AS g WHERE users.id = g.uid").bind(id),
        db.prepare(`INSERT INTO logs (at, kind, who, target, detail) SELECT g.at, 'coins', ?2, u.user, CASE WHEN g.n > 0 THEN 'Tặng ' ELSE 'Trừ ' END || ${dots("abs(g.n)")} || ' xu, còn ' || ${dots("u.coins")} || ' xu'
          FROM gifts g JOIN users u ON u.id = g.uid WHERE g.id = ?1 AND g.done = 0`).bind(id, me.user),
        db.prepare("UPDATE gifts SET done = 1 WHERE id = ?").bind(id),
        db.prepare("SELECT g.n, u.coins FROM gifts g JOIN users u ON u.id = g.uid WHERE g.id = ? AND g.uid = ?").bind(id, uid),
      ]))[4].results[0];
      if (r) return say(200, r);
      if (await db.prepare("SELECT 1 AS x FROM users WHERE id = ?").bind(uid).first()) throw new Bad(400, "Người này không còn xu để trừ.");
      throw new Bad(404, "Người này không có tài khoản hoặc tài khoản đã xóa.");
    },
    /** Mua một gói: { k }. Trả về ví và kho mới. */
    async "POST /api/shop/buy"({ db, me, body }) {
      need(me);
      const k = String(body.k || "");
      if (isDecor(k)) return say(200, await buyDecor(db, me, k, Bad));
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
    /** Đeo hoặc tháo một món đã mua: { k, on }. */
    async "POST /api/shop/wear"({ db, me, body }) {
      need(me);
      if (!isDecor(body.k) || !(await db.prepare("SELECT 1 AS x FROM items WHERE uid = ? AND k = ? AND n > 0").bind(me.id, body.k).first())) throw new Bad(400, "Bạn chưa có món này.");
      await db.prepare("UPDATE users SET worn = ? WHERE id = ?").bind(wearText(me.worn, body.k, body.on === true), me.id).run();
      return say(200, await purse(db, me.id));
    },
  };
}

export { dropItems, giveGift, purse, shopRoutes, tidyGifts };
