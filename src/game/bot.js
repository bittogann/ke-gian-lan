/*
 * Bot: người chơi do máy chủ điều khiển, dùng chung cho mọi game.
 *
 * Công bằng: bot ngồi vào ghế như người thật. Nó chỉ nhận đúng gói tin của ghế đó (viewFor và secret) và chỉ làm được những gì act() cho phép.
 * Không hàm nào trong bot-gian-diep.js, bot-ma-soi.js được đưa cho bàn chơi (table.g).
 *
 * Mỗi lần ván đổi trạng thái, phòng gọi plan(): bot xem tình hình rồi hẹn giờ cho việc sắp làm. Tới giờ, tick() gọi run() để làm.
 * g.mind: sổ chung của các bot trong ván, chỉ ghi thứ công khai (phiếu, ai nói gì) và mấy cái hẹn. p.bot.mem: trí nhớ riêng của từng bot.
 */
import { hasBad } from "./filter.js";
import { COINS, FACES, MAX_PLAYERS, TOSSES, norm, rnd, shuffle, tellsWord, uid } from "./config.js";
import { NAMES, STYLES, parse, pick, say } from "./bot-loi.js";
import { fresh, logit, sigmoid } from "./bot-hoc.js";
import { spyBrain } from "./bot-gian-diep.js";
import { wolfBrain } from "./bot-ma-soi.js";

const BRAINS = { spy: spyBrain, wolf: wolfBrain };
const GAME_COST = 260; // một ván dùng tối đa chừng này đơn vị AI cho bot, hết thì bot dùng câu có sẵn
const REPLIES = 12; // số lần nhờ AI trả lời trong một ván
const GAP = 2600; // hai bot không nhắn sát nhau hơn chừng này
const between = (a, b) => a + Math.random() * (b - a);
const isBad = (role) => role === "wolf" || role === "cheat" || role === "white";
const talking = (v) => v.phase === "DISCUSSION";

const freshMind = (gid) => ({
  gid, brain: null, spent: 0, replies: 0, off: false, sense: {}, said: 0, chatNo: 0, talkNo: 0, tossNo: 0, key: "", todo: [], asks: {}, clash: 0,
  pub: { votes: [], said: {}, acc: [], seer: [] }, snaps: [], learned: false,
});

/** Thêm n bot vào phòng chờ. */
function addBots(t, n) {
  const { g } = t;
  for (let i = 0; i < n && g.players.length < MAX_PLAYERS; i++) {
    const used = g.players.map((p) => norm(p.name));
    const faces = g.players.map((p) => p.avatar);
    const name = shuffle(NAMES).find((x) => !used.includes(norm(x))) || "Bot";
    const p = t.seat({ name, avatar: shuffle([...Array(FACES).keys()]).find((k) => !faces.includes(k)) ?? rnd(FACES) });
    p.bot = { s: rnd(STYLES.length), key: "", todo: [], says: [], mem: {} };
    g.players.push(p);
    t.enter(p);
  }
}

