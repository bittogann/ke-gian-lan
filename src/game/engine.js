/*
 * Luật chơi Gián Điệp. Chạy trên máy chủ, mỗi phòng một GameEngine. Không biết gì về mạng hay lưu trữ.
 *
 * Phần nền online (src/online/room.js) chỉ dùng các tên sau, đổi luật thì giữ nguyên chúng:
 *   new GameEngine(saved, code)   mở phòng mới, hoặc dựng lại từ save()
 *   save()                        dữ liệu để cất
 *   addPlayer(who), back(id), drop(id), leave(id), setProfile(p, who), find(id)
 *   act(id, type, data)           mọi thao tác của người chơi
 *   tick(now), wakeAt(), shift(ms)
 *   viewFor(id, view()), secret(p), info()
 *   done(id, kết quả), woke()     kết quả của việc chậm (jobs.js); phòng vừa dựng lại
 *   dirty, events                 có gì mới để phát; việc nhờ phần nền làm: kick, close, result, job, game (đổi game)
 *
 * Phần nào game nào cũng cần (ghế, chủ phòng, chat, điểm) nằm ở table.js. Luật Ma Sói ở wolf.js.
 */
import { hasBad, censor } from "./filter.js";
import { DEFAULTS, MAX_WAVES, MINUTES, MIN_PLAYERS, T, VOTE_SECONDS, WHITE, maxCheats, norm, pairProblem, rnd, shuffle, uid, withClown, withWhite } from "./config.js";
import { Table, text, titler } from "./table.js";
import { freshLog, noteGone, noteTry, tellAll } from "./nhat-ky.js";

/** Tăng số này khi đổi cấu trúc dữ liệu của ván. Phòng đang mở theo cấu trúc cũ sẽ về phòng chờ, giữ người và điểm. */
const SCHEMA = 1;

/**
 * Danh hiệu cuối ván, chỉ dựa vào phiếu bầu thật của ván đó. Mỗi người nhận nhiều nhất một danh hiệu,
 * mỗi danh hiệu có nhiều nhất một người; không ai đủ điều kiện thì bỏ qua.
 * st: hit/miss là số lần bầu trúng/nhầm, got là số phiếu bị nhận, held là số lần bỏ phiếu đã trụ qua, slow là tổng thứ tự bầu.
 */
function awardTitles(players) {
  const list = players.filter((p) => p.inGame && p.st);
  const honest = (p) => p.role === "honest";
  const { out, give } = titler(list);
  give("detective", (p) => honest(p) && p.st.hit > 0 && p.st.hit >= p.st.miss, (p) => p.st.hit, (a, b) => b.st.hit - a.st.hit || a.st.miss - b.st.miss || a.st.slow - b.st.slow);
  give("actor", (p) => (p.role === "cheat" || p.role === "white") && p.st.held > 0, (p) => p.st.held, (a, b) => b.st.held - a.st.held || a.st.got - b.st.got);
  give("framed", (p) => honest(p) && p.st.got > 1, (p) => p.st.got, (a, b) => b.st.got - a.st.got || a.st.slow - b.st.slow);
  give("lost", (p) => honest(p) && p.st.miss > 0 && p.st.miss > p.st.hit, (p) => p.st.miss, (a, b) => b.st.miss - a.st.miss || a.st.hit - b.st.hit || a.st.slow - b.st.slow);
  return out;
}

