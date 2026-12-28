/*
 * Bàn chơi: phần giống nhau của mọi game. Ghế ngồi, chủ phòng, điểm trong phòng, chat, hẹn giờ, rời và nối lại.
 * Luật của từng game kế thừa lớp này: engine.js (Gián Điệp), wolf.js (Ma Sói), draw.js (Họa Sĩ Tay Mơ). Danh sách game ở games.js.
 *
 * Mỗi game phải có: kind, SCHEMA, DEFAULTS, blank(code), view(), secret(p), kill(p), timeout(), act(), setSettings(patch), reset().
 */
import { hasBad, censor } from "./filter.js";
import { BUSY_MS, COINS, EMOTES, EMOTE_GAP, ENTER_GAP, GRACE_MS, HOST_GRACE_MS, MAX_PLAYERS, NAME_MAX, TALK_GAP, TOSSES, TOSS_GAP, TOSS_MAX, cleanName, faceIndex, norm, seatsOf, tellsWord, tossable, uid } from "./config.js";
import { readWorn, wornText } from "./trang-tri.js";
import { addBots, answered, counts, nextAt, plan, run, shiftBots } from "./bot.js";

const text = (v, n) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const trim = (list) => list.slice(-60);

class Table {
  constructor(saved, code) {
    const { SCHEMA, DEFAULTS } = this.constructor;
    this.dirty = false;
    this.events = [];
    this.g = this.blank(code);
    if (!saved) return;
    const old = saved.g;
    if (saved.schema === SCHEMA) {
      this.g = { ...this.g, ...old, settings: { ...DEFAULTS, ...old.settings } };
      return;
    }
    // Ván lưu bởi bản cũ có cấu trúc khác, hoặc phòng vừa đổi game: về phòng chờ, chỉ mang theo người, điểm và cài đặt.
    Object.assign(this.g, { rid: old.rid || this.g.rid, gid: old.gid || 0, games: old.games || 0, past: old.past || {}, shelf: old.shelf || {}, used: old.used || [], throwNo: old.throwNo || 0, talk: old.talk || [], talkNo: old.talkNo || 0, enters: old.enters || [], enterNo: old.enterNo || 0 });
    this.setSettings(old.settings || {});
    Object.assign(this.g, { mind: old.mind ? { ...old.mind, gid: -1 } : null });
    this.g.players = (old.players || []).slice(0, MAX_PLAYERS).map((p) => ({ ...this.seat(p), id: p.id, bot: p.bot || null, pid: p.pid || "", photo: p.photo || "", host: !!p.host, connected: !!p.connected, discAt: p.discAt || 0, score: p.score || 0, wins: p.wins || 0 }));
    this.fit();
    this.ensureHost(0);
    this.dirty = true;
  }
  /** Các trường mà game nào cũng có. */
  blank(code) {
    return {
      rid: uid(10), code, gid: 0, chat: [], chatNo: 0, ghost: [], ghostNo: 0, talk: [], talkNo: 0, emotes: [], emoteNo: 0, throws: [], throwNo: 0, enters: [], enterNo: 0, phase: "LOBBY", players: [], settings: { ...this.constructor.DEFAULTS },
      round: 0, votes: {}, candidates: null, reso: null, end: null, games: 0, past: {}, deadline: null, total: 0, busy: false, busyAt: 0, error: "", job: "", used: [],
      mind: null, // sổ của bot, xem bot.js
      shelf: {}, // cài đặt của game kia, để đổi qua đổi lại không phải chỉnh lại
    };
  }
  /** Chỉnh cài đặt cho hợp số người hiện có. */
  fit() {}
  /** Kết quả một việc chậm đã nhờ máy chủ. Trả về true nếu đó là việc chung của mọi game (trả đồ ném). */
  done(id, result) {
    if (id.startsWith("bot-")) { answered(this, id, result); return true; }
    if (id.startsWith("hoc-")) return true;
    const x = this.paying?.get(id);
    if (!x) return false;
    this.paying.delete(id);
    const p = this.find(x.by);
    // Số còn lại trong kho, chỉ báo cho chính người đó qua viewFor().
    if (p) p.bag = { no: (p.bag?.no || 0) + 1, k: x.k, n: result.n ?? null, ok: !!result.ok };
    if (result.ok && this.mayToss(p, this.find(x.to))) this.land(x);
    else if (result.ok) this.events.push({ t: "job", id: `tra-${uid(8)}`, name: "refund", data: { uid: x.pid, k: x.k } }); // vừa hết lúc được ném
    this.commit();
    return true;
  }
  woke() {}
  /** Người này có đang được đọc và viết chat của người bị loại không. */
  ghosts() { return null; }
  /** Gói cho đúng một người: gói công khai, thêm chat riêng nếu người đó đã bị loại. */
  viewFor(id, v = this.view()) {
    const ghost = this.ghosts(id);
    const bag = this.find(id)?.bag;
    return ghost || bag ? { ...v, ...(ghost && { ghost }), ...(bag && { bag }) } : v;
  }
  save() { return { schema: this.constructor.SCHEMA, g: this.g }; }

