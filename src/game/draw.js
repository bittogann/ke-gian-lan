/*
 * Luật chơi Họa Sĩ Tay Mơ, hai chế độ (settings.mode). Chạy trên máy chủ, không biết gì về mạng hay lưu trữ. Phần chung ở table.js.
 *
 * Đoán Tranh (guess), một lượt: PICK (người vẽ chọn 1 trong 3 từ) → DRAW (vẽ và đoán) → SHOW (đáp án, điểm của lượt) → lượt người kế. Hết vòng cuối thì END_GAME.
 *
 * Thi Vẽ (rate), một vòng: PAINT (cả phòng cùng vẽ một từ) → HANG (chờ nét cuối của các máy tới đủ) → RATE (xem từng tranh, chấm sao)
 * → SHOW (kết quả của vòng) → vòng sau. Tranh lúc đang chấm không ghi tên: ai vẽ chỉ được nói với chính người đó, qua secret().
 *
 * Giữ bí mật: từ đang vẽ chỉ nằm trong secret() của người vẽ và người đã đoán ra. Lời đoán gần đúng và chuyện của những người đã biết
 * đáp án chỉ tới những ai được đọc, qua viewFor(). view() không bao giờ có các thứ đó khi đang vẽ.
 *
 * Nét vẽ không nằm trong g, để mỗi nét không kéo theo việc phát và lưu cả ván. Chúng đi đường riêng: live() nhận, room.js chuyển ngay cho cả phòng.
 */
import { censor } from "./filter.js";
import { rnd, shuffle, uid } from "./config.js";
import { AWAY_MS, CHOICES, DRAW_DEFAULTS, DRAW_SECONDS, DT, FAST, GUESS_CHARS, GUESS_GAP, MAX_HINTS, MAX_ROUNDS, MIN_DRAW, MIN_RATE, MODES, STARS, average, cleanWords, hintCount, ink, judge, maskOf } from "./draw-config.js";
import { Table, text, titler } from "./table.js";

/** Tăng số này khi đổi cấu trúc dữ liệu của ván. Có chữ "draw" để bản chỉ biết hai game cũ không đọc nhầm. */
const SCHEMA = "draw-2";
const ASK = 60; // nhờ AI nhiều nhất chừng này từ một lần, đủ cho cả ván
const playing = (phase) => ["PICK", "DRAW", "PAINT", "HANG", "RATE", "SHOW"].includes(phase);
const fresh = () => ({ inGame: true, isAlive: true, revealed: false, left: false, role: null, word: null, hits: 0, gain: 0, won: false, pts: 0, got: 0, knows: false, ready: false, late: 0, st: { right: 0, first: 0, seen: 0, blank: 0, best: 0, gave: 0, given: 0 } });

/** st: right số hình đoán trúng, first số lần đoán ra đầu tiên, seen số lượt người khác đoán ra tranh mình, blank số tranh không ai đoán ra, best số lần tranh được nhiều sao nhất, gave số tranh đã chấm, given tổng sao đã cho. */
function drawTitles(players) {
  const list = players.filter((p) => p.inGame && p.st);
  const { out, give } = titler(list);
  const by = (k) => (a, b) => b.st[k] - a.st[k] || b.pts - a.pts;
  give("master", (p) => p.st.seen > 1, (p) => p.st.seen, by("seen"));
  give("flash", (p) => p.st.first > 1, (p) => p.st.first, by("first"));
  give("eye", (p) => p.st.right > 1, (p) => p.st.right, by("right"));
  give("riddle", (p) => p.st.blank > 0, (p) => p.st.blank, by("blank"));
  const mean = (p) => p.st.given / p.st.gave;
  give("gold", (p) => p.st.best > 0, (p) => p.st.best, by("best"));
  give("sweet", (p) => p.st.gave > 2 && mean(p) >= 3.5, mean, (a, b) => mean(b) - mean(a));
  give("strict", (p) => p.st.gave > 2 && mean(p) <= 2.5, mean, (a, b) => mean(a) - mean(b));
  return out;
}

