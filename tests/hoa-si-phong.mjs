/** Họa Sĩ Tay Mơ trên máy chủ thật: nét vẽ đi thẳng, người vào sau nhận đủ tranh, rớt mạng giữa lúc vẽ, không lộ từ. */
import { Bot, api, nap } from "./phong.mjs";

let bad = 0;
const ok = (c, t) => { console.log(c ? "  ĐẠT " : "  HỎNG", t); if (!c) bad++; };
const { code } = await api("POST", "/rooms", { game: "draw", settings: { rounds: 1, drawSec: 40, hints: 2 } });
const all = [];
// Hỏi thăm máy chủ như trang thật, không thì quá 45 giây bị coi là rớt mạng.
setInterval(() => all.forEach((b) => b.ws.readyState === 1 && b.ws.send("ping")), 12000).unref();
for (let i = 0; i < 6; i++) { const b = new Bot(code, `Bạn ${i}`); await b.until((x) => x.v); all.push(b); }
await all[0].until((b) => b.v.players.length === 6);
ok(all[0].v.game === "draw" && all[0].v.settings.drawSec === 40, "mở đúng game, đúng cài đặt");
all[0].act("THINK", ""); await all[0].until((b) => b.v.phase === "PICK");
const by = () => all.find((b) => b.id === all[0].v.drawer);
let d = by(); await d.until((b) => b.me.choices?.length === 3); ok(all.every((b) => b === d || !b.me.choices), "AI ra từ, chỉ người vẽ thấy 3 từ để chọn");
d.act("PICK", 0); await d.until((b) => b.me.word); const { word } = d.me; const rest = all.filter((b) => b !== d);
await rest[0].until((b) => b.v.phase === "DRAW"); const k = `${d.v.rid}|${d.v.no}`;
const states = rest[0].got.filter((m) => m.t === "STATE").length;
d.send({ t: "LIVE", d: { k, l: [{ s: [3, 1], p: [100, 100, 200, 220] }] } });
for (let i = 0; i < 20; i++) { d.send({ t: "LIVE", d: { k, l: [{ m: [200 + i * 20, 220 + i * 10] }] } }); await nap(60); }
d.send({ t: "LIVE", d: { k, l: [{ e: 1 }, { f: [600, 500, 4] }] } });
rest[1].send({ t: "LIVE", d: { k, l: [{ s: [1, 1], p: [1, 1] }] } });
await rest[0].until((b) => b.got.filter((m) => m.t === "LIVE").length >= 22);
const live = (b) => b.got.filter((m) => m.t === "LIVE");
ok(rest.every((b) => live(b).length === live(rest[0]).length) && live(rest[0]).length === 22 && !live(d).length, "nét vẽ tới mọi máy khác ngay, không dội lại người vẽ, người khác không chen nét vào được");
ok(rest[0].got.filter((m) => m.t === "STATE").length === states, "vẽ không kéo theo việc phát lại cả ván");
const late = new Bot(code, "Tới sau"); await late.until(() => late.last("LIVE")); const full = late.last("LIVE").d;
ok(full.all?.length === 2 && full.all[0].p.length === 44 && full.all[0].e === 1, "người vào giữa lượt nhận đủ bức tranh"); all.push(late); rest.push(late);
rest[2].ws.close(); await nap(200); rest[2].got = []; rest[2].connect(); await rest[2].until((b) => b.last("LIVE")); ok(rest[2].last("LIVE").d.all?.length === 2, "nối lại thì có lại tranh");
d.ws.close(); await nap(200); d.connect(); await d.until((b) => b.id && b.last("LIVE")); d.send({ t: "LIVE", d: { k, l: [{ s: [1, 0], p: [5, 5] }] } }); await rest[0].until((b) => live(b).length >= 23); ok(live(rest[0]).at(-1).d.l[0].p[0] === 5 && d.me.word === word, "người vẽ rớt mạng rồi nối lại thì vẽ tiếp được");
rest[0].act("GUESS", "bậy bạ"); await rest[1].until((b) => b.v.chat.some((c) => c.text === "bậy bạ")); ok(1, "lời đoán sai cả phòng đọc được");
rest[0].act("GUESS", `${word} hả`); await rest[0].until((b) => b.v.chat.some((c) => c.near)); await nap(300);
ok(rest.slice(1).every((b) => !b.raw.includes(word)), "gần đúng: không máy nào khác nhận được chữ đó"); await nap(400);
rest[0].act("GUESS", word.toUpperCase()); await rest[1].until((b) => b.v.players.find((p) => p.id === rest[0].id).knows); ok(rest.slice(1).every((b) => !b.raw.includes(`"word":"${word}"`)) && rest[0].me.word === word, "đoán đúng: cả phòng biết ai, không biết từ");
for (const b of rest.slice(1)) b.act("GUESS", word); await d.until((b) => b.v.phase === "SHOW"); ok(d.v.show.word === word && d.v.players.find((p) => p.id === d.id).got > 0, "ai cũng đoán ra thì hết lượt, công bố đáp án");
rest[0].act("THROW", { to: d.id, k: "clap" }); await rest[1].until((b) => b.v.throws.length); ok(rest[1].v.throws[0]?.to === d.id, "vỗ tay cho họa sĩ được");
await d.until((b) => b.v.phase === "PICK", 12000); ok(!d.v.players.some((p) => p.id === d.id && p.id === d.v.drawer), "sang người khác vẽ");
for (let i = 0; i < 20 && d.v.phase !== "END_GAME"; i++) {
  const p = by(); if (!p) break;
  if (d.v.phase === "PICK") { p.act("PICK", 1); await p.until((b) => b.me.word); const slow = i ? null : all.find((b) => b !== p); for (const b of all) if (b !== p && b !== slow) b.act("GUESS", p.me.word); if (slow) { await nap(3000); slow.act("GUESS", p.me.word); } }
  await d.until((b) => b.v.phase === "SHOW"); await d.until((b) => b.v.phase !== "SHOW", 12000);
}
ok(d.v.phase === "END_GAME" && d.v.players.every((p) => p.pts > 0 && (!p.won || p.gain > 0)) && d.v.players.some((p) => p.won) && d.v.players.some((p) => !p.won && !p.gain), "mỗi người vẽ một lượt thì hết ván, đoán chậm thì thua");
all[0].act("THINK", ""); ok(await d.until((b) => b.v.phase === "PICK" && b.v.gid === 2), "chơi ván mới ngay được");
all.forEach((b) => b.ws.close());
console.log(bad ? `HỎNG ${bad}` : "ĐẠT Họa Sĩ Tay Mơ trên máy chủ");
process.exit(bad ? 1 : 0);