  find(id) { return this.g.players.find((p) => p.id === id); }
  alive() { return this.g.players.filter((p) => p.inGame && p.isAlive); }
  /** soft: thay đổi vừa rồi chỉ là lời nói, room.js phát ngay nhưng gom lại rồi mới lưu. */
  commit() { this.dirty = true; this.soft = false; }
  setTimer(sec) {
    this.g.total = sec || 0;
    this.g.deadline = sec ? Date.now() + sec * 1000 : null;
  }

  /** Người thật trong phòng, không tính bot. */
  people() { return this.g.players.filter((p) => !p.bot); }
  /** Phòng nền gọi mỗi khi ván đổi, trước lúc lưu: bot xem tình hình và hẹn việc sắp làm. */
  botsThink() {
    const g = this.g;
    // Không còn người thật nào thì bot cũng về, để phòng được đóng.
    if (g.players.length && !this.people().length) { g.players = []; g.mind = null; this.setTimer(0); return; }
    plan(this);
  }

  /** Chủ phòng chỉ là người được bấm nút; ván nằm trên máy chủ nên ai lên thay cũng được, chơi tiếp ngay. */
  crown(p) {
    const g = this.g;
    if (!p || p.host || p.bot) return;
    const old = g.players.some((x) => x.host);
    g.players.forEach((x) => { x.host = x === p; });
    if (!g.job) Object.assign(g, { busy: false, error: "" }); // máy chủ đang nhờ AI thì cứ để làm tiếp
    if (old && g.phase !== "LOBBY") this.note(`${p.name} là chủ phòng mới.`);
    this.commit();
  }
  /** Chủ phòng đã đi, hoặc vắng quá lâu: người vào sớm nhất còn đang nối lên thay. */
  ensureHost(now) {
    const boss = this.g.players.find((p) => p.host);
    if (boss && (boss.connected || now - boss.discAt < HOST_GRACE_MS)) return;
    const next = this.people().find((p) => p.connected && p !== boss) || (!boss && this.people()[0]);
    if (next) this.crown(next);
  }
  note(line, round = this.g.round) { this.g.chat = [...this.g.chat, { n: ++this.g.chatNo, round, sys: true, text: line }].slice(-60); }
  /** Tên không trùng ai trong phòng; trùng thì thêm số phía sau. */
  freeName(name, self) {
    const base = (!hasBad(name) && cleanName(name)) || "Ẩn danh";
    let n = base;
    for (let i = 2; this.g.players.some((p) => p !== self && norm(p.name) === norm(n)); i++) n = `${base.slice(0, NAME_MAX - 3).trim()} ${i}`;
    return n;
  }
  /** Đổi tên và ảnh, chỉ khi không có ván đang chạy để cả bàn không nhầm người. */
  setProfile(p, { name, avatar, photo, pid, worn }) {
    const g = this.g;
    if (!p || (g.phase !== "LOBBY" && g.phase !== "END_GAME")) return;
    p.name = this.freeName(name, p);
    Object.assign(p, { avatar: faceIndex(avatar), photo: photo || "", worn: wornText(readWorn(worn)), pid: g.players.some((x) => x !== p && x.pid === pid) ? "" : pid || "" });
    this.commit();
  }
  /** Hình đại diện gửi cho cả phòng: số nhân vật, mã ảnh, đồ đang đeo: 3, "3:abc", "3::non-la" hoặc "3:abc:non-la". */
  look(p) { const photo = p.photo || ""; return p.worn ? `${p.avatar}:${photo}:${p.worn}` : photo ? `${p.avatar}:${photo}` : p.avatar; }
  /** Phòng công khai đang ở phòng chờ và còn chỗ. */
  waiting() { const g = this.g; return !!g.settings.open && g.phase === "LOBBY" && !g.busy && !this.full(); }
  /** Hết ghế cho người thật. Ở phòng chờ, bot luôn nhường ghế. */
  full() { const g = this.g; return (g.phase === "LOBBY" ? this.people() : g.players).length >= this.seats; }
  /** Phòng chơi game này có mấy chỗ. */
  get seats() { return seatsOf(this.kind); }
  seat({ name, avatar, photo, pid, worn }) {
    return {
      id: uid(6), name: this.freeName(name), avatar: faceIndex(avatar), photo: photo || "", worn: wornText(readWorn(worn)), host: false,
      pid: this.g.players.some((x) => x.pid === pid) ? "" : pid || "", // mã tài khoản, đã được máy chủ xác nhận; khách thì trống
      connected: true, discAt: 0, inGame: false, isAlive: false, revealed: false,
      role: null, word: null, ready: false, score: 0, hits: 0, gain: 0, wins: 0, was: 0,
    };
  }
  /** Vừa có người vào phòng chờ: cả phòng thấy hiệu ứng của họ. */
  enter(p) {
    const g = this.g;
    const now = Date.now();
    const who = p.pid || norm(p.name);
    if (g.phase !== "LOBBY" || g.enters.some((x) => x.who === who && now - x.at < ENTER_GAP)) return;
    g.enters = [...g.enters, { n: ++g.enterNo, id: p.id, who, k: readWorn(p.worn).vao || "", at: now }].slice(-MAX_PLAYERS);
  }
  freshEnters() { const { enters, phase } = this.g; return phase === "LOBBY" ? enters.filter((x) => Date.now() - x.at < 3000).map(({ n, id, k }) => ({ n, id, k })) : []; }
  /** who: { name, avatar, photo, pid, worn }. Người đầu tiên làm chủ phòng. Hết chỗ thì trả về null. */
  addPlayer(who) {
    const g = this.g;
    if (this.full()) return null;
    if (g.players.length >= this.seats) { const out = g.players.findLast((p) => p.bot); g.players = g.players.filter((p) => p !== out); }
    const p = this.seat(who);
    // Rời phòng rồi vào lại bằng đúng tên cũ thì lấy lại điểm.
    const old = g.past[norm(p.name)];
    if (old) { Object.assign(p, old); delete g.past[norm(p.name)]; }
    g.players.push(p);
    this.enter(p);
    this.ensureHost(Date.now());
    this.commit();
    return p;
  }
  /** Người chơi nối lại, hoặc vừa mất kết nối. */
  back(id) { const p = this.find(id); if (p) { Object.assign(p, { connected: true, discAt: 0 }); this.ensureHost(Date.now()); this.commit(); } }
  drop(id) { const p = this.find(id); if (p?.connected) { Object.assign(p, { connected: false, discAt: Date.now() }); this.commit(); } }
  /** Tự rời phòng, hoặc bị mời ra. */
  leave(id) {
    const p = this.find(id);
    if (!p) return;
    Object.assign(p, { connected: false, discAt: 1 });
    this.removePlayer(id);
    this.ensureHost(Date.now());
  }
  /** Giữ lại những người thỏa điều kiện; ai đi thì ghi nhớ điểm theo tên, phòng khi họ quay lại. */
  keep(ok) {
    const g = this.g;
    g.players.filter((p) => !ok(p) && !p.bot && (p.score || p.wins)).forEach((p) => { g.past = { ...g.past, [norm(p.name)]: { score: p.score, wins: p.wins || 0 } }; });
    g.players = g.players.filter(ok);
  }
  /** Thứ hạng: nhiều điểm hơn đứng trên, bằng điểm thì xét số ván thắng, vẫn bằng thì đồng hạng. */
  rank(p) {
    const above = (x) => x.score > p.score || (x.score === p.score && (x.wins || 0) > (p.wins || 0));
    return 1 + this.g.players.filter(above).length;
  }
  resetScores() {
    const g = this.g;
    g.players.forEach((p) => Object.assign(p, { score: 0, wins: 0, was: 0 }));
    Object.assign(g, { games: 0, past: {} });
    this.commit();
  }
  removePlayer(id) {
    const g = this.g;
    const p = this.find(id);
    if (!p) return;
    if (p.inGame && p.isAlive && g.phase !== "LOBBY" && g.phase !== "END_GAME") this.kill(p);
    else if (!p.inGame || g.phase === "LOBBY" || g.phase === "END_GAME") this.keep((x) => x !== p);
    this.fit();
    this.commit();
  }

