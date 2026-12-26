/*
 * Cách bot chơi Ma Sói. c là những gì một bot được biết (seatOf trong bot.js). Suy luận không cần AI nên vẫn chơi được khi hết lượt AI;
 * AI chỉ viết lời cho tự nhiên hơn, và người viết lời không biết vai của ai.
 */
import { SKIP } from "./wolf-config.js";
import { pick, say } from "./bot-loi.js";

const role = (c) => c.me.role;
const wolf = (c) => role(c) === "wolf";
const seen = (c, id) => c.me.seen?.find((x) => x.id === id);
/** Người tự nhận Tiên Tri còn sống, trừ chính mình. */
const seers = (c) => c.pub.seer.filter((id) => id !== c.id && c.others.includes(id));

/** Nghi ngờ thật của bot. Sói thì biết rõ ai là đồng bọn. */
function sus(c, id) {
  if (c.me.mates?.includes(id)) return 0.02;
  const s = seen(c, id);
  if (s) return s.wolf ? 0.99 : 0.01;
  let plus = 0;
  if (c.pub.seer.includes(id)) plus += role(c) === "seer" ? 4 : -0.8 * (seers(c).length > 1 ? 0 : 1); // giả danh Tiên Tri trước mặt Tiên Tri thật
  // Lời của người nhận là Tiên Tri nặng hơn hẳn; có hai người nhận thì chỉ còn một nửa.
  if (role(c) !== "seer") c.pub.acc.filter((a) => a.seer && a.to === id && a.by !== id && a.by !== c.id).slice(-2).forEach((a) => { plus += (a.lean > 0 ? 2.4 : -2) / Math.max(1, c.pub.seer.length); });
  return c.sus(id, { plus });
}
const ranked = (c, ids = c.others) => ids.map((id) => ({ id, s: sus(c, id) })).sort((a, b) => b.s - a.s);
const roll = (c, list) => list.map((x) => ({ ...x, v: x.s + Math.random() * 0.3 * (1.3 - c.style.wit) })).sort((a, b) => b.v - a.v)[0]?.id;

