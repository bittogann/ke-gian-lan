/*
 * Luật chơi Đặt Boom, thời gian thực. Chạy trên máy chủ, không biết gì về mạng hay lưu trữ. Phần chung ở table.js, bàn đấu ở boom-luat.js.
 *
 * Một hiệp: COUNT (đếm ngược 3 giây) → FIGHT (đấu) → SCORE (kết quả hiệp) → hiệp sau. Hết số hiệp thì END_GAME.
 *
 * Bàn đấu không nằm trong g, để mỗi nhịp không kéo theo việc phát và lưu cả ván. Nó đi đường nhanh: room.js gọi beat() mỗi TICK mili giây
 * rồi gửi thẳng gói trả về cho cả phòng; live() nhận phím bấm.
 */
import { ALONE, BOOM_DEFAULTS, COUNT, DROPS, MAPS, MAX_ROUNDS, MIN_BOOM, RANDOM_MAP, REST, ROUND_SECONDS, SIZES, TICK } from "./boom-config.js";
import { arena, kickBomb, pack, putBomb, step, steer, whole } from "./boom-luat.js";
import { drive } from "./boom-bot.js";
import { rnd } from "./config.js";
import { Table, titler } from "./table.js";

const SCHEMA = "boom-1";
const playing = (phase) => ["COUNT", "FIGHT", "SCORE"].includes(phase);
const fresh = () => ({ inGame: true, isAlive: true, revealed: false, left: false, role: null, word: null, ready: false, hits: 0, gain: 0, won: false, pts: 0, rounds: 0, st: { kills: 0, broke: 0, got: 0, self: 0 } });

function boomTitles(players) {
  const { out, give } = titler(players.filter((p) => p.inGame && p.st));
  const by = (k) => (a, b) => b.st[k] - a.st[k];
  give("hunter", (p) => p.st.kills > 1, (p) => p.st.kills, by("kills"));
  give("digger", (p) => p.st.broke > 9, (p) => p.st.broke, by("broke"));
  give("picker", (p) => p.st.got > 4, (p) => p.st.got, by("got"));
  give("oops", (p) => p.st.self > 1, (p) => p.st.self, by("self"));
  return out;
}

class BoomEngine extends Table {
  get kind() { return "boom"; }
  /** Bấm phím nhanh nên được gửi nhiều gói hơn game khác. */
  get burst() { return 160; }
  static SCHEMA = SCHEMA;
  static DEFAULTS = BOOM_DEFAULTS;
  constructor(saved, code) { super(saved, code); this.s = null; }
  blank(code) { return { ...super.blank(code), no: 0, map: "", show: null }; }
  reset() { this.s = null; return { show: null }; }
  setSettings(patch) {
    const s = this.g.settings;
    if (!patch || typeof patch !== "object") return;
    if (typeof patch.open === "boolean") s.open = patch.open;
    if (Number.isInteger(patch.rounds)) s.rounds = Math.min(MAX_ROUNDS, Math.max(1, patch.rounds));
    if (ROUND_SECONDS.includes(patch.roundSec)) s.roundSec = patch.roundSec;
    if (typeof patch.drop === "string" && Object.hasOwn(DROPS, patch.drop)) s.drop = patch.drop;
    if (typeof patch.size === "string" && Object.hasOwn(SIZES, patch.size)) s.size = patch.size;
    if (patch.map === RANDOM_MAP || (typeof patch.map === "string" && Object.hasOwn(MAPS, patch.map))) s.map = patch.map;
    this.commit();
  }