class DrawEngine extends Table {
  get kind() { return "draw"; }
  static SCHEMA = SCHEMA;
  static DEFAULTS = DRAW_DEFAULTS;
  constructor(saved, code) {
    super(saved, code);
    this.g.players = this.g.players.filter((p) => !p.bot); // game này chưa có bot
    this.ink = []; // tranh của người đang vẽ (Đoán Tranh)
    this.inks = {}; // tranh của từng người (Thi Vẽ)
  }
  get rate() { return this.g.settings.mode === "rate"; }
  blank(code) {
    return {
      ...super.blank(code),
      pool: [], spare: [], theme: "", fast: false, more: "", // từ chưa dùng, từ đã hiện ra mà không được chọn, chủ đề của chúng, việc đang nhờ AI nghĩ thêm
      order: [], turn: 0, no: 0, // no: lượt thứ mấy tính từ khi mở phòng, làm khóa cho tranh
      drawer: null, choices: [], word: "", shown: [], hintAt: [], skips: {}, show: null, keyUntil: 0,
      wall: [], at: 0, // Thi Vẽ: các tranh đem chấm { no: số của tranh, không đổi khi có tranh bị gỡ, id, name, stars: { người chấm: số sao }, bad }, đang chấm tranh thứ mấy
    };
  }
  reset() { return { order: [], turn: 0, drawer: null, choices: [], word: "", shown: [], hintAt: [], skips: {}, show: null, more: "", wall: [], at: 0 }; }
  setSettings(patch) {
    const s = this.g.settings;
    if (!patch || typeof patch !== "object") return;
    if (typeof patch.open === "boolean") s.open = patch.open;
    if (typeof patch.mode === "string" && Object.hasOwn(MODES, patch.mode)) s.mode = patch.mode;
    if (Number.isInteger(patch.rounds)) s.rounds = Math.min(MAX_ROUNDS, Math.max(1, patch.rounds));
    if (Number.isInteger(patch.hints)) s.hints = Math.min(MAX_HINTS, Math.max(0, patch.hints));
    if (DRAW_SECONDS.includes(patch.drawSec)) s.drawSec = patch.drawSec;
    this.commit();
  }

  /* Ai được biết gì */
  view() {
    const g = this.g;
    const over = g.phase === "END_GAME";
    const open = g.phase !== "DRAW";
    return {
      game: this.kind, rid: g.rid, gid: g.gid, code: g.code, phase: g.phase, round: g.round, games: g.games || 0, settings: { ...g.settings },
      chat: g.chat.filter((c) => open || !c.in || c.t !== g.no), emotes: [], throws: this.freshThrows(), talk: this.lobbyTalk(), enters: this.freshEnters(),
      no: g.no, theme: playing(g.phase) ? censor(g.theme) : "", word: this.rate && ["PAINT", "HANG", "RATE"].includes(g.phase) ? g.word : "", // Thi Vẽ: từ là đề chung, ai cũng biết
      pic: g.phase === "RATE" ? { no: g.wall[g.at].no, at: g.at, of: g.wall.length, rated: Object.keys(g.wall[g.at].stars).length, need: this.guessers().length } : null,
      drawer: playing(g.phase) && !this.rate ? g.drawer : null, mask: g.phase === "DRAW" ? maskOf(g.word, g.shown) : "", show: g.phase === "SHOW" ? g.show : null,
      skips: Object.keys(g.skips).length, skipNeed: g.phase === "DRAW" || g.phase === "RATE" ? this.skipNeed() : 0,
      players: g.players.map((p) => ({
        id: p.id, pid: p.pid || "", bot: false, name: p.name, avatar: this.look(p), host: !!p.host, connected: p.connected, inGame: p.inGame, isAlive: p.isAlive, left: !!p.left,
        pts: p.pts || 0, got: g.phase === "SHOW" ? p.got || 0 : 0, knows: g.phase === "DRAW" && !!p.knows, ready: g.phase === "PAINT" && !!p.ready,
        score: p.score, wins: p.wins || 0, rank: this.rank(p), up: over && p.was ? p.was - this.rank(p) : 0, role: null, gain: over ? p.gain : 0, won: over && !!p.won,
      })),
      end: over ? g.end : null, remain: g.deadline ? Math.max(0, g.deadline - Date.now()) : null, total: g.total,
      clues: [], order: [], turn: 0, candidates: null, reso: null,
      busy: g.busy, thinking: !!g.job, needKey: Date.now() < g.keyUntil, error: g.error,
    };
  }
  /** Đang biết đáp án: người vẽ và những người đã đoán ra. */
  knows(p) { return !!p && this.g.phase === "DRAW" && (p.id === this.g.drawer || !!p.knows); }
  viewFor(id, v = this.view()) {
    const mine = super.viewFor(id, v);
    const { phase, chat } = this.g;
    if (phase !== "DRAW") return mine;
    return this.knows(this.find(id)) ? { ...mine, chat } : chat.some((c) => c.only === id) ? { ...mine, chat: chat.filter((c) => !c.in || c.t !== this.g.no || c.only === id) } : mine;
  }
  secret(p) {
    const g = this.g;
    const me = { word: this.knows(p) ? g.word : "", clown: false };
    if (g.phase === "PICK" && p.id === g.drawer) me.choices = g.choices;
    if ((g.phase === "DRAW" || g.phase === "RATE") && g.skips[p.id]) me.skip = true;
    if (g.phase === "RATE") Object.assign(me, { mine: g.wall[g.at].id === p.id, stars: g.wall[g.at].stars[p.id] || 0 });
    return me;
  }

