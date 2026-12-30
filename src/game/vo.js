/*
 * Phòng chơi Võ Đài Loạn Đả. Chạy trên máy chủ. Phần chung ở table.js, luật trận đấu ở vo-luat.js, mạng ở vo-mang.js.
 *
 * Một ván: PICK (chọn phái) → COUNT (đếm ngược) → FIGHT (đấu) → END_GAME (kết quả, điểm hạng).
 * Sân đấu không nằm trong g mà đi đường nhanh như Đặt Boom: room.js gọi beat() mỗi TICK mili giây, live() nhận phím bấm.
 * Điểm hạng nằm ở bảng vo trong cơ sở dữ liệu: việc "voRank" đọc điểm, việc "voGive" cộng điểm (jobs.js).
 */
import { ALONE, ARENAS, COUNT, KEYS_VO, MAX_VO, MINUTES_VO, MIN_VO, MODES_VO, PICK, PRIZE, PRIZE_TEAM, RANDOM_ARENA, TICK, VO_DEFAULTS } from "./vo-config.js";
import { IDLE, open, places } from "./vo-luat.js";
import { input, pack, primed, run, seat, whole } from "./vo-mang.js";
import { drive } from "./vo-bot.js";
import { rnd, shuffle, uid } from "./config.js";
import { Table, titler } from "./table.js";

const SCHEMA = "vo-1";
const SHORT = 40e3; // ván kết thúc nhanh hơn chừng này thì không tính hạng
const fresh = () => ({ inGame: true, isAlive: true, revealed: false, left: false, role: null, word: null, ready: false, hits: 0, gain: 0, won: false, lock: false, st: { ko: 0, dmg: 0, ult: 0, self: 0, block: 0, got: 0 } });
const playing = (phase) => phase === "COUNT" || phase === "FIGHT";

class VoEngine extends Table {
  get kind() { return "vo"; }
  /** Bấm phím nhanh nên được gửi nhiều gói hơn game khác. */
  get burst() { return 260; }
  static SCHEMA = SCHEMA;
  static DEFAULTS = VO_DEFAULTS;
  constructor(saved, code) { super(saved, code); this.s = null; this.asked = new Set(); }
  blank(code) { return { ...super.blank(code), no: 0, arena: "" }; }
  reset() { this.s = null; return { arena: "" }; }
  get duo() { return this.g.settings.mode === "doi"; }
  /** Vừa đổi game mà dư người máy thì bớt; người thật thì giữ nguyên. */
  fit() { const { g } = this; while (g.players.length > MAX_VO && g.players.some((p) => p.bot)) { const out = g.players.findLast((p) => p.bot); g.players = g.players.filter((p) => p !== out); } }
  /** Ai chưa có đội thì vào đội ít người hơn; ở phòng chờ mà hai đội lệch thì người vào sau cùng chuyển sang, ưu tiên bot. Ai chưa biết điểm hạng thì hỏi cơ sở dữ liệu. */
  commit() {
    const { g } = this; const of = (t) => g.players.filter((p) => p.team === t);
    g.players.forEach((p) => { if (p.team !== 0 && p.team !== 1) p.team = of(0).length <= of(1).length ? 0 : 1; });
    if (g.phase === "LOBBY" || g.phase === "END_GAME") for (const t of [0, 1]) while (of(t).length > of(1 - t).length + 1) { const list = of(t); (list.findLast((p) => p.bot) || list.at(-1)).team = 1 - t; }
    const need = g.players.filter((p) => p.pid && p.voOf !== p.pid && !this.asked.has(p.pid)).map((p) => p.pid);
    if (need.length) { need.forEach((k) => this.asked.add(k)); this.events.push({ t: "job", id: `hang-${uid(8)}`, name: "voRank", data: { uids: need } }); }
    super.commit();
  }
  /** Kết quả đọc hoặc cộng điểm hạng: { pts: { mã tài khoản: điểm } }. */
  done(id, result) {
    if (!id.startsWith("hang-")) return super.done(id, result);
    if (result.pts) this.g.players.forEach((p) => { if (Object.hasOwn(result.pts, p.pid)) { p.vo = result.pts[p.pid]; p.voOf = p.pid; const row = this.g.phase === "END_GAME" && result.given && this.g.end?.rows.find((r) => r.id === p.id); if (row) row.pts = p.vo; } });
    else this.asked.clear(); // chưa đọc được thì lần sau hỏi lại
    super.commit(); return true;
  }
  /** Đổi đội. Ai cũng tự đổi được khi đội kia có chỗ hoặc có bot nhường; chủ phòng thì đổi được cho mọi người. */
  swapTeam(by, id) {
    const p = this.find(id);
    if (!p || (p !== by && !by.host) || !["LOBBY", "END_GAME"].includes(this.g.phase)) return;
    const there = this.g.players.filter((q) => q.team === 1 - p.team); const here = this.g.players.length - there.length;
    if (there.length >= here) { const back = there.findLast((q) => q.bot) || (by.host ? there.at(-1) : null); if (!back) return; back.team = p.team; }
    p.team = 1 - p.team; this.commit();
  }
  setSettings(patch) {
    const s = this.g.settings;
    if (!patch || typeof patch !== "object") return;
    if (typeof patch.open === "boolean") s.open = patch.open;
    if (typeof patch.items === "boolean") s.items = patch.items;
    if (MINUTES_VO.includes(patch.minutes)) s.minutes = patch.minutes;
    if (typeof patch.mode === "string" && Object.hasOwn(MODES_VO, patch.mode)) s.mode = patch.mode;
    if (patch.arena === RANDOM_ARENA || (typeof patch.arena === "string" && Object.hasOwn(ARENAS, patch.arena))) s.arena = patch.arena;
    this.commit();
  }

