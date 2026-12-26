/*
 * Cách bot chơi Gián Điệp. c là những gì một bot được biết (seatOf trong bot.js): c.v gói công khai, c.me.word từ của chính nó.
 * Giống người thật, bot không được báo mình là Kẻ Gian Lận: nó tự đoán ra khi thấy gợi ý của cả bàn không khớp từ của mình.
 */
import { WHITE, norm } from "./config.js";
import { pick, say } from "./bot-loi.js";
import { level } from "./bot-hoc.js";

const hat = (c) => c.me.word === WHITE;
/** Mức lệch trung bình 0..1 của gợi ý một người so với từ của bot; null nếu chưa chấm được gì. */
function off(c, id) {
  const l = c.v.clues.map((q, i) => ({ q, n: c.mem.fit?.[i] })).filter(({ q, n }) => q.id === id && q.text && n !== undefined).map(({ n }) => 1 - n / 10);
  return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
}
/** Bot nghĩ mình là người cầm từ khác tới mức nào, 0..1. */
function odd(c) {
  if (hat(c)) return 1;
  const l = c.v.players.filter((p) => p.inGame && p.id !== c.id).map((p) => off(c, p.id)).filter((x) => x !== null);
  if (!l.length) return 0;
  return Math.min(1, (l.filter((x) => x > 0.55).length / l.length) * 1.5) * Math.min(1, l.length / 3);
}
function sus(c, id) {
  const x = off(c, id);
  if (x === null) return c.sus(id);
  // Mình là kẻ lạc loài thì người khớp từ với mình lại là đồng bọn.
  if (odd(c) > 0.6) return c.sus(id, { lech: hat(c) ? 0 : x > 0.45 ? 0.1 : -0.4 });
  return c.sus(id, { lech: x - 0.35 });
}
const ranked = (c, ids = c.others) => ids.map((id) => ({ id, s: sus(c, id) })).sort((a, b) => b.s - a.s);
const lastClue = (c, id) => {
  const l = c.v.clues.map((q, i) => ({ t: q.text, id: q.id, n: c.mem.fit?.[i] ?? 5 })).filter((q) => q.id === id && q.t);
  return (l.sort((a, b) => a.n - b.n)[0] || {}).t || "";
};
const alike = (a, b) => { const x = norm(a).split(" "); const y = norm(b).split(" "); return x.filter((w) => y.includes(w)).length / Math.max(1, Math.min(x.length, y.length)) > 0.6; };

/** Chọn gợi ý lúc tới lượt. */
function clue(c) {
  const used = c.v.clues.map((q) => q.text).filter(Boolean);
  const free = (t) => !used.some((u) => alike(u, t));
  const blend = (c.mem.blend || []).filter(free);
  const pool = (c.mem.pool || []).filter((x) => free(x.t));
  c.mem.told = c.mem.told || [];
  const tell = (t, lv) => { if (lv) c.mem.told.push({ lv, r: c.v.round }); return Math.random() < 0.5 ? t[0].toLowerCase() + t.slice(1) : t; };
  if ((hat(c) || odd(c) > 0.55) && blend.length) return tell(pick(blend));
  if (hat(c)) return pick(["ai cũng từng gặp rồi", "nói sao ta, quen lắm", "nhà nào chắc cũng biết", "cái này dễ mà khó tả"]);
  if (!pool.length && blend.length) return tell(pick(blend));
  if (!pool.length) return pick(["giống mọi người vừa nói", "hết ý rồi, như trên nha"]);
  const want = c.me.clown ? 1 + Math.floor(Math.random() * 3) : level(c.brain.muc) + (c.v.wave > 1 ? 0.4 : 0);
  const x = pool.map((q) => ({ q, d: Math.abs(q.lv - want) + Math.random() })).sort((a, b) => a.d - b.d)[0].q;
  return tell(x.t, x.lv);
}
/** Người bot muốn loại. */
function target(c, ids) {
  const list = ranked(c, ids);
  if (!list.length) return null;
  if (c.me.clown) return pick(list).id;
  const live = c.v.players.reduce((m, p) => ({ ...m, [p.id]: p.votes }), {}); // số phiếu đang hiện, ai cũng thấy
  const hide = odd(c) > 0.55;
  // Bầu lại vì hòa thì ngả theo số đông; ván kéo dài thì liều hơn. Nhờ vậy ván không hòa phiếu mãi.
  return list.map(({ id, s }) => ({ id, s: s + (live[id] || 0) * (c.v.candidates ? 0.2 : hide ? 0.12 : 0.03) + Math.random() * (0.22 * (1.3 - c.style.wit) + Math.max(0, c.v.round - 3) * 0.3) })).sort((a, b) => b.s - a.s)[0].id;
}

