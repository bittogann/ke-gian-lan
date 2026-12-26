/*
 * Luật chơi Ma Sói. Chạy trên máy chủ, không biết gì về mạng hay lưu trữ. Phần chung của các game ở table.js.
 *
 * Một vòng: NIGHT (mọi người cùng chọn) → WITCH (Phù Thủy quyết định) → DAWN (báo tin) → DISCUSSION → VOTING → RESOLUTION → đêm sau.
 * Thợ Săn chết thì chen vào HUNT rồi DAWN (báo phát súng) trước khi đi tiếp.
 *
 * Chống lộ vai: ban đêm ai cũng phải chọn một người (Dân Làng, Phù Thủy, Thợ Săn chọn người mình nghi), nên không ai đoán được vai
 * qua việc có bấm máy hay không. Vai và mọi việc ban đêm chỉ nằm trong secret() và viewFor(), không bao giờ trong view().
 */
import { MINUTES, VOTE_SECONDS, rnd, shuffle } from "./config.js";
import { MIN_WOLF, NIGHT_SECONDS, ROLES, SKIP, SPECIALS, WOLF_DEFAULTS, WT, deckOf, maxWolves, usualWolves, wolfCount } from "./wolf-config.js";
import { Table, titler } from "./table.js";
import { freshLog, noteGone, noteTry, tellAll } from "./nhat-ky.js";

/** Tăng số này khi đổi cấu trúc dữ liệu của ván Ma Sói. Có chữ "wolf" để bản chỉ biết Gián Điệp không đọc nhầm. */
const SCHEMA = "wolf-1";

const isWolf = (p) => p?.role === "wolf";
const talks = ["NIGHT", "WITCH", "DAWN", "DISCUSSION", "VOTING", "RESOLUTION", "HUNT"]; // những lúc người đã chết được chat với nhau

/** st: hit/miss bầu trúng/nhầm Sói, got số phiếu bị nhận, held số lần bỏ phiếu đã trụ qua, slow tổng thứ tự bầu, save số mạng cứu được, hunch số đêm nghi trúng. */
function wolfTitles(players) {
  const list = players.filter((p) => p.inGame && p.st);
  const good = (p) => !isWolf(p);
  const { out, give } = titler(list);
  const by = (k) => (a, b) => b.st[k] - a.st[k] || a.st.slow - b.st.slow;
  give("savior", (p) => p.st.save > 0, (p) => p.st.save, by("save"));
  give("detective", (p) => good(p) && p.st.hit > 0 && p.st.hit >= p.st.miss, (p) => p.st.hit, by("hit"));
  give("hunch", (p) => p.st.hunch > 1, (p) => p.st.hunch, by("hunch"));
  give("actor", (p) => isWolf(p) && p.st.held > 0 && p.st.got > 0, (p) => p.st.held, by("held"));
  give("framed", (p) => good(p) && p.st.got > 1, (p) => p.st.got, by("got"));
  give("lost", (p) => good(p) && p.st.miss > 0 && p.st.miss > p.st.hit, (p) => p.st.miss, by("miss"));
  return out;
}

class WolfEngine extends Table {
  get kind() { return "wolf"; }
  static SCHEMA = SCHEMA;
  static DEFAULTS = WOLF_DEFAULTS;
  blank(code) {
    return {
      ...super.blank(code),
      deck: null, // số lá của từng vai trong ván, ai cũng được biết
      acts: {}, // đêm nay ai chọn ai
      pack: [], packNo: 0, // chat của bầy Sói, xóa mỗi đêm
      bite: null, saved: false, // người bị cắn đêm nay, và Bảo Vệ có che trúng không
      news: null, // tin đang báo: { kind: "dawn" | "shot", dead: [mã], by }
      hunt: null, // Thợ Săn đang chờ bắn
      then: "", // báo tin xong thì sang "day" hay "night"
      ...freshLog(), // nhật ký ván, chỉ công bố khi hết ván
    };
  }
  reset() { return { deck: null, acts: {}, pack: [], bite: null, saved: false, news: null, hunt: null, then: "", ...freshLog() }; }
  wolves() { return this.alive().filter(isWolf); }