/** Sói chọn mồi: người nhận Tiên Tri, người hay tố đúng bầy, người ít bị nghi (khó bị treo thay). */
function prey(c) {
  const list = c.others.filter((id) => !c.me.mates.includes(id));
  const hurt = [c.id, ...c.me.mates];
  return list.map((id) => ({ id, v: (c.pub.seer.includes(id) ? 2 : 0) + c.pub.acc.filter((a) => a.by === id && a.lean > 0 && hurt.includes(a.to)).length * 0.5 - c.sus(id) * 0.6 + Math.random() * 0.7 })).sort((a, b) => b.v - a.v)[0]?.id;
}
function nightPick(c) {
  if (wolf(c)) return prey(c);
  if (role(c) === "guard") {
    const list = [c.id, ...c.others].filter((id) => id !== c.me.last);
    return list.map((id) => ({ id, v: (id === c.id ? 0.5 : -sus(c, id)) + (seers(c).includes(id) ? 1.5 : 0) + Math.random() * 0.8 })).sort((a, b) => b.v - a.v)[0].id;
  }
  if (role(c) === "seer") { const list = c.others.filter((id) => !seen(c, id)); if (list.length) return roll(c, ranked(c, list)); }
  return roll(c, ranked(c));
}
function brew(c) {
  const { bite, heal, poison } = c.me;
  const out = {};
  if (bite && heal) { const p = bite === c.id ? 1 : seers(c).includes(bite) ? 0.95 : c.v.round === 1 ? 0.6 : 0.75; if (sus(c, bite) < 0.7 && Math.random() < p) out.heal = true; }
  const top = ranked(c).find((x) => x.id !== bite);
  if (poison && top && c.v.round > 1 && top.s > 0.82) out.poison = top.id;
  return [["BREW", out]];
}
/** Sói giả vờ nghi ai: người làng đang bị nghi nhiều nhất. Đồng bọn đã lộ quá rõ thì bỏ luôn. */
function scapegoat(c, ids = c.others) {
  const open = c.me.mates.find((id) => ids.includes(id) && c.sus(id) > 0.8);
  if (open && Math.random() < 0.6) return { id: open, s: 0.8 };
  return ids.filter((id) => !c.me.mates.includes(id)).map((id) => ({ id, s: c.sus(id) + Math.random() * 0.15 })).sort((a, b) => b.s - a.s)[0];
}
function vote(c) {
  const ids = c.others.filter((id) => !c.v.candidates || c.v.candidates.includes(id));
  if (!ids.length) return SKIP;
  const live = (id) => c.v.players.find((p) => p.id === id)?.votes || 0; // số phiếu đang hiện, ai cũng thấy
  if (wolf(c)) { const x = scapegoat(c, ids); if (!x) return SKIP; const hot = ids.filter((id) => !c.me.mates.includes(id)).sort((a, b) => live(b) - live(a))[0]; return hot && live(hot) > 1 ? hot : x.id; }
  const list = ranked(c, ids).map((x) => ({ ...x, s: x.s + live(x.id) * (c.v.candidates ? 0.2 : 0.03) + Math.random() * Math.max(0, c.v.round - 4) * 0.2 }));
  // Chưa có manh mối thì thà tha còn hơn treo bừa, trừ khi làng sắp thua.
  if (c.others.length > 3 && list[0].s < (c.v.round === 1 ? 0.42 : 0.34) + (c.style.bold < 0.5 ? 0.08 : 0)) return Math.random() < 0.65 ? SKIP : roll(c, list);
  return roll(c, list);
}
/** Lý do nghi, chỉ dựa vào điều cả làng đã thấy. */
function why(c, id) {
  const x = c.name(id);
  const q = JSON.stringify(x);
  const r = (k) => c.v.players.find((p) => p.id === k)?.role;
  const wrong = c.pub.votes.at(-1)?.rows.find((d) => d.voters.includes(id) && r(d.id) && r(d.id) !== "wolf");
  if (wrong) return { want: `nghi ${q} vì hôm trước đã bầu ${JSON.stringify(c.name(wrong.id))}, một người làng vô tội`, alt: say("wrongVote", { x }) };
  if (c.pub.acc.some((a) => a.by === id && a.lean < 0 && r(a.to) === "wolf")) return { want: `nghi ${q} vì từng bênh một con Sói`, alt: say("defend", { x }) };
  const most = Math.max(0, ...Object.values(c.pub.said));
  if (most > 2 && !c.pub.said[id]) return { want: `nghi ${q} vì im lặng suốt, bảo người đó nói gì đi`, alt: say("quiet", { x }) };
  return { want: `nghi ${q} chỉ theo linh cảm, nói rõ là chưa có bằng chứng`, alt: say("gut", { x }) };
}
/** Có nên ra mặt là Tiên Tri lúc này không. Trả về lời khai hoặc null. */
function reveal(c) {
  if (role(c) === "seer") {
    const bad = c.me.seen.filter((x) => x.wolf && c.others.includes(x.id)).at(-1);
    if (bad && (c.v.round > 1 || Math.random() < 0.7)) return { must: true, want: `tuyên bố mình là Tiên Tri, đã soi ra ${JSON.stringify(c.name(bad.id))} là Sói, kêu gọi treo`, alt: say("seerBad", { x: c.name(bad.id) }) };
    const ok = c.me.seen.filter((x) => !x.wolf && c.others.includes(x.id)).at(-1);
    if (ok && Math.random() < 0.3) return { want: `nói mình tin ${JSON.stringify(c.name(ok.id))} không phải Sói, không nói vì sao biết`, alt: say("seerGood", { x: c.name(ok.id) }) };
  }
  // Sói bạo gan nhận bừa là Tiên Tri khi có người vừa tố mình.
  if (wolf(c) && !c.mem.lied && c.style.bold > 0.7 && c.pub.acc.some((a) => a.seer && a.to === c.id && a.lean > 0)) {
    const by = c.pub.acc.filter((a) => a.seer && a.to === c.id).at(-1).by;
    if (c.others.includes(by)) { c.mem.lied = true; return { must: true, want: `nói ${JSON.stringify(c.name(by))} giả danh, mình mới là Tiên Tri và đã soi ra người đó là Sói`, alt: say("seerBad", { x: c.name(by) }) }; }
  }
  return null;
}