const spyBrain = {
  /** Vừa xong một đợt gợi ý: các bot đọc lại bảng. Bot cầm cùng từ hỏi AI một câu như nhau nên gộp lại, câu hỏi không nói là có mấy người cầm từ đó. */
  table({ v, bots, ask, seat }) {
    const done = v.clues.length;
    if (v.phase !== "DISCUSSION" || !done || !(v.turn >= v.order.length || (v.turn === 0 && v.waveIn > 1))) return;
    const by = {};
    bots.filter((p) => p.inGame && p.isAlive).forEach((p) => { const c = seat(p); (by[c.me.word] = by[c.me.word] || []).push(p.id); });
    Object.entries(by).forEach(([word, ids]) => ask("read", { topic: v.topic, word: word === WHITE ? "" : word, clues: v.clues.map((q) => q.text || "(bỏ lượt)") }, ids));
  },
  plan({ c, turned, at, now }) {
    if (!turned || !c.self?.inGame) return null;
    const { v } = c;
    const s = c.style;
    if (v.phase === "ROLE_REVEAL") return [{ k: "ready", at: at(2, 6), act: ["READY"] }];
    // Kẻ Gian Lận đã bị loại vẫn được đoán, nên xét trước khi hỏi còn sống hay không.
    if (v.phase === "COMEBACK" && v.guessers.includes(c.id)) return c.mem.other ? [{ k: "guess", at: at(5, 10), act: ["GUESS", c.mem.other] }] : null;
    if (!c.self.isAlive) return null;
    if (v.phase === "DISCUSSION" && v.order[v.turn] === c.id) return [{ k: "clue", at: at(4, 11, s) }];
    if (v.phase === "VOTING") return [{ k: "vote", at: Math.max(now + 1500, at(4, 13, s)) }];
    return null;
  },
  act(c, { k }) {
    if (k === "clue") return [["END_TURN", clue(c)]];
    if (k === "vote") {
      const ids = c.others.filter((id) => !c.v.candidates || c.v.candidates.includes(id));
      return [["VOTE", target(c, ids)]];
    }
    return null;
  },
  opening(c) {
    if (c.me.clown && Math.random() < 0.6) return { want: "nói lấp lửng về chính mình, khiến người khác thấy hơi đáng nghi mà không nói lý do", alt: say("clown") };
    const [top] = ranked(c);
    if (!top) return null;
    const x = JSON.stringify(c.name(top.id));
    const t = lastClue(c, top.id);
    const o = { x: c.name(top.id), c: t };
    c.mem.aim = top.id;
    if (odd(c) > 0.55 && Math.random() < 0.4) return { want: "nói vô thưởng vô phạt rằng chưa thấy ai lộ, hỏi mọi người nghi ai", alt: say("unsure") };
    if (!t || top.s < 0.4) return t && Math.random() < 0.6 ? { want: `nhờ ${x} giải thích thêm gợi ý ${JSON.stringify(t)}`, alt: say("clueAsk", o) } : { want: "nói ván này khó, chưa rõ ai đáng nghi", alt: say("unsure") };
    return { want: `nghi ${x} vì gợi ý ${JSON.stringify(t)} nghe không khớp với cả bàn`, alt: say("clueOdd", o) };
  },
  reply(c, line, called) {
    const top = ranked(c).find((q) => q.id !== line.id) || ranked(c)[0];
    const x = top ? c.name(top.id) : "ai đó";
    if (line.is.probe) return { want: "Người đó đang hỏi điều bí mật: từ chối vui vẻ, không nói gì về từ của mình.", alt: say("secret") };
    if (called && line.is.lean > 0) return c.me.clown ? { want: "Bị nghi, chối rất yếu ớt.", alt: say("clown") } : { want: `Bị nghi, chối nhẹ nhàng${c.style.bold > 0.5 ? ` rồi chuyển nghi ngờ sang ${JSON.stringify(x)}` : ""}.`, alt: say("deny") };
    const about = line.is.about.find((id) => id !== c.id && c.others.includes(id));
    if (about && line.is.lean > 0 && sus(c, about) > 0.45) return { want: `Đồng ý là ${JSON.stringify(c.name(about))} đáng nghi.`, alt: say("follow", { x: c.name(about) }) };
    return { want: `Đáp lại đúng ý câu đó. Nếu hợp thì nói mình đang để ý ${JSON.stringify(x)}.`, alt: say("reply", { x }) };
  },
  close({ t, bots }) { if (bots.length) t.act(pick(bots).id, "EMERGENCY"); },
  /** Sau ván: gợi ý của từng người lệch bao nhiêu so với từ của phe đông, theo cách chấm của một bot cầm từ đó. */
  lesson(t, v) {
    const p = t.g.players.find((q) => q.bot && q.bot.mem.fit && v.players.find((x) => x.id === q.id)?.role === "honest");
    if (!p) return {};
    const c = { v, mem: p.bot.mem };
    return Object.fromEntries(v.players.map((q) => [q.id, q.id === p.id ? 0 : (off(c, q.id) ?? 0.35) - 0.35]));
  },
};
export { spyBrain };
