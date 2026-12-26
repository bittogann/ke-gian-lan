/** Luật Ma Sói: từng tình huống cụ thể, rồi rất nhiều ván ngẫu nhiên có thao tác bậy. Đồng hồ giả, không cần máy chủ. */
import { openGame, swapGame } from "../src/game/games.js";
import { WolfEngine } from "../src/game/wolf.js";
import { deckOf, maxWolves, wolfCount, WOLF_DEFAULTS } from "../src/game/wolf-config.js";

let now = 1.7e12;
Date.now = () => now;
const R = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[R(a.length)];
const must = (ok, why) => { if (!ok) throw new Error(why); };
const same = (a, b, why) => must(JSON.stringify(a) === JSON.stringify(b), `${why}: ${JSON.stringify(a)} khác ${JSON.stringify(b)}`);

/* ── Từng tình huống ── */

/** Bàn đã chia bài theo đúng thứ tự vai cho trước. Mã người chơi là vai kèm số: wolf0, seer2, … */
function deal(roles, set = {}) {
  const e = new WolfEngine(null, "ABCDE");
  roles.forEach((_, i) => e.addPlayer({ name: `Bạn ${i}`, avatar: i }));
  e.setSettings(set);
  e.act(e.g.players[0].id, "START");
  must(e.g.phase === "ROLE_REVEAL", "không chia được bài");
  e.g.deck = {};
  e.g.players.forEach((p, i) => { p.role = roles[i]; p.id = `${roles[i]}${i}`; e.g.deck[p.role] = (e.g.deck[p.role] || 0) + 1; });
  e.g.players.forEach((p) => e.act(p.id, "READY"));
  must(e.g.phase === "NIGHT", "đủ người sẵn sàng mà chưa tới đêm");
  return e;
}
const next = (e) => { now = e.g.deadline; e.tick(now); };
/** Chơi một đêm: acts là { mã: mã }, ai không nêu thì chọn đại người hợp lệ. */
function night(e, acts = {}) {
  for (const p of e.alive()) {
    const wish = acts[p.id] ?? (p.role === "wolf" ? Object.entries(acts).find(([k]) => k.startsWith("wolf"))?.[1] : null);
    const t = wish || e.alive().find((x) => e.canPick(p, x)).id;
    if (e.g.phase === "NIGHT") e.act(p.id, "NIGHT", t);
  }
}
const vote = (e, id) => { while (e.g.phase !== "VOTING") next(e); e.alive().forEach((p) => e.act(p.id, "VOTE", p.id === id ? "skip" : id)); next(e); };
const alive = (e, id) => e.find(id).isAlive;
const B = ["wolf", "wolf", "seer", "guard", "witch", "hunter", "villager", "villager", "villager"];
const [W0, W1, SEER, GUARD, WITCH, HUNTER, V6, V7] = B.map((r, i) => r + i);