  /* Nét vẽ */
  key() { return `${this.g.rid}|${this.g.no}`; }
  /** Nhận { k: khóa của lượt, l: [thao tác] } từ người vẽ. Trả về { to: gói cho những người khác, back: gói sửa lại cho người vẽ } hoặc null. */
  live(id, d) {
    const g = this.g;
    if (d?.k !== this.key() || !Array.isArray(d.l) || d.l.length > 60) return null;
    const all = g.phase === "PAINT" || g.phase === "HANG"; // Thi Vẽ: ai cũng vẽ, tranh giữ lại đây, chưa cho ai xem
    if (all ? !this.find(id)?.isAlive : g.phase !== "DRAW" || id !== g.drawer) return null;
    const mine = all ? (this.inks[id] = this.inks[id] || []) : this.ink;
    const ok = d.l.filter((op) => ink(mine, op));
    if (ok.length) this.inkNew = true;
    // Có thao tác bị bỏ thì gửi lại cả tranh cho người vẽ, để hai bên không lệch nhau.
    return { to: ok.length && !all ? { k: d.k, l: ok } : null, back: ok.length < d.l.length ? this.picture(id) : null };
  }
  /** Cả bức tranh, cho người vừa vào hoặc vừa nối lại. */
  picture(id) {
    const { phase, wall, at, show } = this.g;
    if (this.rate) {
      if (phase === "PAINT") return { k: this.key(), all: this.inks[id] || [] };
      if (phase === "RATE") return { k: `${this.key()}|${wall[at].no}`, all: this.inks[wall[at].id] || [] };
      return phase === "SHOW" ? { k: `${this.key()}|xong`, all: this.inks[show.by] || [] } : null;
    }
    return phase === "DRAW" || phase === "SHOW" ? { k: this.key(), all: this.ink } : null;
  }
  /** Tranh vừa được đưa ra cho cả phòng xem, chỉ trả về một lần. room.js gửi ngay sau khi phát trạng thái. */
  unveil() { if (!this.hung) return null; this.hung = false; return this.picture(); }
  saveInk() { if (!this.inkNew) return null; this.inkNew = false; return { k: this.key(), all: this.ink, many: this.inks }; }
  loadInk(saved) {
    const same = saved?.k === this.key();
    this.ink = same && Array.isArray(saved.all) ? saved.all : [];
    this.inks = (same && saved.many) || {};
  }

