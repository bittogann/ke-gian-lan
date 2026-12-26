/* NỀN ONLINE: các lệnh cơ sở dữ liệu mà phòng chơi cần. */
import { COINS } from "../game/config.js";
import { QUESTS, questsOf } from "../game/nhiem-vu.js";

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

const profileOf = (db, id) => db.prepare("SELECT id, name, avatar, photo, worn FROM users WHERE id = ? AND banned < ?").bind(id, Date.now()).first();

/** Nhân vật kèm đồ đang đeo, cho các danh sách ngoài phòng: "3" hoặc "3::non-la.kinh-ram". Face trong ui/chung.jsx đọc dạng này. */
const LOOK = (t) => `CASE WHEN ${t}.worn = '' THEN ${t}.avatar ELSE ${t}.avatar || '::' || ${t}.worn END AS avatar`;

const list = (db, code, info) => db.prepare("INSERT INTO rooms (code, info, at) VALUES (?1, ?2, ?3) ON CONFLICT (code) DO UPDATE SET info = ?2, at = ?3").bind(code, info, Date.now()).run();
const forget = (db, code) => db.prepare("DELETE FROM rooms WHERE code = ?").bind(code).run();
async function openRooms(db) {
  const { results } = await db.prepare("SELECT code, info FROM rooms WHERE at > ? ORDER BY at DESC LIMIT 60").bind(Date.now() - LIST_KEEP).all();
  return results.map((x) => ({ code: x.code, ...JSON.parse(x.info) }));
}

/** Ngày thứ mấy, đổi lúc 0 giờ Việt Nam. */
const dayOf = (t) => Math.floor((t + 7 * 3600e3) / 86400e3);
/** Cộng điểm và xu một ván: rows là [[mã tài khoản, điểm, thắng, xu, việc đã làm trong ván hoặc null]]. Gọi lại nhiều lần vẫn chỉ cộng một lần.
 * Trả về điểm và xu mới của từng người, got là xu của ván, quests là các nhiệm vụ vừa xong. Xu nhiệm vụ không tính vào mức tối đa mỗi ngày. */
async function award(db, game, rows) {
  const now = Date.now();
  const day = dayOf(now);
  const steps = rows.flatMap(([uid, , , , x]) => (x ? questsOf(day).map((k) => ({ u: uid, k, n: QUESTS[k].of(x), g: QUESTS[k].goal, c: QUESTS[k].coins })).filter((s) => s.n > 0) : []));
  const due = "day = ?2 AND n >= goal AND paid = '' AND uid IN (SELECT uid FROM reports WHERE game = ?1)";
  await db.batch([
    ...rows.map(([uid, gain, won, coins = 0]) => db.prepare("INSERT INTO reports (game, uid, hash, gain, won, at, coins) VALUES (?, ?, '', ?, ?, ?, ?) ON CONFLICT DO NOTHING").bind(game, uid, gain, won, now, coins)),
    // Xu theo đúng luật của điểm, cộng thêm mức tối đa mỗi ngày. Phải tính trước khi last_game bị đổi.
    db.prepare(`UPDATE reports SET coins = COALESCE((SELECT CASE WHEN u.last_game < ?2 - ${GAME_GAP} THEN MIN(reports.coins, MAX(0, ${COINS.day} - CASE WHEN u.coin_day = ?3 THEN u.coin_got ELSE 0 END)) ELSE 0 END
      FROM users u WHERE u.id = reports.uid), 0) WHERE game = ?1 AND done = 0`).bind(game, now, day),
    // Điểm tuần theo đúng luật của điểm mọi lúc, nên phải tính trước khi last_game bị đổi ở lệnh dưới.
    db.prepare(`INSERT INTO weeks (week, uid, points, games, wins) SELECT ?3, r.uid, r.gain, 1, r.won FROM reports r JOIN users u ON u.id = r.uid
      WHERE r.game = ?1 AND r.done = 0 AND u.last_game < ?2 - ${GAME_GAP}
      ON CONFLICT (week, uid) DO UPDATE SET points = points + excluded.points, games = games + 1, wins = wins + excluded.wins`).bind(game, now, weekOf(now)),
    // Nhiệm vụ ngày cũng theo luật đó. Đủ thì trả xu ngay, cột paid giữ cho mỗi nhiệm vụ chỉ trả một lần.
    ...(steps.length ? [
      db.prepare(`INSERT INTO quests (uid, day, k, n, goal, coins) SELECT u.id, ?3, j.value ->> 'k', j.value ->> 'n', j.value ->> 'g', j.value ->> 'c'
        FROM json_each(?4) j JOIN reports r ON r.game = ?1 AND r.uid = j.value ->> 'u' JOIN users u ON u.id = r.uid WHERE r.done = 0 AND u.last_game < ?2 - ${GAME_GAP}
        ON CONFLICT (uid, day, k) DO UPDATE SET n = n + excluded.n`).bind(game, now, day, JSON.stringify(steps)),
      db.prepare(`UPDATE users SET coins = coins + (SELECT SUM(coins) FROM quests WHERE uid = users.id AND ${due}) WHERE id IN (SELECT uid FROM quests WHERE ${due})`).bind(game, day),
      db.prepare(`UPDATE quests SET paid = ?1 WHERE ${due}`).bind(game, day),
    ] : []),
    db.prepare(`UPDATE users SET points = points + r.gain, wins = wins + r.won, games = games + 1, last_game = ?2, coins = users.coins + r.coins,
      coin_got = CASE WHEN coin_day = ?3 THEN coin_got ELSE 0 END + r.coins, coin_day = ?3
      FROM (SELECT uid, gain, won, coins FROM reports WHERE game = ?1 AND done = 0) AS r WHERE users.id = r.uid AND users.last_game < ?2 - ${GAME_GAP}`).bind(game, now, day),
    db.prepare("UPDATE reports SET done = 1 WHERE game = ?").bind(game),
  ]);
  const { results } = await db.prepare(`SELECT u.id, u.points, u.games, u.wins, u.coins, COALESCE(r.coins, 0) AS got FROM users u LEFT JOIN reports r ON r.game = ? AND r.uid = u.id WHERE u.id IN (${rows.map(() => "?").join()})`).bind(game, ...rows.map((r) => r[0])).all();
  const done = steps.length ? (await db.prepare("SELECT uid, k FROM quests WHERE day = ? AND paid = ?").bind(day, game).all()).results : [];
  return Object.fromEntries(results.map(({ id, ...s }) => [id, { ...s, quests: done.filter((q) => q.uid === id).map((q) => q.k) }]));
}

export { LOOK, award, count, dayOf, forget, list, log, logError, openRooms, profileOf, weekOf };