const wolfBrain = {
  plan({ c, turned, at, now }) {
    const { v } = c;
    if (!c.self?.inGame) return null;
    if (v.phase === "HUNT" && turned && v.hunter === c.id) return [{ k: "shoot", at: at(4, 9) }];
    if (!c.self.isAlive) return null;
    if (v.phase === "NIGHT" && wolf(c) && !turned) {
      // Bầy phải thống nhất: có người thật trong bầy thì theo họ, không thì theo Sói đứng đầu danh sách.
      const { picks } = c.me.pack || { picks: {} };
      const pack = v.players.filter((p) => p.id in picks);
      const lead = pack.find((p) => !p.bot && picks[p.id]) || pack[0];
      if (!lead || lead.id === c.id || !picks[lead.id] || picks[c.id] === picks[lead.id]) return null;
      return c.mem.follow === `${v.round}|${picks[lead.id]}` ? null : (c.mem.follow = `${v.round}|${picks[lead.id]}`, [{ k: "bite", to: picks[lead.id], at: at(1.5, 4) }]);
    }
    if (!turned) return null;
    const s = c.style;
    if (v.phase === "ROLE_REVEAL") return [{ k: "ready", at: at(3, 8), act: ["READY"] }];
    if (v.phase === "NIGHT") return [{ k: "night", at: at(5, 13, s) }];
    if (v.phase === "WITCH" && v.total) return [{ k: "brew", at: at(5, 11) }]; // chỉ Phù Thủy còn bình mới thấy giờ của chặng này
    if (v.phase === "VOTING") return [{ k: "vote", at: Math.max(now + 1500, at(4, 14, s)) }];
    return null;
  },
  act(c, x) {
    if (x.k === "night" || x.k === "bite") {
      const to = x.to || (wolf(c) && c.me.pick) || nightPick(c);
      // Nhắn cho bầy trước rồi mới chọn, vì chọn xong là đêm có thể kết thúc.
      const tell = wolf(c) && c.me.pick !== to && c.me.mates.some((id) => c.others.includes(id));
      return [...(tell ? [["PACK", say(x.k === "bite" ? "packOk" : "packLead", { x: c.name(to) })]] : []), ["NIGHT", to]];
    }
    if (x.k === "vote") return [["VOTE", vote(c)]];
    if (x.k === "brew") return brew(c);
    if (x.k === "want") return c.self.ready ? null : [["WANT"]];
    if (x.k === "shoot") { const top = (wolf(c) ? [scapegoat(c)] : ranked(c))[0]; return [["SHOOT", top && top.s > 0.4 ? top.id : null]]; }
    return null;
  },
  opening(c) {
    const claim = reveal(c);
    if (claim) return claim;
    const aim = wolf(c) ? scapegoat(c) : ranked(c)[0];
    if (!aim) return null;
    if (c.v.round === 1 && !c.pub.acc.length && Math.random() < 0.6) return { want: "nói mới ngày đầu chưa có manh mối, hỏi có ai biết gì không", alt: say("dayOne") };
    return why(c, aim.id);
  },
  reply(c, line, called) {
    const aim = wolf(c) ? scapegoat(c, c.others.filter((id) => id !== line.id)) : ranked(c).find((q) => q.id !== line.id);
    const x = aim ? c.name(aim.id) : "ai đó";
    if (called && line.is.lean > 0) { const claim = reveal(c); if (claim?.must) return claim; return { want: `Bị nghi là Sói: chối, nói mình là dân thường${c.style.bold > 0.5 ? `, rồi hướng nghi ngờ sang ${JSON.stringify(x)}` : ""}.`, alt: say("deny") }; }
    if (line.is.probe) return { want: "Người đó hỏi vai: nói mình chỉ là dân thường, hoặc lảng đi cho vui.", alt: say("secret") };
    const about = line.is.about.find((id) => id !== c.id && c.others.includes(id));
    if (about && line.is.lean > 0 && (wolf(c) ? !c.me.mates.includes(about) : sus(c, about) > 0.45)) return { want: `Đồng ý là ${JSON.stringify(c.name(about))} đáng nghi.`, alt: say("follow", { x: c.name(about) }) };
    return { want: `Đáp lại đúng ý câu đó. Nếu hợp thì nói mình đang để ý ${JSON.stringify(x)}.`, alt: say("reply", { x }) };
  },
  close({ now, bots, between }) { bots.forEach((p) => p.bot.todo.push({ k: "want", at: now + between(300, 9000) })); },
};
export { wolfBrain };