const cases = {
  "Sói cắn thì chết"() { const e = deal(B); night(e, { [W0]: V6, [GUARD]: V7 }); must(e.g.phase === "WITCH", "thiếu lượt Phù Thủy"); e.act(WITCH, "BREW", {}); must(!alive(e, V6) && e.g.phase === "DAWN", "không chết"); same(e.view().news.dead, [V6], "báo tin sai"); must(e.view().players.find((p) => p.id === V6).role === "villager", "không lộ vai khi chết"); next(e); must(e.g.phase === "DISCUSSION", "chưa tới ngày"); },
  "Bảo Vệ che trúng"() { const e = deal(B); night(e, { [W0]: V6, [GUARD]: V6 }); same(e.secret(e.find(WITCH)).bite, null, "Phù Thủy thấy người đã được che"); e.act(WITCH, "BREW", {}); must(alive(e, V6), "được che mà vẫn chết"); },
  "Bảo Vệ không che một người hai đêm liền"() { const e = deal(B); night(e, { [W0]: V6, [GUARD]: V6 }); e.act(WITCH, "BREW", {}); next(e); vote(e, "x"); while (e.g.phase !== "NIGHT") next(e); e.act(GUARD, "NIGHT", V6); must(!e.g.acts[GUARD], "che lại được người đêm trước"); e.act(GUARD, "NIGHT", GUARD); must(e.g.acts[GUARD] === GUARD, "không tự che được"); },
  "Phù Thủy cứu và giết"() { const e = deal(B); night(e, { [W0]: V6, [GUARD]: V7 }); same(e.secret(e.find(WITCH)).bite, V6, "Phù Thủy không thấy nạn nhân"); must(!("bite" in e.secret(e.find(V7))), "người khác thấy nạn nhân"); e.act(WITCH, "BREW", { heal: true, poison: W1 }); must(alive(e, V6) && !alive(e, W1), "cứu hoặc giết không đúng"); const p = e.find(WITCH); must(!p.heal && !p.poison, "bình không hết"); },
  "Bình chỉ dùng một lần"() { const e = deal(B); night(e, { [W0]: V6, [GUARD]: V7 }); e.act(WITCH, "BREW", { heal: true }); next(e); vote(e, "x"); while (e.g.phase !== "NIGHT") next(e); night(e, { [W0]: V6, [GUARD]: GUARD }); e.act(WITCH, "BREW", { heal: true }); must(!alive(e, V6), "cứu được lần hai"); },
  "Phù Thủy hết giờ thì thôi"() { const e = deal(B); night(e, { [W0]: V6, [GUARD]: V7 }); next(e); must(!alive(e, V6) && e.find(WITCH).heal, "hết giờ xử lý sai"); },
  "Tiên Tri soi đúng, chỉ mình biết"() { const e = deal(B); e.act(SEER, "NIGHT", W0); same(e.secret(e.find(SEER)).seen, [{ id: W0, wolf: true, night: 1 }], "soi sai"); e.act(SEER, "NIGHT", V6); must(e.find(SEER).seen.length === 1, "soi được hai người một đêm"); must(!JSON.stringify([e.view(), ...e.g.players.filter((p) => p.id !== SEER).map((p) => [e.viewFor(p.id), e.secret(p)])]).includes('"seen"'), "lộ kết quả soi"); },
  "Bầy Sói phải thống nhất mới kết thúc sớm"() { const e = deal(B); e.g.players.forEach((p) => { if (p.role !== "wolf") e.act(p.id, "NIGHT", e.g.players.find((x) => e.canPick(p, x)).id); }); e.act(W0, "NIGHT", V6); e.act(W1, "NIGHT", V7); must(e.g.phase === "NIGHT", "chưa thống nhất đã sáng"); same(e.secret(e.find(W1)).pack.picks, { [W0]: V6, [W1]: V7 }, "Sói không thấy phiếu nhau"); e.act(W1, "NIGHT", V6); must(e.g.phase === "WITCH", "thống nhất mà chưa sáng"); must(e.g.bite === V6, "cắn sai người"); },
  "Sói không cắn Sói"() { const e = deal(B); e.act(W0, "NIGHT", W1); must(!e.g.acts[W0], "cắn được đồng bọn"); },
  "Thợ Săn chết đêm được bắn"() { const e = deal(B); night(e, { [W0]: HUNTER, [GUARD]: V7 }); e.act(WITCH, "BREW", {}); must(!e.ghosts(HUNTER), "Thợ Săn đọc được chat người chết trước khi bắn"); next(e); must(e.g.phase === "HUNT", "không được bắn"); e.act(V6, "SHOOT", W0); must(e.g.phase === "HUNT", "người khác bắn hộ được"); e.act(HUNTER, "SHOOT", W0); must(!alive(e, W0) && e.g.news.kind === "shot", "bắn không chết"); must(e.ghosts(HUNTER), "bắn xong mà chưa vào chat riêng"); next(e); must(e.g.phase === "DISCUSSION", "bắn xong không sang ngày"); },
  "Thợ Săn bị treo cổ được bắn, rồi tới đêm"() { const e = deal(B); night(e, { [W0]: V6 }); next(e); vote(e, HUNTER); must(e.g.phase === "RESOLUTION", "không treo được"); next(e); must(e.g.phase === "HUNT", "bị treo mà không được bắn"); next(e); must(e.g.news.kind === "shot" && !e.g.news.dead.length, "hết giờ mà vẫn có người chết"); next(e); must(e.g.phase === "NIGHT" && e.g.round === 2, "không sang đêm"); },
  "Thợ Săn cứu ván ở thế ngang số"() { const e = deal(["wolf", "hunter", "villager", "villager", "villager"]); night(e, { wolf0: "villager2" }); next(e); vote(e, "villager3"); next(e); must(e.g.phase === "NIGHT", "chưa hết ván mà dừng"); night(e, { wolf0: "hunter1" }); next(e); must(e.g.phase === "HUNT", "ngang số thì Thợ Săn vẫn phải được bắn"); e.act("hunter1", "SHOOT", "wolf0"); next(e); must(e.g.end?.winner === "village", "bắn chết Sói cuối mà không thắng"); },
  "Treo hết Sói thì Dân thắng"() { const e = deal(["wolf", "seer", "villager", "villager", "villager"]); night(e, { wolf0: "villager2" }); next(e); vote(e, "wolf0"); next(e); const { end } = e.g; must(end?.winner === "village", "không thắng"); const p = (id) => e.find(id); same([p("wolf0").gain, p("seer1").gain, p("villager2").gain], [0, 4, 2], "điểm sai"); same(e.events.filter((x) => x.t === "result").length, 1, "báo kết quả"); },
  "Sói ngang số thì Sói thắng"() { const e = deal(["wolf", "seer", "villager", "villager", "villager"]); night(e, { wolf0: "villager2" }); next(e); vote(e, "villager3"); next(e); night(e, { wolf0: "villager4" }); next(e); must(e.g.end?.winner === "wolf", "Sói không thắng"); same(e.find("wolf0").gain, 4, "điểm Sói"); },
  "Nhật ký kể đủ mọi việc, và chỉ có khi hết ván"() {
    const e = deal(B); const acts = { [W0]: V6, [W1]: V6, [SEER]: W0, [GUARD]: V7, [WITCH]: W1, [HUNTER]: W1, [V6]: W0, [V7]: SEER, villager8: W0 };
    night(e, acts); e.act(WITCH, "BREW", { poison: HUNTER }); next(e); e.act(HUNTER, "SHOOT", W1); next(e);
    const hush = () => must(!/"(acts|tries|gone|who)"/.test(JSON.stringify([e.view(), ...e.g.players.map((p) => [e.viewFor(p.id), e.secret(p)])])), "lộ nhật ký giữa ván"); hush();
    e.leave("villager8"); vote(e, W0); hush(); next(e);
    const { end } = e.view(); must(end?.log.length === 2, "nhật ký thiếu trang"); const [n1, d1] = end.log;
    same(n1.acts, acts, "thiếu việc trong đêm"); same([n1.bite, n1.witch, n1.poison, n1.hunter, n1.shot, n1.heal], [V6, WITCH, HUNTER, HUNTER, W1, false], "Phù Thủy hoặc Thợ Săn");
    same([d1.hang, d1.tries.length, d1.tries[0].rows[0].voters.length, d1.tries[0].skip], [W0, 1, 4, [W0]], "phiếu bầu"); same(end.gone, [{ id: "villager8", round: 1, night: false }], "người rời ván"); must(end.who[V6].role === "villager" && end.who[V6].name, "thiếu tên hoặc vai");
  },
  "Hòa phiếu thì bầu lại, hòa nữa thì tha"() { const e = deal(["wolf", "seer", "villager", "villager", "villager"]); night(e, { wolf0: "villager4" }); next(e); while (e.g.phase !== "VOTING") next(e); const go = () => { e.act("wolf0", "VOTE", "seer1"); e.act("villager2", "VOTE", "seer1"); e.act("seer1", "VOTE", "wolf0"); e.act("villager3", "VOTE", "wolf0"); next(e); }; go(); must(e.g.phase === "VOTING" && e.g.candidates.length === 2, "không bầu lại"); e.act("seer1", "VOTE", "villager2"); must(!e.g.votes.seer1, "bầu được người ngoài danh sách"); go(); same([e.g.reso.outId, e.g.reso.why], [null, "tie"], "hòa lần hai"); same(e.g.log.at(-1).tries.map((t) => t.rows.length), [2, 2], "nhật ký thiếu một lượt bầu"); },
  "Phiếu không treo ai"() { const e = deal(["wolf", "seer", "villager", "villager", "villager"]); night(e, { wolf0: "villager4" }); next(e); while (e.g.phase !== "VOTING") next(e); e.act("wolf0", "VOTE", "seer1"); e.act("seer1", "VOTE", "skip"); next(e); same([e.g.reso.outId, e.g.reso.why], [null, "skip"], "phiếu tha"); },
  "Quá nửa muốn bầu thì bầu luôn"() { const e = deal(["wolf", "seer", "villager", "villager", "villager"]); night(e, { wolf0: "villager4" }); next(e); e.act("wolf0", "WANT"); e.act("wolf0", "WANT"); e.act("wolf0", "WANT"); e.act("seer1", "WANT"); must(e.g.phase === "DISCUSSION", "mới 2/4 đã bầu"); e.act("villager2", "WANT"); must(e.g.phase === "VOTING", "3/4 mà chưa bầu"); },
  "Giấu vai khi chết"() { const e = deal(B, { reveal: false }); night(e, { [W0]: V6, [GUARD]: V7 }); e.act(WITCH, "BREW", { poison: W1 }); must(!JSON.stringify([e.view(), ...e.g.players.map((p) => e.viewFor(p.id))]).includes('"role":"'), "lộ vai người chết"); },
  "Phù Thủy chết mà giấu vai thì đêm vẫn có chặng Phù Thủy"() { const e = deal(B, { reveal: false }); night(e, { [W0]: WITCH, [GUARD]: V7 }); e.act(WITCH, "BREW", {}); next(e); vote(e, "x"); while (e.g.phase !== "NIGHT") next(e); night(e, { [W0]: V6, [GUARD]: GUARD }); must(e.g.phase === "WITCH", "mất chặng Phù Thủy, cả làng đoán ra Phù Thủy đã chết"); same(e.view().remain, null, "lộ độ dài chặng Phù Thủy"); },
  "Rời ván giữa đêm"() { const e = deal(B); e.act(W0, "NIGHT", V6); e.leave(V6); must(!e.g.acts[W0], "vẫn cắn người đã rời"); e.leave(W0); e.leave(W1); must(e.g.end?.winner === "village", "hết Sói mà chưa xong"); same(e.find(W0).won, false, "người rời ván"); },
  "Đổi game giữ người và điểm"() {
    const a = openGame(undefined, null, "ABCDE"); must(a.kind === "spy", "phòng cũ phải là Gián Điệp");
    for (let i = 0; i < 6; i++) a.addPlayer({ name: `Bạn ${i}`, avatar: i });
    a.setSettings({ minutes: 8, open: false }); a.g.players[2].score = 7;
    a.act(a.g.players[1].id, "GAME", "wolf"); must(!a.events.length, "không phải chủ phòng mà đổi được game");
    a.act(a.g.players[0].id, "GAME", "wolf"); same(a.events, [{ t: "game", name: "wolf" }], "sự kiện đổi game");
    const b = swapGame(a, "wolf"); same([b.kind, b.g.rid, b.g.players.map((p) => p.id), b.g.players[2].score, b.g.settings.open, b.g.players[0].host], ["wolf", a.g.rid, a.g.players.map((p) => p.id), 7, false, true], "sang Ma Sói");
    b.setSettings({ nightSec: 60 }); const c = swapGame(swapGame(b, "spy"), "wolf"); same([swapGame(b, "spy").g.settings.minutes, c.g.settings.nightSec], [8, 60], "cài đặt không được giữ");
  },
};
for (const [name, run] of Object.entries(cases)) try { run(); } catch (e) { e.message = `${name}: ${e.message}`; throw e; }

