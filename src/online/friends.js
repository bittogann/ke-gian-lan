/*
 * NỀN ONLINE: bạn bè, ai đang online, và lời mời vào phòng.
 * Chỉ dành cho người có tài khoản. Người lạ chỉ gửi được lời xin kết bạn; mọi thứ khác cần cả hai bên đồng ý.
 */
import { gameOf } from "../game/games.js";
import { LOOK } from "./data.js";

const ASK = 0;
const FRIEND = 1;
const BLOCK = 2;
const TURNED_DOWN = 3; // người xin vẫn chỉ thấy "đang chờ"
const MAX_FRIENDS = 100;
const MAX_ASKS = 50;
const INVITE_MS = 5 * 60e3;
const HOME_MS = 150e3; // mở game mà chưa vào phòng: mỗi lần hỏi thăm giữ trạng thái online chừng này
const WRITE_MS = 60e3; // không ghi lại trạng thái dày hơn mức này, để tiết kiệm lượt ghi miễn phí
const ROOM_MS = 7 * 60e3; // phòng tự báo lại mỗi 5 phút
const HOUR = 3600e3;

/** Phòng báo ai vừa vào (here) và ai vừa ra (gone). */
async function markSeen(db, code, here, gone) {
  const now = Date.now();
  const jobs = [
    ...here.map((uid) => db.prepare("INSERT INTO seen (uid, until, room) VALUES (?1, ?2, ?3) ON CONFLICT (uid) DO UPDATE SET until = ?2, room = ?3").bind(uid, now + ROOM_MS, code)),
    // Người đó có thể đã sang phòng khác rồi: chỉ sửa nếu vẫn đang ghi là ở phòng này.
    ...gone.map((uid) => db.prepare("UPDATE seen SET until = ?, room = '' WHERE uid = ? AND room = ?").bind(now + WRITE_MS, uid, code)),
  ];
  if (jobs.length) await db.batch(jobs);
}

/** Trong số các tài khoản này có ai chặn uid, hoặc bị uid chặn không. */
async function blockedAmong(db, uid, ids) {
  if (!ids.length) return false;
  return !!(await db.prepare("SELECT 1 AS x FROM friends WHERE state = 2 AND ((a = ?1 AND b IN (SELECT value FROM json_each(?2))) OR (b = ?1 AND a IN (SELECT value FROM json_each(?2)))) LIMIT 1").bind(uid, JSON.stringify(ids)).first());
}

const dropUser = (db, uid) => [
  db.prepare("DELETE FROM friends WHERE a = ?1 OR b = ?1").bind(uid),
  db.prepare("DELETE FROM invites WHERE uid = ?1 OR by_uid = ?1").bind(uid),
  db.prepare("DELETE FROM seen WHERE uid = ?").bind(uid),
  db.prepare("DELETE FROM weeks WHERE uid = ?").bind(uid),
];
const tidyFriends = (db, now) => [
  db.prepare("DELETE FROM invites WHERE at < ?").bind(now - INVITE_MS),
  db.prepare("DELETE FROM seen WHERE until < ?").bind(now - HOUR),
];