  setBusy(busy, error = "", job = "") { Object.assign(this.g, { busy, busyAt: busy ? Date.now() : 0, error, job }); this.commit(); }

  /** Lúc sớm nhất cần gọi tick() lại. */
  wakeAt() {
    const g = this.g;
    const at = g.deadline ? [g.deadline] : [];
    if (g.busy) at.push(g.busyAt + BUSY_MS);
    g.players.forEach((p) => {
      if (p.connected) return;
      if (p.host && g.players.some((x) => x.connected)) at.push(p.discAt + HOST_GRACE_MS);
      if (this.waitedOn(p)) at.push(p.discAt + GRACE_MS);
    });
    at.push(nextAt(this));
    return at.length ? Math.min(...at) : Infinity;
  }
  /** Người này mất kết nối thì có đang bị tính giờ không. */
  waitedOn(p) { const { phase } = this.g; return phase === "LOBBY" || !p.inGame || (p.isAlive && phase !== "END_GAME"); }
  tick(now) {
    const g = this.g;
    if (g.busy && now >= g.busyAt + BUSY_MS) this.setBusy(false, "AI nghĩ quá lâu. Bấm thử lại nhé.");
    for (const p of [...g.players]) {
      if (p.connected || now - p.discAt < GRACE_MS || !this.waitedOn(p)) continue;
      if (g.phase === "LOBBY" || !p.inGame) this.keep((x) => x !== p); else this.kill(p);
      this.commit();
    }
    this.ensureHost(now);
    if (g.deadline && now >= g.deadline) { this.timeout(); this.commit(); } else run(this, now);
  }
  /** Cả phòng vừa vắng mặt ms mili giây (mất mạng, cập nhật máy chủ): dời mọi mốc giờ, coi như ván tạm dừng. */
  shift(ms) {
    const g = this.g;
    if (g.deadline) g.deadline += ms;
    if (g.busy) g.busyAt += ms;
    g.players.forEach((p) => { if (!p.connected) p.discAt += ms; });
    shiftBots(this, ms);
  }
  /** Thông tin treo ở mục Tìm phòng; null nếu là phòng riêng. */
  info() {
    const g = this.g;
    const host = g.players.find((p) => p.host);
    return g.settings.open && host ? { game: this.kind, host: host.name, avatar: this.look({ ...host, photo: "" }), n: this.people().length, playing: g.phase !== "LOBBY" } : null;
  }