for (let n = 5; n <= 12; n++) for (let w = 0; w <= 5; w++) {
  const deck = deckOf(n, { ...WOLF_DEFAULTS, wolves: w });
  must(Object.values(deck).reduce((a, b) => a + b) === n, "bộ bài không đủ lá");
  must(deck.wolf <= maxWolves(n) && n - deck.wolf - 1 > deck.wolf, `${n} người ${w} Sói: Sói thắng ngay đêm đầu`);
  must(wolfCount(n, { wolves: w }) === deck.wolf, "số Sói");
}

/* ── Ván ngẫu nhiên ── */

const TYPES = ["READY", "NIGHT", "PACK", "BREW", "SHOOT", "CHAT", "TALK", "EMOTE", "THROW", "GHOST", "WANT", "VOTE", "START", "LOBBY", "KICK", "CROWN", "SETTINGS", "BUSY", "RESET", "GAME", "THINK", "DEAL", "xyz", "__proto__", "constructor"];
const junk = () => pick([null, undefined, 1, -1, "", "a".repeat(500), {}, [], { wolves: 1e9, minutes: "x" }, { heal: 1, poison: {} }, true, "toString", "__proto__", "skip"]);
const ends = {};
let results = 0;
function check(e) {
  const { g } = e;
  const v = e.view();
  const busy = !["LOBBY", "END_GAME"].includes(g.phase);
  must(!v.throws.length || ["LOBBY", "DISCUSSION", "END_GAME"].includes(g.phase), `thả cảm xúc lọt vào lúc ${g.phase}`);
  must(g.phase !== "DISCUSSION" || v.throws.every((x) => e.find(x.by).isAlive && e.find(x.to).isAlive), "người chết dính vào thả cảm xúc ban ngày");
  if (busy) {
    must(g.deadline, `${g.phase} không có hẹn giờ`);
    must(!/"(acts|pack|bite|saved|seen|heal|poison|mates|log)"/.test(JSON.stringify(v)), "gói công khai có trường bí mật");
    for (const p of g.players) {
      const mine = e.viewFor(p.id, v);
      mine.players.forEach((x) => { const real = e.find(x.id); if (real.isAlive) must(!x.role, "lộ vai người còn sống"); else if (x.role && !g.settings.reveal) must(real.role === "hunter", "lộ vai người chết dù đã tắt"); });
      const s = e.secret(p);
      if (p.isAlive) must(!mine.ghost, "người sống thấy chat người chết");
      if (p.role !== "wolf") must(!s.mates && !s.pack, "người thường thấy bầy Sói");
      if (p.role !== "seer") must(!s.seen, "người thường thấy kết quả soi");
      if (p.role !== "witch") must(!("bite" in s) && !("heal" in s), "người thường thấy việc của Phù Thủy");
      if (s.pack) must(p.isAlive, "Sói chết vẫn thấy bầy");
    }
  }
  if (g.players.length) must(g.players.filter((p) => p.host).length === 1, "số chủ phòng sai");
  e.events.splice(0).forEach((x) => { if (x.t === "result") results++; });
}
for (let run = 0; run < 1200; run++) {
  let e = new WolfEngine(null, "ABCDE");
  const n = 5 + R(8);
  for (let i = 0; i < n; i++) e.addPlayer({ name: `Người ${i % 9}`, avatar: i, pid: i % 2 ? "" : `acc${i}` });
  e.setSettings({ wolves: R(5), minutes: 1, nightSec: 20, voteSec: 15, reveal: !!R(2), seer: !!R(4), guard: !!R(4), witch: !!R(4), hunter: !!R(4) });
  e.act(e.g.players[0].id, "START");
  const wild = run % 3 === 0;
  for (let steps = 0; !["END_GAME", "LOBBY"].includes(e.g.phase) && e.g.players.length; steps++) {
    must(steps < 8000, `kẹt ở ${e.g.phase}`);
    const { g } = e;
    const p = pick(g.players);
    const t = pick(g.players).id;
    if (wild && R(12) === 0) e.act(p.id, pick(TYPES), R(2) ? junk() : t);
    else if (g.phase === "ROLE_REVEAL") e.act(p.id, "READY");
    else if (g.phase === "NIGHT") e.act(p.id, R(6) ? "NIGHT" : "PACK", R(6) ? t : "cắn ai");
    else if (g.phase === "WITCH") e.act(p.id, "BREW", { heal: !!R(2), poison: R(3) ? null : t });
    else if (g.phase === "HUNT") e.act(p.id, "SHOOT", R(5) ? t : null);
    else if (g.phase === "DISCUSSION") { if (R(4)) e.act(p.id, pick(["CHAT", "WANT", "GHOST", "EMOTE"]), pick(["chào", "laugh"])); else e.act(p.id, "THROW", { to: t, k: "clap" }); }
    if (R(20) === 0) e.act(p.id, "THROW", { to: pick(g.players).id, k: "doubt" });
    else if (g.phase === "VOTING") e.act(p.id, "VOTE", R(6) ? t : "skip");
    if (wild && R(40) === 0) e.drop(p.id);
    if (wild && R(30) === 0) { const off = e.g.players.filter((x) => !x.connected && x.discAt > 1); if (off.length) e.back(pick(off).id); }
    if (wild && R(150) === 0) e.leave(p.id);
    if (wild && R(200) === 0 && e.g.players.length < 12) e.addPlayer({ name: `Mới ${R(99)}`, avatar: 1 });
    now += R(3) ? R(1500) : Math.max(0, Math.min(e.wakeAt() - now, 20000));
    e.tick(now);
    if (R(25) === 0) e = new WolfEngine(JSON.parse(JSON.stringify(e.save())), "ABCDE");
    check(e);
    if (e.g.players.length && !e.g.players.some((x) => x.connected)) e.back(e.g.players[0].id);
  }
  const k = e.g.end ? e.g.end.winner : e.g.phase;
  ends[k] = (ends[k] || 0) + 1;
  if (e.g.phase === "END_GAME") {
    const old = e.g.players.map((p) => [p.id, p.score, p.host]);
    same(swapGame(e, "spy").g.players.map((p) => [p.id, p.score, p.host]), old, "đổi game làm mất người hoặc điểm");
    e.act(e.g.players.find((p) => p.host).id, "LOBBY");
    must(e.g.phase === "LOBBY" && !e.g.log.length, "không về được phòng chờ");
    check(e);
  }
}
console.log(`ĐẠT luật Ma Sói: ${Object.keys(cases).length} tình huống, 1200 ván, ${results} lần báo kết quả ${JSON.stringify(ends)}`);