  view() {
    const g = this.g; const over = g.phase === "END_GAME";
    return {
      game: this.kind, rid: g.rid, gid: g.gid, code: g.code, phase: g.phase, round: g.round, games: g.games || 0, settings: { ...g.settings },
      chat: g.chat, emotes: this.freshEmotes(), throws: this.freshThrows(), talk: this.lobbyTalk(), enters: this.freshEnters(),
      no: g.no, arena: g.arena || "",
      players: g.players.map((p) => ({
        id: p.id, pid: p.pid || "", bot: !!p.bot, name: p.name, team: p.team ?? null, avatar: this.look(p), host: !!p.host, connected: p.connected, inGame: p.inGame, isAlive: p.isAlive, left: !!p.left,
        school: p.school || "", lock: !!p.lock, vo: p.pid && p.voOf === p.pid ? p.vo : null, ready: false,
        score: p.score, wins: p.wins || 0, rank: this.rank(p), up: over && p.was ? p.was - this.rank(p) : 0, role: null, gain: over ? p.gain : 0, won: over && !!p.won,
      })),
      end: over ? g.end : null, remain: g.deadline ? Math.max(0, g.deadline - Date.now()) : null, total: g.total,
      clues: [], order: [], turn: 0, candidates: null, reso: null, busy: g.busy, thinking: false, needKey: false, error: g.error,
    };
  }
  secret() { return { word: "", clown: false }; }

  /* Đường nhanh */
  key() { return `${this.g.rid}|${this.g.no}`; }
  /** Đang có trận thì phòng gọi beat() mỗi chừng này mili giây; 0 là nghỉ. */
  pace() { return this.g.phase === "FIGHT" && this.people().some((p) => p.connected) ? TICK : 0; }
  /** Chạy bù những nhịp bị trễ, nhưng không quá nhiều, để cả phòng không bị giật mạnh sau một lần máy chủ nghẹn. */
  beat(now) {
    const { g, s } = this;
    if (g.phase !== "FIGHT" || !s) return null;
    if (!this.last || now - this.last > 1000) this.last = now - TICK;
    const n = Math.min(4, Math.floor((now - this.last) / TICK + 0.2));
    if (n < 1) return null;
    this.last = Math.max(this.last + n * TICK, now - TICK);
    const e = []; const bots = g.players.filter((p) => p.bot).map((p) => p.id);
    for (let i = 0; i < n && !s.done; i++) {
      drive(s, bots); e.push(...run(s, Math.random));
      if (!s.ps.some((p) => p.alive && !this.find(p.id)?.bot)) s.solo = s.solo || s.t + ALONE;
    }
    // Người thật bị loại hết: cho xem thêm vài giây rồi máy chủ đánh nốt phần của bot trong một lượt, để vẫn có người thắng thật.
    if (s.solo && s.t >= s.solo) for (let i = 0; i < 6000 && !s.done; i++) { drive(s, bots); run(s, Math.random); }
    const d = this.stale ? this.picture() : { k: this.key(), ...pack(s, e, this.seen = this.seen || primed(s)) }; // vừa nạp lại sân đã lưu thì gửi trọn sân
    this.stale = false;
    if (s.done) this.finish();
    return d;
  }
  /** Phím bấm: { k: khóa ván, i: [số thứ tự, hướng, đã giữ hướng cũ mấy nhịp, nút, đang nhìn thấy nhịp nào] }. */
  live(id, d) {
    const { s } = this;
    if (this.g.phase !== "FIGHT" || !s || s.done || d?.k !== this.key()) return null;
    const at = s.ps.findIndex((x) => x.id === id); const p = s.ps[at];
    if (!p?.alive || p.out || !Array.isArray(d.i) || d.i.length !== 5 || !d.i.every(Number.isInteger)) return null;
    const [n, dir, , btn] = d.i;
    if (n > (p.next?.n ?? p.ack) && dir >= 0 && dir < 9 && btn >= 0 && btn < 16) input(s, at, d.i);
    return null; // kết quả nằm trong gói của nhịp kế tiếp
  }
  picture() { return this.s && playing(this.g.phase) ? { k: this.key(), all: whole(this.s) } : null; }
  unveil() { if (!this.hung) return null; this.hung = false; return this.picture(); }
  saveInk() { return this.s ? { k: this.key(), s: this.s } : null; }
  loadInk(saved) { this.s = saved?.k === this.key() ? saved.s : null; this.last = 0; this.seen = null; this.stale = !!this.s; }
  /** Máy chủ vừa khởi động lại: có sân đã lưu thì đấu tiếp, không thì đấu lại ván này. */
  woke() { if (playing(this.g.phase) && !this.s) this.enterArena(); }