  /* Trò chuyện */
  /** Nhắn quá nhanh hoặc tin trống thì trả về chuỗi rỗng. */
  line(p, data) {
    const line = censor(text(data, 160));
    if (!line || Date.now() - (p.lastChat || 0) < 400) return "";
    p.lastChat = Date.now();
    return line;
  }
  say(p, data) {
    const g = this.g;
    const line = this.line(p, data);
    if (line) g.chat = trim([...g.chat, { n: ++g.chatNo, round: g.round, id: p.id, text: line }]);
    return !!line;
  }
  /**
   * Chat ở phòng chờ. Danh sách riêng, ván mới không xóa, nên chơi xong quay lại vẫn còn; chỉ gửi đi lúc ở phòng chờ.
   * Tin giữ kèm tên và mã tài khoản để người đã rời phòng vẫn hiện đúng tên và vẫn ẩn, chặn được.
   */
  talk(p, data) {
    const g = this.g;
    if (g.phase !== "LOBBY" || Date.now() - (p.lastChat || 0) < TALK_GAP - 300) return false; // nới vì gói tin tới nhanh chậm khác nhau
    const line = this.line(p, data);
    if (line) g.talk = trim([...g.talk, { n: ++g.talkNo, id: p.id, pid: p.pid || "", name: p.name, text: line }]);
    return !!line;
  }
  /** Chat phòng chờ cho gói công khai. */
  lobbyTalk() { return this.g.phase === "LOBBY" ? this.g.talk : []; }
  sayGhost(p, data) {
    const g = this.g;
    if (tellsWord(censor(text(data, 160)), p.word)) return false;
    const line = this.line(p, data);
    // Đánh số riêng, để số thứ tự chat chung không để lộ người bị loại đang nhắn.
    if (line) g.ghost = trim([...(g.ghost || []), { n: (g.ghostNo = (g.ghostNo || 0) + 1), id: p.id, text: line }]);
    return !!line;
  }
  emote(p, k) {
    const g = this.g;
    if (!Object.hasOwn(EMOTES, k) || Date.now() - (p.lastEmote || 0) < EMOTE_GAP - 300) return false;
    p.lastEmote = Date.now();
    g.emoteNo = (g.emoteNo || 0) + 1;
    g.emotes = [...(g.emotes || []), { n: g.emoteNo, id: p.id, k, at: Date.now() }].slice(-12);
    return true;
  }
  /** Cảm xúc vừa thả, cho gói công khai. */
  freshEmotes() { return (this.g.emotes || []).filter((x) => Date.now() - x.at < 3000).map(({ n, id, k }) => ({ n, id, k })); }
  mayToss(p, to) { const { phase } = this.g; return !!p && !!to && p !== to && tossable(phase, p) && tossable(phase, to); }
  /** Món đã trả xong (hoặc miễn phí): cho cả phòng thấy. */
  land({ by, to, k }) {
    const g = this.g;
    g.throws = [...g.throws, { n: ++g.throwNo, by, to, k, at: Date.now() }].slice(-TOSS_MAX);
  }
  /**
   * Thả vào một người: { to: mã người đó, k: tên trong TOSSES }. Trả về false nếu không được phép hoặc quá nhanh.
   * Món phải mua thì nhờ máy chủ trừ kho trước, trừ được mới hiện ra (xem done()).
   */
  toss(p, data) {
    const g = this.g;
    const now = Date.now();
    const to = typeof data?.to === "string" ? this.find(data.to) : null;
    if (typeof data?.k !== "string" || !Object.hasOwn(TOSSES, data.k) || !this.mayToss(p, to)) return false;
    const { price } = TOSSES[data.k];
    if (price && !p.pid) return false; // khách không có kho đồ
    // Nới 0,3 giây vì gói tin tới nhanh chậm khác nhau.
    if (now - (p.lastToss || 0) < TOSS_GAP - 300 || g.throws.filter((x) => now - x.at < TOSS_GAP).length + (this.paying?.size || 0) >= TOSS_MAX) return false;
    p.lastToss = now;
    const x = { by: p.id, to: to.id, k: data.k, pid: p.pid };
    if (!price) { this.land(x); return true; }
    this.paying = this.paying || new Map();
    const id = `nem-${uid(8)}`;
    this.paying.set(id, x);
    this.events.push({ t: "job", id, name: "pay", data: { uid: p.pid, k: data.k } });
    return true;
  }
  /** Những thứ vừa thả, cho gói công khai. Hết lúc được thả thì không gửi nữa. */
  freshThrows() {
    const { throws, phase } = this.g;
    return throws.filter((x) => Date.now() - x.at < TOSS_GAP && tossable(phase, this.find(x.by)) && tossable(phase, this.find(x.to))).map(({ n, by, to, k }) => ({ n, by, to, k }));
  }