  fit() { const { settings: s, players } = this.g; if (s.wolves) s.wolves = Math.min(s.wolves, maxWolves(Math.max(MIN_WOLF, players.length))); }
  setSettings(patch) {
    const s = this.g.settings;
    if (!patch || typeof patch !== "object") return;
    ["open", "reveal", ...SPECIALS].forEach((k) => { if (typeof patch[k] === "boolean") s[k] = patch[k]; });
    // Chọn đúng số thường dùng thì trở về tự tính, để có thêm người vào vẫn hợp.
    if (Number.isInteger(patch.wolves)) s.wolves = patch.wolves <= 0 || patch.wolves === usualWolves(Math.max(MIN_WOLF, this.g.players.length)) ? 0 : patch.wolves;
    if (MINUTES.includes(patch.minutes)) s.minutes = patch.minutes;
    if (VOTE_SECONDS.includes(patch.voteSec)) s.voteSec = patch.voteSec;
    if (NIGHT_SECONDS.includes(patch.nightSec)) s.nightSec = patch.nightSec;
    if (this.g.players.length) this.fit();
    this.commit();
  }

  /* Ai được biết gì */
  /** Gói công khai: không có vai của người còn sống, không có việc ban đêm, không cho biết ai đã chọn xong. */
  view() {
    const g = this.g;
    const over = g.phase === "END_GAME";
    const voting = g.phase === "VOTING";
    return {
      game: this.kind, rid: g.rid, gid: g.gid, code: g.code, phase: g.phase, round: g.round, chat: g.chat, emotes: this.freshEmotes(), throws: this.freshThrows(), talk: this.lobbyTalk(), enters: this.freshEnters(), games: g.games || 0,
      settings: { ...g.settings, wolves: wolfCount(Math.max(MIN_WOLF, g.players.length), g.settings) },
      deck: g.phase === "LOBBY" ? null : g.deck,
      players: g.players.map((p) => ({
        id: p.id, pid: p.pid || "", bot: !!p.bot, name: p.name, avatar: this.look(p), host: !!p.host, connected: p.connected, inGame: p.inGame, isAlive: p.isAlive, left: !!p.left,
        ready: (g.phase === "ROLE_REVEAL" || g.phase === "DISCUSSION") && p.ready, voted: voting && g.votes[p.id] !== undefined, votes: voting ? this.count(p.id) : 0,
        score: p.score, wins: p.wins || 0, rank: this.rank(p), up: over && p.was ? p.was - this.rank(p) : 0,
        role: p.inGame && (over || p.revealed) ? p.role : null, gain: over ? p.gain : 0, won: over && !!p.won,
      })),
      skips: voting ? this.count(SKIP) : 0, need: g.phase === "DISCUSSION" ? this.need() : 0,
      candidates: g.candidates, reso: g.reso, news: g.phase === "DAWN" ? g.news : null, hunter: g.phase === "HUNT" ? g.hunt : null, then: g.phase === "DAWN" ? g.then : "",
      end: over ? g.end : null,
      // Lượt của Phù Thủy dài bao nhiêu chỉ Phù Thủy được biết: chặng này vẫn diễn ra dù Phù Thủy đã chết.
      remain: g.deadline && g.phase !== "WITCH" ? this.left() : null, total: g.phase === "WITCH" ? 0 : g.total,
      clues: [], order: [], turn: 0, busy: false, error: g.error,
    };
  }
  left() { return Math.max(0, this.g.deadline - Date.now()); }
  count(id) { return Object.values(this.g.votes).filter((v) => v === id).length; }
  /** Quá nửa số người còn sống muốn bỏ phiếu thì bỏ phiếu luôn. */
  need() { return Math.floor(this.alive().length / 2) + 1; }

