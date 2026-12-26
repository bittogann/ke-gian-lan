/** Luật Họa Sĩ Tay Mơ: từng tình huống, rồi nhiều ván ngẫu nhiên có thao tác bậy. Đồng hồ giả, không cần máy chủ. */
import { openGame, swapGame } from "../src/game/games.js";
import { DrawEngine } from "../src/game/draw.js";
import { INK_MAX, average, cleanWords, hintCount, ink, judge, maskOf } from "../src/game/draw-config.js";
import { makeWords } from "../src/game/ai.js";

let now = 1.7e12;
Date.now = () => now;
const R = (n) => Math.floor(Math.random() * n);
const must = (ok, why) => { if (!ok) throw new Error(why); };
const WORDS = ["con voi", "xe đạp", "bánh mì", "cầu vồng", "máy bay", "quả dứa", "người tuyết", "cây dừa", "đồng hồ", "tàu hỏa", "con rùa", "nhà bếp", "ngọn núi", "đàn ghi ta", "bóng đèn", "cái kéo", "bạch tuộc", "ngủ gật", "câu cá", "kem ốc quế", "mặt trời", "con nhím", "cái thang", "xương rồng"];
function deal(n = 4, set = {}) {
  const e = new DrawEngine(null, "ABCDE");
  for (let i = 0; i < n; i++) e.addPlayer({ name: `Bạn ${i}`, avatar: i, pid: `tk${i}` });
  e.setSettings(set);
  e.act(e.g.players[0].id, "DEAL", { words: WORDS });
  must(e.g.phase === (set.mode === "rate" ? "PAINT" : "PICK"), "không bắt đầu được");
  return e;
}
const others = (e) => e.g.players.filter((p) => p.id !== e.g.drawer);
const start = (n, set) => { const e = deal(n, set); e.act(e.g.drawer, "PICK", 0); must(e.g.phase === "DRAW", "chọn từ xong mà chưa vẽ"); return e; };
const say = (e, p, t) => { now += 600; e.act(p.id, "GUESS", t); };
const next = (e) => { now = e.wakeAt(); e.tick(now); };
const key = (e) => `${e.g.rid}|${e.g.no}`;
const stroke = { s: [1, 0], p: [10, 10, 50, 50] };
const seen = (e, id) => JSON.stringify([e.viewFor(id), e.secret(e.find(id))]);