class GameEngine extends Table {
  get kind() { return "spy"; }
  static SCHEMA = SCHEMA;
  static DEFAULTS = DEFAULTS;
  blank(code) { return { ...super.blank(code), clues: [], wave: 0, waveIn: 0, order: [], turn: 0, topic: "", pair: null, guessed: [], asker: null, keyUntil: 0, ...freshLog() }; }
  fit() { this.capCheats(); }
  /** Gói công khai cho cả phòng: tuyệt đối không có vai trò người còn sống, từ khóa hay ai bầu cho ai khi đang bỏ phiếu (chỉ có tổng số phiếu). */
  view() {
    const g = this.g;
    const over = g.phase === "END_GAME";
    return {
      game: this.kind, rid: g.rid, gid: g.gid, code: g.code, wave: g.wave, waveIn: g.waveIn, clues: g.clues, chat: g.chat, phase: g.phase, round: g.round, topic: g.phase === "LOBBY" ? "" : g.topic,
      settings: { cheats: g.settings.cheats, minutes: g.settings.minutes, voteSec: g.settings.voteSec, waves: g.settings.waves, open: !!g.settings.open, white: !!g.settings.white, clown: !!g.settings.clown },
      white: g.phase !== "LOBBY" && g.players.some((p) => p.inGame && p.role === "white"), // chỉ cho biết ván có Mũ Trắng, không cho biết là ai
      emotes: this.freshEmotes(), throws: this.freshThrows(), talk: this.lobbyTalk(), enters: this.freshEnters(),
      games: g.games || 0, // số ván đã xong từ khi mở phòng hoặc từ lần chơi lại từ 0
      clown: g.phase !== "LOBBY" && g.players.some((p) => p.inGame && p.role === "clown"),
      asker: g.phase === "COMEBACK" ? g.asker : null,
      players: g.players.map((p) => ({
        id: p.id, pid: p.pid || "", bot: !!p.bot, name: p.name, avatar: this.look(p), host: !!p.host, connected: p.connected, inGame: p.inGame, isAlive: p.isAlive,
        ready: p.ready, voted: g.phase === "VOTING" && g.votes[p.id] !== undefined,
        votes: g.phase === "VOTING" ? Object.values(g.votes).filter((v) => v === p.id).length : 0, score: p.score, wins: p.wins || 0, rank: this.rank(p), up: over && p.was ? p.was - this.rank(p) : 0,
        role: p.inGame && (over || p.revealed) ? p.role : null, gain: over ? p.gain : 0, won: over && !!p.won,
      })),
      order: g.order, turn: g.turn, candidates: g.candidates, reso: g.reso,
      guessers: g.phase === "COMEBACK" ? this.guessers().map((p) => p.id) : [],
      end: over ? g.end : null,
      remain: g.deadline ? Math.max(0, g.deadline - Date.now()) : null, total: g.total,
      busy: g.busy, thinking: !!g.job, needKey: Date.now() < g.keyUntil, error: g.error,
    };
  }

  /** Chat riêng của người đã bị loại. Không nằm trong view(): máy của người còn chơi không bao giờ nhận được. */
  ghosts(id) {
    const p = this.find(id);
    const g = this.g;
    return p?.inGame && !p.isAlive && ["DISCUSSION", "VOTING"].includes(g.phase) ? g.ghost || [] : null;
  }
  capCheats() {
    const g = this.g;
    g.settings.cheats = Math.min(g.settings.cheats, maxCheats(Math.max(3, g.players.length), g.settings));
  }
  setSettings(patch) {
    const s = this.g.settings;
    if (!patch || typeof patch !== "object") return;
    ["open", "white", "clown"].forEach((k) => { if (typeof patch[k] === "boolean") s[k] = patch[k]; });
    if (Number.isInteger(patch.cheats)) s.cheats = Math.max(1, patch.cheats);
    if (MINUTES.includes(patch.minutes)) s.minutes = patch.minutes;
    if (VOTE_SECONDS.includes(patch.voteSec)) s.voteSec = patch.voteSec;
    if (Number.isInteger(patch.waves)) s.waves = Math.min(MAX_WAVES, Math.max(1, patch.waves));
    this.capCheats();
    this.commit();
  }

  /** Máy chủ nhờ AI nghĩ cặp từ cho ván mới. */
  think(hint) {
    const g = this.g;
    if (g.busy || g.players.filter((p) => p.connected).length < MIN_PLAYERS) return;
    this.setBusy(true, "", uid(8));
    this.events.push({ t: "job", id: g.job, name: "pair", data: { hint: text(hint, 60), used: g.used } });
  }
  /** Kết quả của một việc đã nhờ. Việc cũ đã bị bỏ thì không làm gì. */
  done(id, result) {
    if (super.done(id, result)) return;
    const { pair, pools, error, keyUntil } = result;
    const g = this.g;
    if (!g.busy || g.job !== id) return;
    if (pools) { this.deal(this.waitingPair, pools); return; }
    g.keyUntil = keyUntil || 0;
    if (pair) this.dealChecked(pair); else this.setBusy(false, error);
  }
  /** Phòng vừa được dựng lại từ bản lưu: việc đang nhờ dở đã mất. */
  woke() { if (this.g.busy && this.g.job) this.setBusy(false, "AI vừa bị ngắt giữa chừng. Bấm thử lại nhé."); }
  /** Chia bài với cặp từ này nếu dùng được. */
  dealChecked(raw) {
    const pair = { topic: text(raw?.topic, 40), civilianWord: text(raw?.civilianWord, 40), impostorWord: text(raw?.impostorWord, 40) };
    const bad = !pair.topic || pairProblem(pair, []) || Object.values(pair).some(hasBad);
    if (!bad && this.g.players.some((p) => p.bot)) {
      // Có bot: nhờ AI nghĩ sẵn gợi ý cho từng từ rồi mới chia bài.
      this.waitingPair = pair;
      this.setBusy(true, "", uid(8));
      this.events.push({ t: "job", id: this.g.job, name: "hints", data: { pair } });
      return;
    }
    if (bad) this.setBusy(false, "Cặp từ AI vừa nghĩ không dùng được. Bấm thử lại nhé."); else this.deal(pair);
  }

