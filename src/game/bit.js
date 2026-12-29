/*
 * Phòng chơi BitParty: nhiều trò ngắn nối nhau, cộng điểm, nhiều điểm nhất là vô địch. Chạy trên máy chủ. Phần chung ở table.js, luật từng trò ở bit-luat.js và bit-tro.js.
 *
 * Một vòng: COUNT (giới thiệu trò) → FIGHT (chơi) → SCORE (kết quả vòng) → vòng sau. Hết số vòng thì END_GAME.
 * Sân chơi không nằm trong g mà đi đường nhanh như Đặt Boom: room.js gọi beat() mỗi TICK mili giây, live() nhận phím bấm, lens() giấu điều bí mật trước khi gửi cho từng người.
 */
import { ALONE, BIT_DEFAULTS, GAMES, INTRO, MAX_BIT, MIN_BIT, REST, ROUNDS, TICK } from "./bit-config.js";
import { marks, open, prizes } from "./bit-luat.js";
import { MORE } from "./bit-tro.js";
import { input, lens, pack, primed, run, seat, whole } from "./bit-mang.js";
import { drive } from "./bit-bot.js";
import { rnd } from "./config.js";
import { Table, titler } from "./table.js";

const SCHEMA = "bit-1";
const LAST = ["huc", "sap", "bom", "mua", "dep", "ghe"]; // trò loại dần: người thật bị loại hết thì không bắt họ ngồi xem bot
const playing = (phase) => ["COUNT", "FIGHT", "SCORE"].includes(phase);
const fresh = () => ({ inGame: true, isAlive: true, revealed: false, left: false, role: null, word: null, ready: false, hits: 0, gain: 0, won: false, pts: 0, st: { top: 0, last: 0, hit: 0, oops: 0, zero: 0 } });
const KEYS = Object.keys(GAMES);

class BitEngine extends Table {
  get kind() { return "bit"; }
  /** Bấm phím nhanh nên được gửi nhiều gói hơn game khác. */
  get burst() { return 240; }
  static SCHEMA = SCHEMA;
  static DEFAULTS = BIT_DEFAULTS;
  constructor(saved, code) { super(saved, code); this.s = null; this.ev = []; }
  blank(code) { return { ...super.blank(code), no: 0, play: "", bag: [], show: null }; }
  reset() { this.s = null; this.ev = []; return { show: null, play: "" }; }
  /** Vừa đổi game mà dư người máy thì bớt; người thật thì giữ nguyên. */
  fit() { const { g } = this; while (g.players.length > MAX_BIT && g.players.some((p) => p.bot)) { const out = g.players.findLast((p) => p.bot); g.players = g.players.filter((p) => p !== out); } }
  setSettings(patch) {
    const s = this.g.settings;
    if (!patch || typeof patch !== "object") return;
    if (typeof patch.open === "boolean") s.open = patch.open;
    if (ROUNDS.includes(patch.rounds)) s.rounds = patch.rounds;
    if (Array.isArray(patch.off)) { const off = KEYS.filter((k) => patch.off.includes(k)); if (KEYS.some((k) => !off.includes(k) && !GAMES[k].min)) s.off = off; } // phải còn ít nhất một trò mà hai người cũng chơi được
    this.commit();
  }

  view() {
    const g = this.g;
    const over = g.phase === "END_GAME";
    return {
      game: this.kind, rid: g.rid, gid: g.gid, code: g.code, phase: g.phase, round: g.round, games: g.games || 0, settings: { ...g.settings },
      chat: g.chat, emotes: this.freshEmotes(), throws: this.freshThrows(), talk: this.lobbyTalk(), enters: this.freshEnters(),
      no: g.no, play: g.play || "", show: g.phase === "SCORE" ? g.show : null,
      players: g.players.map((p) => ({
        id: p.id, pid: p.pid || "", bot: !!p.bot, name: p.name, avatar: this.look(p), host: !!p.host, connected: p.connected, inGame: p.inGame, isAlive: p.isAlive, left: !!p.left,
        pts: p.pts || 0, ready: false, score: p.score, wins: p.wins || 0, rank: this.rank(p), up: over && p.was ? p.was - this.rank(p) : 0, role: null, gain: over ? p.gain : 0, won: over && !!p.won,
      })),
      end: over ? g.end : null, remain: g.deadline ? Math.max(0, g.deadline - Date.now()) : null, total: g.total,
      clues: [], order: [], turn: 0, candidates: null, reso: null, busy: g.busy, thinking: false, needKey: false, error: g.error,
    };
  }
  secret() { return { word: "", clown: false }; }

