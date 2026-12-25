/*
 * Luật chơi. Chạy trên máy chủ, mỗi phòng một GameEngine. Không biết gì về mạng hay lưu trữ.
 *
 * Phần nền online (src/online/room.js) chỉ dùng các tên sau, đổi luật thì giữ nguyên chúng:
 *   new GameEngine(saved, code)   mở phòng mới, hoặc dựng lại từ save()
 *   save()                        dữ liệu để cất
 *   addPlayer(who), back(id), drop(id), leave(id), setProfile(p, who), find(id)
 *   act(id, type, data)           mọi thao tác của người chơi
 *   tick(now), wakeAt(), shift(ms)
 *   viewFor(id, view()), secret(p), info()
 *   done(id, kết quả), woke()     kết quả của việc chậm (jobs.js); phòng vừa dựng lại
 *   dirty, events                 có gì mới để phát; việc nhờ phần nền làm: kick, close, result, job
 */
import { hasBad, censor } from "./filter.js";
import {
  BUSY_MS, DEFAULTS, EMOTES, EMOTE_GAP, GRACE_MS, HOST_GRACE_MS, MAX_PLAYERS, MAX_WAVES, MINUTES, MIN_PLAYERS, NAME_MAX, T, VOTE_SECONDS, WHITE,
  cleanName, faceIndex, maxCheats, norm, pairProblem, rnd, shuffle, tellsWord, uid, withClown, withWhite,
} from "./config.js";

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
  const taken = new Set();
  const out = [];
  const give = (k, fit, count, order) => {
    const best = list.filter((p) => !taken.has(p.id) && fit(p)).sort(order)[0];
    if (best) { taken.add(best.id); out.push({ k, id: best.id, n: count(best) }); }
  };
  give("detective", (p) => honest(p) && p.st.hit > 0 && p.st.hit >= p.st.miss, (p) => p.st.hit, (a, b) => b.st.hit - a.st.hit || a.st.miss - b.st.miss || a.st.slow - b.st.slow);
  give("actor", (p) => (p.role === "cheat" || p.role === "white") && p.st.held > 0, (p) => p.st.held, (a, b) => b.st.held - a.st.held || a.st.got - b.st.got);
  give("framed", (p) => honest(p) && p.st.got > 1, (p) => p.st.got, (a, b) => b.st.got - a.st.got || a.st.slow - b.st.slow);
  give("lost", (p) => honest(p) && p.st.miss > 0 && p.st.miss > p.st.hit, (p) => p.st.miss, (a, b) => b.st.miss - a.st.miss || a.st.hit - b.st.hit || a.st.slow - b.st.slow);
  return out;
}

const text = (v, n) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const blank = (code) => ({
  rid: uid(10), code, gid: 0, clues: [], chat: [], chatNo: 0, ghost: [], ghostNo: 0, emotes: [], emoteNo: 0, wave: 0, waveIn: 0, phase: "LOBBY", players: [], settings: { ...DEFAULTS },
  round: 0, order: [], turn: 0, votes: {}, candidates: null, reso: null, end: null, games: 0, past: {},
  topic: "", pair: null, guessed: [], asker: null, deadline: null, total: 0, busy: false, busyAt: 0, error: "",
  job: "", keyUntil: 0, used: [],
});

class GameEngine {
  constructor(saved, code) {
    this.dirty = false;
    this.events = [];
    this.g = blank(code);
    if (!saved) return;
    const old = saved.g;
    if (saved.schema === SCHEMA) {
      this.g = { ...this.g, ...old, settings: { ...DEFAULTS, ...old.settings } };
      return;
    }
    // Ván lưu bởi bản cũ có cấu trúc khác: về phòng chờ, chỉ mang theo người, điểm và cài đặt.
    Object.assign(this.g, { rid: old.rid || this.g.rid, gid: old.gid || 0, games: old.games || 0, past: old.past || {} });
    this.setSettings(old.settings || {});
    this.g.players = (old.players || []).slice(0, MAX_PLAYERS).map((p) => ({ ...this.seat(p), id: p.id, pid: p.pid || "", photo: p.photo || "", host: !!p.host, connected: !!p.connected, discAt: p.discAt || 0, score: p.score || 0, wins: p.wins || 0 }));
    this.ensureHost(0);
    this.dirty = true;
  }
  save() { return { schema: SCHEMA, g: this.g }; }

  find(id) { return this.g.players.find((p) => p.id === id); }
  alive() { return this.g.players.filter((p) => p.inGame && p.isAlive); }
  commit() { this.dirty = true; }
  setTimer(sec) {
    this.g.total = sec || 0;
    this.g.deadline = sec ? Date.now() + sec * 1000 : null;
  }