/** Những gì một bot được biết: đúng gói tin của ghế nó, trí nhớ riêng và sổ công khai. */
function seatOf(t, p, base) {
  const v = t.viewFor(p.id, base);
  const c = { v, me: t.secret(p), id: p.id, self: v.players.find((x) => x.id === p.id), mem: p.bot.mem, style: STYLES[p.bot.s], pub: t.g.mind.pub, brain: t.g.mind.brain || fresh(t.kind), kind: t.kind };
  c.name = (id) => v.players.find((x) => x.id === id)?.name || "người đã rời";
  c.others = v.players.filter((x) => x.inGame && x.isAlive && x.id !== p.id).map((x) => x.id);
  c.sus = (id, extra) => suspect(c, id, extra);
  return c;
}
/** Dấu hiệu công khai của một người, dùng cho cả suy luận lẫn học. */
function signs({ v, pub }, id, lech = 0) {
  const role = (k) => v.players.find((p) => p.id === k)?.role;
  const inn = v.players.filter((p) => p.inGame);
  const avg = inn.reduce((s, p) => s + (pub.said[p.id] || 0), 0) / Math.max(1, inn.length);
  let good = 0; let bad = 0;
  pub.votes.forEach((d) => d.rows.forEach((r) => { if (r.voters.includes(id) && role(r.id)) { if (isBad(role(r.id))) bad++; else good++; } }));
  const mine = pub.acc.filter((a) => a.by === id && role(a.to));
  const at = new Set(pub.acc.filter((a) => a.to === id && a.lean > 0 && a.by !== id).map((a) => a.by));
  const mute = v.clues.filter((c) => c.id === id && !c.text).length;
  return {
    lech, bo: Math.min(1, mute / 2), im: avg >= 1 ? Math.max(0, 1 - (pub.said[id] || 0) / avg) : 0, nham: Math.min(1, good / 2), trung: Math.min(1, bad / 2),
    vu: mine.some((a) => a.lean > 0 && !isBad(role(a.to))) ? 1 : 0, benh: mine.some((a) => a.lean < 0 && isBad(role(a.to))) ? 1 : 0, bi: Math.min(1, at.size / Math.max(2, inn.length / 2)),
  };
}
/** Bot này nghi người id tới mức nào, 0 tới 1. */
function suspect(c, id, { lech = 0, plus = 0 } = {}) {
  const { w } = c.brain;
  const cred = (k) => 1 - sigmoid(logit(w, signs(c, k)));
  // Lời của người đáng tin thì nặng hơn. Mỗi người chỉ tính ý kiến mới nhất về id.
  const last = {};
  c.pub.acc.forEach((a) => { if (a.to === id && a.by !== c.id && a.by !== id) last[a.by] = a.lean; });
  const heard = Object.entries(last).reduce((s, [k, lean]) => s + lean * 0.7 * cred(k), 0);
  c.mem.gut = c.mem.gut || {};
  c.mem.gut[id] ??= (Math.random() - 0.5) * 2.4 * (1.4 - c.style.wit); // linh cảm riêng, để mỗi bot nghĩ mỗi khác và có lúc sai
  return sigmoid(logit(w, signs(c, id, lech)) + Math.max(-2, Math.min(2, heard)) + c.mem.gut[id] + plus);
}

/** Ghi vào sổ những gì cả bàn vừa thấy. Trả về các câu chat mới. */
function observe(t, v) {
  const { mind } = t.g;
  const { pub } = mind;
  const heard = v.chat.filter((c) => !c.sys && c.n > mind.chatNo).map((c) => ({ ...c, is: { ...parse(c.text, v.players.filter((p) => p.inGame && p.id !== c.id)), ...mind.sense[c.n] } }));
  mind.sense = {};
  mind.chatNo = Math.max(mind.chatNo, ...v.chat.map((c) => c.n));
  heard.forEach(({ id, is }) => {
    pub.said[id] = (pub.said[id] || 0) + 1;
    if (is.seer && !pub.seer.includes(id)) pub.seer.push(id);
    if (is.lean) is.about.forEach((to) => pub.acc.push({ by: id, to, lean: is.lean, r: v.round, seer: is.seer }));
  });
  pub.acc = pub.acc.slice(-120);
  if (v.phase === "RESOLUTION" && v.reso && pub.votes.at(-1)?.r !== v.round) pub.votes.push({ r: v.round, rows: v.reso.rows });
  return heard;
}

/** Nhờ AI một việc cho bot; ids là các bot chờ kết quả. */
function askAI(t, name, data, ids) {
  const { mind } = t.g;
  if (mind.off || mind.spent >= GAME_COST) return "";
  const id = `bot-${uid(8)}`;
  mind.asks[id] = { name, ids, at: Date.now() };
  t.events.push({ t: "job", id, name, data });
  return id;
}
function answered(t, id, r) {
  const { mind, players } = t.g;
  const q = mind?.asks[id];
  if (!q) return;
  delete mind.asks[id];
  t.commit();
  if (r.brain) { mind.brain = r.brain; return; }
  mind.spent += r.cost || 0;
  if (r.off || r.fault) mind.off = true;
  if (r.lines) players.forEach((p) => p.bot?.says.forEach((s) => { if (s.job === id) s.text = r.lines[s.i]; }));
  if (r.fit) q.ids.forEach((b) => { const p = t.find(b); if (p?.bot) Object.assign(p.bot.mem, { fit: r.fit, other: r.other, blend: r.blend }); });
}

/** Xếp lịch cho vài bot nhắn. wants: [{ p, at, want, alt }]; alt là câu dự phòng, cũng cho biết ý bot định nói. */
function schedule(t, wants, v) {
  if (!wants.length) return;
  const chat = v.chat.filter((c) => !c.sys).slice(-8).map((c) => ({ name: v.players.find((p) => p.id === c.id)?.name || "Ai đó", text: c.text }));
  const job = askAI(t, "say", { game: t.kind, chat, wants: wants.map(({ p, want }) => ({ name: p.name, tone: STYLES[p.bot.s].tone, want })) }, []);
  const r = v.round;
  wants.forEach(({ p, at, alt }, i) => p.bot.says.push({ at, alt, job, i, r }));
}