  view() {
    const g = this.g;
    const over = g.phase === "END_GAME";
    return {
      game: this.kind, rid: g.rid, gid: g.gid, code: g.code, phase: g.phase, round: g.round, games: g.games || 0, settings: { ...g.settings },
      chat: g.chat, emotes: this.freshEmotes(), throws: this.freshThrows(), talk: this.lobbyTalk(), enters: this.freshEnters(),
      no: g.no, map: g.map || "", show: g.phase === "SCORE" ? g.show : null,
      players: g.players.map((p) => ({
        id: p.id, pid: p.pid || "", bot: !!p.bot, name: p.name, avatar: this.look(p), host: !!p.host, connected: p.connected, inGame: p.inGame, isAlive: p.isAlive, left: !!p.left,
        pts: p.pts || 0, rounds: p.rounds || 0, kills: p.st?.kills || 0, ready: false,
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
    const { g } = this;
    if (g.phase !== "FIGHT" || !this.s) return null;
    if (!this.last || now - this.last > 1000) this.last = now - TICK;
    const n = Math.min(4, Math.floor((now - this.last) / TICK + 0.2));
    if (n < 1) return null;
    this.last = Math.max(this.last + n * TICK, now - TICK);
    const { s } = this;
    const e = [];
    for (let i = 0; i < n && !this.judge(); i++) { drive(s, g.players.filter((p) => p.bot).map((p) => p.id)); e.push(...step(s)); }
    // Vừa nạp lại bàn đấu đã lưu thì gửi cả bàn, vì máy người chơi đang giữ một bàn mới hơn.
    const d = this.stale ? this.picture() : { k: this.key(), ...pack(s, e) };
    this.stale = false;
    if (this.judge()) this.endRound();
    return d;
  }
  /** Hiệp đã ngã ngũ chưa. Chỉ xét sau khi cả nhịp đã tính xong, nên hai người cùng trúng lửa là hòa. */
  judge() {
    const { s } = this;
    const live = s.ps.filter((p) => p.alive);
    if (!live.some((p) => !this.find(p.id)?.bot)) s.left = Math.min(s.left, ALONE);
    return live.length < 2 || s.left <= 0;
  }
  /** Phím bấm: { k: khóa hiệp, i: [số thứ tự, hướng, đã giữ hướng cũ mấy nhịp] }, { k, b: ô + 1 } đặt bom, { k, q: 1 } đá bom. */
  live(id, d) {
    const p = this.g.phase === "FIGHT" && d?.k === this.key() && this.s?.ps.find((x) => x.id === id);
    if (!p?.alive) return null;
    if (Array.isArray(d.i) && d.i.every(Number.isInteger) && d.i[0] > (p.next?.n ?? p.ack) && d.i[1] >= 0 && d.i[1] < 5) steer(p, d.i[0], d.i[1], d.i[2] || 0);
    if (Number.isInteger(d.b) && d.b > 0) putBomb(this.s, p, d.b - 1);
    if (d.q) kickBomb(this.s, p);
    return null; // kết quả nằm trong gói của nhịp kế tiếp
  }
  picture() { return this.s && playing(this.g.phase) ? { k: this.key(), all: whole(this.s) } : null; }
  unveil() { if (!this.hung) return null; this.hung = false; return this.picture(); }
  saveInk() { return this.s ? { k: this.key(), s: this.s } : null; }
  loadInk(saved) { this.s = saved?.k === this.key() ? saved.s : null; this.last = 0; this.stale = !!this.s; }
  /** Máy chủ vừa khởi động lại: có bàn đấu đã lưu thì đấu tiếp, không thì đấu lại hiệp này. */
  woke() { if (playing(this.g.phase) && !this.s) { this.g.round--; this.nextRound(); } }

  /* Diễn biến */
  orders(idle) {
    return {
      START: () => { if (idle) this.deal(); },
      BUSY: () => { this.setBusy(false); },
    };
  }
  deal() {
    const g = this.g;
    if (g.players.filter((p) => p.connected).length < MIN_BOOM) { g.error = `Cần ít nhất ${MIN_BOOM} người đang kết nối.`; this.commit(); return; }
    this.keep((p) => p.connected);
    this.ensureHost(Date.now());
    g.players.forEach((p) => Object.assign(p, fresh()));
    Object.assign(g, { ...this.reset(), busy: false, error: "", gid: g.gid + 1, began: Date.now(), chat: [], throws: [], end: null, round: 0 });
    this.nextRound();
  }
  nextRound() {
    const g = this.g;
    g.players.forEach((p) => {
      if (!p.connected) return;
      if (!p.inGame) Object.assign(p, fresh()); // vào giữa ván thì đấu từ hiệp này
      else if (p.left) Object.assign(p, { isAlive: true, left: false }); // rớt mạng lâu rồi quay lại
    });
    Object.assign(g, { phase: "COUNT", round: g.round + 1, no: g.no + 1, show: null });
    const maps = Object.keys(MAPS).filter((k) => k !== g.map); // ngẫu nhiên thì không trùng hiệp trước
    g.map = g.settings.map === RANDOM_MAP ? maps[rnd(maps.length)] : g.settings.map;
    this.s = arena(this.alive().map((p) => p.id), { ...g.settings, map: g.map });
    this.last = 0;
    this.hung = true;
    this.setTimer(COUNT);
    this.commit();
  }
  /** Người thắng hiệp: người sống sót cuối cùng. Hết giờ mà còn nhiều người thì ai hạ nhiều hơn trong hiệp này; vẫn bằng thì hòa. */
  endRound() {
    const g = this.g;
    const { s } = this;
    const live = s.ps.filter((p) => p.alive).sort((a, b) => b.kills - a.kills);
    const win = live.length === 1 || (live.length > 1 && live[0].kills > live[1].kills) ? live[0] : null;
    s.ps.forEach((x) => {
      const p = this.find(x.id);
      if (!p?.st) return;
      for (const k of ["kills", "broke", "got", "self"]) p.st[k] += x[k];
      if (x === win) p.rounds++;
      p.pts = p.rounds * 100 + p.st.kills; // xếp theo số hiệp thắng, rồi tới số người đã hạ
    });
    Object.assign(g, { phase: "SCORE", show: { by: win?.id || null, why: live.length > 1 ? "time" : live.length ? "last" : "none", rows: s.ps.map((p) => ({ id: p.id, kills: p.kills, alive: p.alive })) } });
    this.setTimer(REST);
    this.commit();
  }
  finish() {
    const g = this.g;
    const list = this.alive();
    const above = (p) => list.filter((x) => x.pts > p.pts).length;
    // Cùng cách tính với Họa Sĩ Tay Mơ: nhất 3, nhì 2, ba 1, và không quá số người mình vượt qua.
    this.reward((p) => p.isAlive && p.pts > 0 && above(p) === 0, (p) => (p.isAlive && p.pts > 0 ? Math.max(0, Math.min(3 - above(p), list.filter((x) => x.pts < p.pts).length)) : 0));
    g.end = { titles: boomTitles(g.players) };
    Object.assign(g, { ...this.reset(), phase: "END_GAME" });
    this.setTimer(0);
    this.commit();
  }

  /* Ra, vào, rớt mạng */
  drop(id) { super.drop(id); const p = this.s?.ps.find((x) => x.id === id); if (p) Object.assign(p, { d: 0, next: null }); }
  back(id) { super.back(id); const p = this.s?.ps.find((x) => x.id === id); if (p) Object.assign(p, { ack: 0, since: 0, next: null, d: 0 }); }
  kill(p) {
    Object.assign(p, { isAlive: false, left: true });
    this.note(`${p.name} đã rời ván.`);
    const x = this.s?.ps.find((q) => q.id === p.id);
    if (x) x.alive = false;
    if (p.discAt === 1) this.keep((q) => q !== p);
    if (this.alive().length < MIN_BOOM) this.finish();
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

export { BoomEngine };