  /** Gói công khai cho cả phòng: tuyệt đối không có vai trò người còn sống, từ khóa hay ai bầu cho ai khi đang bỏ phiếu (chỉ có tổng số phiếu). */
  view() {
    const g = this.g;
    const over = g.phase === "END_GAME";
    return {
      rid: g.rid, gid: g.gid, code: g.code, wave: g.wave, waveIn: g.waveIn, clues: g.clues, chat: g.chat, phase: g.phase, round: g.round, topic: g.phase === "LOBBY" ? "" : g.topic,
      settings: { cheats: g.settings.cheats, minutes: g.settings.minutes, voteSec: g.settings.voteSec, waves: g.settings.waves, open: !!g.settings.open, white: !!g.settings.white, clown: !!g.settings.clown },
      white: g.phase !== "LOBBY" && g.players.some((p) => p.inGame && p.role === "white"), // chỉ cho biết ván có Mũ Trắng, không cho biết là ai
      emotes: (g.emotes || []).filter((x) => Date.now() - x.at < 3000).map(({ n, id, k }) => ({ n, id, k })),
      games: g.games || 0, // số ván đã xong từ khi mở phòng hoặc từ lần chơi lại từ 0
      clown: g.phase !== "LOBBY" && g.players.some((p) => p.inGame && p.role === "clown"),
      asker: g.phase === "COMEBACK" ? g.asker : null,
      players: g.players.map((p) => ({
        id: p.id, pid: p.pid || "", name: p.name, avatar: p.photo ? `${p.avatar}:${p.photo}` : p.avatar, host: !!p.host, connected: p.connected, inGame: p.inGame, isAlive: p.isAlive,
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
  /** Gói cho đúng một người: gói công khai, thêm chat riêng nếu người đó đã bị loại. */
  viewFor(id, v = this.view()) {
    const ghost = this.ghosts(id);
    return ghost ? { ...v, ghost } : v;
  }

  /* Phòng chờ */
  /** Chủ phòng chỉ là người được bấm nút; ván nằm trên máy chủ nên ai lên thay cũng được, chơi tiếp ngay. */
  crown(p) {
    const g = this.g;
    if (!p || p.host) return;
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
    const next = this.g.players.find((p) => p.connected && p !== boss) || (!boss && this.g.players[0]);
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
  setProfile(p, { name, avatar, photo, pid }) {
    const g = this.g;
    if (!p || (g.phase !== "LOBBY" && g.phase !== "END_GAME")) return;
    p.name = this.freeName(name, p);
    Object.assign(p, { avatar: faceIndex(avatar), photo: photo || "", pid: g.players.some((x) => x !== p && x.pid === pid) ? "" : pid || "" });
    this.commit();
  }
  seat({ name, avatar, photo, pid }) {
    return {
      id: uid(6), name: this.freeName(name), avatar: faceIndex(avatar), photo: photo || "", host: false,
      pid: this.g.players.some((x) => x.pid === pid) ? "" : pid || "", // mã tài khoản, đã được máy chủ xác nhận; khách thì trống
      connected: true, discAt: 0, inGame: false, isAlive: false, revealed: false,
      role: null, word: null, ready: false, score: 0, hits: 0, gain: 0, wins: 0, was: 0,
    };
  }
  /** who: { name, avatar, photo, pid }. Người đầu tiên làm chủ phòng. Hết chỗ thì trả về null. */
  addPlayer(who) {
    const g = this.g;
    if (g.players.length >= MAX_PLAYERS) return null;
    const p = this.seat(who);
    // Rời phòng rồi vào lại bằng đúng tên cũ thì lấy lại điểm.
    const old = g.past[norm(p.name)];
    if (old) { Object.assign(p, old); delete g.past[norm(p.name)]; }
    g.players.push(p);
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
    g.players.filter((p) => !ok(p) && (p.score || p.wins)).forEach((p) => { g.past = { ...g.past, [norm(p.name)]: { score: p.score, wins: p.wins || 0 } }; });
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
    this.capCheats();
    this.commit();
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

  setBusy(busy, error = "", job = "") { Object.assign(this.g, { busy, busyAt: busy ? Date.now() : 0, error, job }); this.commit(); }

  /** Máy chủ nhờ AI nghĩ cặp từ cho ván mới. */
  think(hint) {
    const g = this.g;
    if (g.busy || g.players.filter((p) => p.connected).length < MIN_PLAYERS) return;
    this.setBusy(true, "", uid(8));
    this.events.push({ t: "job", id: g.job, name: "pair", data: { hint: text(hint, 60), used: g.used } });
  }
  /** Kết quả của một việc đã nhờ. Việc cũ đã bị bỏ thì không làm gì. */
  done(id, { pair, error, keyUntil }) {
    const g = this.g;
    if (!g.busy || g.job !== id) return;
    g.keyUntil = keyUntil || 0;
    if (pair) this.dealChecked(pair); else this.setBusy(false, error);
  }
  /** Phòng vừa được dựng lại từ bản lưu: việc đang nhờ dở đã mất. */
  woke() { if (this.g.busy && this.g.job) this.setBusy(false, "AI vừa bị ngắt giữa chừng. Bấm thử lại nhé."); }
  /** Chia bài với cặp từ này nếu dùng được. */
  dealChecked(raw) {
    const pair = { topic: text(raw?.topic, 40), civilianWord: text(raw?.civilianWord, 40), impostorWord: text(raw?.impostorWord, 40) };
    const bad = !pair.topic || pairProblem(pair, []) || Object.values(pair).some(hasBad);
    if (bad) this.setBusy(false, "Cặp từ AI vừa nghĩ không dùng được. Bấm thử lại nhé."); else this.deal(pair);
  }

  /* Bắt đầu ván */
  deal(pair) {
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
      p.role = p.id === white ? "white" : p.id === clown ? "clown" : bad.has(p.id) ? "cheat" : "honest";
      p.word = p.id === white ? WHITE : bad.has(p.id) ? pair.impostorWord : pair.civilianWord;
      Object.assign(p, { inGame: true, isAlive: true, revealed: false, ready: false, hits: 0, gain: 0, won: false, st: { hit: 0, miss: 0, got: 0, held: 0, slow: 0 } });
    });
    Object.assign(g, {
      gid: g.gid + 1, wave: 0, clues: [], chat: [], ghost: [], ghostNo: 0, emotes: [],
      pair, topic: pair.topic, round: 0, votes: {}, candidates: null, reso: null, end: null, guessed: [], asker: null, order: [], turn: 0,
      phase: "ROLE_REVEAL",
    });
    this.setTimer(T.reveal);
    this.commit();
    return true;
  }

  startDiscussion() {
    const g = this.g;
    Object.assign(g, { phase: "DISCUSSION", round: g.round + 1, wave: g.wave + 1, waveIn: 1, order: shuffle(this.alive().map((p) => p.id)), turn: 0, votes: {}, candidates: null, reso: null });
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
    Object.assign(g, { phase: "RESOLUTION", reso: { outId: out?.id || null, why: out ? "voted" : rows.length ? "tie" : "blank", rows } });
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
    g.games = (g.games || 0) + 1;
    g.players.forEach((p) => { p.was = g.games > 1 ? this.rank(p) : 0; });
    g.players.filter((p) => p.inGame).forEach((p) => {
      const won = p.role === winner || (winner === "cheat" && how === "outnumber" && p.role === "white" && p.isAlive);
      p.won = won;
      if (won) p.wins = (p.wins || 0) + 1;
      // Thắng: Trung Thực +2, Gian Lận +3 (lật kèo +2), Mũ Trắng và Kẻ Hề +3. Sống sót khi thắng +1. Mỗi lần góp phiếu loại đúng Kẻ Gian Lận hoặc Mũ Trắng +1.
      p.gain = (won ? (p.role === "honest" || (p.role === "cheat" && how === "comeback") ? 2 : 3) : 0) + (won && p.isAlive ? 1 : 0) + p.hits;
      p.score += p.gain;
    });
    g.end = { winner, how, honest: g.pair.civilianWord, cheat: g.pair.impostorWord, guesses: g.guessed, titles: awardTitles(g.players) };
    g.phase = "END_GAME";
    this.setTimer(0);
    // Chỉ người có tài khoản được cộng vào bảng xếp hạng chung.
    this.events.push({ t: "result", game: `${g.rid}|${g.gid}`, rows: g.players.filter((p) => p.inGame && p.pid).map((p) => [p.pid, p.gain, p.won ? 1 : 0]) });
  }
  toLobby() {
    const g = this.g;
    g.players.forEach((p) => Object.assign(p, { inGame: false, isAlive: false, revealed: false, role: null, word: null, ready: false }));
    Object.assign(g, { phase: "LOBBY", pair: null, topic: "", end: null, reso: null, guessed: [], votes: {}, candidates: null, error: "" });
    this.keep((p) => p.connected);
    this.ensureHost(Date.now());
    this.capCheats();
    this.setTimer(0);
    this.commit();
  }

  /** Loại người rời trận hoặc mất kết nối quá lâu mà không làm treo lượt. */
  kill(p) {
    const g = this.g;
    p.isAlive = false;
    p.revealed = true;
    if (g.phase === "RESOLUTION" || g.phase === "COMEBACK") return;
    delete g.votes[p.id];
    if (g.candidates) g.candidates = g.candidates.filter((id) => id !== p.id);
    if (this.checkWin()) return;
    if (g.phase === "DISCUSSION" && g.order[g.turn] === p.id) this.nextTurn();
    if (g.phase === "ROLE_REVEAL" && this.alive().every((x) => x.ready)) this.startDiscussion();
  }

  /** Lệnh của chủ phòng. Trả về true nếu đây là lệnh loại đó. */
  command(p, type, data) {
    const g = this.g;
    const idle = g.phase === "LOBBY" || g.phase === "END_GAME";
    const run = {
      SETTINGS: () => { if (idle) this.setSettings(data); },
      BUSY: () => { if (idle) this.setBusy(!!data?.on, data?.on ? "" : text(data?.error, 200)); },
      THINK: () => { if (idle) this.think(data); },
      DEAL: () => { if (idle && !g.job) this.dealChecked(data); },
      LOBBY: () => { if (g.phase === "END_GAME") this.toLobby(); },
      RESET: () => { if (idle) this.resetScores(); },
      CROWN: () => { const to = this.find(data); if (to?.connected) this.crown(to); },
      KICK: () => {
        const who = this.find(data);
        if (!who || who === p || g.phase !== "LOBBY") return;
        this.events.push({ t: "kick", id: who.id, why: "Chủ phòng đã mời bạn ra khỏi phòng." });
        this.leave(who.id);
      },
      CLOSE: () => this.events.push({ t: "close", why: "Chủ phòng đã giải tán phòng." }),
    };
    if (!Object.hasOwn(run, type)) return false;
    if (p.host) run[type]();
    return true;
  }

  /** Thao tác từ một người chơi. Kiểm tra mọi quyền ở đây, không tin dữ liệu gửi lên. */
  act(id, type, data) {
    const g = this.g;
    const p = this.find(id);
    if (!p || this.command(p, type, data)) return;
    if (!p.inGame) return;
    if (type === "READY" && g.phase === "ROLE_REVEAL" && p.isAlive && !p.ready) {
      p.ready = true;
      if (this.alive().every((x) => x.ready || !x.connected)) this.startDiscussion();
    } else if (type === "END_TURN" && g.phase === "DISCUSSION" && g.order[g.turn] === p.id) {
      const line = censor(text(data, 140));
      g.clues.push({ round: g.round, wave: g.wave, id: p.id, text: line });
      this.nextTurn();
    } else if (type === "CHAT" && g.phase === "DISCUSSION" && p.isAlive) {
      const line = censor(text(data, 160));
      if (!line || Date.now() - (p.lastChat || 0) < 400) return;
      p.lastChat = Date.now();
      g.chat = [...g.chat, { n: ++g.chatNo, round: g.round, id: p.id, text: line }].slice(-60);
    } else if (type === "GHOST" && this.ghosts(id)) {
      const line = censor(text(data, 160));
      if (!line || Date.now() - (p.lastChat || 0) < 400 || tellsWord(line, p.word)) return;
      p.lastChat = Date.now();
      // Đánh số riêng, để số thứ tự chat chung không để lộ người bị loại đang nhắn.
      g.ghostNo = (g.ghostNo || 0) + 1;
      g.ghost = [...(g.ghost || []), { n: g.ghostNo, id: p.id, text: line }].slice(-60);
    } else if (type === "EMOTE" && g.phase === "DISCUSSION" && p.isAlive) {
      // Chỉ trong lúc một người khác đang tới lượt gợi ý.
      const speaker = g.order[g.turn];
      if (!speaker || speaker === p.id || !Object.hasOwn(EMOTES, data) || Date.now() - (p.lastEmote || 0) < EMOTE_GAP - 300) return;
      p.lastEmote = Date.now();
      g.emoteNo = (g.emoteNo || 0) + 1;
      g.emotes = [...(g.emotes || []), { n: g.emoteNo, id: p.id, k: data, at: Date.now() }].slice(-12);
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
    if (g.deadline && now >= g.deadline) { this.timeout(); this.commit(); }
  }
  /** Cả phòng vừa vắng mặt ms mili giây (mất mạng, cập nhật máy chủ): dời mọi mốc giờ, coi như ván tạm dừng. */
  shift(ms) {
    const g = this.g;
    if (g.deadline) g.deadline += ms;
    if (g.busy) g.busyAt += ms;
    g.players.forEach((p) => { if (!p.connected) p.discAt += ms; });
  }
  /** Gói riêng cho một người. Chỉ Mũ Trắng và Kẻ Hề được biết vai của mình. */
  secret(p) { return { word: p.word || "", clown: p.role === "clown" }; }
  /** Thông tin treo ở mục Tìm phòng; null nếu là phòng riêng. */
  info() {
    const g = this.g;
    const host = g.players.find((p) => p.host);
    return g.settings.open && host ? { host: host.name, avatar: host.avatar, n: g.players.length, playing: g.phase !== "LOBBY" } : null;
  }
}

export { GameEngine, SCHEMA, awardTitles };
