/** Luật chơi: chạy hàng nghìn ván với thao tác ngẫu nhiên, kiểm tra không bao giờ kẹt, sập hay lộ bí mật. */
import { GameEngine } from "../src/game/engine.js";

let now = 1.7e12;
Date.now = () => now;
const R = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[R(a.length)];
const must = (ok, why) => { if (!ok) throw new Error(why); };
const PAIR = { topic: "Đồ uống", civilianWord: "Trà sữa", impostorWord: "Cà phê" };
const TYPES = ["THINK", "READY", "END_TURN", "CHAT", "TALK", "GHOST", "EMOTE", "THROW", "EMERGENCY", "VOTE", "GUESS", "DEAL", "LOBBY", "KICK", "CROWN", "SETTINGS", "BUSY", "RESET", "xyz", "__proto__", "constructor"];
const junk = () => pick([null, undefined, 1, -1, "", "a".repeat(500), {}, [], { minutes: "x", cheats: 1e9 }, true, "toString", "__proto__"]);
const ends = {}; let results = 0, games = 0;

function check(e) {
  const v = e.view();
  const g = e.g;
  const all = JSON.stringify(v);
  if (g.pair && g.phase !== "END_GAME") must(!all.includes(g.pair.impostorWord) && !all.includes(g.pair.civilianWord), "view công khai lộ từ khóa");
  if (g.phase !== "END_GAME") must(!/"(tries|gone|who)"/.test(all), "lộ nhật ký giữa ván"); else must(v.end.log.every((x) => x.tries.length && x.tries.at(-1).rows) && g.players.every((p) => !p.inGame || v.end.who[p.id].role), "nhật ký ván thiếu");
  must(!("ghost" in v && v.ghost), "view công khai lộ chat người bị loại");
  for (const p of g.players) {
    const mine = e.viewFor(p.id, v);
    if (g.phase !== "END_GAME") mine.players.forEach((x) => { const real = e.find(x.id); if (real.isAlive && g.phase !== "LOBBY") must(!x.role, "lộ vai người còn sống"); });
    if (p.isAlive && g.phase !== "END_GAME") must(!mine.ghost, "người còn chơi thấy chat riêng");
  }
  if (g.players.length) must(g.players.filter((p) => p.host).length === 1, `số chủ phòng là ${g.players.filter((p) => p.host).length}`);
  must(new Set(g.players.map((p) => p.id)).size === g.players.length, "trùng mã");
  must(new Set(g.players.map((p) => p.name)).size === g.players.length, "trùng tên");
  if (!["LOBBY", "END_GAME"].includes(g.phase)) must(g.deadline, `${g.phase} không có hẹn giờ`);
  e.events.splice(0).forEach((x) => { if (x.t === "result") results++; });
}

for (let run = 0; run < 1200; run++) {
  let e = new GameEngine(null, "ABCDE");
  const n = 3 + R(10);
  for (let i = 0; i < n; i++) e.addPlayer({ name: `Người ${i % 9}`, avatar: i, pid: i % 2 ? "" : `acc${i}`, photo: "" });
  e.setSettings({ cheats: 1 + R(3), minutes: 1, waves: 1 + R(3), white: !!R(2), clown: !!R(2) });
  const host = () => e.g.players.find((p) => p.host);
  e.act(host().id, "DEAL", PAIR);
  must(e.g.phase === "ROLE_REVEAL", "không chia được bài");
  const wild = run % 3 === 0;
  let steps = 0;
  while (e.g.phase !== "END_GAME" && e.g.phase !== "LOBBY" && e.g.players.length) {
    // Ván bàn đông mà ai cũng bầu bừa có thể rất dài; chỉ coi là kẹt khi vượt xa mọi ván thật.
    must(++steps < 60000, `kẹt ở ${e.g.phase}`);
    const p = pick(e.g.players);
    const g = e.g;
    if (wild && R(12) === 0) e.act(p.id, pick(TYPES), junk());
    else if (g.phase === "ROLE_REVEAL") e.act(p.id, "READY");
    else if (g.phase === "DISCUSSION") {
      if (R(6) === 0) e.act(p.id, "CHAT", "chào"); else if (R(8) === 0) e.act(p.id, "GHOST", "tôi biết"); else if (g.order[g.turn] === p.id) e.act(p.id, "END_TURN", "uống được");
      else if (R(9) === 0) e.act(p.id, "EMOTE", "laugh"); else if (R(6) === 0) e.act(p.id, "THROW", { to: pick(g.players).id, k: "tomato" });
    } else if (g.phase === "VOTING") e.act(p.id, "VOTE", R(5) ? pick(g.players).id : null);
    else if (g.phase === "COMEBACK") e.act(p.id, "GUESS", R(3) ? "sai" : "trà sữa");
    if (wild && R(40) === 0) e.drop(p.id);
    if (wild && R(30) === 0) { const off = e.g.players.filter((x) => !x.connected && x.discAt > 1); if (off.length) e.back(pick(off).id); }
    if (wild && R(150) === 0) e.leave(p.id);
    if (wild && R(200) === 0 && e.g.players.length < 12) e.addPlayer({ name: `Mới ${R(99)}`, avatar: 1 });
    // Máy chủ ngủ dậy ở đúng mốc hẹn, hoặc có người thao tác trước đó.
    const w = e.wakeAt();
    now += R(3) ? R(1500) : Math.max(0, Math.min(w - now, 20000));
    e.tick(now);
    // Dựng lại từ bản đã lưu bất kỳ lúc nào.
    if (R(25) === 0) e = new GameEngine(JSON.parse(JSON.stringify(e.save())), "ABCDE");
    check(e);
    if (e.g.players.length && !e.g.players.some((x) => x.connected)) e.back(e.g.players[0].id);
  }
  games++;
  const k = e.g.end ? `${e.g.end.winner}/${e.g.end.how}` : e.g.phase; ends[k] = (ends[k] || 0) + 1;
  if (e.g.phase === "END_GAME") {
    // Bản mới đổi cấu trúc ván: về phòng chờ, giữ người và điểm.
    const old = e.g.players.map((p) => [p.id, p.name, p.score, p.wins, p.host]);
    const next = new GameEngine({ schema: 0, g: e.save().g }, "ABCDE");
    must(next.g.phase === "LOBBY", "đổi cấu trúc mà không về phòng chờ");
    must(JSON.stringify(next.g.players.map((p) => [p.id, p.name, p.score, p.wins, p.host])) === JSON.stringify(old), "đổi cấu trúc làm mất người hoặc điểm");
    if (host()) { e.act(host().id, "LOBBY"); must(e.g.phase === "LOBBY", "không về được phòng chờ"); check(e); }
  }
}
console.log(`ĐẠT luật chơi: ${games} ván, ${results} lần báo kết quả`, ends);
