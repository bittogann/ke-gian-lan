/*
 * NỀN ONLINE: quên mật khẩu. Người chơi gửi yêu cầu, quản trị tạo mã dùng một lần, người chơi nhập mã rồi tự đặt mật khẩu mới.
 * Không ai thấy mật khẩu của ai. Tài khoản quản trị không đi đường này: mật khẩu của nó đặt bằng ADMIN_PASSWORD.
 */
import { LOOK, log } from "./data.js";

const HOUR = 3600e3;
const CODE_MS = 24 * HOUR;
const ASK_MS = 7 * 24 * HOUR; // yêu cầu không ai xử lý thì tự xóa, kèm cách liên lạc
const MAX_ASKS = 3; // mỗi tài khoản; đủ để chủ thật vẫn gửi được khi có người khác xin trước
const MAX_OPEN = 300;
/** Bỏ các ký tự dễ nhìn nhầm: 0 O 1 I L. 8 ký tự là hơn 800 tỷ khả năng, nên không dò được. */
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LEN = 8;
function newResetCode() {
  let s = "";
  while (s.length < CODE_LEN) for (const x of crypto.getRandomValues(new Uint8Array(16))) if (x < 248 && s.length < CODE_LEN) s += LETTERS[x % 31]; // 248 = 31 x 8, để ký tự nào cũng ra đều nhau
  return s;
}

const tidyResets = (db, now) => db.prepare("DELETE FROM resets WHERE (code = '' AND at < ?1) OR (code <> '' AND until < ?2)").bind(now - ASK_MS, now);
const dropResets = (db, uid) => db.prepare("DELETE FROM resets WHERE uid = ?").bind(uid);
const openResets = async (db) => (await db.prepare("SELECT COUNT(*) AS n FROM resets WHERE code = '' AND at > ?").bind(Date.now() - ASK_MS).first()).n;