  /* Từ cho cả ván */
  orders(idle) {
    const g = this.g;
    return {
      THINK: (data) => { if (idle) this.think(data); },
      DEAL: (data) => { if (idle && !g.job) this.dealWords(data?.words, text(data?.hint, 60)); },
      BUSY: (data) => { if (idle) this.setBusy(!!data?.on, data?.on ? "" : text(data?.error, 200)); },
      BOTS: () => {},
      /** Mời ra được cả giữa ván, vì người vẽ bậy thì phải chặn ngay. */
      KICK: (data) => {
        const who = this.find(data);
        if (!who || who.host) return;
        this.events.push({ t: "kick", id: who.id, why: "Chủ phòng đã mời bạn ra khỏi phòng." });
        this.leave(who.id);
        g.talk = g.talk.filter((c) => c.id !== who.id);
      },
    };
  }
  /** Số lượt của cả ván với số người hiện có. */
  turns() { return (this.rate ? 1 : this.g.players.filter((p) => p.connected).length) * this.g.settings.rounds; }
  /** Số người cần có để mở ván. Đang chơi mà vơi đi thì vẫn chơi tiếp tới khi còn dưới MIN_DRAW. */
  min() { return this.rate ? MIN_RATE : MIN_DRAW; }
  think(hint) {
    const g = this.g;
    const fast = g.settings.drawSec <= FAST;
    if (g.busy) return;
    if (g.players.filter((p) => p.connected).length < this.min()) { g.error = `Cần ít nhất ${this.min()} người đang kết nối.`; this.commit(); return; }
    const theme = text(hint, 60);
    // Ván trước còn dư từ cùng chủ đề thì dùng tiếp, đỡ một lần nhờ AI.
    if (theme === g.theme && fast === g.fast && g.pool.length >= this.turns() + CHOICES - 1) { this.deal(); return; }
    this.setBusy(true, "", uid(8));
    this.events.push({ t: "job", id: g.job, name: "words", data: { hint: theme, fast, used: g.used, n: Math.min(ASK, Math.max(12, this.turns() * CHOICES)), need: this.turns() + CHOICES - 1 } });
    this.asked = theme;
  }
  done(id, result) {
    if (super.done(id, result)) return;
    const g = this.g;
    if (id && id === g.more) { g.more = "xong"; g.pool.push(...cleanWords(result.words, [...g.used, ...g.pool, ...g.spare, ...g.choices, g.word])); this.commit(); return; }
    if (!g.busy || g.job !== id) return;
    g.keyUntil = result.keyUntil || 0;
    if (result.words) this.dealWords(result.words, this.asked || ""); else this.setBusy(false, result.error);
  }
  woke() { if (this.g.busy && this.g.job) this.setBusy(false, "AI vừa bị ngắt giữa chừng. Bấm thử lại nhé."); }
  dealWords(raw, theme) {
    const g = this.g;
    const words = cleanWords((Array.isArray(raw) ? raw : []).slice(0, 100), g.used);
    if (words.length < CHOICES) { this.setBusy(false, "Các từ AI vừa nghĩ không dùng được. Bấm thử lại nhé."); return; }
    Object.assign(g, { pool: shuffle(words), spare: [], theme, fast: g.settings.drawSec <= FAST });
    this.deal();
  }

