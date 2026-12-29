/*
 * NỀN ONLINE: một phòng chơi trên máy chủ (Cloudflare Durable Object).
 * Lo kết nối, chỗ ngồi, lưu ván, hẹn giờ, phát trạng thái, cộng điểm. Không biết luật chơi:
 * mọi thứ về ván đi qua các hàm ghi ở đầu src/game/engine.js. Thêm tính năng thì không cần sửa tệp này.
 */
import { DurableObject } from "cloudflare:workers";
import { gameOf, openGame, swapGame } from "../game/games.js";
import { runJob } from "../game/jobs.js";
import { BUILD } from "./build.js";
import { markSeen } from "./friends.js";
import { askClaude } from "./claude.js";
import { award, count, forget, list, logError, profileOf } from "./data.js";

const SWEEP_MS = 20e3; // bao lâu kiểm tra kết nối chết một lần
const DEAD_MS = 45e3; // không có tín hiệu chừng này thì coi là đã rớt
const EMPTY_MS = 15 * 60e3; // phòng không còn ai thì giữ lại chừng này, phòng khi cả nhóm rớt mạng
const LIST_MS = 5 * 60e3; // làm mới tin treo ở mục Tìm phòng
const MAX_TEXT = 4000;
const MAX_SOCKETS = 40;
const LAZY_MS = 4000; // nét vẽ và lời nói gom lại chừng này rồi mới lưu một lần
const BURST = 40; // số gói tối đa mỗi 5 giây từ một kết nối; game thời gian thực tự ghi con số lớn hơn
const KEEP_MS = 10e3; // game thời gian thực: bao lâu lưu bàn đấu một lần