  /* Hết ván */
  /** Cộng điểm cả phòng và báo cho bảng xếp hạng chung. won(p): có thắng không; points(p, won): được mấy điểm. */
  /** Ván cùng phe đánh máy thì không tính là trận thắng trên bảng xếp hạng. */
  get coop() { return false; }
  reward(won, points) {
    const g = this.g;
    g.games = (g.games || 0) + 1;
    g.players.forEach((p) => { p.was = g.games > 1 ? this.rank(p) : 0; });
    g.players.filter((p) => p.inGame).forEach((p) => {
      p.won = !!won(p);
      if (p.won) p.wins = (p.wins || 0) + 1;
      p.gain = points(p, p.won);
      p.score += p.gain;
    });
    // Xu chỉ cho người ở lại tới cuối một ván thật. Bảng xếp hạng, nhiệm vụ ngày và mức tối đa mỗi ngày do data.js lo.
    const stayed = g.players.filter((p) => p.inGame && p.connected && !p.left && !p.bot);
    const real = Date.now() - (g.began || Date.now()) >= COINS.minMs && stayed.length >= COINS.people;
    const coins = (p) => (real && stayed.includes(p) ? COINS.play + (p.won ? COINS.win : 0) : 0);
    // Chỉ người có tài khoản được cộng vào bảng xếp hạng chung.
    // Ván có bot mà ít người thật quá thì chỉ để tập: không vào bảng xếp hạng, không xu, không nhiệm vụ.
    if (!counts(g.players)) return;
    this.events.push({ t: "result", game: `${g.rid}|${g.gid}`, rows: g.players.filter((p) => p.inGame && p.pid).map((p) => [p.pid, p.gain, p.won && !this.coop ? 1 : 0, coins(p), coins(p) ? { game: this.kind, role: p.role, won: p.won, hits: p.hits || 0, alive: !!p.isAlive, ...this.deed(p) } : null]) });
  }
  /** Việc riêng của từng game cần cho nhiệm vụ ngày. */
  deed() { return {}; }
  /** Bỏ mọi thứ của ván vừa xong. Mỗi game trả về các trường riêng cần xóa. */
  reset() { return {}; }
  toLobby() {
    const g = this.g;
    g.players.forEach((p) => Object.assign(p, { inGame: false, isAlive: false, revealed: false, role: null, word: null, ready: false }));
    Object.assign(g, { phase: "LOBBY", end: null, reso: null, votes: {}, candidates: null, error: "", ...this.reset() });
    this.keep((p) => p.connected);
    this.ensureHost(Date.now());
    this.fit();
    this.setTimer(0);
    this.commit();
  }