  /* Diễn biến */
  deal() {
    const g = this.g;
    Object.assign(g, { busy: false, error: "", job: "" });
    this.keep((p) => p.connected);
    this.ensureHost(Date.now());
    if (g.players.length < this.min()) { Object.assign(g, { phase: "LOBBY", error: `Cần ít nhất ${this.min()} người đang kết nối.` }); this.commit(); return; }
    g.players.forEach((p) => Object.assign(p, fresh()));
    Object.assign(g, { ...this.reset(), gid: g.gid + 1, began: Date.now(), chat: [], throws: [], end: null, round: this.rate ? 0 : 1, order: this.rate ? [] : shuffle(g.players.map((p) => p.id)), turn: -1 });
    if (this.rate) this.nextPaint(); else this.nextTurn();
  }
  nextTurn() {
    const g = this.g;
    const can = (id) => { const p = this.find(id); return !!p?.isAlive && p.connected; };
    for (;;) {
      do g.turn++; while (g.turn < g.order.length && !can(g.order[g.turn]));
      if (g.turn < g.order.length) break;
      if (g.round >= g.settings.rounds || !this.alive().some((p) => p.connected)) { this.finish(); return; }
      Object.assign(g, { round: g.round + 1, order: g.order.filter((id) => this.find(id)?.isAlive), turn: -1 });
    }
    if (g.pool.length < CHOICES) g.pool.push(...g.spare.splice(0)); // hết từ mới thì dùng lại từ chưa ai vẽ
    if (!g.pool.length) { this.finish(); return; }
    g.players.forEach((p) => Object.assign(p, { knows: false, got: 0 }));
    Object.assign(g, { phase: "PICK", no: g.no + 1, drawer: g.order[g.turn], choices: g.pool.splice(0, CHOICES), word: "", shown: [], hintAt: [], skips: {}, show: null });
    this.ink = [];
    this.inkNew = true;
    this.setTimer(DT.pick);
    this.refill();
    this.commit();
  }
  /** Từ sắp hết mà ván còn dài (nhiều người vào thêm): nhờ AI nghĩ thêm, mỗi ván nhiều nhất một lần. */
  refill() {
    const g = this.g;
    const left = (g.settings.rounds - g.round) * this.alive().length + g.order.length - g.turn - 1;
    if (g.more || g.pool.length + g.spare.length >= left) return;
    g.more = `ve-${uid(8)}`;
    this.events.push({ t: "job", id: g.more, name: "words", data: { hint: g.theme, fast: g.fast, used: [...g.used, ...g.pool, ...g.choices], n: Math.min(ASK, left * 2), need: 1, extra: true } });
  }
  pick(i) {
    const g = this.g;
    const word = g.choices[i];
    if (!word) return false;
    g.spare.push(...g.choices.filter((w) => w !== word));
    Object.assign(g, { phase: "DRAW", word, choices: [], used: [...g.used, word].slice(-200) });
    this.setTimer(g.settings.drawSec);
    // Chữ gợi ý mở dần trong nửa sau của lượt.
    const n = hintCount(word, g.settings.hints);
    const total = g.settings.drawSec * 1000;
    g.hintAt = Array.from({ length: n }, (_, k) => Date.now() + total * (0.45 + (0.4 * k) / Math.max(1, n - 1)));
    return true;
  }
  hint() {
    const g = this.g;
    g.hintAt.shift();
    const hidden = [...g.word].map((c, i) => (c === " " || g.shown.includes(i) ? -1 : i)).filter((i) => i >= 0);
    if (hidden.length > 1) g.shown = [...g.shown, hidden[rnd(hidden.length)]];
    this.commit();
  }
  /** Những người đang đoán, hoặc đang chấm: mọi người trừ người vẽ bức tranh trên màn hình. */
  guessers() { const { phase, wall, at, drawer } = this.g; const by = phase === "RATE" ? wall[at].id : drawer; return this.alive().filter((p) => p.id !== by && p.connected); }
  /** Ai cũng đoán ra rồi thì khỏi chờ hết giờ. */
  check() {
    const { phase, wall, at } = this.g;
    const here = this.guessers();
    if (phase === "PAINT" && here.length && here.every((p) => p.ready)) this.hang();
    if (phase === "RATE" && here.length && here.every((p) => wall[at].stars[p.id])) this.nextPic();
    if (phase !== "DRAW") return;
    if (here.length && here.every((p) => p.knows)) this.endTurn("all");
  }
  /** Quá nửa số người đang đoán muốn bỏ tranh này thì bỏ. */
  skipNeed() { return Math.floor(this.guessers().length / 2) + 1; }
  skip(p) {
    const g = this.g;
    if (!this.guessers().includes(p)) return false;
    if (g.skips[p.id]) delete g.skips[p.id]; else g.skips[p.id] = 1;
    if (this.guessers().filter((x) => g.skips[x.id]).length >= this.skipNeed()) { if (g.phase === "RATE") { g.wall[g.at].bad = true; this.nextPic(); } else this.endTurn("skip"); }
    return true;
  }