  ghosts(id) {
    const p = this.find(id);
    const g = this.g;
    // Thợ Săn còn phát súng thì chưa được nghe người chết mách.
    return p?.inGame && !p.isAlive && talks.includes(g.phase) && g.hunt !== id ? g.ghost : null;
  }
  viewFor(id, v = this.view()) {
    const mine = super.viewFor(id, v);
    return this.g.phase === "WITCH" && this.brewing(this.find(id)) ? { ...mine, remain: this.left(), total: this.g.total } : mine;
  }
  /** Gói riêng cho một người: vai của mình và những gì vai đó được biết. */
  secret(p) {
    const g = this.g;
    const none = { word: "", clown: false, role: null };
    if (!p.inGame || !p.role || g.phase === "LOBBY") return none;
    const me = { ...none, role: p.role };
    if (isWolf(p)) me.mates = g.players.filter((x) => x.inGame && isWolf(x) && x !== p).map((x) => x.id);
    if (p.role === "seer") me.seen = p.seen;
    if (p.role === "guard") me.last = p.last;
    if (p.role === "witch") Object.assign(me, { heal: p.heal, poison: p.poison });
    if (p.isAlive && g.phase === "NIGHT") {
      me.pick = g.acts[p.id] || null;
      if (isWolf(p)) me.pack = { chat: g.pack, picks: Object.fromEntries(this.wolves().map((w) => [w.id, g.acts[w.id] || null])) };
    }
    if (g.phase === "WITCH" && this.brewing(p)) me.bite = this.doomed(); // người sẽ chết nếu không được cứu
    return me;
  }

  /* Bắt đầu ván */
  orders(idle) {
    return {
      START: () => { if (idle) this.deal(); },
      BUSY: () => { if (idle) this.setBusy(false); }, // giao diện dùng để tắt dòng báo lỗi
    };
  }
  deal() {
    const g = this.g;
    if (g.players.filter((p) => p.connected).length < MIN_WOLF) {
      g.error = `Ma Sói cần ít nhất ${MIN_WOLF} người đang kết nối.`;
      this.commit();
      return;
    }
    this.keep((p) => p.connected);
    this.ensureHost(Date.now());
    this.fit();
    const deck = deckOf(g.players.length, g.settings);
    const cards = shuffle(Object.entries(deck).flatMap(([role, k]) => Array(k).fill(role)));
    g.players.forEach((p, i) => Object.assign(p, {
      role: cards[i], word: null, inGame: true, isAlive: true, revealed: false, left: false, ready: false, hits: 0, gain: 0, won: false,
      seen: [], last: null, heal: true, poison: true, st: { hit: 0, miss: 0, got: 0, held: 0, slow: 0, save: 0, hunch: 0 },
    }));
    Object.assign(g, { ...this.reset(), gid: g.gid + 1, began: Date.now(), deck, chat: [], ghost: [], ghostNo: 0, emotes: [], throws: [], round: 0, votes: {}, candidates: null, reso: null, end: null, error: "", phase: "ROLE_REVEAL" });
    this.setTimer(WT.reveal);
    this.commit();
  }