  /* Đường nhanh */
  key() { return `${this.g.rid}|${this.g.no}`; }
  /** Đang chơi thì phòng gọi beat() mỗi chừng này mili giây; 0 là nghỉ. */
  pace() { return this.g.phase === "FIGHT" && this.people().some((p) => p.connected) ? TICK : 0; }
  /** Chạy bù những nhịp bị trễ, nhưng không quá nhiều, để cả phòng không bị giật mạnh sau một lần máy chủ nghẹn. */
  beat(now) {
    const { g, s } = this;
    if (g.phase !== "FIGHT" || !s) return null;
    if (!this.last || now - this.last > 1000) this.last = now - TICK;
    const n = Math.min(4, Math.floor((now - this.last) / TICK + 0.2));
    if (n < 1) return null;
    this.last = Math.max(this.last + n * TICK, now - TICK);
    const e = this.ev.splice(0);
    const bots = g.players.filter((p) => p.bot).map((p) => p.id);
    for (let i = 0; i < n && !s.done; i++) {
      e.push(...drive(s, bots)); e.push(...run(s, e, Math.random));
      if (LAST.includes(s.key) && !s.ps.some((p) => p.alive && !this.find(p.id)?.bot)) s.solo = s.solo || s.t + ALONE;
    }
    // Người thật bị loại hết: cho xem thêm vài giây rồi máy chủ chơi nốt phần của bot trong một lượt, để vẫn có người thắng thật.
    if (s.solo && s.t >= s.solo) for (let i = 0; i < 3000 && !s.done; i++) { drive(s, bots); run(s, [], Math.random); }
    e.forEach(([k, by]) => { const p = k === "hit" && s.ps[by] && this.find(s.ps[by].id); if (p?.st) p.st.hit++; });
    // Vừa nạp lại sân đã lưu thì gửi trọn sân, vì máy người chơi đang giữ một sân mới hơn.
    const d = this.stale ? this.picture() : { k: this.key(), ...pack(s, e, this.seen = this.seen || primed(s)) };
    this.stale = false;
    if (s.done) this.endRound();
    return d;
  }
  /** Gói cho đúng một người: trò có bí mật thì che bớt. */
  lens(id, d) {
    const { s } = this;
    if (!s || !["tron", "pha"].includes(s.key) || !d || (!d.all && !d.p)) return d;
    const i = s.ps.findIndex((p) => p.id === id);
    if (!d.all) return lens(s, i, d);
    const all = lens(s, i, d.all);
    return all === d.all ? d : { ...d, all };
  }
  /** Phím bấm: { k: khóa vòng, i: [số thứ tự, hướng, đã giữ hướng cũ mấy nhịp, có bấm nút không, đang nhìn thấy nhịp nào] }, { k, v: ghế người bị nghi, -2 là bỏ qua }. */
  live(id, d) {
    const { s } = this;
    if (this.g.phase !== "FIGHT" || !s || s.done || d?.k !== this.key()) return null;
    const at = s.ps.findIndex((x) => x.id === id); const p = s.ps[at];
    if (!p?.alive) return null;
    if (Array.isArray(d.i) && d.i.length <= 5 && d.i.every(Number.isInteger) && d.i[0] > (p.next?.n ?? p.ack) && d.i[1] >= 0 && d.i[1] <= 16) input(s, at, d.i, this.ev, Math.random);
    if (Number.isInteger(d.v) && s.vote) MORE.pha.choose(s, at, d.v);
    return null; // kết quả nằm trong gói của nhịp kế tiếp
  }
  /** Cả sân; có id thì đã che những gì người đó không được biết. */
  picture(id) { if (!this.s || !playing(this.g.phase)) return null; const d = { k: this.key(), all: whole(this.s) }; return id ? this.lens(id, d) : d; }
  /** room.js gọi riêng cho từng người lúc họ vừa vào, hoặc cho cả phòng khi mở vòng mới. */
  unveil() { if (!this.hung) return null; this.hung = false; return this.picture(); }
  saveInk() { return this.s ? { k: this.key(), s: this.s } : null; }
  loadInk(saved) { this.s = saved?.k === this.key() ? saved.s : null; this.last = 0; this.seen = null; this.stale = !!this.s; }
  /** Máy chủ vừa khởi động lại: có sân đã lưu thì chơi tiếp, không thì chơi lại vòng này. */
  woke() { if (playing(this.g.phase) && !this.s) { this.g.round--; this.nextRound(); } }