  /* Thi Vẽ */
  nextPaint() {
    const g = this.g;
    if (g.round >= g.settings.rounds || !g.pool.length || !this.alive().some((p) => p.connected)) { this.finish(); return; }
    const word = g.pool.shift();
    g.players.forEach((p) => Object.assign(p, { ready: false, got: 0 }));
    Object.assign(g, { phase: "PAINT", round: g.round + 1, no: g.no + 1, word, used: [...g.used, word].slice(-200), wall: [], at: 0, skips: {}, show: null });
    this.inks = {};
    this.inkNew = true;
    this.setTimer(g.settings.drawSec);
    this.commit();
  }
  hang() { this.g.phase = "HANG"; this.setTimer(DT.hang); this.commit(); }
  /** Ai có vẽ gì thì đem lên tường, thứ tự ngẫu nhiên. */
  openWall() {
    const g = this.g;
    Object.assign(g, { wall: shuffle(g.players.filter((p) => p.inGame && this.inks[p.id]?.length)).map((p, no) => ({ no, id: p.id, name: p.name, stars: {}, bad: false })), at: -1 });
    this.nextPic();
  }
  nextPic() {
    const g = this.g;
    if (g.at + 1 >= g.wall.length) { this.endPaint(); return; }
    Object.assign(g, { phase: "RATE", at: g.at + 1, skips: {} });
    this.hung = true;
    this.setTimer(DT.rate);
    this.commit();
  }
  /** data: { no: số của tranh, n: 1 tới 5 sao }. Chấm lại được cho tới khi sang tranh khác. */
  star(p, data) {
    const g = this.g;
    if (data?.no !== g.wall[g.at].no || !Number.isInteger(data.n) || data.n < 1 || data.n > STARS || !this.guessers().includes(p)) return false;
    g.wall[g.at].stars[p.id] = data.n;
    this.check();
    return true;
  }
  endPaint() {
    const g = this.g;
    const rows = g.wall.map((x) => ({ no: x.no, id: x.id, name: x.name, bad: x.bad, stars: x.bad ? 0 : average(Object.values(x.stars)) })).map((x) => ({ ...x, got: 10 * Math.round(x.stars * 6) })).sort((a, b) => b.stars - a.stars);
    const top = rows[0]?.stars || 0;
    rows.forEach((x) => {
      const p = this.find(x.id);
      if (p) { p.got = x.got; p.pts += x.got; if (top && x.stars === top) p.st.best++; }
    });
    g.wall.filter((x) => !x.bad).forEach((x) => Object.entries(x.stars).forEach(([id, n]) => { const p = this.find(id); if (p?.st) { p.st.gave++; p.st.given += n; } }));
    Object.assign(g, { phase: "SHOW", skips: {}, show: { word: g.word, rows, by: top ? rows[0].id : null } });
    this.hung = true;
    this.setTimer(DT.result);
    this.commit();
  }
  /** Lời đoán, hoặc tin nhắn của người đã biết đáp án. */
  guess(p, data) {
    const g = this.g;
    const now = Date.now();
    if (now - (p.lastChat || 0) < GUESS_GAP - 300) return false; // nới vì gói tin tới nhanh chậm khác nhau
    const line = censor(text(data, GUESS_CHARS));
    if (!line) return false;
    p.lastChat = now;
    const push = (x) => { g.chat = [...g.chat, { n: ++g.chatNo, round: g.round, id: p.id, text: line, t: g.no, ...x }].slice(-60); };
    if (this.knows(p)) push({ in: true });
    else {
      const hit = judge(g.word, line);
      if (hit === "yes") {
        const first = !g.players.some((x) => x.knows);
        p.knows = true;
        p.got = 100 + 10 * Math.round((20 * Math.max(0, g.deadline - now)) / (g.total * 1000));
        p.pts += p.got;
        p.st.right++;
        if (first) p.st.first++;
        push({ id: "", sys: true, ok: true, who: p.id, text: `${p.name} đoán ra rồi!` });
        this.commit();
        this.check();
        return true;
      }
      push(hit === "near" ? { in: true, near: true, only: p.id } : {});
    }
    this.commit();
    this.soft = true; // chỉ là lời nói: phát ngay, còn lưu thì gom lại
    return true;
  }
  /** why: all ai cũng đoán ra, time hết giờ, skip cả phòng bỏ tranh, gone người vẽ rời đi. */
  endTurn(why) {
    const g = this.g;
    const d = this.find(g.drawer);
    const right = g.players.filter((p) => p.knows);
    // Người vẽ được trung bình điểm của mọi người đoán: càng nhiều người đoán ra và càng nhanh thì càng cao.
    const crowd = g.players.filter((p) => p !== d && (p.knows || (p.isAlive && p.connected && p.late !== g.no))).length;
    if (d && why !== "skip") {
      d.got = crowd ? 10 * Math.round(right.reduce((s, p) => s + p.got, 0) / crowd / 10) : 0;
      d.pts += d.got;
      d.st.seen += right.length;
      if (!right.length && this.ink.length) d.st.blank++;
    }
    Object.assign(g, { phase: "SHOW", hintAt: [], skips: {}, show: { word: g.word, by: g.drawer, name: d?.name || "Người đã rời", why, right: right.length, crowd } });
    this.setTimer(DT.show);
    this.commit();
  }
  finish() {
    const g = this.g;
    const list = this.alive();
    const above = (p) => list.filter((x) => x.pts > p.pts).length;
    // Điểm xếp hạng theo thứ tự trong ván, để cân với hai game kia: nhất 3, nhì 2, ba 1. Phòng ít người thì ít hơn, vì chỉ tính số người mình vượt qua.
    this.reward((p) => p.isAlive && p.pts > 0 && above(p) === 0, (p) => (p.isAlive && p.pts > 0 ? Math.max(0, Math.min(3 - above(p), list.filter((x) => x.pts < p.pts).length)) : 0));
    g.end = { titles: drawTitles(g.players) };
    Object.assign(g, { ...this.reset(), phase: "END_GAME" });
    this.setTimer(0);
    this.commit();
  }
  /** Việc đã làm trong ván, cho nhiệm vụ ngày. */
  deed(p) { return { right: p.st?.right || 0, drew: p.st?.seen || 0 }; }

