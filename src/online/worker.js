/**
 * NỀN ONLINE: cửa vào của máy chủ. Trang game, tài khoản, xếp hạng, quản trị, và chuyển người chơi tới đúng phòng.
 * Mỗi phòng chơi là một Room (room.js).
 */

import { hasBad } from "../game/filter.js";
import { newCode } from "../game/config.js";
import { BUILD } from "./build.js";
import { ready } from "./bang.js";
import { LOOK, count, dayOf, log, logError, openRooms, weekOf } from "./data.js";
import { dropUser, friendRoutes, tidyFriends } from "./friends.js";
import { dropItems, giveGift, shopRoutes, tidyGifts } from "./shop.js";
import { dailyRoutes } from "./nhiem-vu.js";
import { quickRoutes } from "./choi-nhanh.js";
import { aiRoutes } from "./claude.js";
import { dropResets, openResets, resetRoutes, tidyResets } from "./mat-khau.js";

export { Room } from "./room.js";

const DAY = 86400e3;
const SESSION_DAYS = 60;
const MAX_BODY = 48000;

class Bad extends Error { constructor(status, message, more) { super(message); this.status = status; this.more = more; } }
const say = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });
const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const random = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

const readUser = (v) => { const s = String(v || "").trim().toLowerCase(); if (!/^[a-z0-9._]{3,20}$/.test(s)) throw new Bad(400, "Tên đăng nhập không hợp lệ."); return s; };
/** Máy người chơi đã băm chậm mật khẩu thành 64 ký tự hex; mật khẩu gốc không rời khỏi máy họ. */
const readKey = (v) => { if (typeof v !== "string" || !/^[0-9a-f]{64}$/.test(v)) throw new Bad(400, "Dữ liệu đăng nhập không hợp lệ."); return v; };
const readName = (v) => { const n = String(v || "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim().split(/\s+/).slice(0, 3).join(" ").slice(0, 20).trim(); if (!n) throw new Bad(400, "Tên không được để trống."); if (hasBad(n)) throw new Bad(400, "Tên có từ không phù hợp. Hãy chọn tên khác."); return n; };
const readPhoto = (v) => { if (!v) return ""; if (typeof v !== "string" || v.length > 32000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v)) throw new Bad(400, "Ảnh không hợp lệ."); return v; };
const readAvatar = (v) => { const n = Math.trunc(Number(v)); return n >= 0 && n < 12 ? n : 0; };

const profile = (u) => ({ id: u.id, user: u.user, name: u.name, avatar: u.avatar, photo: u.photo, worn: u.worn, points: u.points, games: u.games, wins: u.wins, admin: !!u.admin });
const cookie = (token, age) => `kgl=${token}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;

const FOREVER = 9e15;
const bannedText = (t) => (t >= FOREVER ? "Tài khoản này đã bị khóa." : `Tài khoản này bị khóa tới ${new Date(t + 7 * 3600e3).toISOString().replace(/^\d+-(\d+)-(\d+)T(\d+:\d+).*$/, "$3 ngày $2/$1")}.`);

/** Đếm một lần thử. Vượt mức thì chặn tới khi hết hạn. */
async function limit(db, key, max, ms) {
  const n = await count(db, key, ms);
  if (n === max + 1) await log(db, "block", "", key.split("|")[2] || "", { r: "tạo tài khoản", l: "đăng nhập", f: "gửi báo cáo", c: "mở phòng", k: "xin kết bạn", m: "mời bạn", q: "chơi nhanh", x: "xin mã đặt lại mật khẩu", p: "nhập mã đặt lại mật khẩu" }[key[0]]).run();
  if (n > max) throw new Bad(429, "Thử quá nhiều lần. Hãy đợi ít phút rồi làm lại.");
}

async function openSession(db, uid) {
  const token = random(32);
  await db.prepare("INSERT INTO sessions (token, uid, until) VALUES (?, ?, ?)").bind(await sha(token), uid, Date.now() + SESSION_DAYS * DAY).run();
  return { "set-cookie": cookie(token, SESSION_DAYS * 86400) };
}
async function whoami(req, db) {
  const token = /(?:^|;\s*)kgl=([0-9a-f]{64})/.exec(req.headers.get("cookie") || "")?.[1];
  if (!token) return null;
  const t = await sha(token);
  const u = await db.prepare("SELECT u.*, s.token AS t FROM sessions s JOIN users u ON u.id = s.uid WHERE s.token = ?1 AND s.until > ?2 AND u.banned < ?2").bind(t, Date.now()).first();
  return u || null;
}
const checkKey = async (u, key) => same(await sha(u.salt + key), u.hash);

/**
 * Tạo tài khoản quản trị từ khóa bí mật ADMIN_PASSWORD đặt trên Cloudflare. Mỗi giá trị của khóa chỉ dùng được một lần:
 * lần đăng nhập đầu tiên bằng đúng mật khẩu đó sẽ tạo tài khoản. Quên mật khẩu thì đặt khóa thành giá trị mới rồi đăng nhập lại.
 */
async function openAdmin(db, env, u, key, proof) {
  const pass = String(env.ADMIN_PASSWORD || "").trim().normalize("NFC");
  if (pass.length < 8) return u;
  const secret = await sha(`kgl-setup|${env.ADMIN_USER}|${pass}`);
  const used = await sha(secret);
  if (u?.setup === used) return u;
  // Trình duyệt chỉ gửi bằng chứng này khi được hỏi, và chỉ cho tên quản trị.
  if (typeof proof !== "string") throw new Bad(401, "Sai tên đăng nhập hoặc mật khẩu.", { setup: true });
  if (!same(proof, secret)) return u;
  const salt = random(16);
  await db.batch([
    db.prepare(`INSERT INTO users (id, user, salt, hash, name, admin, setup, made) VALUES (?1, ?2, ?3, ?4, 'Quản trị', 1, ?5, ?6)
      ON CONFLICT (user) DO UPDATE SET salt = ?3, hash = ?4, admin = 1, setup = ?5, banned = 0`).bind(random(8), env.ADMIN_USER, salt, await sha(salt + key), used, Date.now()),
    db.prepare("DELETE FROM sessions WHERE uid = (SELECT id FROM users WHERE user = ?)").bind(env.ADMIN_USER),
    log(db, "admin", env.ADMIN_USER, env.ADMIN_USER, "Đặt mật khẩu quản trị"),
  ]);
  return db.prepare("SELECT * FROM users WHERE user = ?").bind(env.ADMIN_USER).first();
}

const routes = {
  async "POST /api/register"({ db, body, ip, env }) {
    const user = readUser(body.user);
    if (user === env.ADMIN_USER || /admin|quan.?tri/.test(user) || hasBad(user.replace(/[._]/g, " "))) throw new Bad(409, "Không dùng được tên đăng nhập này. Hãy chọn tên khác.");
    const key = readKey(body.key);
    const name = readName(body.name || user);
    // Cả nhóm bạn thường chung một mạng wifi nên mức này để rộng.
    await limit(db, `r|${ip}`, 30, 3600e3);
    const salt = random(16);
    const id = random(8);
    const r = await db.prepare("INSERT INTO users (id, user, salt, hash, name, avatar, made) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (user) DO NOTHING")
      .bind(id, user, salt, await sha(salt + key), name, readAvatar(body.avatar), Date.now()).run();
    if (!r.meta.changes) throw new Bad(409, "Tên đăng nhập này đã có người dùng. Hãy chọn tên khác.");
    const [{ results: [u] }] = await db.batch([db.prepare("SELECT * FROM users WHERE id = ?").bind(id), log(db, "register", user), ...giveGift(db, id)]);
    return say(200, profile(u), await openSession(db, id));
  },
  async "POST /api/login"({ db, body, ip, env }) {
    const user = readUser(body.user);
    const key = readKey(body.key);
    await limit(db, `l|${ip}|${user}`, 10, 15 * 60e3);
    await limit(db, `l|${ip}`, 100, 15 * 60e3);
    let u = await db.prepare("SELECT * FROM users WHERE user = ?").bind(user).first();
    if (user === env.ADMIN_USER && !(u && (await checkKey(u, key)))) u = await openAdmin(db, env, u, key, body.proof);
    if (!u || !(await checkKey(u, key))) throw new Bad(401, "Sai tên đăng nhập hoặc mật khẩu.");
    if (u.banned > Date.now()) throw new Bad(403, bannedText(u.banned));
    await db.batch([db.prepare("DELETE FROM tries WHERE k = ?").bind(`l|${ip}|${user}`), dropResets(db, u.id), ...(u.admin ? [log(db, "admin_login", user)] : [])]);
    return say(200, profile(u), await openSession(db, u.id));
  },
  async "POST /api/logout"({ db, me }) {
    if (me) await db.prepare("DELETE FROM sessions WHERE token = ?").bind(me.t).run();
    return say(200, {}, { "set-cookie": cookie("", 0) });
  },
  async "GET /api/me"({ db, me }) {
    need(me);
    // Quản trị thấy ngay ở nút Quản trị có bao nhiêu việc đang chờ.
    const todo = me.admin ? (await openResets(db)) + (await db.prepare("SELECT COUNT(*) AS n FROM (SELECT 1 FROM flags WHERE done = 0 LIMIT 999)").first()).n : undefined;
    return say(200, { ...profile(me), todo });
  },
  async "PUT /api/me"({ db, me, body }) {
    need(me);
    const next = { ...me, name: readName(body.name), avatar: readAvatar(body.avatar), photo: readPhoto(body.photo) };
    await db.prepare("UPDATE users SET name = ?, avatar = ?, photo = ? WHERE id = ?").bind(next.name, next.avatar, next.photo, me.id).run();
    return say(200, profile(next));
  },
  async "POST /api/password"({ db, me, body, ip }) {
    need(me);
    const key = readKey(body.key);
    await limit(db, `l|${ip}|${me.user}`, 10, 15 * 60e3);
    if (!(await checkKey(me, readKey(body.old)))) throw new Bad(401, "Mật khẩu hiện tại chưa đúng.");
    const salt = random(16);
    // Đổi mật khẩu thì mọi máy khác bị đăng xuất.
    await db.batch([
      db.prepare("UPDATE users SET salt = ?, hash = ? WHERE id = ?").bind(salt, await sha(salt + key), me.id),
      db.prepare("DELETE FROM sessions WHERE uid = ? AND token <> ?").bind(me.id, me.t),
      db.prepare("DELETE FROM tries WHERE k = ?").bind(`l|${ip}|${me.user}`),
      dropResets(db, me.id),
      log(db, "password", me.user),
    ]);
    return say(200, {});
  },
  async "POST /api/delete"({ db, me, body, ip }) {
    need(me);
    if (me.admin) throw new Bad(400, "Không xóa được tài khoản quản trị.");
    await limit(db, `l|${ip}|${me.user}`, 10, 15 * 60e3);
    if (!(await checkKey(me, readKey(body.key)))) throw new Bad(401, "Mật khẩu chưa đúng.");
    await db.batch([
      db.prepare("DELETE FROM sessions WHERE uid = ?").bind(me.id),
      db.prepare("DELETE FROM reports WHERE uid = ?").bind(me.id),
      db.prepare("UPDATE flags SET photo = '' WHERE uid = ?").bind(me.id),
      ...dropUser(db, me.id),
      ...dropItems(db, me.id),
      db.prepare("DELETE FROM vo WHERE uid = ?").bind(me.id),
      dropResets(db, me.id),
      db.prepare("DELETE FROM users WHERE id = ?").bind(me.id),
      log(db, "delete", me.user),
    ]);
    return say(200, {}, { "set-cookie": cookie("", 0) });
  },
  async "GET /api/top"({ db, me, url }) {
    const by = url.searchParams.get("by") === "games" ? "games" : "points";
    if (url.searchParams.get("in") === "week") return say(200, await weekTop(db, me, by));
    const { results } = await db.prepare(`SELECT id, name, ${LOOK("users")}, points, games, wins FROM users WHERE games > 0 ORDER BY ${by} DESC, wins DESC LIMIT 50`).all();
    let place = 0;
    if (me?.games) place = 1 + (await db.prepare(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM users WHERE ${by} > ? LIMIT 999)`).bind(me[by]).first()).n;
    return say(200, { rows: results, me: me ? { ...profile(me), photo: "", place } : null });
  },
  async "GET /api/build"() { return say(200, { build: BUILD }); },
  async "GET /api/rooms"({ db }) { return say(200, { rows: await openRooms(db) }); },
  /** Mở phòng: { settings, game }. Trả về mã phòng còn trống. */
  async "POST /api/rooms"({ db, body, ip, env, ctx }) {
    await limit(db, `c|${ip}`, 200, 3600e3);
    ctx.waitUntil(tidy(db).catch((e) => logError(db, "tidy", e)));
    for (let i = 0; i < 6; i++) {
      const code = newCode();
      if (await roomOf(env, code).create(code, body.settings, body.game)) return say(200, { code });
    }
    throw new Bad(503, "Chưa mở được phòng. Hãy thử lại.");
  },
  /** Báo cáo một người chơi; khách cũng báo được. */
  async "POST /api/report"({ db, me, body, ip }) {
    const reason = String(body.reason || "");
    const room = String(body.room || "");
    if (!Object.hasOwn(REASONS, reason) || !/^[A-Za-z0-9]{4,24}$/.test(room)) throw new Bad(400, "Báo cáo không hợp lệ.");
    await limit(db, `f|${ip}`, 30, 3600e3);
    const uid = /^[0-9a-f]{16}$/.test(body.pid) ? body.pid : "";
    if (me && uid === me.id) throw new Bad(400, "Bạn không thể tự báo cáo mình.");
    const target = uid ? await db.prepare("SELECT id, user, name, photo FROM users WHERE id = ?").bind(uid).first() : null;
    const name = plain(target?.name || body.name, 20) || "Không rõ";
    const lines = (Array.isArray(body.lines) ? body.lines : []).slice(-10).map((l) => plain(l, 160)).filter(Boolean);
    const once = await sha([me?.id || ip, target?.id || name, room, reason].join("|"));
    const r = await db.prepare("INSERT INTO flags (at, once, by_user, uid, name, reason, note, lines, photo, room) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (once) DO NOTHING")
      .bind(Date.now(), once, me?.user || "", target?.id || "", name, reason, plain(body.note, 200), JSON.stringify(lines), reason === "photo" ? target?.photo || "" : "", room).run();
    if (r.meta.changes) await log(db, "report", me?.user || "khách", target?.user || name, REASONS[reason]).run();
    return say(200, {});
  },

  /* Quản trị: máy chủ tự kiểm quyền ở từng lệnh, không tin vào giao diện. */
  async "GET /api/admin/flags"({ db, me, url }) {
    boss(me);
    const done = url.searchParams.get("done") === "1" ? 1 : 0;
    const { results } = await db.prepare(`SELECT f.*, u.user, u.name AS now, u.photo AS face, u.avatar, u.banned, u.points,
        (SELECT COUNT(*) FROM flags x WHERE x.uid = f.uid AND f.uid <> '') AS total
      FROM flags f LEFT JOIN users u ON u.id = f.uid AND f.uid <> '' WHERE f.done = ? AND f.id < ? ORDER BY f.id DESC LIMIT 20`).bind(done, before(url)).all();
    const open = await db.prepare("SELECT COUNT(*) AS n FROM (SELECT 1 FROM flags WHERE done = 0 LIMIT 999)").first();
    return say(200, { open: open.n, rows: results.map(({ once, ...f }) => ({ ...f, lines: JSON.parse(f.lines) })) });
  },
  async "GET /api/admin/users"({ db, me, url }) {
    boss(me);
    const q = plain(url.searchParams.get("q"), 20).replace(/[%_\\]/g, "\\$&");
    const locked = url.searchParams.get("locked") === "1";
    const { results } = await db.prepare(`SELECT id, user, name, avatar, photo, points, games, wins, coins, banned, admin, made FROM users
      WHERE (user LIKE ?1 ESCAPE '\\' OR name LIKE ?1 ESCAPE '\\') ${locked ? "AND banned > ?2" : "AND ?2 > 0"} ORDER BY made DESC LIMIT 30`).bind(`%${q}%`, Date.now()).all();
    return say(200, { rows: results });
  },
  async "GET /api/admin/logs"({ db, me, url }) {
    boss(me);
    const kind = plain(url.searchParams.get("kind"), 20);
    const { results } = await db.prepare(`SELECT * FROM logs WHERE id < ?1 ${kind ? "AND kind = ?2" : "AND ?2 = ''"} ORDER BY id DESC LIMIT 50`).bind(before(url), kind).all();
    return say(200, { rows: results });
  },
  /** { flag?, uid?, action, days? } */
  async "POST /api/admin/act"({ db, me, body }) {
    boss(me);
    const now = Date.now();
    const action = String(body.action || "");
    const flag = Number.isInteger(body.flag) ? await db.prepare("SELECT id, uid, name FROM flags WHERE id = ?").bind(body.flag).first() : null;
    const uid = flag ? flag.uid : String(body.uid || "");
    const close = (result) => (flag ? [db.prepare("UPDATE flags SET done = 1, result = ?, closed_by = ?, closed_at = ? WHERE id = ?").bind(result, me.user, now, flag.id)] : []);
    if (action === "dismiss") {
      if (!flag) throw new Bad(400, "Không tìm thấy báo cáo.");
      await db.batch([...close("Bỏ qua"), log(db, "admin", me.user, flag.name, "Bỏ qua báo cáo")]);
      return say(200, { result: "Bỏ qua" });
    }
    const t = uid ? await db.prepare("SELECT id, user, admin FROM users WHERE id = ?").bind(uid).first() : null;
    if (!t) throw new Bad(404, "Người này không có tài khoản hoặc tài khoản đã xóa.");
    if (t.admin) throw new Bad(403, "Không xử lý được tài khoản quản trị.");
    const set = (sql, ...v) => db.prepare(`UPDATE users SET ${sql} WHERE id = ?`).bind(...v, t.id);
    const days = [1, 7, 30].includes(body.days) ? body.days : 0;
    const [result, jobs] = {
      photo: () => ["Xóa ảnh", [set("photo = ''")]],
      name: () => ["Đổi tên", [set("name = ?", `Người chơi ${1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000)}`)]],
      points: () => ["Xóa điểm", [set("points = 0, games = 0, wins = 0"), db.prepare("DELETE FROM weeks WHERE uid = ?").bind(t.id), db.prepare("DELETE FROM vo WHERE uid = ?").bind(t.id)]],
      ban: () => [days ? `Khóa ${days} ngày` : "Khóa vĩnh viễn", [set("banned = ?", days ? now + days * DAY : FOREVER), db.prepare("DELETE FROM sessions WHERE uid = ?").bind(t.id)]],
      unban: () => ["Mở khóa", [set("banned = 0")]],
    }[action]?.() || [];
    if (!result) throw new Bad(400, "Không có thao tác này.");
    // Đã khóa thì mọi báo cáo đang chờ về người đó coi như xong.
    const rest = action === "ban" ? [db.prepare("UPDATE flags SET done = 1, result = ?, closed_by = ?, closed_at = ? WHERE uid = ? AND done = 0").bind(result, me.user, now, t.id)] : close(result);
    await db.batch([...jobs, ...rest, log(db, "admin", me.user, t.user, result)]);
    return say(200, { result });
  },
};
/** Bảng của tuần này, bắt đầu lại từ 0 mỗi thứ Hai, kèm người đứng đầu tuần trước. */
async function weekTop(db, me, by) {
  const week = weekOf(Date.now());
  const board = (w, n) => db.prepare(`SELECT u.id, u.name, ${LOOK("u")}, u.points AS total, w.points, w.games, w.wins FROM weeks w JOIN users u ON u.id = w.uid
    WHERE w.week = ? ORDER BY w.${by} DESC, w.wins DESC LIMIT ${n}`).bind(w);
  const [rows, last, own] = await db.batch([board(week, 50), board(week - 1, 1), db.prepare("SELECT points, games, wins FROM weeks WHERE week = ? AND uid = ?").bind(week, me?.id || "")]);
  const mine = own.results[0];
  const place = mine ? 1 + (await db.prepare(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM weeks WHERE week = ? AND ${by} > ? LIMIT 999)`).bind(week, mine[by]).first()).n : 0;
  return { rows: rows.results, last: last.results[0] || null, me: me ? { ...profile(me), photo: "", place, week: mine || { points: 0, games: 0, wins: 0 } } : null };
}
const REASONS = { chat: "Lời lẽ xúc phạm", photo: "Ảnh không phù hợp", name: "Tên không phù hợp", draw: "Vẽ hoặc viết bậy", cheat: "Phá ván hoặc gian lận", other: "Lý do khác" };
/** Mỗi ngày dọn một lần phiên hết hạn, kết quả cũ và bộ đếm, nhân lúc có người mở phòng. */
async function tidy(db) {
  const now = Date.now();
  const first = await db.prepare("INSERT INTO tries (k, n, until) VALUES (?, 1, ?) ON CONFLICT DO NOTHING").bind(`d|${Math.floor(now / DAY)}`, now + 2 * DAY).run();
  if (!first.meta.changes) return;
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE until < ?").bind(now),
    db.prepare("DELETE FROM reports WHERE at < ?").bind(now - 3 * DAY),
    db.prepare("DELETE FROM tries WHERE until < ?").bind(now),
    db.prepare("DELETE FROM rooms WHERE at < ?").bind(now - DAY),
    db.prepare("DELETE FROM logs WHERE at < ?").bind(now - 90 * DAY),
    db.prepare("DELETE FROM weeks WHERE week < ?").bind(weekOf(now) - 8),
    db.prepare("DELETE FROM quests WHERE day < ?").bind(dayOf(now) - 7),
    ...tidyFriends(db, now),
    tidyResets(db, now),
    tidyGifts(db, now),
    db.prepare("DELETE FROM flags WHERE done = 1 AND closed_at < ?").bind(now - 180 * DAY),
  ]);
}
const plain = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, n) : "");
const before = (url) => { const n = Number(url.searchParams.get("before")); return Number.isInteger(n) && n > 0 ? n : Number.MAX_SAFE_INTEGER; };
const boss = (me) => { if (!need(me).admin) throw new Bad(403, "Chỉ quản trị viên dùng được."); };
/** Phòng nằm ở máy chủ châu Á, gần người chơi. */
const roomOf = (env, code) => env.ROOMS.get(env.ROOMS.idFromName(code), { locationHint: "apac" });
/** Địa chỉ mạng chỉ dùng để đếm lượt, và chỉ ở dạng băm. */
const maskIp = async (req) => (await sha(`kgl|${req.headers.get("cf-connecting-ip") || ""}`)).slice(0, 20);
const need = (me) => { if (!me) throw new Bad(401, "Bạn cần đăng nhập lại."); return me; };

Object.assign(routes, friendRoutes({ Bad, say, need, limit, roomOf }), shopRoutes({ Bad, say, need, boss }), dailyRoutes({ Bad, say, need }), quickRoutes({ Bad, say, limit, roomOf }), aiRoutes({ Bad, say, boss }),
  resetRoutes({ Bad, say, limit, boss, plain, before, sha, random, readUser, readKey, openSession, profile, bannedText }));

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    try {
      await ready(env.DB);
      if (url.pathname === "/api/room") {
        const code = url.searchParams.get("code") || "";
        if (req.headers.get("upgrade") !== "websocket" || !/^[A-Z0-9]{5}$/.test(code)) throw new Bad(400, "Đường dẫn phòng không hợp lệ.");
        if (req.headers.get("origin") !== url.origin) throw new Bad(403, "Yêu cầu bị từ chối.");
        const me = await whoami(req, env.DB);
        return await roomOf(env, code).fetch(new Request(url, { headers: { upgrade: "websocket", "x-kgl-uid": me?.id || "", "x-kgl-ip": await maskIp(req) } }));
      }
      const run = routes[`${req.method} ${url.pathname}`];
      if (!run) throw new Bad(404, "Không có đường dẫn này.");
      let body = {};
      if (req.method !== "GET") {
        // Chỉ nhận lệnh từ chính trang game: trang khác không gửi được JSON kèm cookie.
        const origin = req.headers.get("origin");
        if ((origin && origin !== url.origin) || !(req.headers.get("content-type") || "").startsWith("application/json")) throw new Bad(403, "Yêu cầu bị từ chối.");
        const text = await req.text();
        if (text.length > MAX_BODY) throw new Bad(413, "Dữ liệu quá lớn.");
        try { body = JSON.parse(text || "{}"); } catch { throw new Bad(400, "Dữ liệu không đọc được."); }
        if (!body || typeof body !== "object") throw new Bad(400, "Dữ liệu không đọc được.");
      }
      const ip = await maskIp(req);
      const db = env.DB;
      return await run({ db, body, url, ip, env, ctx, me: await whoami(req, db) });
    } catch (e) {
      if (e instanceof Bad) return say(e.status, { error: e.message, ...e.more });
      console.error(e);
      await logError(env.DB, url.pathname, e);
      return say(500, { error: "Máy chủ đang bận. Hãy thử lại sau." });
    }
  },
};