  /* Diễn biến */
  orders(idle) { return { START: () => { if (idle) this.deal(); }, BUSY: () => { this.setBusy(false); } }; }
  deal() {
    const g = this.g;
    const here = g.players.filter((p) => p.connected);
    if (here.length < MIN_BIT) { g.error = `Cần ít nhất ${MIN_BIT} người đang kết nối.`; this.commit(); return; }
    if (here.length > MAX_BIT) { g.error = `BitParty chơi tối đa ${MAX_BIT} người.`; this.commit(); return; }
    this.keep((p) => p.connected);
    this.ensureHost(Date.now());
    g.players.forEach((p) => Object.assign(p, fresh()));
    Object.assign(g, { ...this.reset(), busy: false, error: "", gid: g.gid + 1, began: Date.now(), chat: [], throws: [], end: null, round: 0 });
    this.nextRound();
  }
  /** Bốc trò kế tiếp: hết lượt các trò đang bật rồi mới lặp lại, trò cần đông người thì đợi khi đủ. */
  draw(n) {
    const g = this.g;
    const can = (k) => !g.settings.off.includes(k) && n >= (GAMES[k].min || 0);
    const left = () => g.bag.filter(can);
    if (!left().length) { const list = KEYS.filter(can); for (let i = list.length - 1; i > 0; i--) { const j = rnd(i + 1); [list[i], list[j]] = [list[j], list[i]]; } if (list.length > 1 && list[0] === g.play) list.push(list.shift()); g.bag = list; }
    const [k] = left(); g.bag = g.bag.filter((x) => x !== k); return k;
  }
  nextRound() {
    const g = this.g;
    g.players.forEach((p) => {
      if (!p.connected) return;
      if (!p.inGame) Object.assign(p, fresh()); // vào giữa ván thì chơi từ vòng này
      else if (p.left) Object.assign(p, { isAlive: true, left: false }); // rớt mạng lâu rồi quay lại
    });
    const list = this.alive();
    Object.assign(g, { phase: "COUNT", round: g.round + 1, no: g.no + 1, show: null, play: this.draw(list.length) });
    this.s = open(g.play, list.map((p) => p.id));
    this.s.ps.forEach(seat);
    Object.assign(this, { last: 0, hung: true, ev: [], seen: null, stale: false });
    this.setTimer(INTRO);
    this.commit();
  }
  endRound() {
    const g = this.g;
    const { s } = this;
    const got = prizes(s); const best = Math.max(...got); const m = marks(s);
    const first = Math.min(...s.ps.filter((p) => !p.alive).map((p) => p.out), Infinity);
    s.ps.forEach((x, i) => {
      const p = this.find(x.id);
      if (!p?.st) return;
      p.pts += got[i]; if (got[i] === best && best > 0) p.st.top++; if (x.alive && LAST.includes(s.key)) p.st.last++; if (x.out === first && !x.alive && LAST.includes(s.key)) p.st.oops++; if (!got[i]) p.st.zero++;
    });
    const rows = s.ps.map((p, i) => ({ id: p.id, gain: got[i], alive: p.alive, n: this.tally(s, p, i, m[i]), ...(p.team !== undefined && { team: p.team }) }));
    const goals = s.key === "bong" ? s.goals : s.key === "keo" ? MORE.keo.score(s) : null;
    Object.assign(g, { phase: "SCORE", show: { play: s.key, rows, best, ...(goals && { goals }), ...(s.key === "pha" && { bad: s.ps[s.bad].id, saved: MORE.pha.win(s) === 1 }), ...(s.key === "tron" && { seek: s.ps[s.seek].id }) } });
    this.setTimer(REST);
    this.commit();
  }
  /** Con số để khoe ở bảng kết quả; null là trò đó không đếm gì. */
  tally(s, p, i, mark) {
    if (["xu", "nhay", "duong", "vit", "chuot", "quan"].includes(s.key)) return p.pts;
    if (s.key === "to") return Math.round((Math.max(0, mark) / s.own.length) * 100);
    if (s.key === "dua" || s.key === "den") return p.fin ? Math.round((p.fin * TICK) / 100) / 10 : null;
    if (s.key === "tron" && i === s.seek) return p.got;
    if (s.key === "zombie" && p.sick) return p.sick > 1 ? Math.round((p.sick * TICK) / 1000) : 0;
    if (LAST.includes(s.key) && !p.alive) return Math.round((p.out * TICK) / 1000);
    return null;
  }
  finish() {
    const g = this.g;
    const list = this.alive();
    const above = (p) => list.filter((x) => x.pts > p.pts).length;
    // Cùng cách tính với các game kia: nhất 3, nhì 2, ba 1, và không quá số người mình vượt qua.
    this.reward((p) => p.isAlive && p.pts > 0 && above(p) === 0, (p) => (p.isAlive && p.pts > 0 ? Math.max(0, Math.min(3 - above(p), list.filter((x) => x.pts < p.pts).length)) : 0));
    const { out, give } = titler(g.players.filter((p) => p.inGame && p.st)); const by = (k) => (a, b) => b.st[k] - a.st[k];
    give("ace", (p) => p.st.top > 1, (p) => p.st.top, by("top")); give("bully", (p) => p.st.hit > 3, (p) => p.st.hit, by("hit")); give("tough", (p) => p.st.last > 1, (p) => p.st.last, by("last"));
    give("oops", (p) => p.st.oops > 1, (p) => p.st.oops, by("oops")); if (g.round > 2) give("steady", (p) => !p.st.zero && p.pts > 0, (p) => p.pts, (a, b) => b.pts - a.pts);
    g.end = { titles: out };
    Object.assign(g, { ...this.reset(), phase: "END_GAME" });
    this.setTimer(0);
    this.commit();
  }