  /* Ra, vào, rớt mạng */
  /** Vào giữa ván thì chơi luôn: được đoán ngay, và vẽ ở cuối vòng này. */
  addPlayer(who) {
    const p = super.addPlayer(who);
    const g = this.g;
    if (p && playing(g.phase)) { Object.assign(p, fresh(), { late: g.no }); if (!this.rate) g.order.push(p.id); }
    return p;
  }
  back(id) {
    super.back(id);
    const p = this.find(id);
    const g = this.g;
    if (!p?.left || !playing(g.phase)) return;
    Object.assign(p, { isAlive: true, left: false });
    if (!this.rate && !g.order.slice(g.turn + 1).includes(id)) g.order.push(id);
  }
  drop(id) { super.drop(id); this.check(); }
  kill(p) {
    const g = this.g;
    Object.assign(p, { isAlive: false, left: true });
    this.note(`${p.name} đã rời ván.`);
    if (p.discAt === 1) this.keep((x) => x !== p); // tự rời hoặc bị mời ra; còn mất mạng thì giữ điểm chờ quay lại
    // Tranh của người bị mời ra hoặc tự rời thì gỡ xuống luôn.
    const i = p.discAt === 1 ? g.wall.findIndex((x) => x.id === p.id) : -1;
    const shown = i >= 0 && i === g.at && g.phase === "RATE";
    if (i >= 0 && g.phase === "RATE") { g.wall.splice(i, 1); if (i <= g.at) g.at--; }
    if (this.alive().length < MIN_DRAW) { this.finish(); return; }
    if (shown) this.nextPic();
    else if (g.drawer === p.id && g.phase === "PICK") this.nextTurn();
    else if (g.drawer === p.id && g.phase === "DRAW") this.endTurn("gone");
    else this.check();
  }
  /** Người vẽ đang mất kết nối: lúc nào thì thôi chờ. */
  giveUpAt() {
    const { phase, drawer } = this.g;
    const p = phase === "PICK" || phase === "DRAW" ? this.find(drawer) : null;
    return p && !p.connected ? p.discAt + AWAY_MS : Infinity;
  }
  wakeAt() { return Math.min(super.wakeAt(), this.g.hintAt[0] ?? Infinity, this.giveUpAt()); }
  tick(now) {
    const g = this.g;
    if (now >= this.giveUpAt()) { if (g.phase === "PICK") this.nextTurn(); else this.endTurn("gone"); }
    if (g.phase === "DRAW" && g.hintAt.length && now >= g.hintAt[0]) this.hint();
    super.tick(now);
  }
  shift(ms) { super.shift(ms); this.g.hintAt = this.g.hintAt.map((t) => t + ms); }

  /** Thao tác từ một người chơi. Kiểm tra mọi quyền ở đây, không tin dữ liệu gửi lên. */
  act(id, type, data) {
    const g = this.g;
    const p = this.find(id);
    if (!p || this.command(p, type, data)) return;
    if (type === "THROW") { if (this.toss(p, data)) this.commit(); return; }
    if (type === "TALK") { if (this.talk(p, data)) this.commit(); return; }
    if (!p.inGame || !p.isAlive) return;
    if (type === "PICK" && g.phase === "PICK" && p.id === g.drawer && Number.isInteger(data)) { if (this.pick(data)) this.commit(); }
    else if (type === "GUESS" && g.phase === "DRAW") this.guess(p, data);
    else if (type === "READY" && g.phase === "PAINT") { p.ready = !!data; this.commit(); this.check(); }
    else if (type === "STAR" && g.phase === "RATE") { if (this.star(p, data)) this.commit(); }
    else if (type === "SKIP" && (g.phase === "DRAW" || g.phase === "RATE")) { if (this.skip(p)) this.commit(); }
  }
  timeout() {
    const g = this.g;
    if (g.phase === "PICK") this.pick(rnd(g.choices.length));
    else if (g.phase === "DRAW") this.endTurn("time");
    else if (g.phase === "PAINT") this.hang();
    else if (g.phase === "HANG") this.openWall();
    else if (g.phase === "RATE") this.nextPic();
    else if (g.phase === "SHOW") { if (this.rate) this.nextPaint(); else this.nextTurn(); }
  }
}

export { DrawEngine, drawTitles };