  /* Bắt đầu ván */
  /** pools: { từ: [gợi ý] } cho bot. Mỗi bot chỉ nhận gợi ý của từ mình cầm. */
  deal(pair, pools = {}) {
    const g = this.g;
    Object.assign(g, { busy: false, error: "", job: "", used: [...g.used, pair.civilianWord, pair.impostorWord].slice(-60) });
    this.keep((p) => p.connected);
    this.ensureHost(Date.now());
    if (g.players.length < MIN_PLAYERS) {
      g.phase = "LOBBY";
      g.error = `Cần ít nhất ${MIN_PLAYERS} người đang kết nối.`;
      this.commit();
      return false;
    }
    const cheats = Math.min(g.settings.cheats, maxCheats(g.players.length, g.settings));
    const seats = shuffle(g.players.map((p) => p.id));
    const bad = new Set(seats.slice(0, cheats));
    const white = withWhite(g.settings, seats.length) ? seats[cheats] : null;
    const clown = withClown(g.settings, seats.length) ? seats[cheats + 1] : null;
    g.players.forEach((p) => {
      if (p.bot) p.bot.mem = { gid: g.gid + 1 };
      p.role = p.id === white ? "white" : p.id === clown ? "clown" : bad.has(p.id) ? "cheat" : "honest";
      p.word = p.id === white ? WHITE : bad.has(p.id) ? pair.impostorWord : pair.civilianWord;
      Object.assign(p, { inGame: true, isAlive: true, revealed: false, left: false, ready: false, hits: 0, gain: 0, won: false, st: { hit: 0, miss: 0, got: 0, held: 0, slow: 0 } });
      if (p.bot && pools[p.word]) p.bot.mem.pool = shuffle(pools[p.word]);
    });
    Object.assign(g, {
      gid: g.gid + 1, began: Date.now(), wave: 0, clues: [], chat: [], ghost: [], ghostNo: 0, emotes: [], throws: [],
      pair, topic: pair.topic, round: 0, votes: {}, candidates: null, reso: null, end: null, guessed: [], asker: null, order: [], turn: 0, ...freshLog(),
      phase: "ROLE_REVEAL",
    });
    this.setTimer(T.reveal);
    this.commit();
    return true;
  }

  startDiscussion() {
    const g = this.g;
    Object.assign(g, { phase: "DISCUSSION", round: g.round + 1, wave: g.wave + 1, waveIn: 1, order: shuffle(this.alive().map((p) => p.id)), turn: 0, votes: {}, candidates: null, reso: null, tries: [] });
    // Mũ Trắng không phải mở màn ván, vì khi đó chưa có gợi ý nào để dựa vào.
    if (g.round === 1 && g.order.length > 1 && this.find(g.order[0]).role === "white") {
      const k = 1 + rnd(g.order.length - 1);
      [g.order[0], g.order[k]] = [g.order[k], g.order[0]];
    }
    this.setTimer(T.turn);
  }
  nextTurn() {
    const g = this.g;
    const step = () => { do g.turn++; while (g.turn < g.order.length && !this.find(g.order[g.turn])?.isAlive); };
    step();
    // Hết một đợt mà còn đợt nữa: cả bàn gợi ý thêm một lượt, theo đúng thứ tự cũ.
    if (g.turn >= g.order.length && g.waveIn < (g.settings.waves || 1)) {
      g.waveIn++;
      g.wave++;
      g.turn = -1;
      step();
    }
    // Mỗi người 60 giây; khi ai cũng đã nói thì chuyển sang tranh luận chung.
    this.setTimer(g.turn < g.order.length ? T.turn : g.settings.minutes * 60);
  }
  startVoting(candidates = null) {
    const g = this.g;
    Object.assign(g, { phase: "VOTING", votes: {}, candidates });
    // Bầu lại chỉ có một nửa thời gian.
    const sec = g.settings.voteSec || T.vote;
    this.setTimer(candidates ? Math.max(10, Math.round(sec / 2)) : sec);
  }
  tally() {
    const g = this.g;
    const ok = new Set(g.candidates || this.alive().map((p) => p.id));
    const by = {};
    this.alive().forEach((p) => {
      const t = g.votes[p.id];
      if (t && ok.has(t) && this.find(t)?.isAlive) (by[t] = by[t] || []).push(p.id);
    });
    const rows = Object.entries(by).map(([id, voters]) => ({ id, voters })).sort((a, b) => b.voters.length - a.voters.length);
    const top = rows.filter((r) => r.voters.length === rows[0].voters.length);
    noteTry(g, rows);
    if (top.length > 1 && !g.candidates) {
      this.startVoting(top.map((r) => r.id));
      return;
    }
    const out = top.length === 1 ? this.find(top[0].id) : null;
    const order = Object.keys(g.votes);
    rows.forEach((row) => {
      const t = this.find(row.id);
      const bad = t.role === "cheat" || t.role === "white";
      if (t.st) t.st.got += row.voters.length;
      row.voters.forEach((v) => { const st = this.find(v)?.st; if (st) { st[bad ? "hit" : "miss"]++; st.slow += order.indexOf(v); } });
    });
    this.alive().forEach((p) => { if (p !== out && p.st) p.st.held++; });
    if (out) {
      out.isAlive = false;
      out.revealed = true;
      if (out.role === "cheat" || out.role === "white") top[0].voters.forEach((v) => { const p = this.find(v); if (p.role === "honest") p.hits++; });
    }
    const why = out ? "voted" : rows.length ? "tie" : "blank";
    g.log = [...(g.log || []), { day: g.round, hang: out?.id || null, why, tries: g.tries }];
    Object.assign(g, { phase: "RESOLUTION", reso: { outId: out?.id || null, why, rows } });
    this.setTimer(T.resolve);
  }