const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const seal = async (seat) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`seat|${seat}`)));
const send = (ws, m) => { try { ws.send(JSON.stringify(m)); } catch { /* kết nối đang đóng */ } };
const shut = (ws, code, why) => { try { ws.close(code, why); } catch { /* đã đóng */ } };

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rate = new WeakMap();
    // Trả lời "ping" ngay cả khi phòng đang ngủ, không tốn thời gian chạy.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    ctx.blockConcurrencyWhile(async () => { await this.load(); this.game?.woke(); this.run(); });
  }

  /* ── Lưu và khôi phục ── */

  /** r: { code, game: tên game đang chơi, seats: { mã người chơi: { hash, seq } }, kicked, emptyAt, pending, listed }. */
  async load() {
    const saved = await this.ctx.storage.get("room");
    const ink = await this.ctx.storage.get("ink");
    this.r = saved?.room || null;
    this.game = null;
    this.photos = null;
    if (!this.r) return;
    try {
      this.game = openGame(this.r.game, saved.game, this.r.code);
      this.game.loadInk?.(ink);
      this.game.view();
    } catch (e) {
      // Bản mới không đọc được ván cũ: giữ phòng và người, bắt đầu lại từ phòng chờ.
      this.complain("load", e);
      this.game = openGame(this.r.game, { schema: 0, g: saved.game?.g || {} }, this.r.code);
    }
  }
  complain(where, e) {
    console.error(where, e);
    this.ctx.waitUntil(logError(this.env.DB, `room ${where}`, e));
  }
  /** Lưu trước, phát sau: máy chủ khởi động lại lúc nào cũng tiếp tục đúng chỗ mọi người đã thấy. */
  async commit() {
    const { r } = this;
    if (!r) return;
    let { game } = this;
    try { game.botsThink(); } catch (e) { this.complain("bot", e); } // bot lỗi thì ván của người thật vẫn chạy
    const events = game.events.splice(0);
    for (const ev of events) {
      if (ev.t === "result" && ev.rows.length > 1) r.pending.push({ game: ev.game, rows: ev.rows });
      else if (ev.t === "job") this.ctx.waitUntil(this.work(ev));
      else if (ev.t === "kick") {
        if (r.seats[ev.id]) r.kicked = [...r.kicked, r.seats[ev.id].hash, r.seats[ev.id].uid].filter(Boolean).slice(-100);
        delete r.seats[ev.id];
        this.of(ev.id).forEach((ws) => { send(ws, { t: "REJECT", why: ev.why }); shut(ws, 4001, "kick"); });
      } else if (ev.t === "game" && gameOf(ev.name) === ev.name) {
        // Đổi game trong phòng chờ: cùng phòng, cùng người, khác luật.
        game = this.game = swapGame(game, ev.name);
        r.game = ev.name;
      } else if (ev.t === "close") { await this.destroy(ev.why); return; }
    }
    // Ai không còn trong phòng thì trả lại chỗ.
    Object.keys(r.seats).forEach((id) => { if (!game.find(id)) delete r.seats[id]; });
    if (!game.g.players.length && r.used) { await this.destroy(); return; }
    r.emptyAt = game.people().some((p) => p.connected) ? 0 : r.emptyAt || Date.now();
    game.dirty = false;
    if (game.soft) this.later(); else this.store();
    this.broadcast();
    const up = game.unveil?.(); // bức tranh vừa được đưa ra cho cả phòng
    if (up) this.sockets().forEach((ws) => { const { id } = ws.deserializeAttachment() || {}; if (id) send(ws, { t: "LIVE", d: game.lens ? game.lens(id, up) : up }); });
    this.publish();
    if (r.pending.length) this.ctx.waitUntil(this.settle());
    this.run();
    await this.schedule();
  }
  /** Chỉ dùng ở phòng đặc biệt tên "claude" (deskOf trong game/claude.js), nơi mọi câu hỏi Claude đi qua. */
  claude(q) { return askClaude(this.env, q); }
  /** Làm một việc chậm mà luật chơi nhờ, trong lúc phòng vẫn nhận thao tác bình thường. */
  async work({ id, name, data }) {
    const host = this.game.g.players.find((p) => p.host)?.id;
    const { ip, uid } = this.of(host)[0]?.deserializeAttachment() || {};
    const result = await runJob(name, data, { env: this.env, who: { ip, uid }, take: async (key, max, ms) => (await count(this.env.DB, key, ms)) <= max });
    if (result.fault) this.complain(`job ${name}`, result.fault);
    if (!this.r) return;
    await this.guard("job", () => this.game.done(id, result));
    if (this.game?.dirty) await this.commit();
  }
  store() {
    clearTimeout(this.lazy);
    this.lazy = 0;
    this.ctx.storage.put("room", { room: this.r, game: this.game.save() });
    const ink = this.game.saveInk?.();
    if (ink) this.ctx.storage.put("ink", ink);
  }
  /** Lưu sau một chút. Có hẹn giờ đang chờ thì phòng không ngủ, nên không mất gì trừ khi máy chủ khởi động lại đúng lúc đó. */
  later() { this.lazy = this.lazy || setTimeout(() => { this.lazy = 0; if (this.r) this.store(); }, LAZY_MS); }
  /** Đường nhanh cho nét vẽ: game kiểm tra, rồi chuyển thẳng cho những người khác, không phát lại cả ván. */
  live(ws, id, d) {
    let r = null;
    try { r = this.game.live?.(id, d); } catch (e) { this.complain("live", e); }
    if (!r) return;
    if (r.to) this.sockets().forEach((x) => { if (x !== ws && x.deserializeAttachment()?.id) send(x, { t: "LIVE", d: r.to }); });
    if (r.back) send(ws, { t: "LIVE", d: r.back });
    this.later();
  }
  /** Game thời gian thực: có trận thì gõ nhịp đều, hết trận hoặc không còn ai thì nghỉ để phòng được ngủ. */
  run() {
    const ms = this.r && !this.r.emptyAt ? this.game?.pace?.() || 0 : 0;
    if (!ms) { clearInterval(this.loop); this.loop = 0; } else this.loop = this.loop || setInterval(() => this.beat(), ms);
  }
  async beat() {
    if (!this.r || !this.game?.pace?.()) { this.run(); return; }
    const now = Date.now();
    let d = null;
    await this.guard("tick", () => { d = this.game.beat(now); });
    if (d) {
      const text = JSON.stringify({ t: "LIVE", d });
      // Trò có bí mật thì lens() trả về gói riêng cho người không được biết hết.
      this.sockets().forEach((ws) => { const { id } = ws.deserializeAttachment() || {}; if (!id) return; const own = this.game?.lens ? this.game.lens(id, d) : d; try { ws.send(own === d ? text : JSON.stringify({ t: "LIVE", d: own })); } catch { /* kết nối đang đóng */ } });
    }
    if (this.game?.dirty) await this.commit();
    else if (this.r && !(now - this.keptAt < KEEP_MS)) { this.keptAt = now; this.store(); }
  }
  async destroy(why) {
    clearTimeout(this.lazy);
    clearInterval(this.loop);
    this.lazy = this.loop = 0;
    this.attend([]);
    const { code, pending } = this.r;
    this.r = null;
    this.game = null;
    this.sockets().forEach((ws) => { if (why) send(ws, { t: "REJECT", why }); shut(ws, 4000, "closed"); });
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.ctx.waitUntil(forget(this.env.DB, code).catch(() => {}));
    // Điểm chưa kịp ghi thì ghi nốt.
    pending.forEach((job) => this.ctx.waitUntil(award(this.env.DB, job.game, job.rows).catch((e) => this.complain("settle", e))));
  }

  /* ── Hẹn giờ ── */

  async schedule() {
    const { r } = this;
    if (!r) return;
    const now = Date.now();
    const need = r.emptyAt ? r.emptyAt + (r.used ? EMPTY_MS : 2 * 60e3) : Math.max(now + 20, Math.min(this.game.wakeAt(), now + SWEEP_MS));
    const set = await this.ctx.storage.getAlarm();
    // Đã có hẹn sớm hơn thì cứ để nó gọi rồi hẹn lại.
    if (set === null || set > need || set < now - 1000) await this.ctx.storage.setAlarm(need);
  }
  async alarm() {
    if (!this.r) return;
    const now = Date.now();
    const { r, game } = this;
    if (r.emptyAt) {
      if (now >= r.emptyAt + (r.used ? EMPTY_MS : 2 * 60e3)) await this.destroy(); else await this.schedule();
      return;
    }
    this.sockets().forEach((ws) => {
      const a = ws.deserializeAttachment() || {};
      const heard = Math.max(a.at || 0, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() || 0);
      if (now - heard > DEAD_MS) { shut(ws, 4002, "dead"); this.gone(ws); }
    });
    // Người được ghi là đang nối nhưng không còn kết nối nào (máy chủ vừa khởi động lại).
    const here = new Set(this.sockets().map((ws) => ws.deserializeAttachment()?.id));
    game.people().forEach((p) => { if (p.connected && !here.has(p.id)) game.drop(p.id); });
    await this.guard("tick", () => game.tick(now));
    if (this.game?.dirty || this.game?.events.length) await this.commit();
    else {
      this.publish();
      if (r.pending.length) this.ctx.waitUntil(this.settle());
      await this.schedule();
    }
  }
  /** Chạy một việc của ván. Tính năng nào có lỗi thì quay lại bản đã lưu, không làm sập phòng. */
  async guard(where, work) {
    try { work(); this.game.view(); this.fails = 0; return true; } catch (e) {
      this.complain(where, e);
      this.fails = (this.fails || 0) + 1;
      await this.load();
      if (where === "tick" && this.fails > 2) {
        // Cứ tới giờ là lỗi: đưa phòng về phòng chờ thay vì kẹt mãi.
        this.game = openGame(this.r.game, { schema: 0, g: this.game.g }, this.r.code);
        this.fails = 0;
      }
      return false;
    }
  }

  /* ── Kết nối ── */

  sockets() { return this.ctx.getWebSockets(); }
  of(id) { return this.sockets().filter((ws) => ws.deserializeAttachment()?.id === id); }

  /** Mở phòng mới với mã này. Trả về false nếu mã đang có người dùng. */
  async create(code, settings, name) {
    if (this.r) return false;
    this.r = { code, game: gameOf(name), seats: {}, kicked: [], emptyAt: Date.now(), used: false, pending: [], listed: null };
    this.game = openGame(name, null, code);
    this.game.setSettings(settings);
    await this.commit();
    return true;
  }
  /** Tài khoản này có đang ngồi trong phòng không? Dùng để kiểm tra trước khi họ mời bạn. */
  async seated(uid) {
    const g = this.game?.g;
    if (!this.r || !uid || !g.players.some((p) => p.pid === uid && p.connected)) return null;
    return { game: this.game.kind, full: this.game.full() };
  }
  /** Chơi nhanh hỏi: phòng này có đang chờ người và nhận được tài khoản uid không. Trả về các tài khoản đang ngồi, hoặc null. */
  async waiting(uid) {
    const { r, game } = this;
    if (!r || !game.waiting() || (uid && r.kicked.includes(uid))) return null;
    const here = game.people().filter((p) => p.connected);
    if (r.used && !here.length) return null;
    return { pids: here.map((p) => p.pid).filter(Boolean) };
  }
  /** Lối vào từ worker, đã kiểm tra nguồn và tài khoản. */
  async fetch(req) {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ uid: req.headers.get("x-kgl-uid") || "", ip: req.headers.get("x-kgl-ip") || "", at: Date.now() });
    if (!this.r) { send(server, { t: "REJECT", gone: true, why: "Phòng này không còn mở. Kiểm tra lại mã, hoặc tạo phòng mới." }); shut(server, 4004, "none"); }
    else if (this.sockets().length > MAX_SOCKETS) { send(server, { t: "REJECT", why: "Phòng đang có quá nhiều kết nối. Thử lại sau nhé." }); shut(server, 4005, "busy"); }
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, raw) {
    const now = Date.now();
    const hit = this.rate.get(ws);
    const slot = hit && now - hit.t < 5000 ? hit : { t: now, n: 0 };
    this.rate.set(ws, slot);
    if (++slot.n > (this.game?.burst || BURST) || typeof raw !== "string" || raw.length > MAX_TEXT) { shut(ws, 4008, "flood"); await this.webSocketClose(ws); return; }
    let m = null;
    try { m = JSON.parse(raw); } catch { return; }
    if (!this.r || !m || typeof m !== "object") return;
    if (m.t === "HELLO") { await this.hello(ws, m); return; }
    const a = ws.deserializeAttachment() || {};
    const seat = this.r.seats[a.id];
    if (!seat) return;
    if (m.t === "LIVE") { this.live(ws, a.id, m.d); return; }
    if (m.t === "LEAVE") {
      delete this.r.seats[a.id];
      ws.serializeAttachment({ ...a, id: "" });
      shut(ws, 1000, "bye");
      await this.guard("leave", () => this.game.leave(a.id));
    } else if (m.t === "ACT") {
      // Mỗi thao tác có số thứ tự: gửi lại sau khi rớt mạng cũng chỉ được tính một lần.
      if (!Number.isInteger(m.n) || m.n <= seat.seq) { send(ws, { t: "ACK", n: seat.seq }); return; }
      seat.seq = m.n;
      const ok = await this.guard(`act ${String(m.type).slice(0, 20)}`, () => this.game.act(a.id, m.type, m.data));
      if (!ok && this.r?.seats[a.id]) this.r.seats[a.id].seq = m.n;
      send(ws, { t: "ACK", n: m.n });
    } else return;
    if (this.game?.dirty || this.game?.events.length) await this.commit();
  }
  /** Người có tài khoản: tên và ảnh lấy từ cơ sở dữ liệu, không tin máy gửi lên. Khách chỉ có tên và nhân vật. */
  async identify(uid, m) {
    const u = uid ? await profileOf(this.env.DB, uid).catch(() => null) : null;
    if (u) return { pid: u.id, name: u.name, avatar: u.avatar, worn: u.worn, photo: u.photo ? `${u.id.slice(0, 8)}${(await seal(u.photo)).slice(0, 8)}` : "", data: u.photo };
    return { pid: "", name: String(m.name || "").slice(0, 60), avatar: m.avatar, photo: "" };
  }
  async hello(ws, m) {
    if (typeof m.seat !== "string" || m.seat.length < 16 || m.seat.length > 64) { shut(ws, 4003, "seat"); return; }
    const { uid, ip, id: seated } = ws.deserializeAttachment() || {};
    if (seated) return; // mỗi kết nối chỉ ngồi một chỗ
    const hash = await seal(m.seat);
    const who = await this.identify(uid, m);
    const { r, game } = this;
    if (!r) return;
    if (r.kicked.includes(hash) || (who.pid && r.kicked.includes(who.pid))) { send(ws, { t: "REJECT", why: "Chủ phòng đã mời bạn ra khỏi phòng." }); shut(ws, 4001, "kick"); return; }
    let id = Object.keys(r.seats).find((k) => r.seats[k].hash === hash);
    // Mở lại bằng máy khác hoặc lỡ đóng trang: đúng tài khoản thì về lại chỗ cũ.
    if (!id && who.pid) {
      id = game.g.players.find((p) => p.pid === who.pid && !p.connected && r.seats[p.id])?.id;
      if (id) r.seats[id] = { hash, uid: who.pid, seq: 0 };
    }
    if (r.emptyAt && r.used) game.shift(Date.now() - r.emptyAt);
    if (!id) {
      const p = game.addPlayer(who);
      if (!p) { send(ws, { t: "REJECT", why: "Phòng đã đủ người." }); shut(ws, 4005, "full"); return; }
      id = p.id;
      r.seats[id] = { hash, seq: 0 };
    }
    // Nối lại sau khi đổi tên, đổi ảnh hoặc đăng nhập: cập nhật luôn, trừ lúc ván đang chạy.
    else if (who.pid || !uid) game.setProfile(game.find(id), who);
    r.seats[id].uid = who.pid;
    await this.keepPhoto(who);
    r.emptyAt = 0;
    r.used = true;
    // Cùng một chỗ mở ở hai nơi: chỉ giữ nơi mới nhất.
    this.of(id).forEach((old) => { if (old === ws) return; old.serializeAttachment({}); send(old, { t: "REJECT", why: "Bạn đã mở phòng này ở một cửa sổ khác." }); shut(old, 4006, "moved"); });
    ws.serializeAttachment({ uid, ip, id, at: Date.now(), sent: [] });
    game.back(id);
    send(ws, { t: "WELCOME", id, code: r.code, seq: r.seats[id].seq, build: BUILD });
    await this.commit();
    const picture = this.game?.picture?.(id);
    if (picture) send(ws, { t: "LIVE", d: picture });
  }
  /** Kết nối đã đóng hoặc đã chết. */
  gone(ws) {
    const { id } = ws.deserializeAttachment() || {};
    if (!id || !this.game) return;
    try { ws.serializeAttachment({}); } catch { /* đã đóng hẳn */ }
    if (!this.of(id).some((x) => x !== ws)) this.game.drop(id);
  }
  async webSocketClose(ws) { this.gone(ws); if (this.game?.dirty) await this.commit(); }
  async webSocketError(ws) { await this.webSocketClose(ws); }

  /* ── Phát trạng thái ── */

  async keepPhoto({ photo, data }) {
    if (!photo || (await this.photo(photo))) return;
    this.ctx.storage.put(`photo:${photo}`, data);
    this.photos.set(photo, data);
  }
  async photo(id) {
    this.photos = this.photos || new Map();
    if (!this.photos.has(id)) this.photos.set(id, (await this.ctx.storage.get(`photo:${id}`)) || "");
    return this.photos.get(id);
  }
  broadcast() {
    const { game } = this;
    const v = { ...game.view(), build: BUILD };
    const keys = game.g.players.filter((p) => p.photo).map((p) => p.photo);
    this.sockets().forEach((ws) => {
      const a = ws.deserializeAttachment() || {};
      const p = a.id && game.find(a.id);
      if (!p) return;
      send(ws, { t: "STATE", v: game.viewFor(a.id, v), me: game.secret(p) });
      // Ảnh nặng nên mỗi ảnh chỉ gửi một lần cho mỗi máy.
      const fresh = keys.filter((k) => !a.sent?.includes(k));
      if (!fresh.length) return;
      ws.serializeAttachment({ ...a, sent: [...new Set([...(a.sent || []).filter((k) => keys.includes(k)), ...fresh])] });
      fresh.forEach(async (k) => { const data = await this.photo(k); if (data) send(ws, { t: "PHOTO", k, data }); });
    });
  }

  /* ── Cơ sở dữ liệu chung ── */

  /** Ghi ai đang ngồi ở đây để bạn bè họ thấy đang online. Chỉ ghi khi có người ra vào, và nhắc lại thưa. */
  attend(here) {
    const { r } = this;
    const was = r.here || { ids: [], at: 0 };
    const stale = here.length > 0 && Date.now() - was.at > LIST_MS;
    const fresh = stale ? here : here.filter((id) => !was.ids.includes(id));
    const gone = was.ids.filter((id) => !here.includes(id));
    if (!fresh.length && !gone.length) return;
    r.here = { ids: here, at: stale || !was.ids.length ? Date.now() : was.at };
    this.ctx.waitUntil(markSeen(this.env.DB, r.code, fresh, gone).catch((e) => this.complain("seen", e)));
  }
  /** Treo, sửa hoặc gỡ tin ở mục Tìm phòng. */
  publish() {
    const { r } = this;
    this.attend(this.game.g.players.filter((p) => p.pid && p.connected).map((p) => p.pid));
    const info = r.used && !r.emptyAt ? this.game.info() : null;
    const text = info ? JSON.stringify(info) : "";
    const old = r.listed;
    if ((old?.text || "") === text && (!text || Date.now() - old.at < LIST_MS)) return;
    r.listed = { text, at: Date.now() };
    const job = text ? list(this.env.DB, r.code, text) : forget(this.env.DB, r.code);
    this.ctx.waitUntil(job.catch(() => { if (this.r) this.r.listed = old; }));
  }
  /** Ghi điểm các ván đã xong. Lỗi thì giữ lại, lần kiểm tra sau ghi tiếp; ghi trùng cũng chỉ tính một lần. */
  async settle() {
    const { r } = this;
    if (!r || this.settling) return;
    this.settling = true;
    try {
      while (r.pending.length) {
        const job = r.pending[0];
        const stats = await award(this.env.DB, job.game, job.rows);
        r.pending.shift();
        if (this.r !== r) return; // phòng vừa đóng
        this.store();
        this.sockets().forEach((ws) => { const s = stats[ws.deserializeAttachment()?.uid]; if (s) send(ws, { t: "SCORE", game: job.game, ...s }); });
      }
    } catch (e) { this.complain("settle", e); } finally { this.settling = false; }
  }
}