/** tools: { Bad, say, need, limit, roomOf } của worker.js. */
function friendRoutes({ Bad, say, need, limit, roomOf }) {
  const readId = (v) => { if (typeof v !== "string" || !/^[0-9a-f]{16}$/.test(v)) throw new Bad(400, "Không tìm thấy người này."); return v; };
  const ties = async (db, me, id) => {
    const { results } = await db.prepare("SELECT a, state FROM friends WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)").bind(me, id).all();
    const of = (a) => results.find((r) => r.a === a)?.state;
    return { mine: of(me), theirs: of(id) };
  };
  const tally = async (db, me, state) => (await db.prepare("SELECT COUNT(*) AS n FROM friends WHERE a = ? AND state = ?").bind(me, state).first()).n;
  /** Chỉ thành bạn khi người kia thật sự đã xin; bấm hai lần hay hai máy cùng bấm cũng ra một kết quả. */
  const join = async (db, me, id) => {
    if ((await tally(db, me, FRIEND)) >= MAX_FRIENDS) throw new Bad(400, `Danh sách đã đủ ${MAX_FRIENDS} bạn. Hãy xóa bớt trước.`);
    if ((await tally(db, id, FRIEND)) >= MAX_FRIENDS) throw new Bad(400, "Danh sách bạn của người này đã đầy.");
    const now = Date.now();
    await db.batch([
      db.prepare("UPDATE friends SET state = 1, at = ? WHERE a = ? AND b = ? AND state IN (0, 3)").bind(now, id, me),
      db.prepare("INSERT INTO friends (a, b, state, at) SELECT b, a, 1, ?1 FROM friends WHERE a = ?2 AND b = ?3 AND state = 1 ON CONFLICT (a, b) DO UPDATE SET state = 1, at = ?1").bind(now, id, me),
    ]);
  };

  return {
    /** Danh sách đầy đủ, chỉ gọi khi đang mở bảng Bạn bè. */
    async "GET /api/friends"({ db, me }) {
      need(me);
      const now = Date.now();
      const [out, asks] = await db.batch([
        db.prepare(`SELECT f.state, u.id, u.name, ${LOOK("u")}, u.points, CASE WHEN f.state = 1 AND s.until > ?2 THEN CASE WHEN s.room <> '' THEN 'room' ELSE 'on' END ELSE '' END AS live
          FROM friends f JOIN users u ON u.id = f.b LEFT JOIN seen s ON s.uid = f.b WHERE f.a = ?1 ORDER BY live = '', u.name LIMIT 400`).bind(me.id, now),
        db.prepare(`SELECT u.id, u.name, ${LOOK("u")}, u.points FROM friends f JOIN users u ON u.id = f.a WHERE f.b = ? AND f.state = 0 AND u.banned < ? ORDER BY f.at DESC LIMIT 50`).bind(me.id, now),
      ]);
      const pick = (...states) => out.results.filter((r) => states.includes(r.state)).map(({ state, live, ...u }) => (state === FRIEND ? { ...u, live } : u));
      return say(200, { friends: pick(FRIEND), asks: asks.results, sent: pick(ASK, TURNED_DOWN), blocked: pick(BLOCK) });
    },
    /** Hỏi thăm định kỳ, phải thật nhẹ: có lời mời nào không, có ai xin kết bạn không. Kèm luôn việc báo mình đang online. */
    async "POST /api/friends/pulse"({ db, me }) {
      need(me);
      const now = Date.now();
      const [, inv, asks, any] = await db.batch([
        db.prepare(`INSERT INTO seen (uid, until) VALUES (?1, ?2) ON CONFLICT (uid) DO UPDATE SET until = ?2, room = ''
          WHERE seen.until < ?3 OR (seen.room = '' AND seen.until < ?2 - ${WRITE_MS})`).bind(me.id, now + HOME_MS, now),
        db.prepare(`SELECT i.by_uid AS id, i.code, i.game, i.at, u.name, ${LOOK("u")} FROM invites i JOIN friends f ON f.a = i.uid AND f.b = i.by_uid AND f.state = 1
          JOIN users u ON u.id = i.by_uid WHERE i.uid = ? AND i.at > ? AND u.banned < ? ORDER BY i.at DESC LIMIT 5`).bind(me.id, now - INVITE_MS, now),
        db.prepare("SELECT COUNT(*) AS n FROM (SELECT 1 FROM friends WHERE b = ? AND state = 0 LIMIT 50)").bind(me.id),
        db.prepare("SELECT 1 AS x FROM friends WHERE b = ? AND state = 1 LIMIT 1").bind(me.id),
      ]);
      return say(200, { invites: inv.results, asks: asks.results[0].n, friends: any.results.length });
    },
    /** Xin kết bạn: { user } là tên đăng nhập người kia đọc cho, hoặc { id } của người đang ngồi cùng phòng. */
    async "POST /api/friends/ask"({ db, me, body }) {
      need(me);
      await limit(db, `k|${me.id}`, 40, HOUR);
      const user = String(body.user || "").trim().toLowerCase();
      const t = body.id ? await db.prepare("SELECT id, name FROM users WHERE id = ?").bind(readId(body.id)).first()
        : /^[a-z0-9._]{3,20}$/.test(user) ? await db.prepare("SELECT id, name FROM users WHERE user = ?").bind(user).first() : null;
      if (!t) throw new Bad(404, "Không có tài khoản nào tên như vậy. Hãy hỏi lại tên đăng nhập của bạn mình.");
      if (t.id === me.id) throw new Bad(400, "Đây là tài khoản của chính bạn.");
      const { mine, theirs } = await ties(db, me.id, t.id);
      if (mine === FRIEND) return say(200, { name: t.name, state: "friend" });
      if (theirs === ASK || theirs === TURNED_DOWN) { await join(db, me.id, t.id); return say(200, { name: t.name, state: "friend" }); }
      if (mine === ASK || mine === TURNED_DOWN) return say(200, { name: t.name, state: "sent" });
      if ((await db.prepare("SELECT COUNT(*) AS n FROM friends WHERE a = ? AND state IN (0, 3)").bind(me.id).first()).n >= MAX_ASKS) throw new Bad(400, "Bạn đang chờ quá nhiều người trả lời. Hãy hủy bớt lời mời cũ.");
      // Đang bị người kia chặn: ghi như đã bị từ chối để họ không thấy, còn mình vẫn được trả lời y như thường.
      await db.prepare("INSERT INTO friends (a, b, state, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (a, b) DO UPDATE SET state = ?3, at = ?4").bind(me.id, t.id, theirs === BLOCK ? TURNED_DOWN : ASK, Date.now()).run();
      return say(200, { name: t.name, state: "sent" });
    },
    /** { id, action }: accept, decline, remove (xóa bạn hoặc rút lời xin), block, unblock. */
    async "POST /api/friends/act"({ db, me, body }) {
      need(me);
      const id = readId(body.id);
      if (id === me.id) throw new Bad(400, "Đây là tài khoản của chính bạn.");
      const cut = [
        db.prepare("DELETE FROM friends WHERE a = ? AND b = ? AND state <> 2").bind(id, me.id),
        db.prepare("DELETE FROM invites WHERE (uid = ?1 AND by_uid = ?2) OR (uid = ?2 AND by_uid = ?1)").bind(me.id, id),
      ];
      const run = {
        accept: async () => {
          const { mine, theirs } = await ties(db, me.id, id);
          if (mine === FRIEND) return;
          if (theirs !== ASK && theirs !== TURNED_DOWN) throw new Bad(404, "Lời mời này không còn nữa.");
          await join(db, me.id, id);
        },
        decline: () => db.prepare("UPDATE friends SET state = 3 WHERE a = ? AND b = ? AND state = 0").bind(id, me.id).run(),
        remove: async () => {
          const { mine } = await ties(db, me.id, id);
          if (mine === FRIEND) await db.batch([...cut, db.prepare("DELETE FROM friends WHERE a = ? AND b = ? AND state = 1").bind(me.id, id)]);
          else await db.prepare("DELETE FROM friends WHERE a = ? AND b = ? AND state IN (0, 3)").bind(me.id, id).run();
        },
        block: async () => {
          if (!(await db.prepare("SELECT 1 AS x FROM users WHERE id = ?").bind(id).first())) throw new Bad(404, "Người này không còn tài khoản.");
          if ((await tally(db, me.id, BLOCK)) >= 200) throw new Bad(400, "Danh sách chặn đã đầy.");
          await db.batch([...cut, db.prepare("INSERT INTO friends (a, b, state, at) VALUES (?1, ?2, 2, ?3) ON CONFLICT (a, b) DO UPDATE SET state = 2, at = ?3").bind(me.id, id, Date.now())]);
        },
        unblock: () => db.prepare("DELETE FROM friends WHERE a = ? AND b = ? AND state = 2").bind(me.id, id).run(),
      };
      if (!Object.hasOwn(run, body.action)) throw new Bad(400, "Không có thao tác này.");
      await run[body.action]();
      return say(200, {});
    },
    /** Mời một người bạn vào phòng mình đang ngồi: { id, code }. */
    async "POST /api/friends/invite"({ db, me, body, env }) {
      need(me);
      const id = readId(body.id);
      const code = String(body.code || "");
      if (!/^[A-Z0-9]{5}$/.test(code)) throw new Bad(400, "Mã phòng không hợp lệ.");
      await limit(db, `m|${me.id}`, 60, HOUR);
      if ((await ties(db, me.id, id)).mine !== FRIEND) throw new Bad(403, "Hai bạn chưa kết bạn với nhau.");
      const room = await roomOf(env, code).seated(me.id);
      if (!room) throw new Bad(403, "Bạn không còn ở trong phòng này.");
      if (room.full) throw new Bad(400, "Phòng đã đủ người.");
      await db.prepare("INSERT INTO invites (uid, by_uid, code, game, at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (uid, by_uid) DO UPDATE SET code = ?3, game = ?4, at = ?5")
        .bind(id, me.id, code, gameOf(room.game), Date.now()).run();
      return say(200, {});
    },
    /** Đã vào hoặc đã bỏ qua lời mời của { id }. */
    async "POST /api/friends/seen"({ db, me, body }) {
      await db.prepare("DELETE FROM invites WHERE uid = ? AND by_uid = ?").bind(need(me).id, readId(body.id)).run();
      return say(200, {});
    },
  };
}

export { blockedAmong, dropUser, friendRoutes, markSeen, tidyFriends };
