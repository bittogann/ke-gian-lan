/** Luật thả cảm xúc vào một người, cho cả hai game: ai được thả, lúc nào, bao nhiêu. Đồng hồ giả, không cần máy chủ. */
import { openGame, swapGame } from "../src/game/games.js";
import { COINS, TOSS_GAP, TOSS_MAX } from "../src/game/config.js";

let now = 1.7e12;
Date.now = () => now;
let n = 0;
const must = (ok, why) => { n++; if (!ok) throw new Error(why); };
const table = (kind, size) => { const e = openGame(kind, null, "ABCDE"); for (let i = 0; i < size; i++) e.addPlayer({ name: `Bạn ${i}`, avatar: i }); return e; };
/** Thử thả, trả về có được không. */
const toss = (e, by, to, k = "clap") => { const old = e.g.throwNo; e.act(by.id, "THROW", { to: to?.id, k }); return e.g.throwNo > old; };
const later = (ms = TOSS_GAP) => { now += ms; };

for (const kind of ["spy", "wolf"]) {
  const e = table(kind, 7);
  const [a, b, c] = e.g.players;
  must(toss(e, a, b), "phòng chờ phải thả được");
  const [x] = e.view().throws;
  must(x.by === a.id && x.to === b.id && x.k === "clap" && Object.keys(x).length === 4, "gói công khai thiếu hoặc thừa");
  must(!toss(e, a, c), "thả liên tiếp phải bị chặn");
  must(toss(e, b, a, "doubt"), "người khác vẫn thả được");
  later();
  must(!e.view().throws.length, "thứ đã cũ không được gửi lại");
  must(!toss(e, a, a) && !toss(e, a, null) && !toss(e, a, { id: "ma" }) && !toss(e, a, b, "bom") && !toss(e, a, b, "__proto__"), "thả bậy phải bị chặn");
  [null, 1, "x", [], { to: {} }, { to: b.id, k: {} }].forEach((d) => { const old = e.g.throwNo; e.act(a.id, "THROW", d); must(e.g.throwNo === old, "dữ liệu bậy phải bị chặn"); });
  must(e.g.players.filter((p, i, all) => toss(e, p, all[(i + 1) % all.length])).length === TOSS_MAX, "cả phòng cùng thả thì có mức trần");
  later(); toss(e, a, b); e.g.phase = kind === "wolf" ? "NIGHT" : "VOTING";
  must(!e.view().throws.length, "đổi chặng thì không gửi tiếp");
  later(); e.g.players.forEach((p) => Object.assign(p, { inGame: true, isAlive: true }));
  for (const phase of ["ROLE_REVEAL", "NIGHT", "WITCH", "DAWN", "VOTING", "RESOLUTION", "HUNT", "COMEBACK"]) { e.g.phase = phase; must(!toss(e, a, b), `${phase} không được thả`); }
  e.g.phase = "DISCUSSION";
  must(toss(e, a, b), "tranh luận phải thả được");
  c.isAlive = false; later();
  must(!toss(e, c, a) && !toss(e, a, c), "người đã bị loại không được thả, cũng không bị thả");
  c.inGame = false; must(!toss(e, c, a), "người ngồi xem không được thả");
  // Bản lưu cũ chưa có phần này vẫn mở được; đổi game không làm số thứ tự lùi lại.
  const saved = JSON.parse(JSON.stringify(e.save())); delete saved.g.throws; delete saved.g.throwNo;
  const old = openGame(kind, saved, "ABCDE"); later(); must(!old.view().throws.length && toss(old, old.find(a.id), old.find(b.id)), "phòng lưu từ bản trước phải chạy tiếp được");
  e.g.phase = "LOBBY"; must(swapGame(e, kind === "wolf" ? "spy" : "wolf").g.throwNo === e.g.throwNo, "đổi game làm số thứ tự lùi lại");
}
/* Món phải mua: trừ kho xong mới hiện, không trừ được thì không hiện */
for (const kind of ["spy", "wolf"]) {
  later(1e6);
  const e = openGame(kind, null, "ABCDE");
  for (let i = 0; i < 9; i++) e.addPlayer({ name: `Bạn ${i}`, avatar: i, pid: i < 8 ? `tk${i}` : "" });
  const [a, b] = e.g.players; const guest = e.g.players[8];
  const throwIt = (by, to, k = "tomato") => { e.events = []; e.act(by.id, "THROW", { to: to.id, k }); return e.events[0]; };
  must(!throwIt(guest, a), "khách không ném được món phải mua"); must(toss(e, guest, a), "khách vẫn vỗ tay được"); later();
  let job = throwIt(a, b);
  must(job.name === "pay" && job.data.uid === "tk0" && job.data.k === "tomato" && !e.view().throws.length, "phải trừ kho trước khi hiện");
  must(!throwIt(a, b), "đang chờ trừ kho thì không ném tiếp được");
  e.done(job.id, { ok: true, n: 4 });
  must(e.view().throws.length === 1 && e.viewFor(a.id).bag.n === 4 && !e.viewFor(b.id).bag && !JSON.stringify(e.view()).includes("bag"), "ném xong: cả phòng thấy, số còn lại chỉ mình biết");
  e.done(job.id, { ok: true, n: 3 }); must(e.view().throws.length === 1, "một lần trả chỉ ném được một lần");
  later(); job = throwIt(a, b, "kiss"); e.done(job.id, { ok: false, n: 0 }); must(!e.view().throws.length && e.viewFor(a.id).bag.ok === false, "hết hàng thì không hiện gì");
  later(); must(throwIt(b, a) && [2, 3, 4, 5, 6].every((i) => throwIt(e.g.players[i], a)) && !throwIt(e.g.players[7], a), "mức trần cả phòng tính cả món đang chờ");
  later(1e6); e.paying.clear(); job = throwIt(a, b); e.g.phase = "VOTING"; e.events = []; e.done(job.id, { ok: true, n: 2 });
  must(!e.view().throws.length && e.events[0].name === "refund" && e.events[0].data.uid === "tk0", "trừ xong mà vừa hết lúc được ném thì trả lại");
  /* Xu sau ván */
  e.g.players.forEach((p, i) => Object.assign(p, { inGame: true, role: "villager", left: i === 2, connected: i !== 3 }));
  const pay = (ms) => { e.g.began = now - ms; e.events = []; e.reward((p) => p === a, () => 0); return Object.fromEntries(e.events[0].rows.map((r) => [r[0], r[3]])); };
  const r = pay(COINS.minMs);
  must(r.tk0 === COINS.play + COINS.win && r.tk1 === COINS.play && r.tk2 === 0 && r.tk3 === 0 && !("" in r), "xu: chơi trọn ván, thắng thêm, bỏ giữa chừng thì không");
  must(Object.values(pay(COINS.minMs - 1)).every((x) => x === 0), "ván quá ngắn không có xu");
  e.g.players.slice(2).forEach((p) => { p.left = true; }); must(Object.values(pay(1e7)).every((x) => x === 0), "cả bàn bỏ về thì không có xu");
}
console.log(`ĐẠT thả cảm xúc: ${n} điều`);
