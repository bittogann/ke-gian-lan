/* NỀN ONLINE: các lệnh cơ sở dữ liệu mà phòng chơi cần. */
import { COINS } from "../game/config.js";

const GAME_GAP = 60e3; // không ai chơi xong hai ván trong một phút
const LIST_KEEP = 12 * 60e3; // tin treo quá lâu không làm mới là phòng đã mất

/** Tuần thứ mấy, đổi lúc 0 giờ thứ Hai giờ Việt Nam. */
const weekOf = (t) => Math.floor((t + 7 * 3600e3 + 3 * 86400e3) / (7 * 86400e3));

/** Đếm thêm một lượt cho khóa này. Trả về đã đếm được bao nhiêu trong khoảng thời gian ms. */
async function count(db, key, ms) {
  const now = Date.now();
  const r = await db.prepare("INSERT INTO tries (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT (k) DO UPDATE SET n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END RETURNING n")
    .bind(key, now + ms, now).first();
  return r.n;
}

/** Nhật ký chỉ ghi việc cần cho quản trị: không ghi nội dung chat, mật khẩu hay địa chỉ mạng. */
const log = (db, kind, who, target = "", detail = "") => db.prepare("INSERT INTO logs (at, kind, who, target, detail) VALUES (?, ?, ?, ?, ?)").bind(Date.now(), kind, who, target, detail);
const logError = (db, where, e) => log(db, "error", "", where, String(e?.message || e).slice(0, 200)).run().catch(() => {});

const profileOf = (db, id) => db.prepare("SELECT id, name, avatar, photo FROM users WHERE id = ? AND banned < ?").bind(id, Date.now()).first();

const list = (db, code, info) => db.prepare("INSERT INTO rooms (code, info, at) VALUES (?1, ?2, ?3) ON CONFLICT (code) DO UPDATE SET info = ?2, at = ?3").bind(code, info, Date.now()).run();
const forget = (db, code) => db.prepare("DELETE FROM rooms WHERE code = ?").bind(code).run();
async function openRooms(db) {
  const { results } = await db.prepare("SELECT code, info FROM rooms WHERE at > ? ORDER BY at DESC LIMIT 60").bind(Date.now() - LIST_KEEP).all();
  return results.map((x) => ({ code: x.code, ...JSON.parse(x.info) }));
}

/** Ngày thứ mấy, đổi lúc 0 giờ Việt Nam. */
const dayOf = (t) => Math.floor((t + 7 * 3600e3) / 86400e3);
/** Cộng điểm và xu một ván: rows là [[mã tài khoản, điểm, thắng, xu]]. Gọi lại nhiều lần vẫn chỉ cộng một lần. Trả về điểm và xu mới của từng người, got là xu vừa được. */
async function award(db, game, rows) {
  const now = Date.now();
  await db.batch([
    ...rows.map(([uid, gain, won, coins = 0]) => db.prepare("INSERT INTO reports (game, uid, hash, gain, won, at, coins) VALUES (?, ?, '', ?, ?, ?, ?) ON CONFLICT DO NOTHING").bind(game, uid, gain, won, now, coins)),
    // Xu theo đúng luật của điểm, cộng thêm mức tối đa mỗi ngày. Phải tính trước khi last_game bị đổi.
    db.prepare(`UPDATE reports SET coins = COALESCE((SELECT CASE WHEN u.last_game < ?2 - ${GAME_GAP} THEN MIN(reports.coins, MAX(0, ${COINS.day} - CASE WHEN u.coin_day = ?3 THEN u.coin_got ELSE 0 END)) ELSE 0 END
      FROM users u WHERE u.id = reports.uid), 0) WHERE game = ?1 AND done = 0`).bind(game, now, dayOf(now)),
    // Điểm tuần theo đúng luật của điểm mọi lúc, nên phải tính trước khi last_game bị đổi ở lệnh dưới.
    db.prepare(`INSERT INTO weeks (week, uid, points, games, wins) SELECT ?3, r.uid, r.gain, 1, r.won FROM reports r JOIN users u ON u.id = r.uid
      WHERE r.game = ?1 AND r.done = 0 AND u.last_game < ?2 - ${GAME_GAP}
      ON CONFLICT (week, uid) DO UPDATE SET points = points + excluded.points, games = games + 1, wins = wins + excluded.wins`).bind(game, now, weekOf(now)),
    db.prepare(`UPDATE users SET points = points + r.gain, wins = wins + r.won, games = games + 1, last_game = ?2, coins = users.coins + r.coins,
      coin_got = CASE WHEN coin_day = ?3 THEN coin_got ELSE 0 END + r.coins, coin_day = ?3
      FROM (SELECT uid, gain, won, coins FROM reports WHERE game = ?1 AND done = 0) AS r WHERE users.id = r.uid AND users.last_game < ?2 - ${GAME_GAP}`).bind(game, now, dayOf(now)),
    db.prepare("UPDATE reports SET done = 1 WHERE game = ?").bind(game),
  ]);
  const { results } = await db.prepare(`SELECT u.id, u.points, u.games, u.wins, u.coins, COALESCE(r.coins, 0) AS got FROM users u LEFT JOIN reports r ON r.game = ? AND r.uid = u.id WHERE u.id IN (${rows.map(() => "?").join()})`).bind(game, ...rows.map((r) => r[0])).all();
  return Object.fromEntries(results.map(({ id, ...s }) => [id, s]));
}

export { award, count, forget, list, log, logError, openRooms, profileOf, weekOf };