const cases = {
  "Lời đoán: không cần dấu, thiếu loại từ vẫn đúng"() {
    for (const [w, s, r] of [["con voi", "voi", "yes"], ["con voi", "CON  VÓI!", "yes"], ["quả cam", "trái cam", "yes"], ["quả cam", "cây cam", "near"], ["bánh mì", "banh my", "yes"], ["bánh mì", "banhmi", "yes"], ["xe đạp", "xe máy", ""], ["con voi", "chắc là con voi nhỉ", "near"], ["con mèo", "con chó", ""], ["con", "con", "yes"], ["máy bay", "may ba", "near"], ["cây dừa", "cái dừa", "near"], ["con voi", "con", ""], ["ô", "🙂", ""]])
      must(judge(w, s) === r, `"${s}" cho "${w}" ra "${judge(w, s)}", phải là "${r}"`);
  },
  "Lọc từ của AI"() { const l = cleanWords(["Con Voi", "con vòi", "từ này dài quá mức", "xe 2 bánh", "a", 5, null, "vcl", "ô tô", "xe đạp"], ["XE ĐẠP"]); must(l.join() === "con voi,ô tô", `lọc ra: ${l}`); },
  "Chữ gợi ý không bao giờ lộ quá nửa"() { for (const w of WORDS) must(hintCount(w, 3) <= w.replace(/ /g, "").length / 2, w); must(maskOf("con voi", [0, 4]) === "c__ v__", maskOf("con voi", [0, 4])); },
  "Từ chỉ tới người vẽ"() { const e = deal(); const { drawer, choices } = e.g; must(e.secret(e.find(drawer)).choices.length === 3, "người vẽ không thấy từ"); for (const p of others(e)) must(!choices.some((w) => seen(e, p.id).includes(w)), "lộ từ lúc chọn"); must(!choices.some((w) => JSON.stringify(e.view()).includes(w)), "view có từ"); e.act(others(e)[0].id, "PICK", 1); must(e.g.phase === "PICK", "người khác chọn hộ được"); e.act(drawer, "PICK", 2); must(e.g.word === choices[2] && e.secret(e.find(drawer)).word === choices[2], "chọn sai từ"); for (const p of others(e)) must(!seen(e, p.id).includes(e.g.word), "lộ từ lúc vẽ"); },
  "Đoán đúng: cả phòng biết ai, không biết từ"() { const e = start(); const [a, b, c] = others(e); say(e, a, e.g.word); must(a.knows && a.got >= 280, `đoán ngay mà chỉ được ${a.got}`); must(!seen(e, b.id).includes(`"${e.g.word}"`) && e.viewFor(b.id).chat.at(-1).ok, "lộ từ hoặc không báo"); must(e.secret(a).word === e.g.word, "đoán ra rồi mà không thấy đáp án"); now += 40000; say(e, b, e.g.word); must(b.got < a.got && b.got >= 100, "đoán sau phải ít điểm hơn"); say(e, c, e.g.word); must(e.g.phase === "SHOW" && e.g.show.why === "all", "ai cũng đoán ra mà chưa hết lượt"); const d = e.find(e.g.drawer); must(d.got === 10 * Math.round((a.got + b.got + c.got) / 30), `điểm người vẽ sai: ${d.got}`); },
  "Gần đúng và chuyện của người đã biết không lọt ra ngoài"() { const e = start(4); e.g.word = "con voi"; const [a, b, c] = others(e); say(e, a, "con voi nhé"); must(e.viewFor(a.id).chat.at(-1).near, "người gõ không được báo gần đúng"); must(!seen(e, b.id).includes("con voi nhé") && !JSON.stringify(e.view()).includes("con voi nhé"), "lộ lời gần đúng"); say(e, b, "con voi"); say(e, b, "là con voi đó"); must(!seen(e, c.id).includes("con voi"), "người đã biết nhắn lộ đáp án"); must(seen(e, e.g.drawer).includes("là con voi đó"), "người vẽ không đọc được"); say(e, c, "con chó"); must(seen(e, b.id).includes("con chó") && seen(e, a.id).includes("con chó"), "lời đoán sai phải cho cả phòng xem"); say(e, a, "con voi"); say(e, c, "con voi"); must(seen(e, c.id).includes("là con voi đó"), "hết lượt thì đọc được hết"); },
  "Chữ gợi ý mở dần rồi hết giờ"() { const e = start(3, { drawSec: 60, hints: 2 }); const n = hintCount(e.g.word, 2); const m0 = e.view().mask; must(!/\p{L}/u.test(m0), "lộ chữ ngay từ đầu"); for (let i = 1; i <= n; i++) { next(e); must(e.view().mask.replace(/[_ ]/g, "").length === i, "không mở chữ"); } next(e); must(e.g.phase === "SHOW" && e.g.show.why === "time" && e.view().show.word === e.g.word, "hết giờ mà chưa công bố"); must(e.find(e.g.drawer).got === 0, "không ai đoán ra mà người vẽ có điểm"); },
  "Bỏ tranh cần quá nửa"() { const e = start(5); const [a, b, c] = others(e); e.act(e.g.drawer, "SKIP"); e.act(a.id, "SKIP"); e.act(b.id, "SKIP"); must(e.g.phase === "DRAW" && e.view().skips === 2, "chưa quá nửa đã bỏ"); e.act(b.id, "SKIP"); must(e.view().skips === 1, "không rút lại được"); e.act(b.id, "SKIP"); e.act(c.id, "SKIP"); must(e.g.show?.why === "skip" && e.find(e.g.drawer).got === 0, "quá nửa mà không bỏ"); },
  "Nét vẽ: chỉ người vẽ, đúng lượt, đúng dạng"() { const e = start(); const [a] = others(e); const d = { k: key(e), l: [stroke] }; must(!e.live(a.id, d), "người khác vẽ được"); must(!e.live(e.g.drawer, { ...d, k: "x|1" }), "vẽ được vào lượt khác"); must(e.live(e.g.drawer, d).to.l.length === 1, "không nhận nét"); const r = e.live(e.g.drawer, { k: d.k, l: [{ m: [60, 60] }, { m: [-5, 9] }, { f: [1, 1, 99] }, "bậy", null, { s: [1, 9], p: [1, 1] }, { s: [1, 1], p: [1] }] }); must(r.to.l.length === 1 && r.back.all.length === 1 && r.back.all[0].p.length === 6, "nhận nét bậy hoặc không gửi lại tranh"); e.live(e.g.drawer, { k: d.k, l: [{ e: 1 }, { m: [70, 70] }, { f: [5, 5, 3] }, { u: 1 }] }); must(e.ink.length === 1 && e.ink[0].p.length === 6, "nhấc tay hoặc bỏ nét sai"); must(e.picture().all === e.ink && !JSON.stringify(e.save()).includes('"p":[10'), "tranh lẫn vào ván"); const saved = structuredClone([e.save(), e.saveInk()]); const f = openGame("draw", saved[0], "ABCDE"); f.loadInk(saved[1]); must(f.picture().all.length === 1, "mất tranh khi dựng lại"); e.live(e.g.drawer, { k: d.k, l: [{ x: 1 }] }); must(!e.ink.length, "không xóa được"); },
  "Tranh quá nặng thì dừng, hai bên vẫn khớp"() { const a = []; const b = []; let no = 0; for (let i = 0; i < 700; i++) { const op = i % 3 ? { m: Array.from({ length: 200 }, () => 7) } : { s: [1, 1], p: [1, 1] }; const r = ink(a, op); must(r === ink(b, structuredClone(op)), "lệch"); if (!r) no++; } must(no > 0 && JSON.stringify(a) === JSON.stringify(b) && a.reduce((n, o) => n + o.p.length, 0) <= INK_MAX.nums, "không giới hạn"); },
  "Người vẽ rớt mạng thì không bắt cả phòng chờ"() { const e = start(); const d = e.g.drawer; e.drop(d); now += 5000; e.tick(now); must(e.g.phase === "DRAW", "bỏ quá sớm"); next(e); must(e.g.phase === "SHOW" && e.g.show.why === "gone", "chờ mãi"); const pts = (e.find(d).pts = 250); now += 70000; e.tick(now); must(e.find(d).left, "vắng lâu mà vẫn tính"); e.back(d); must(e.find(d).isAlive && e.find(d).pts === pts && e.g.order.includes(d), "quay lại mà mất điểm hoặc mất lượt"); },
  "Vào giữa ván chơi được ngay"() { const e = start(3); const p = e.addPlayer({ name: "Mới" }); must(p.inGame && e.g.order.at(-1) === p.id, "không được vào chơi"); say(e, p, e.g.word); must(p.knows, "không được đoán"); },
  "Người chưa đoán ra rời đi thì hết lượt"() { const e = start(4); const [a, b, c] = others(e); say(e, a, e.g.word); say(e, b, e.g.word); e.leave(c.id); must(e.g.phase === "SHOW" && !e.find(c.id), "kẹt lượt"); },
  "Còn một người thì kết thúc"() { const e = start(2); e.leave(others(e)[0].id); must(e.g.phase === "END_GAME", "không kết thúc"); },
  "Chủ phòng mời ra giữa ván"() { const e = start(4); const h = e.g.players.find((p) => p.host); const t = e.g.players.find((p) => !p.host); e.act(t.id, "KICK", h.id); must(e.find(h.id), "người thường đuổi được chủ phòng"); e.act(h.id, "KICK", t.id); must(!e.find(t.id) && e.events.some((x) => x.t === "kick" && x.id === t.id), "không mời ra được"); },
  "Điểm xếp hạng 3, 2, 1 và ít hơn khi ít người"() { for (const [n, want] of [[5, "3,2,1,0,0"], [3, "2,1,0"], [2, "1,0"]]) { const e = start(n); now += 100000; e.g.players.forEach((p, i) => { p.pts = 500 - i * 100; }); e.finish(); must(e.g.players.map((p) => p.gain).join() === want, `${n} người: ${e.g.players.map((p) => p.gain)}`); const r = e.events.find((x) => x.t === "result"); must(r.rows.length === n && r.rows[0][2] === 1, "không báo kết quả"); must(n < 3 ? !r.rows[0][4] : r.rows[0][4].game === "draw" && "drew" in r.rows[0][4], "thiếu dữ liệu nhiệm vụ"); } },
  "Đổi game: bot rời phòng, người và điểm còn nguyên"() { const e = openGame("spy", null, "ABCDE"); e.addPlayer({ name: "An" }); e.addPlayer({ name: "Bình" }); e.g.players[1].score = 7; e.act(e.g.players[0].id, "BOTS", 3); must(e.g.players.length === 5, "không thêm được bot"); const d = swapGame(e, "draw"); must(d.kind === "draw" && d.g.players.length === 2 && d.g.players[1].score === 7, "đổi game sai"); d.act(d.g.players[0].id, "BOTS", 3); d.botsThink(); must(d.g.players.length === 2, "bot vào được"); d.act(d.g.players[0].id, "THINK", ""); must(d.g.busy && d.events.at(-1).name === "words", "không nhờ AI"); d.done(d.g.job, { words: WORDS }); must(d.g.phase === "PICK", "có từ mà không bắt đầu"); d.act(d.g.drawer, "PICK", 0); must(!swapGame(d, "spy").g.word, "từ lọt sang game khác"); },
  "Hết từ thì dùng lại từ chưa ai vẽ, và chỉ nhờ AI thêm một lần"() { const e = new DrawEngine(null, "ABCDE"); for (let i = 0; i < 4; i++) e.addPlayer({ name: `B ${i}` }); e.setSettings({ rounds: 3 }); e.act(e.g.players[0].id, "DEAL", { words: WORDS.slice(0, 13) }); const drawn = []; while (e.g.phase !== "END_GAME") { if (e.g.phase === "PICK") { e.act(e.g.drawer, "PICK", 0); drawn.push(e.g.word); } next(e); } must(drawn.length === 12 && new Set(drawn).size === 12, `vẽ ${drawn.length} tranh, ${new Set(drawn).size} từ khác nhau`); must(e.events.filter((x) => x.t === "job").length <= 1, "nhờ AI quá nhiều"); },
  "Ván sau dùng tiếp từ còn dư"() { const e = deal(2, { rounds: 1 }); while (e.g.phase !== "END_GAME") next(e); e.events = []; e.act(e.g.players[0].id, "THINK", ""); must(e.g.phase === "PICK" && !e.events.some((x) => x.name === "words" && !x.data.extra), "gọi AI dù còn từ"); },
  "Thi Vẽ: cùng vẽ, tranh giấu tên, chấm sao, tính điểm"() {
    const e = deal(4, { mode: "rate", rounds: 1, drawSec: 20 }); const ps = e.g.players; const w = e.g.word; must(ps.every((p) => e.viewFor(p.id).word === w && !e.secret(p).choices), "không ra đề chung");
    ps.slice(0, 3).forEach((p, i) => { const r = e.live(p.id, { k: key(e), l: [{ s: [i + 1, 0], p: [i, i] }] }); must(!r.to && !r.back, "nét vẽ lọt ra ngoài lúc đang vẽ"); must(e.picture(p.id).all[0].s[0] === i + 1, "nối lại không có tranh của mình"); });
    ps.forEach((p) => e.act(p.id, "READY", true)); must(e.g.phase === "HANG", "ai cũng xong mà còn chờ"); must(e.live(ps[0].id, { k: key(e), l: [{ e: 1 }] }), "nét cuối tới muộn bị bỏ"); next(e);
    must(e.g.phase === "RATE" && e.g.wall.length === 3, "tranh trắng cũng đem chấm"); const saved = structuredClone([e.save(), e.saveInk()]); const f = openGame("draw", saved[0], "ABCDE"); f.loadInk(saved[1]); must(f.picture().all.length === 1, "mất tranh khi dựng lại");
    const seenAt = new Set();
    while (e.g.phase === "RATE") { const x = e.g.wall[e.g.at]; const no = x.no; const up = e.unveil(); must(up.k === `${key(e)}|${no}` && up.all.length === 1 && !e.unveil(), "không treo tranh"); seenAt.add(no); const v = JSON.stringify([e.view().pic, up, e.view().show]); must(ps.every((p) => !v.includes(p.id)), "lộ tên người vẽ"); must(ps.filter((p) => e.secret(p).mine).map((p) => p.id).join() === x.id, "báo sai tranh của ai"); e.act(x.id, "STAR", { no, n: 5 }); must(!x.stars[x.id], "tự chấm được tranh mình"); const n = 1 + ps.findIndex((p) => p.id === x.id); for (const bad of [0, 6, 2.5, "3"]) e.act(ps[3].id, "STAR", { no, n: bad }); e.act(ps[3].id, "STAR", { no: no + 1, n: 1 }); must(!x.stars[ps[3].id], "nhận sao bậy"); ps.filter((p) => p.id !== x.id).forEach((p) => e.act(p.id, "STAR", { no, n: n + 2 })); }
    must(seenAt.size === 3 && e.g.phase === "SHOW" && e.g.show.by === ps[2].id && ps.map((p) => p.pts).join() === "180,240,300,0", `điểm: ${ps.map((p) => p.pts)}`); must(e.unveil().k.endsWith("|xong"), "không gửi tranh đẹp nhất"); next(e); must(e.g.phase === "END_GAME" && ps[2].won && ps[2].gain === 3 && e.g.end.titles.some((t) => t.k === "gold" && t.id === ps[2].id), "kết thúc sai");
  },
  "Thi Vẽ: bỏ tranh bậy, người bị mời ra thì tranh gỡ xuống"() {
    const e = deal(5, { mode: "rate", rounds: 1 }); e.g.players.forEach((p) => e.live(p.id, { k: key(e), l: [stroke] })); next(e); next(e); let x = e.g.wall[e.g.at];
    others(e).filter((p) => p.id !== x.id).slice(0, 3).forEach((p) => e.act(p.id, "SKIP")); must(x.bad && e.g.at === 1, "quá nửa mà không bỏ"); x = e.g.wall[1]; const y = e.g.wall[2]; const h = e.g.players.find((p) => p.host); if (x.id === h.id) e.crown(e.find(y.id)); e.act(e.g.players.find((p) => p.host).id, "KICK", x.id); must(e.g.wall[e.g.at] === y && e.g.wall.length === 4 && e.unveil().k.endsWith(`|${y.no}`), "tranh người bị mời ra vẫn treo"); while (e.g.phase === "RATE") next(e); must(e.g.show.rows.length === 4 && e.g.show.by === null && e.g.players.every((p) => !p.pts), "không ai chấm mà có điểm");
  },
  "Thi Vẽ cần 3 người, một người chấm ác ý không kéo lệch"() { const e = new DrawEngine(null, "ABCDE"); e.addPlayer({ name: "A" }); e.addPlayer({ name: "B" }); e.setSettings({ mode: "rate" }); e.act(e.g.players[0].id, "THINK", ""); must(!e.g.busy && /3 người/.test(e.g.error), "2 người vẫn mở được"); e.setSettings({ mode: "bậy" }); must(e.g.settings.mode === "rate", "nhận chế độ lạ"); must(average([5, 5, 5, 4, 1]) === 14 / 3 && average([5, 1]) === 3 && average([]) === 0, "tính sao sai"); },
};