/** Phòng gọi mỗi khi ván vừa đổi. */
function plan(t, now = Date.now()) {
  const { g } = t;
  if (!g.mind || g.mind.gid !== g.gid) {
    g.mind = { ...freshMind(g.gid), talkNo: g.mind?.talkNo || 0, tossNo: g.mind?.tossNo || 0 };
    g.players.forEach((p) => { if (p.bot) Object.assign(p.bot, { key: "", todo: [], says: [], mem: p.bot.mem.gid === g.gid ? p.bot.mem : {} }); });
  }
  const { mind } = g;
  const bots = g.players.filter((p) => p.bot);
  const v = t.view();
  if (v.phase === "LOBBY") { if (bots.length) lobby(t, v, bots, now); return; }
  if (!BRAINS[t.kind]) return; // game không có bot thì cũng không có gì để học
  const heard = observe(t, v);
  const key = [v.phase, v.round, v.wave, v.turn, v.candidates ? 1 : 0, v.asker, v.hunter, v.news?.kind].join("|");
  const turned = mind.key !== key;
  mind.key = key;
  if (turned && v.phase === "VOTING" && !v.candidates) mind.snaps.push(v.players.filter((p) => p.inGame && p.isAlive).map((p) => ({ id: p.id, x: signs({ v, pub: mind.pub }, p.id) })));
  if (turned && v.phase === "END_GAME") graduate(t, v);
  if (!bots.length) return;
  if (turned && v.phase === "ROLE_REVEAL") askAI(t, "brain", { game: t.kind }, []);
  // Người thật đã ra hết thì bot chơi nhanh hơn, để họ không phải chờ lâu.
  const pace = v.players.some((p) => !p.bot && p.inGame && p.isAlive) ? 1 : 0.4;
  const end = g.deadline || Infinity;
  const tools = {
    now, pace, v, bots, t, end,
    at: (a, b, s = { slow: 1 }) => Math.min(now + between(a, b) * 1000 * pace * s.slow, Math.max(now + 300, end - 2500)),
    ask: (name, data, ids) => askAI(t, name, data, ids),
  };
  const brain = BRAINS[t.kind];
  const open = (p) => p.inGame && p.isAlive;
  if (turned) {
    mind.todo = [];
    brain.table?.({ ...tools, seat: (p) => seatOf(t, p, v) });
    if (talking(v) && !(v.turn < v.order.length)) mind.todo.push({ k: "open", at: now + 4500 * pace }, { k: "close", at: now + 45e3 * pace });
    for (const p of bots) p.bot.todo = [];
  }
  for (const p of bots) {
    if (!talking(v)) p.bot.says = [];
    const c = seatOf(t, p, v);
    const list = brain.plan({ c, turned, ...tools });
    if (list) p.bot.todo = [...p.bot.todo.filter((x) => !list.some((y) => y.k === x.k)), ...list];
  }
  if (turned && talking(v) && v.turn < v.order.length) {
    // Đang tới lượt người khác: thỉnh thoảng thả một cảm xúc, không mang ý gì.
    const p = pick(bots.filter((x) => open(x) && x.id !== v.order[v.turn]));
    if (p && Math.random() < 0.2) p.bot.todo.push({ k: "emote", at: tools.at(2, 9), act: ["EMOTE", pick(["laugh", "agree", "doubt", "shock", "sleepy"])] });
  }
  tossBack(t, v, now);
  if (talking(v)) heard.forEach((line) => react(t, v, bots.filter((p) => open(p) && p.id !== line.id), line, now));
}