  /* Điều kiện thắng */
  checkWin() {
    const n = { honest: 0, cheat: 0, white: 0, clown: 0 }; // Kẻ Hề không tính cho phe nào
    this.alive().forEach((p) => { n[p.role]++; });
    if (!n.cheat && !n.white) {
      this.ask("cheat");
      if (!this.guessers().length) this.finish("honest", "caught");
      return true;
    }
    // Kẻ gian đông bằng phe Trung Thực thì thắng; Mũ Trắng còn sống lúc đó thắng chung, hoặc thắng một mình nếu kẻ gian đã hết.
    if (n.honest <= Math.max(n.cheat, n.white)) { this.finish(n.cheat ? "cheat" : "white", "outnumber"); return true; }
    return false;
  }
  /** Mở lượt đoán từ khóa cho một phe: "cheat" khi đã bị lộ hết, "white" ngay khi Mũ Trắng bị bầu loại. */
  ask(role) {
    this.g.phase = "COMEBACK";
    this.g.asker = role;
    this.setTimer(T.comeback);
  }
  /** Xem xong kết quả bỏ phiếu. */
  afterVote() {
    const out = this.find(this.g.reso?.outId);
    if (out?.role === "clown") { this.finish("clown", "voted"); return; }
    if (out?.role === "white") {
      this.ask("white");
      if (this.guessers().length) return;
    }
    if (!this.checkWin()) this.startDiscussion();
  }
  /** Hết người đoán hoặc hết giờ mà chưa ai đoán trúng. */
  missed() {
    if (this.g.asker !== "white") { this.finish("honest", "caught"); return; }
    if (this.checkWin()) return;
    this.note(`${WHITE} đoán không trúng, ván tiếp tục.`, this.g.round + 1);
    this.startDiscussion();
  }
  guessers() {
    return this.g.players.filter((p) => p.inGame && p.role === (this.g.asker || "cheat") && p.connected && !this.g.guessed.some((x) => x.id === p.id));
  }
  guess(p, said) {
    const g = this.g;
    const t = text(said, 40);
    if (!t) return;
    g.guessed.push({ id: p.id, text: t });
    if (norm(t) === norm(g.pair.civilianWord)) this.finish(g.asker || "cheat", "comeback");
    else if (!this.guessers().length) this.missed();
  }
  finish(winner, how) {
    const g = this.g;
    this.reward(
      (p) => p.role === winner || (winner === "cheat" && how === "outnumber" && p.role === "white" && p.isAlive),
      // Thắng: Trung Thực +2, Gian Lận +3 (lật kèo +2), Mũ Trắng và Kẻ Hề +3. Sống sót khi thắng +1. Mỗi lần góp phiếu loại đúng Kẻ Gian Lận hoặc Mũ Trắng +1.
      (p, won) => (won ? (p.role === "honest" || (p.role === "cheat" && how === "comeback") ? 2 : 3) : 0) + (won && p.isAlive ? 1 : 0) + p.hits,
    );
    g.end = { winner, how, honest: g.pair.civilianWord, cheat: g.pair.impostorWord, guesses: g.guessed, ...tellAll(g), titles: awardTitles(g.players) };
    g.phase = "END_GAME";
    this.setTimer(0);
  }
  reset() { return { pair: null, topic: "", guessed: [], ...freshLog() }; }