  /* Diễn biến */
  orders(idle) { return { START: () => { if (idle) this.deal(); }, BUSY: () => { this.setBusy(false); } }; }
  deal() {
    const g = this.g; const here = g.players.filter((p) => p.connected); const no = (error) => { g.error = error; this.commit(); };
    if (here.length < MIN_VO) return no(`Cần ít nhất ${MIN_VO} người đang kết nối.`);
    if (here.length > MAX_VO) return no(`Võ Đài Loạn Đả chơi tối đa ${MAX_VO} người.`);
    if (this.duo && here.length < 4) return no("2 đấu 2 cần đủ 4 người. Thêm bot cho đủ nhé.");
    this.keep((p) => p.connected); this.ensureHost(Date.now());
    g.players.forEach((p) => Object.assign(p, fresh()));
    const last = g.lastArena; const list = Object.keys(ARENAS).filter((k) => k !== last);
    Object.assign(g, { ...this.reset(), busy: false, error: "", gid: g.gid + 1, no: g.no + 1, began: Date.now(), chat: [], throws: [], end: null, round: 1, phase: "PICK", gone: {}, names: {} });
    g.arena = g.lastArena = g.settings.arena === RANDOM_ARENA ? list[rnd(list.length)] : g.settings.arena;
    // Bot chọn phái ngẫu nhiên, cố không trùng nhau. Người thật giữ phái của ván trước, chưa có thì gợi ý một phái.
    const bag = shuffle(KEYS_VO);
    g.players.forEach((p) => { if (p.bot) Object.assign(p, { school: bag.pop(), lock: true }); else if (!KEYS_VO.includes(p.school)) p.school = bag.pop(); });
    this.setTimer(PICK); this.commit(); return undefined;
  }
  pick(p, data) {
    const g = this.g; if (g.phase !== "PICK" || !p.inGame || p.lock || !data || typeof data !== "object") return;
    if (typeof data.k === "string" && KEYS_VO.includes(data.k)) p.school = data.k;
    if (data.lock === true) p.lock = true;
    if (this.alive().every((q) => q.lock || !q.connected)) this.enterArena(); else this.commit();
  }
  enterArena() {
    const g = this.g; const list = this.alive();
    // Đấu đội: xếp xen kẽ để hai đội đứng hai bên.
    const order = this.duo ? [0, 1].flatMap((n) => [0, 1].map((t) => list.filter((p) => p.team === t)[n])).filter(Boolean) : shuffle(list);
    this.s = open(g.arena, order.map((p) => ({ id: p.id, sk: Math.max(0, KEYS_VO.indexOf(p.school)), team: p.team })), { minutes: g.settings.minutes, items: g.settings.items, teams: this.duo });
    this.s.ps.forEach(seat); Object.assign(this, { last: 0, hung: true, seen: null, stale: false });
    g.phase = "COUNT"; this.setTimer(COUNT); this.commit();
  }
  finish() {
    const g = this.g; const { s } = this;
    if (!s) { Object.assign(g, { ...this.reset(), phase: "END_GAME", end: { rows: [], titles: [], arena: g.arena, ranked: false } }); this.setTimer(0); this.commit(); return; }
    const pl = places(s); const all = s.ps.length;
    s.ps.forEach((x) => { const p = this.find(x.id); if (p) p.st = { ...x.st }; });
    const at = (p) => pl[s.ps.findIndex((x) => x.id === p.id)] ?? 99; const seated = (p) => at(p) < 99;
    // Cùng cách tính với các game kia: nhất 3, nhì 2, ba 1, và không quá số người mình vượt qua.
    this.reward((p) => seated(p) && at(p) === 1 && !p.left, (p) => (seated(p) && !p.left ? Math.max(0, Math.min(4 - at(p), pl.filter((v) => v > at(p)).length)) : 0));
    // Điểm hạng: chỉ ván toàn người thật và không quá ngắn. Bỏ ván giữa chừng vẫn bị trừ như người đứng cuối.
    const ranked = s.ps.length >= MIN_VO && s.ps.every((x) => !this.bots.has(x.id)) && Date.now() - g.began >= SHORT;
    const give = (i) => (s.teams ? PRIZE_TEAM[pl[i] - 1] : PRIZE[all]?.[pl[i] - 1]) ?? 0; const gifts = [];
    const rows = s.ps.map((x, i) => {
      const p = this.find(x.id); const delta = ranked ? give(i) : 0; const pid = p?.pid || g.gone?.[x.id] || "";
      if (ranked && pid) gifts.push([pid, delta, pl[i] === 1 ? 1 : 0]);
      return { id: x.id, name: p?.name || g.names?.[x.id] || "Người đã rời", school: KEYS_VO[x.sk], place: pl[i], team: s.teams ? x.team : null, ko: x.st.ko, dmg: Math.round(x.st.dmg), lives: x.lives, delta: ranked && pid ? delta : null, pts: p?.pid && p.voOf === p.pid ? Math.max(0, p.vo + delta) : null };
    }).sort((a, b) => a.place - b.place || b.ko - a.ko);
    if (gifts.length) this.events.push({ t: "job", id: `hang-${uid(8)}`, name: "voGive", data: { game: `${g.rid}|${g.gid}`, rows: gifts } });
    g.players.forEach((p) => { const r = rows.find((x) => x.id === p.id); if (r && r.pts !== null) p.vo = r.pts; });
    const { out, give: hand } = titler(g.players.filter((p) => p.inGame && p.st)); const by = (k) => (a, b) => b.st[k] - a.st[k];
    hand("fist", (p) => p.st.ko > 1, (p) => p.st.ko, by("ko")); hand("storm", (p) => p.st.dmg > 200, (p) => Math.round(p.st.dmg), by("dmg")); hand("wall", (p) => p.st.block > 3, (p) => p.st.block, by("block")); hand("looter", (p) => p.st.got > 2, (p) => p.st.got, by("got")); hand("slip", (p) => p.st.self > 1, (p) => p.st.self, by("self"));
    Object.assign(g, { arena: g.arena, phase: "END_GAME", end: { rows, titles: out, arena: g.arena, ranked, teams: s.teams } }); this.s = null;
    this.setTimer(0); this.commit();
  }
  get bots() { return new Set(this.g.players.filter((p) => p.bot).map((p) => p.id)); }