  /* Ban đêm */
  startNight() {
    const g = this.g;
    g.players.forEach((p) => { p.ready = false; });
    Object.assign(g, { phase: "NIGHT", round: g.round + 1, acts: {}, pack: [], bite: null, saved: false, votes: {}, candidates: null, reso: null, news: null });
    this.setTimer(g.settings.nightSec);
  }
  /** Người này đêm nay được chọn ai. */
  canPick(p, t) {
    if (!t?.inGame || !t.isAlive) return false;
    if (isWolf(p)) return !isWolf(t);
    if (p.role === "guard") return t.id !== p.last;
    return t !== p;
  }
  pickAtNight(p, id) {
    const g = this.g;
    const t = this.find(id);
    // Bầy Sói đổi ý được tới khi hết giờ, những người khác chọn một lần.
    if (!this.canPick(p, t) || (g.acts[p.id] && !isWolf(p))) return false;
    g.acts[p.id] = t.id;
    if (p.role === "seer") p.seen = [...p.seen, { id: t.id, wolf: isWolf(t), night: g.round }];
    else if (p.role !== "guard" && !isWolf(p) && isWolf(t)) p.st.hunch++;
    this.nightCheck();
    return true;
  }
  /** Ai cũng đã chọn và bầy Sói đã thống nhất thì trời sáng sớm hơn. */
  nightCheck() {
    const { acts } = this.g;
    const here = this.alive().filter((p) => p.connected);
    if (here.length && here.every((p) => acts[p.id]) && new Set(this.wolves().map((w) => acts[w.id]).filter(Boolean)).size < 2) this.endNight();
  }
  endNight() {
    const g = this.g;
    // Người nhiều Sói chọn nhất; bằng nhau thì lấy ngẫu nhiên trong số đó.
    const by = {};
    this.wolves().forEach((w) => { const t = g.acts[w.id]; if (t && this.find(t)?.isAlive) by[t] = (by[t] || 0) + 1; });
    const most = Math.max(0, ...Object.values(by));
    const top = Object.keys(by).filter((id) => by[id] === most);
    g.bite = top.length ? top[rnd(top.length)] : null;
    const guard = this.alive().find((p) => p.role === "guard");
    if (guard) {
      guard.last = g.acts[guard.id] || null;
      g.saved = !!g.bite && guard.last === g.bite;
      if (g.saved) guard.st.save++;
    }
    const seer = this.alive().find((p) => p.role === "seer");
    const saw = seer?.seen.find((x) => x.night === g.round);
    // acts: ai chọn ai đêm nay, kể cả người chỉ nghi ngờ. witch, hunter: người đã dùng bình hoặc nổ súng.
    g.log.push({ night: g.round, acts: { ...g.acts }, witch: null, hunter: null, bite: g.bite, guard: guard?.last || null, saw: saw ? { id: saw.id, wolf: saw.wolf } : null, heal: false, poison: null, dead: [], shot: null });
    this.startWitch();
  }
  witch() { return this.alive().find((p) => p.role === "witch"); }
  /** Đúng là Phù Thủy đang có quyền dùng bình. */
  brewing(p) { return !!p?.isAlive && p.role === "witch" && (p.heal || p.poison); }
  doomed() { const { bite, saved } = this.g; return bite && !saved && this.find(bite)?.isAlive ? bite : null; }
  startWitch() {
    const g = this.g;
    const w = this.witch();
    // Không có Phù Thủy, hoặc cả làng đã biết Phù Thủy chết: qua luôn.
    if (!g.deck.witch || (!w && g.settings.reveal)) { this.morning(); return; }
    g.phase = "WITCH";
    // Không ai dùng bình thì vẫn chờ một lúc như thật, để cả làng không suy ra Phù Thủy đã chết hoặc hết bình.
    this.setTimer(this.brewing(w) ? WT.witch : 6 + rnd(9));
  }
  brew(p, data) {
    const g = this.g;
    const log = g.log[g.log.length - 1];
    const hurt = this.doomed();
    if (data?.heal === true && p.heal && hurt) { Object.assign(p, { heal: false }); p.st.save++; log.heal = true; }
    const t = typeof data?.poison === "string" ? this.find(data.poison) : null;
    if (t?.isAlive && t !== p && p.poison) { p.poison = false; log.poison = t.id; }
    if (log.heal || log.poison) log.witch = p.id;
    this.morning();
    return true;
  }
  morning() {
    const g = this.g;
    const log = g.log[g.log.length - 1];
    const dead = [...new Set([log.heal ? null : this.doomed(), log.poison])].map((id) => this.find(id)).filter((p) => p?.isAlive);
    dead.forEach((p) => this.die(p));
    log.dead = dead.map((p) => p.id);
    this.note(dead.length ? `Đêm ${g.round}: ${dead.map((p) => p.name).join(" và ")} đã chết.` : `Đêm ${g.round}: không ai chết.`);
    this.announce({ kind: "dawn", dead: log.dead, by: null }, WT.dawn, "day");
  }

  /* Chết, báo tin, Thợ Săn */
  die(p) {
    p.isAlive = false;
    p.revealed = !!this.g.settings.reveal;
    if (p.role === "hunter") this.g.hunt = p.id;
  }
  announce(news, sec, then) {
    Object.assign(this.g, { phase: "DAWN", news, then });
    this.setTimer(sec);
  }
  /** Báo tin xong: Thợ Săn bắn, rồi xét thắng thua, rồi sang chặng kế. */
  settle() {
    const g = this.g;
    const h = this.find(g.hunt);
    if (h?.connected && this.wolves().length) {
      g.phase = "HUNT";
      h.revealed = true; // phải ra mặt mới bắn được
      this.setTimer(WT.hunt);
      return;
    }
    g.hunt = null;
    if (this.checkWin()) return;
    if (g.then === "day") this.startDay(); else this.startNight();
  }
  shoot(id) {
    const g = this.g;
    const t = id === null ? null : this.find(id);
    if (id !== null && !t?.isAlive) return false;
    const by = g.hunt;
    g.hunt = null;
    if (t) { this.die(t); Object.assign(g.log[g.log.length - 1], { shot: t.id, hunter: by }); }
    this.note(t ? `Thợ Săn ${this.find(by)?.name} bắn chết ${t.name}.` : `Thợ Săn ${this.find(by)?.name} không bắn ai.`);
    this.announce({ kind: "shot", dead: t ? [t.id] : [], by }, WT.shot, g.then);
    return true;
  }