  /* Ra, vào, rớt mạng */
  drop(id) { super.drop(id); const p = this.s?.ps.find((x) => x.id === id); if (p) Object.assign(p, { d: 0, next: null }); }
  back(id) { super.back(id); const p = this.s?.ps.find((x) => x.id === id); if (p) Object.assign(p, { ack: 0, since: 0, trail: [], next: null, d: 0 }); }
  kill(p) {
    Object.assign(p, { isAlive: false, left: true });
    this.note(`${p.name} đã rời ván.`);
    const x = this.s?.ps.find((q) => q.id === p.id);
    if (x?.alive) Object.assign(x, { alive: false, out: this.s.t, d: 0, next: null });
    if (p.discAt === 1) this.keep((q) => q !== p);
    if (this.alive().length < MIN_BIT) this.finish();
  }
  act(id, type, data) {
    const p = this.find(id);
    if (!p || this.command(p, type, data)) return;
    if (type === "THROW") { if (this.toss(p, data)) this.commit(); return; }
    if (type === "TALK") { if (this.talk(p, data)) this.commit(); return; }
    if (type === "EMOTE" && this.emote(p, data)) this.commit();
  }
  timeout() {
    const g = this.g;
    if (g.phase === "COUNT") { g.phase = "FIGHT"; this.last = 0; this.setTimer(0); }
    else if (g.phase === "SCORE") { if (g.round >= g.settings.rounds) this.finish(); else this.nextRound(); }
  }
}

export { BitEngine };