  /** Loại người rời trận hoặc mất kết nối quá lâu mà không làm treo lượt. */
  kill(p) {
    const g = this.g;
    Object.assign(p, { isAlive: false, revealed: true, left: true });
    noteGone(g, p.id, false);
    if (g.phase === "RESOLUTION" || g.phase === "COMEBACK") return;
    delete g.votes[p.id];
    if (g.candidates) g.candidates = g.candidates.filter((id) => id !== p.id);
    if (this.checkWin()) return;
    if (g.phase === "DISCUSSION" && g.order[g.turn] === p.id) this.nextTurn();
    if (g.phase === "ROLE_REVEAL" && this.alive().every((x) => x.ready)) this.startDiscussion();
  }

  orders(idle) {
    return {
      BUSY: (data) => { if (idle) this.setBusy(!!data?.on, data?.on ? "" : text(data?.error, 200)); },
      THINK: (data) => { if (idle) this.think(data); },
      DEAL: (data) => { if (idle && !this.g.job) this.dealChecked(data); },
    };
  }

  /** Thao tác từ một người chơi. Kiểm tra mọi quyền ở đây, không tin dữ liệu gửi lên. */
  act(id, type, data) {
    const g = this.g;
    const p = this.find(id);
    if (!p || this.command(p, type, data)) return;
    if (type === "THROW") { if (this.toss(p, data)) this.commit(); return; }
    if (type === "TALK") { if (this.talk(p, data)) this.commit(); return; }
    if (!p.inGame) return;
    if (type === "READY" && g.phase === "ROLE_REVEAL" && p.isAlive && !p.ready) {
      p.ready = true;
      if (this.alive().every((x) => x.ready || !x.connected)) this.startDiscussion();
    } else if (type === "END_TURN" && g.phase === "DISCUSSION" && g.order[g.turn] === p.id) {
      const line = censor(text(data, 140));
      g.clues.push({ round: g.round, wave: g.wave, id: p.id, text: line });
      this.nextTurn();
    } else if (type === "CHAT" && g.phase === "DISCUSSION" && p.isAlive) {
      if (!this.say(p, data)) return;
    } else if (type === "GHOST" && this.ghosts(id)) {
      if (!this.sayGhost(p, data)) return;
    } else if (type === "EMOTE" && g.phase === "DISCUSSION" && p.isAlive) {
      // Chỉ trong lúc một người khác đang tới lượt gợi ý.
      const speaker = g.order[g.turn];
      if (!speaker || speaker === p.id || !this.emote(p, data)) return;
    } else if (type === "EMERGENCY" && g.phase === "DISCUSSION" && p.isAlive) {
      this.startVoting();
    } else if (type === "VOTE" && g.phase === "VOTING" && p.isAlive) {
      const t = data === null ? null : this.find(data);
      if (t !== null && (!t?.isAlive || t.id === p.id || (g.candidates && !g.candidates.includes(t.id)))) return;
      delete g.votes[p.id]; // đổi phiếu thì tính lại thứ tự bầu
      g.votes[p.id] = t ? t.id : null;
    } else if (type === "GUESS" && g.phase === "COMEBACK" && this.guessers().includes(p)) {
      this.guess(p, data);
    } else return;
    this.commit();
  }
  timeout() {
    const g = this.g;
    if (g.phase === "ROLE_REVEAL") this.startDiscussion();
    else if (g.phase === "DISCUSSION") {
      if (g.turn < g.order.length) {
        g.clues.push({ round: g.round, wave: g.wave, id: g.order[g.turn], text: "" });
        this.nextTurn();
      } else this.startVoting();
    }
    else if (g.phase === "VOTING") this.tally();
    else if (g.phase === "RESOLUTION") this.afterVote();
    else if (g.phase === "COMEBACK") this.missed();
  }
  /** Gói riêng cho một người. Chỉ Mũ Trắng và Kẻ Hề được biết vai của mình. */
  secret(p) { return { word: p.word || "", clown: p.role === "clown" }; }
}

export { GameEngine, SCHEMA, awardTitles };
