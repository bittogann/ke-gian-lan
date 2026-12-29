/*
 * Luật chơi Đặt Boom, thời gian thực. Chạy trên máy chủ, không biết gì về mạng hay lưu trữ. Phần chung ở table.js, bàn đấu ở boom-luat.js.
 *
 * Một hiệp: COUNT (đếm ngược 3 giây, hiệp đầu 5) → FIGHT (đấu) → SCORE (kết quả hiệp) → hiệp sau. Hết số hiệp thì END_GAME.
 *
 * Bàn đấu không nằm trong g, để mỗi nhịp không kéo theo việc phát và lưu cả ván. Nó đi đường nhanh: room.js gọi beat() mỗi TICK mili giây
 * rồi gửi thẳng gói trả về cho cả phòng; live() nhận phím bấm.
 */
import { ALONE, BOOM_DEFAULTS, BOSS_SECONDS, COUNT, DROPS, GHOST, MAPS, MAX_BOOM, MAX_ROUNDS, MIN_BOOM, MODES, OPEN, RANDOM_MAP, REST, ROUND_SECONDS, TICK } from "./boom-config.js";
import { arena, free, kickBomb, lap, pack, putBomb, step, steer, throwBomb, whole } from "./boom-luat.js";
import { drive } from "./boom-bot.js";
import { rnd } from "./config.js";
import { Table, titler } from "./table.js";

const SCHEMA = "boom-6";
const playing = (phase) => ["COUNT", "FIGHT", "SCORE"].includes(phase);
const fresh = () => ({ inGame: true, isAlive: true, revealed: false, left: false, role: null, word: null, ready: false, hits: 0, gain: 0, won: false, pts: 0, rounds: 0, st: { kills: 0, broke: 0, got: 0, self: 0 } });