  /* Ban ngày */
  startDay() {
    const g = this.g;
    g.players.forEach((p) => { p.ready = false; });
    Object.assign(g, { phase: "DISCUSSION", votes: {}, candidates: null, reso: null, news: null, tries: [] });
    this.setTimer(g.settings.minutes * 60);
  }
  dayCheck() { if (this.alive().filter((p) => p.ready).length >= this.need()) this.startVoting(); }
  startVoting(candidates = null) {
    const g = this.g;
    Object.assign(g, { phase: "VOTING", votes: {}, candidates });
    this.setTimer(candidates ? Math.max(10, Math.round(g.settings.voteSec / 2)) : g.settings.voteSec);
  }
  tally() {
    const g = this.g;
    const by = {};
    const skip = [];
    this.alive().forEach((p) => {
      const t = g.votes[p.id];
      if (t === SKIP) skip.push(p.id);
      else if (t && this.find(t)?.isAlive) (by[t] = by[t] || []).push(p.id);
    });
    const rows = Object.entries(by).map(([id, voters]) => ({ id, voters })).sort((a, b) => b.voters.length - a.voters.length);
    const most = rows[0]?.voters.length || 0;
    noteTry(g, rows, skip);
    const top = rows.filter((r) => r.voters.length === most);
    // Số phiếu "không treo ai" bằng hoặc hơn người đứng đầu thì tha cả làng.
    const spare = skip.length > 0 && skip.length >= most;
    if (!spare && top.length > 1 && !g.candidates) { this.startVoting(top.map((r) => r.id)); return; }
    const out = !spare && top.length === 1 ? this.find(top[0].id) : null;
    const order = Object.keys(g.votes);
    rows.forEach((row) => {
      const t = this.find(row.id);
      t.st.got += row.voters.length;
      row.voters.forEach((v) => { const { st } = this.find(v); st[isWolf(t) ? "hit" : "miss"]++; st.slow += order.indexOf(v); });
    });
    this.alive().forEach((p) => { if (p !== out) p.st.held++; });
    if (out) {
      this.die(out);
      if (isWolf(out)) top[0].voters.forEach((v) => { const p = this.find(v); if (!isWolf(p)) p.hits++; });
    }
    this.note(out ? `Ngày ${g.round}: cả làng treo cổ ${out.name}.` : `Ngày ${g.round}: không ai bị treo cổ.`);
    const why = out ? "voted" : spare ? "skip" : rows.length ? "tie" : "blank";
    g.log.push({ day: g.round, hang: out?.id || null, why, tries: g.tries, hunter: null, shot: null });
    Object.assign(g, { phase: "RESOLUTION", then: "night", reso: { outId: out?.id || null, why, rows, skip } });
    this.setTimer(WT.resolve);
  }

  /* Thắng thua */
  checkWin() {
    const w = this.wolves().length;
    if (!w) { this.finish("village", "caught"); return true; }
    if (w >= this.alive().length - w) { this.finish("wolf", "outnumber"); return true; }
    return false;
  }
  finish(winner, how) {
    const g = this.g;
    // Thắng: Dân Làng +2, Sói +3. Thắng mà còn sống +1. Mỗi lần góp phiếu treo đúng Sói +1, cho phe Dân Làng.
    this.reward((p) => ROLES[p.role].side === winner && !p.left, (p, won) => (won ? (winner === "wolf" ? 3 : 2) + (p.isAlive ? 1 : 0) : 0) + p.hits);
    g.end = { winner, how, ...tellAll(g), titles: wolfTitles(g.players) };
    Object.assign(g, { phase: "END_GAME", hunt: null });
    this.setTimer(0);
  }