  /* Ra, vào, rớt mạng */
  drop(id) { super.drop(id); const p = this.s?.ps.find((x) => x.id === id); if (p) Object.assign(p, { d: IDLE, next: null }); if (this.g.phase === "PICK" && this.alive().some((q) => q.connected) && this.alive().every((q) => q.lock || !q.connected)) this.enterArena(); }
  back(id) { super.back(id); const p = this.s?.ps.find((x) => x.id === id); if (p) Object.assign(p, { ack: 0, since: 0, trail: [], next: null, d: IDLE }); }
  kill(p) {
    const g = this.g; Object.assign(p, { isAlive: false, left: true }); this.note(`${p.name} đã rời ván.`);
    const { s } = this; const i = s ? s.ps.findIndex((q) => q.id === p.id) : -1;
    if (i >= 0 && s.ps[i].alive) { Object.assign(s.ps[i], { alive: false, d: IDLE, next: null, away: 0 }); s.order.push(i); }
    if (s) { g.gone = { ...g.gone, [p.id]: p.pid || "" }; g.names = { ...g.names, [p.id]: p.name }; }
    if (p.discAt === 1) this.keep((q) => q !== p);
    const rest = this.alive();
    if (rest.length < MIN_VO || (this.duo && new Set(rest.map((q) => q.team)).size < 2)) this.finish();
    else if (g.phase === "PICK" && rest.every((q) => q.lock)) this.enterArena();
  }
  act(id, type, data) {
    const p = this.find(id);
    if (!p || this.command(p, type, data)) return;
    if (type === "PICK") { this.pick(p, data); return; }
    if (type === "TEAM") { this.swapTeam(p, data || id); return; }
    if (type === "THROW") { if (this.toss(p, data)) this.commit(); return; }
    if (type === "TALK") { if (this.talk(p, data)) this.commit(); return; }
    if (type === "EMOTE" && this.emote(p, data)) this.commit();
  }
  timeout() {
    const g = this.g;
    if (g.phase === "PICK") this.enterArena();
    else if (g.phase === "COUNT") { g.phase = "FIGHT"; this.last = 0; this.setTimer(0); }
  }
}

export { VoEngine };