/** Có người vừa nhắn: chọn bot trả lời. Bot chỉ trả lời bot khác khi được gọi tên, và không kéo dài. */
function react(t, v, bots, line, now) {
  const { mind } = t.g;
  const human = !t.find(line.id)?.bot;
  const called = bots.filter((p) => line.is.about.includes(p.id));
  const free = bots.filter((p) => !p.bot.says.some((s) => s.back));
  let who = [];
  if (human) who = called.length ? called.slice(0, 2) : Math.random() < (line.is.ask ? 0.95 : 0.6) && free.length ? [free.sort((a, b) => STYLES[b.bot.s].talk * Math.random() - STYLES[a.bot.s].talk * Math.random())[0]] : [];
  else if (called.length && mind.clash < 2 * v.round && Math.random() < 0.6) { who = [called[0]]; mind.clash++; }
  if (!who.length) return;
  const wants = who.map((p) => {
    const c = seatOf(t, p, v);
    const { want, alt } = BRAINS[t.kind].reply(c, line, called.includes(p));
    // Đọc, nghĩ, rồi gõ: câu dài thì lâu hơn.
    return { p, want: `trả lời ${JSON.stringify(c.name(line.id))}, người vừa nhắn ${JSON.stringify(line.text)}. ${want}`, alt, at: now + (1800 + Math.random() * 2600) * STYLES[p.bot.s].slow + alt.length * 55 };
  });
  if (mind.replies++ < REPLIES) schedule(t, wants, v); else wants.forEach(({ p, at, alt }) => p.bot.says.push({ at, alt, r: v.round }));
  wants.forEach(({ p }) => { p.bot.says.at(-1).back = true; });
}
/** Bị ném cà chua hay bị nghi thì đôi khi đáp lại, chỉ bằng món miễn phí. */
function tossBack(t, v, now) {
  const { mind } = t.g;
  const list = v.throws.filter((x) => x.n > mind.tossNo);
  if (!list.length) return;
  mind.tossNo = Math.max(...list.map((x) => x.n));
  list.forEach((x) => { const p = t.find(x.to); if (p?.bot && !t.find(x.by)?.bot && Math.random() < 0.6) p.bot.todo.push({ k: "toss", at: now + between(1500, 4000), act: ["THROW", { to: x.by, k: TOSSES[x.k]?.did === "ném" || x.k === "doubt" ? "doubt" : "clap" }] }); });
}
/** Phòng chờ: chào khi mới vào và đáp vài câu, không nhờ AI. */
function lobby(t, v, bots, now) {
  const { mind } = t.g;
  bots.forEach((p) => { if (p.bot.hi === undefined) { p.bot.hi = 1; if (Math.random() < 0.35 || bots.length === 1) p.bot.todo.push({ k: "talk", at: now + between(1500, 6000), act: ["TALK", say("hello")] }); } });
  const list = v.talk.filter((c) => c.n > mind.talkNo);
  if (!list.length) return;
  mind.talkNo = list.at(-1).n;
  const last = list.filter((c) => !t.find(c.id)?.bot).at(-1);
  if (!last || bots.some((p) => p.bot.todo.some((x) => x.k === "talk"))) return;
  const called = bots.find((p) => parse(last.text, [p]).about.length);
  if (called || Math.random() < 0.5) (called || pick(bots)).bot.todo.push({ k: "talk", at: now + between(1800, 4500), act: ["TALK", say(/^(chao|hello|hi|helo|alo|hey|xin chao)\b/.test(norm(last.text)) ? "hello" : "lobby")] });
  tossBack(t, v, now);
}