let bad = 0;
for (const [name, run] of Object.entries(cases)) try { run(); console.log("  ĐẠT ", name); } catch (e) { bad++; console.log("  HỎNG", name, "→", e.message); }

{ // AI giả: lần đầu trả bậy, lần sau trả thiếu, gom đủ thì thôi
  let k = 0;
  const ai = { run: async (_, { messages }) => { k++; must(messages[0].content.includes("con voi"), "không báo từ đã chơi"); return { response: k === 1 ? "xin lỗi" : JSON.stringify({ words: k === 2 ? ["con voi", "xe đạp", "bánh mì"] : ["bánh mì", "cầu vồng", "máy bay", "cây dừa"] }) }; } };
  const l = await makeWords(ai, { hint: "", used: ["con voi"], n: 6, need: 5 });
  const ok = k === 3 && l.join() === "xe đạp,bánh mì,cầu vồng,máy bay,cây dừa"; console.log(ok ? "  ĐẠT " : "  HỎNG", "gom từ qua nhiều lần hỏi AI", ok ? "" : l); if (!ok) bad++;
}

/* Ván ngẫu nhiên: thao tác lung tung, ra vào, rớt mạng. Không được kẹt, không được lộ đáp án. */
const GAMES = Number(process.env.VAN) || 80;
let turns = 0;
for (let g = 0; g < GAMES && bad < 5; g++) try {
  let e = deal(3 + R(8), { rounds: 1 + R(3), drawSec: 40, hints: R(4), mode: g % 2 ? "rate" : "guess" });
  let steps = 0;
  while (e.g.phase !== "END_GAME") {
    must(++steps < 6000, `kẹt ở ${e.g.phase}`);
    now += R(1500);
    const p = e.g.players[R(e.g.players.length)];
    const x = R(100);
    if (x < 30) e.act(p.id, "GUESS", R(4) ? WORDS[R(WORDS.length)] : e.g.word || "gì");
    else if (x < 40) e.act(p.id, "PICK", R(5) - 1);
    else if (x < 50 && g % 2) { if (e.g.phase === "RATE") e.act(p.id, "STAR", { no: e.g.wall[e.g.at].no, n: R(7) }); else e.act(p.id, "READY", R(3) > 0); }
    else if (x < 60) e.live(e.g.drawer || p.id, { k: key(e), l: [R(3) ? stroke : { u: 1 }] });
    else if (x < 62) e.act(p.id, "SKIP");
    else if (x < 64) e.drop(p.id);
    else if (x < 70) { const q = e.g.players.find((y) => !y.connected); if (q) e.back(q.id); }
    else if (x < 71) e.leave(p.id);
    else if (x < 72 && e.g.players.length < 12) e.addPlayer({ name: `Mới ${steps}` });
    else if (x < 74) e.act(p.id, ["THROW", "VOTE", "THINK", "GAME", "LOBBY", "BOTS", "SETTINGS"][R(7)], [null, {}, "x", 9][R(4)]);
    else if (x < 76) { const s = structuredClone([e.save(), e.saveInk() || { k: key(e), all: e.ink, many: e.inks }]); e = openGame("draw", s[0], "ABCDE"); e.loadInk(s[1]); e.woke(); }
    if (e.g.players.length && !e.g.players.some((y) => y.connected)) e.back(e.g.players[0].id);
    e.botsThink(); e.tick(now);
    if (e.g.phase === "RATE") { const v = e.view(); must(!v.drawer && !v.show && e.picture() && e.g.players.filter((q) => e.secret(q).mine).length <= 1, "lộ người vẽ lúc chấm"); }
    if (e.g.phase === "DRAW") { turns++; for (const q of e.g.players) if (q.id !== e.g.drawer && !q.knows) { const v = e.viewFor(q.id); must(!e.secret(q).word && !v.show && v.chat.every((c) => c.id === q.id || c.sys || c.t !== e.g.no || !judge(e.g.word, c.text)), "lộ đáp án"); } }
  }
  e.view(); must(e.g.end.titles.length === new Set(e.g.end.titles.map((t) => t.id)).size, "một người hai danh hiệu");
  if (e.g.players.some((p) => p.host)) { e.act(e.g.players.find((p) => p.host).id, "LOBBY"); must(e.g.phase === "LOBBY" && !e.g.word, "không về được phòng chờ"); }
} catch (err) { bad++; console.log("  HỎNG ván ngẫu nhiên", g, err.stack.split("\n").slice(0, 4).join("\n")); }
console.log(bad ? `HỎNG ${bad}` : `ĐẠT luật Họa Sĩ Tay Mơ, ${GAMES} ván ngẫu nhiên (${turns} bước vẽ)`);
process.exit(bad ? 1 : 0);