function boomTitles(players, boss) {
  const { out, give } = titler(players.filter((p) => p.inGame && p.st));
  const by = (k) => (a, b) => b.st[k] - a.st[k];
  if (boss) give("slayer", (p) => p.st.kills > 2, (p) => p.st.kills, by("kills")); else give("hunter", (p) => p.st.kills > 1, (p) => p.st.kills, by("kills"));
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
  blank(code) { return { ...super.blank(code), no: 0, map: "", show: null, faced: [], downs: 0 }; }
  reset() { this.s = null; return { show: null, faced: [], downs: 0 }; }
  /** Đánh boss: 1 tới 4 người cùng phe, mỗi hiệp một con. */
  get coop() { return this.g.settings.mode === "boss"; }
  get least() { return this.coop ? 1 : MIN_BOOM; }
  get duo() { return this.g.settings.mode === "doi"; }
  /** Vừa đổi game mà dư người máy thì bớt; người thật thì giữ nguyên. */
  fit() { const { g } = this; while (g.players.length > MAX_BOOM && g.players.some((p) => p.bot)) { const out = g.players.findLast((p) => p.bot); g.players = g.players.filter((p) => p !== out); } }
  /** Ai chưa có đội thì vào đội ít người hơn. Đang ở phòng chờ mà hai đội lệch thì người vào sau cùng của đội đông chuyển sang, ưu tiên bot. */
  commit() {
    const { g } = this;
    const of = (t) => g.players.filter((p) => p.team === t);
    g.players.forEach((p) => { if (p.team !== 0 && p.team !== 1) p.team = of(0).length <= of(1).length ? 0 : 1; });
    if (g.phase === "LOBBY" || g.phase === "END_GAME") for (const t of [0, 1]) while (of(t).length > of(1 - t).length + 1) { const list = of(t); (list.findLast((p) => p.bot) || list.at(-1)).team = 1 - t; }
    super.commit();
  }
  /** Đổi đội. Ai cũng tự đổi được khi đội kia còn chỗ hoặc có bot nhường; chủ phòng thì đổi được cho mọi người. */
  swapTeam(by, id) {
    const p = this.find(id);
    if (!p || (p !== by && !by.host) || !["LOBBY", "END_GAME"].includes(this.g.phase)) return;
    const there = this.g.players.filter((q) => q.team === 1 - p.team);
    const here = this.g.players.length - there.length;
    if (there.length >= here) { // phải có người đổi ngược lại thì hai đội mới đều
      const back = there.findLast((q) => q.bot) || (by.host ? there.at(-1) : null);
      if (!back) return;
      back.team = p.team;
    }
    p.team = 1 - p.team;
    this.commit();
  }
  setSettings(patch) {
    const s = this.g.settings;
    if (!patch || typeof patch !== "object") return;
    if (typeof patch.open === "boolean") s.open = patch.open;
    if (Number.isInteger(patch.rounds)) s.rounds = Math.min(MAX_ROUNDS, Math.max(1, patch.rounds));
    if (ROUND_SECONDS.includes(patch.roundSec)) s.roundSec = patch.roundSec;
    if (typeof patch.drop === "string" && Object.hasOwn(DROPS, patch.drop)) s.drop = patch.drop;
    if (typeof patch.mode === "string" && Object.hasOwn(MODES, patch.mode)) s.mode = patch.mode;
    if (patch.map === RANDOM_MAP || (typeof patch.map === "string" && Object.hasOwn(MAPS, patch.map))) s.map = patch.map;
    this.commit();
  }

  view() {
    const g = this.g;
    const over = g.phase === "END_GAME";
    return {
      game: this.kind, rid: g.rid, gid: g.gid, code: g.code, phase: g.phase, round: g.round, games: g.games || 0, settings: { ...g.settings },
      chat: g.chat, emotes: this.freshEmotes(), throws: this.freshThrows(), talk: this.lobbyTalk(), enters: this.freshEnters(),
      no: g.no, map: g.map || "", downs: g.downs || 0, show: g.phase === "SCORE" ? g.show : null,
      players: g.players.map((p) => ({
        id: p.id, pid: p.pid || "", bot: !!p.bot, name: p.name, team: p.team ?? null, avatar: this.look(p), host: !!p.host, connected: p.connected, inGame: p.inGame, isAlive: p.isAlive, left: !!p.left,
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
    if (s.boss) return s.boss.hp <= 0 || !live.length || s.left <= 0;
    if (!live.some((p) => !this.find(p.id)?.bot)) s.left = Math.min(s.left, ALONE);
    return new Set(live.map((p) => p.team ?? p.id)).size < 2 || s.left <= 0; // đấu đội: còn đúng một đội
  }
  /** Phím bấm: { k: khóa hiệp, i: [số thứ tự, hướng, đã giữ hướng cũ mấy nhịp] }, { k, b: ô + 1 } đặt bom, { k, q: 1 } đá bom.
   *  Đã bị loại thì { k, o: chỗ đứng ngoài bàn x 100 }, { k, h: [chỗ đứng x 100, xa mấy ô] } ném bom vào. */
  live(id, d) {
    const p = this.g.phase === "FIGHT" && d?.k === this.key() && this.s?.ps.find((x) => x.id === id);
    if (!p || p.gone) return null;
    if (!p.alive) {
      const at = (u) => Number.isInteger(u) && u >= 0 && u < lap(this.s) * 100;
      if (at(d.o)) p.u = d.o / 100;
      if (Array.isArray(d.h) && at(d.h[0]) && Number.isInteger(d.h[1]) && d.h[1] > 0 && d.h[1] <= GHOST.far) throwBomb(this.s, p, d.h[0] / 100, d.h[1]);
      return null;
    }
    if (!free(p)) return null; // đang bị nhốt trong bóng
    if (Array.isArray(d.i) && d.i.every(Number.isInteger) && d.i[0] > (p.next?.n ?? p.ack) && d.i[1] >= 0 && d.i[1] < 5) steer(this.s, p, d.i[0], d.i[1], d.i[2] || 0);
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
    if (g.players.filter((p) => p.connected).length < this.least) { g.error = `Cần ít nhất ${this.least} người đang kết nối.`; this.commit(); return; }
    const here = g.players.filter((p) => p.connected);
    if (here.length > MAX_BOOM) { g.error = `Đặt Boom chơi tối đa ${MAX_BOOM} người.`; this.commit(); return; }
    if (this.duo && here.length < 4) { g.error = "Đội 2 đấu 2 cần đủ 4 người. Thêm bot cho đủ nhé."; this.commit(); return; }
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
    g.faced = [...(g.faced || []), g.map];
    const maps = Object.keys(MAPS).filter((k) => (this.coop ? !g.faced.includes(k) || g.faced.length > 6 : k !== g.map)); // ngẫu nhiên thì không trùng hiệp trước; đánh boss thì không gặp lại con đã đánh
    g.map = g.settings.map === RANDOM_MAP ? maps[rnd(maps.length)] : g.settings.map;
    const list = this.alive();
    this.s = arena(list.map((p) => p.id), { ...g.settings, ...(this.coop && { roundSec: BOSS_SECONDS }), map: g.map, boss: this.coop, teams: this.duo ? list.map((p) => p.team) : null });
    this.last = 0;
    this.hung = true;
    this.setTimer(g.round === 1 ? OPEN : COUNT);
    this.commit();
  }
  /**
   * Người (hoặc đội) thắng hiệp: bên sống sót cuối cùng. Hết giờ mà còn nhiều bên: đấu đội thì đội còn nhiều người hơn, rồi tới số lần hạ đối thủ trong hiệp;
   * đấu lẻ thì chỉ xét số lần hạ. Vẫn bằng thì hòa.
   */
  endRound() {
    const g = this.g;
    const { s } = this;
    if (s.boss) { this.endBoss(); return; }
    const side = (p) => p.team ?? p.id;
    const sides = [...new Set(s.ps.map(side))].map((k) => { const all = s.ps.filter((p) => side(p) === k); return { k, all, in: all.some((p) => p.alive), up: all.filter(free).length, kills: all.reduce((n, p) => n + p.kills, 0) }; });
    const live = sides.filter((x) => x.in).sort((a, b) => b.up - a.up || b.kills - a.kills);
    const win = live.length === 1 || (live.length > 1 && (live[0].up > live[1].up || live[0].kills > live[1].kills)) ? live[0] : null;
    s.ps.forEach((x) => {
      const p = this.find(x.id);
      if (!p?.st) return;
      for (const k of ["kills", "broke", "got", "self"]) p.st[k] += x[k];
      if (win?.all.includes(x)) p.rounds++;
    });
    // Xếp theo số hiệp thắng, rồi tới số lần hạ đối thủ. Đấu đội thì hai người cùng đội bằng điểm nhau.
    g.players.filter((p) => p.st).forEach((p) => { const team = this.duo ? g.players.filter((q) => q.st && q.inGame && q.team === p.team) : [p]; p.pts = Math.max(...team.map((q) => q.rounds)) * 100 + team.reduce((n, q) => n + q.st.kills, 0); });
    Object.assign(g, { phase: "SCORE", show: { by: win && !this.duo ? win.k : null, team: win && this.duo ? win.k : null, why: live.length > 1 ? "time" : live.length ? "last" : "none", rows: s.ps.map((p) => ({ id: p.id, kills: p.kills, alive: p.alive })) } });
    this.setTimer(REST);
    this.commit();
  }
  /** Hạ được boss thì cả phe thắng hiệp, kể cả người đã bị loại. */
  endBoss() {
    const g = this.g;
    const { s } = this;
    const won = s.boss.hp <= 0;
    if (won) g.downs = (g.downs || 0) + 1;
    s.ps.forEach((x) => {
      const p = this.find(x.id);
      if (!p?.st) return;
      for (const k of ["kills", "broke", "got", "self"]) p.st[k] += x[k];
      if (won) p.rounds++;
      p.pts = p.rounds * 100 + p.st.kills;
    });
    Object.assign(g, { phase: "SCORE", show: { by: null, team: null, boss: won ? "win" : "lose", hp: Math.ceil((s.boss.hp / s.boss.max) * 100), why: won ? "last" : s.left <= 0 ? "time" : "none", rows: s.ps.map((p) => ({ id: p.id, kills: p.kills, alive: p.alive })) } });
    this.setTimer(REST);
    this.commit();
  }
  finish() {
    const g = this.g;
    if (this.coop) {
      // Thắng ván là hạ được từ một nửa số boss. Không cộng điểm xếp hạng, vì đánh với máy chứ không đấu với ai.
      const won = g.downs > 0 && g.downs * 2 >= g.round;
      this.reward((p) => won && p.isAlive && p.rounds > 0, () => 0);
      g.end = { titles: boomTitles(g.players, true), downs: g.downs, of: g.round };
      Object.assign(g, { ...this.reset(), phase: "END_GAME" });
      this.setTimer(0);
      this.commit();
      return;
    }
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
  back(id) { super.back(id); const p = this.s?.ps.find((x) => x.id === id); if (p) Object.assign(p, { ack: 0, since: 0, trail: [], next: null, d: 0 }); }
  kill(p) {
    Object.assign(p, { isAlive: false, left: true });
    this.note(`${p.name} đã rời ván.`);
    const x = this.s?.ps.find((q) => q.id === p.id);
    if (x) Object.assign(x, { alive: false, gone: true, trap: 0, d: 0, next: null });
    if (p.discAt === 1) this.keep((q) => q !== p);
    const rest = this.alive();
    if (rest.length < this.least || (this.duo && new Set(rest.map((q) => q.team)).size < 2)) this.finish();
  }
  act(id, type, data) {
    const p = this.find(id);
    if (!p || this.command(p, type, data)) return;
    if (type === "TEAM") { this.swapTeam(p, data || id); return; }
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