/** Lúc sớm nhất có bot cần làm gì. */
function nextAt(t) {
  const { g } = t;
  const at = (g.mind?.todo || []).map((x) => x.at);
  g.players.forEach((p) => { if (p.bot) at.push(...p.bot.todo.map((x) => x.at), ...p.bot.says.map((x) => x.at)); });
  return at.length ? Math.min(...at) : Infinity;
}
/** Làm những việc đã tới giờ. */
function run(t, now) {
  const { g } = t;
  const { mind } = g;
  if (!mind) return;
  const { key } = mind;
  // Ván vừa đổi vì việc của bot trước thì dừng, để bot sau xem lại tình hình đã.
  const same = () => { const v = t.view(); return g.mind === mind && (v.phase === "LOBBY" || key === [v.phase, v.round, v.wave, v.turn, v.candidates ? 1 : 0, v.asker, v.hunter, v.news?.kind].join("|")); };
  for (const x of mind.todo.filter((q) => q.at <= now)) {
    mind.todo = mind.todo.filter((q) => q !== x);
    t.commit();
    if (x.k === "open") opening(t, now); else closing(t, now);
    if (!same()) return;
  }
  for (const p of g.players.filter((q) => q.bot)) {
    for (const x of p.bot.todo.filter((q) => q.at <= now)) {
      p.bot.todo = p.bot.todo.filter((q) => q !== x);
      t.commit();
      const acts = x.act ? [x.act] : BRAINS[t.kind].act(seatOf(t, p, t.view()), x) || [];
      acts.forEach((a) => t.act(p.id, ...a));
      if (!same()) return;
    }
    for (const s of p.bot.says.filter((q) => q.at <= now)) {
      t.commit();
      // Chờ AI thêm một chút, và không nhắn đè lên bot vừa nhắn.
      if (s.text === undefined && mind.asks[s.job] && !s.late) { Object.assign(s, { late: true, at: now + 3500 }); continue; }
      if (now - mind.said < GAP) { s.at = mind.said + GAP + Math.random() * 900; continue; }
      p.bot.says = p.bot.says.filter((q) => q !== s);
      const ok = s.text && !hasBad(s.text) && !tellsWord(s.text, p.word) && norm(s.text);
      const text = (ok ? s.text : s.alt).replace(new RegExp(`^${p.name}\\s*:\\s*`, "i"), "");
      if (tellsWord(text, p.word) || (s.r && s.r !== g.round)) continue;
      mind.said = now;
      t.act(p.id, "CHAT", text);
      // AI viết mỗi lần mỗi khác, nên ghi kèm ý mà câu này công khai nói ra, để các bot khác hiểu đúng như người đọc hiểu.
      const { about, lean, seer } = parse(s.alt, t.g.players.filter((q) => q.inGame && q !== p));
      if (text !== s.alt && about.length) mind.sense[g.chatNo] = { about, lean, seer };
    }
  }
}
/** Mở đầu cuộc tranh luận: vài bot nêu ý kiến, cách nhau như người thật. */
function opening(t, now) {
  const v = t.view();
  const live = shuffle(t.g.players.filter((p) => p.bot && p.inGame && p.isAlive));
  let at = now;
  const wants = [];
  live.forEach((p) => {
    if (wants.length >= 5) return;
    const c = seatOf(t, p, v);
    const x = BRAINS[t.kind].opening(c);
    if (!x || (!x.must && Math.random() > c.style.talk)) return;
    at += between(3000, 7500);
    wants.push({ p, at, ...x });
  });
  schedule(t, wants, v);
}
/** Nói hết ý rồi thì bot muốn bỏ phiếu, nhưng không cắt lời người thật đang nói. */
function closing(t, now) {
  const { g } = t;
  const live = g.players.filter((p) => p.inGame && p.isAlive);
  const people = live.filter((p) => !p.bot);
  const quiet = people.length > 1 ? 40e3 : people.length ? 20e3 : 0;
  const last = Math.max(0, ...people.map((p) => p.lastChat || 0));
  const busy = Math.max(0, ...live.map((p) => Math.max(0, ...(p.bot?.says || []).map((s) => s.at))));
  const wait = Math.max(last + quiet, busy ? busy + 4000 : 0);
  if (wait > now) { g.mind.todo.push({ k: "close", at: wait + 500 }); return; }
  BRAINS[t.kind].close({ t, now, bots: live.filter((p) => p.bot), between });
}

/** Hết ván, vai đã công khai: gửi bài học đi. Học cả từ ván chỉ có người thật. */
function graduate(t, v) {
  const { mind } = t.g;
  if (mind.learned) return;
  mind.learned = true;
  const lech = BRAINS[t.kind].lesson?.(t, v) || {};
  const rows = mind.snaps.flat().map(({ id, x }) => { const p = v.players.find((q) => q.id === id); return p?.role && { x: { ...x, lech: lech[id] || 0 }, y: isBad(p.role) ? 1 : 0, bot: !!p.bot }; }).filter(Boolean).slice(0, 80);
  const levels = t.g.players.flatMap((p) => (p.bot?.mem.told || []).map(({ lv, r }) => ({ lv, ok: !mind.pub.votes.find((d) => d.r === r)?.rows.some((q) => q.id === p.id) })));
  if (rows.length) t.events.push({ t: "job", id: `hoc-${uid(8)}`, name: "learn", data: { game: t.kind, rows, levels } });
}

/** Ván có đủ người thật để tính vào bảng xếp hạng, xu và nhiệm vụ không. Ván không có bot thì theo luật cũ. */
const counts = (players) => !players.some((p) => p.inGame && p.bot) || players.filter((p) => p.inGame && !p.bot && p.connected && !p.left).length >= COINS.people;

/** Cả phòng vừa vắng: dời giờ hẹn của bot. */
function shiftBots(t, ms) {
  const { g } = t;
  g.mind?.todo.forEach((x) => { x.at += ms; });
  g.players.forEach((p) => { if (p.bot) [...p.bot.todo, ...p.bot.says].forEach((x) => { x.at += ms; }); });
}
export { addBots, answered, counts, isBad, nextAt, plan, run, shiftBots };