/** tools: đồ dùng chung của worker.js. */
function resetRoutes({ Bad, say, limit, boss, plain, before, sha, random, readUser, readKey, openSession, profile, bannedText }) {
  const hashCode = (uid, code) => sha(`kgl-reset|${uid}|${code}`);
  return {
    /** { user, contact }. Luôn trả lời giống nhau, để không ai dò được tên đăng nhập nào có thật. */
    async "POST /api/forgot"({ db, me, body, ip, ctx }) {
      const user = readUser(body.user);
      const contact = plain(body.contact, 80);
      if (contact.length < 5) throw new Bad(400, "Hãy ghi số Zalo hoặc Facebook để nhận mã.");
      await limit(db, `x|${ip}`, 20, HOUR);
      const now = Date.now();
      const proven = me?.user === user ? 1 : 0;
      const [, r] = await db.batch([
        tidyResets(db, now),
        db.prepare(`INSERT INTO resets (uid, contact, proven, at) SELECT u.id, ?2, ?3, ?4 FROM users u
          WHERE u.user = ?1 AND u.admin = 0 AND (?3 = 1 OR ((SELECT COUNT(*) FROM resets r WHERE r.uid = u.id) < ${MAX_ASKS} AND (SELECT COUNT(*) FROM resets) < ${MAX_OPEN}))
          ON CONFLICT (uid, contact) DO UPDATE SET at = excluded.at, proven = MAX(proven, excluded.proven)`).bind(user, contact, proven, now),
      ]);
      if (r.meta.changes) ctx.waitUntil(log(db, "reset", user, "", "Xin mã").run());
      return say(200, {});
    },
    /** { user, code, key }: đổi mật khẩu bằng mã, đăng xuất mọi máy khác rồi vào luôn. */
    async "POST /api/reset"({ db, body, ip }) {
      const user = readUser(body.user);
      const key = readKey(body.key);
      const code = String(body.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
      await limit(db, `p|${ip}|${user}`, 10, 15 * 60e3);
      await limit(db, `p|${ip}`, 100, 15 * 60e3);
      await limit(db, `p||${user}`, 2000, 24 * HOUR); // mức chung cho mọi mạng; để rộng, kẻo người lạ cố tình nhập sai làm chủ thật bị chặn
      const wrong = () => new Bad(400, "Mã không đúng hoặc đã hết hạn.");
      const u = await db.prepare("SELECT * FROM users WHERE user = ? AND admin = 0").bind(user).first();
      const hash = await hashCode(u?.id || "", code);
      const now = Date.now();
      const live = "EXISTS (SELECT 1 FROM resets WHERE uid = ?1 AND code = ?2 AND until > ?3)";
      if (!u || !(await db.prepare(`SELECT ${live} AS x`).bind(u.id, hash, now).first()).x) throw wrong();
      if (u.banned > now) throw new Bad(403, bannedText(u.banned));
      const salt = random(16);
      // Mã được kiểm lại ngay trong lúc đổi, nên hai máy cùng nhập một mã thì chỉ một máy được.
      const [r] = await db.batch([
        db.prepare(`UPDATE users SET salt = ?4, hash = ?5 WHERE id = ?1 AND ${live}`).bind(u.id, hash, now, salt, await sha(salt + key)),
        db.prepare(`DELETE FROM sessions WHERE uid = ?1 AND ${live}`).bind(u.id, hash, now),
        db.prepare(`DELETE FROM resets WHERE uid = ?1 AND ${live}`).bind(u.id, hash, now),
      ]);
      if (!r.meta.changes) throw wrong();
      await db.batch([db.prepare("DELETE FROM tries WHERE k IN (?, ?)").bind(`p|${ip}|${user}`, `l|${ip}|${user}`), log(db, "reset", user, "", "Đặt mật khẩu mới bằng mã")]);
      return say(200, profile(u), await openSession(db, u.id));
    },

    async "GET /api/admin/resets"({ db, me, url }) {
      boss(me);
      await tidyResets(db, Date.now()).run();
      const { results } = await db.prepare(`SELECT r.id, r.contact, r.proven, r.at, r.until, u.id AS uid, u.user, u.name, ${LOOK("u")}, u.photo, u.made, u.last_game, u.games, u.points, u.banned,
          (SELECT COUNT(*) FROM resets x WHERE x.uid = r.uid) AS total,
          (SELECT json_group_array(name) FROM (SELECT p.name FROM friends f JOIN users p ON p.id = f.b WHERE f.a = r.uid AND f.state = 1 ORDER BY f.at LIMIT 5)) AS pals
        FROM resets r JOIN users u ON u.id = r.uid WHERE r.id < ? ORDER BY r.id DESC LIMIT 20`).bind(before(url)).all();
      return say(200, { open: await openResets(db), rows: results.map((x) => ({ ...x, pals: JSON.parse(x.pals) })) });
    },
    /** { id } tạo mã cho một yêu cầu, { uid } tạo mã thẳng cho một người chơi, { id, drop: true } bỏ yêu cầu. Mã chỉ hiện đúng một lần này. */
    async "POST /api/admin/reset"({ db, me, body }) {
      boss(me);
      const ask = Number.isInteger(body.id) ? await db.prepare("SELECT id, uid FROM resets WHERE id = ?").bind(body.id).first() : null;
      if (body.id !== undefined && !ask) throw new Bad(404, "Yêu cầu này không còn nữa.");
      const u = await db.prepare("SELECT id, user, name, admin FROM users WHERE id = ?").bind(ask ? ask.uid : String(body.uid || "")).first();
      if (!u) throw new Bad(404, "Người này không có tài khoản hoặc tài khoản đã xóa.");
      if (u.admin) throw new Bad(403, "Mật khẩu quản trị chỉ đổi được bằng ADMIN_PASSWORD.");
      if (ask && body.drop === true) {
        await db.batch([db.prepare("DELETE FROM resets WHERE id = ?").bind(ask.id), log(db, "admin", me.user, u.user, "Bỏ yêu cầu đặt lại mật khẩu")]);
        return say(200, {});
      }
      const code = newResetCode();
      const hash = await hashCode(u.id, code);
      const until = Date.now() + CODE_MS;
      // Mỗi tài khoản chỉ có một mã còn hạn; các yêu cầu khác của tài khoản đó coi như xong.
      await db.batch([
        db.prepare("DELETE FROM resets WHERE uid = ? AND id <> ?").bind(u.id, ask?.id || 0),
        ask ? db.prepare("UPDATE resets SET code = ?, until = ? WHERE id = ?").bind(hash, until, ask.id)
          : db.prepare("INSERT INTO resets (uid, contact, at, code, until) VALUES (?, '', ?, ?, ?)").bind(u.id, Date.now(), hash, until),
        log(db, "admin", me.user, u.user, "Tạo mã đặt lại mật khẩu"),
      ]);
      return say(200, { code: `${code.slice(0, 4)}-${code.slice(4)}`, until, user: u.user, name: u.name });
    },
  };
}

export { dropResets, openResets, resetRoutes, tidyResets };