  /** Người rời ván hoặc mất kết nối quá lâu: coi như chết, không được bắn, ván không bị treo. */
  kill(p) {
    const g = this.g;
    Object.assign(p, { isAlive: false, revealed: !!g.settings.reveal, left: true });
    noteGone(g, p.id, g.phase === "NIGHT" || g.phase === "WITCH" || g.phase === "ROLE_REVEAL");
    this.note(`${p.name} đã rời ván.`);
    delete g.votes[p.id];
    Object.keys(g.acts).forEach((k) => { if (k === p.id || (g.acts[k] === p.id && isWolf(this.find(k)))) delete g.acts[k]; });
    Object.keys(g.votes).forEach((k) => { if (g.votes[k] === p.id) delete g.votes[k]; });
    if (g.candidates) g.candidates = g.candidates.filter((id) => id !== p.id);
    // Đang báo tin hoặc chờ phát súng thì để settle() xét.
    if (["DAWN", "RESOLUTION", "HUNT"].includes(g.phase) || this.checkWin()) return;
    if (g.phase === "NIGHT") this.nightCheck();
    else if (g.phase === "DISCUSSION") this.dayCheck();
    else if (g.phase === "ROLE_REVEAL" && this.alive().every((x) => x.ready || !x.connected)) this.startNight();
  }

  /** Thao tác từ một người chơi. Kiểm tra mọi quyền ở đây, không tin dữ liệu gửi lên. */
  act(id, type, data) {
    const g = this.g;
    const p = this.find(id);
    if (!p || this.command(p, type, data)) return;
    if (type === "THROW") { if (this.toss(p, data)) this.commit(); return; }
    if (type === "TALK") { if (this.talk(p, data)) this.commit(); return; }
    if (!p.inGame) return;
    const live = p.isAlive;
    let ok = false;
    if (type === "READY" && g.phase === "ROLE_REVEAL" && live && !p.ready) {
      ok = p.ready = true;
      if (this.alive().every((x) => x.ready || !x.connected)) this.startNight();
    } else if (type === "NIGHT" && g.phase === "NIGHT" && live) ok = this.pickAtNight(p, data);
    else if (type === "PACK" && g.phase === "NIGHT" && live && isWolf(p)) {
      const line = this.line(p, data);
      if (line) g.pack = [...g.pack, { n: ++g.packNo, id: p.id, text: line }].slice(-40);
      ok = !!line;
    } else if (type === "BREW" && g.phase === "WITCH" && this.brewing(p)) ok = this.brew(p, data);
    else if (type === "SHOOT" && g.phase === "HUNT" && g.hunt === p.id) ok = this.shoot(data);
    else if (type === "CHAT" && g.phase === "DISCUSSION" && live) ok = this.say(p, data);
    else if (type === "EMOTE" && g.phase === "DISCUSSION" && live) ok = this.emote(p, data);
    else if (type === "GHOST" && this.ghosts(id)) ok = this.sayGhost(p, data);
    else if (type === "WANT" && g.phase === "DISCUSSION" && live) { ok = true; p.ready = !p.ready; this.dayCheck(); }
    else if (type === "VOTE" && g.phase === "VOTING" && live) {
      const t = data === SKIP ? null : this.find(data);
      if (data !== SKIP && (!t?.isAlive || t === p || (g.candidates && !g.candidates.includes(t.id)))) return;
      delete g.votes[p.id]; // đổi phiếu thì tính lại thứ tự bầu
      g.votes[p.id] = t ? t.id : SKIP;
      ok = true;
    }
    if (ok) this.commit();
  }
  timeout() {
    const { phase } = this.g;
    if (phase === "ROLE_REVEAL") this.startNight();
    else if (phase === "NIGHT") this.endNight();
    else if (phase === "WITCH") this.morning();
    else if (phase === "DAWN" || phase === "RESOLUTION") this.settle();
    else if (phase === "HUNT") this.shoot(null);
    else if (phase === "DISCUSSION") this.startVoting();
    else if (phase === "VOTING") this.tally();
  }
}

export { WolfEngine, wolfTitles };