  /* Lệnh của chủ phòng */
  /** Lệnh riêng của từng game: { TÊN: (p, data) => {} }. */
  orders() { return {}; }
  /** Trả về true nếu đây là lệnh loại đó, dù người gửi có quyền hay không. */
  command(p, type, data) {
    const g = this.g;
    const idle = g.phase === "LOBBY" || g.phase === "END_GAME";
    const run = {
      SETTINGS: () => { if (idle) this.setSettings(data); },
      GAME: () => {
        if (g.phase !== "LOBBY" || g.busy || typeof data !== "string" || data === this.kind) return;
        // Game kia ít chỗ hơn số người đang có thì thôi, không đuổi ai cả.
        if (this.people().length > seatsOf(data)) { g.error = `Game đó chơi tối đa ${seatsOf(data)} người, phòng đang có ${this.people().length} người.`; this.commit(); return; }
        this.events.push({ t: "game", name: data });
      },
      LOBBY: () => { if (g.phase === "END_GAME") this.toLobby(); },
      RESET: () => { if (idle) this.resetScores(); },
      CROWN: () => { const to = this.find(data); if (to?.connected) this.crown(to); },
      KICK: () => {
        const who = this.find(data);
        if (!who || who === p || g.phase !== "LOBBY") return;
        this.events.push({ t: "kick", id: who.id, why: "Chủ phòng đã mời bạn ra khỏi phòng." });
        this.leave(who.id);
        g.talk = g.talk.filter((c) => c.id !== who.id); // mời ra thì dọn luôn lời họ đã nhắn
      },
      /** Thêm chừng này bot. Bớt thì dùng KICK. */
      BOTS: () => { if (idle && !g.busy && Number.isInteger(data)) { addBots(this, Math.min(this.seats, data)); this.fit(); this.commit(); } },
      CLOSE: () => this.events.push({ t: "close", why: "Chủ phòng đã giải tán phòng." }),
      ...this.orders(idle),
    };
    if (!Object.hasOwn(run, type)) return false;
    if (p.host) run[type](data);
    return true;
  }
}

/** Phát danh hiệu cuối ván: mỗi người nhiều nhất một danh hiệu, mỗi danh hiệu nhiều nhất một người. */
function titler(list) {
  const taken = new Set();
  const out = [];
  return {
    out,
    give(k, fit, count, order) {
      const best = list.filter((p) => !taken.has(p.id) && fit(p)).sort(order)[0];
      if (best) { taken.add(best.id); out.push({ k, id: best.id, n: count(best) }); }
    },
  };
}

export { Table, text, titler };
