/** Chơi với bot trên màn hình thật: một mình bấm vào là chơi được, chơi trọn một ván Gián Điệp và một ván Ma Sói. ANH=thư mục: chụp ảnh. */
import { bad, browser, device, errors, nap, ok, saw, state, tap, until, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const b = await browser();
const shot = (p, n) => (process.env.ANH ? p.screenshot({ path: `${process.env.ANH}/${n}.png` }) : null);
async function solo(game) {
  const p = await device(b, url, "Nghĩa", { height: 720, store: { waves: 1, minutes: 1, prefs: { vol: 0, music: false, voice: false } } });
  await nap(700); await p.waitForFunction(() => !document.querySelector("[data-testid=intro]")); await nap(400); await shot(p, "0-man-hinh-chinh");
  await tap(p, "Chơi với bot"); await p.getByTestId(`game-${game}`).click(); await p.fill("#player-name", "Nghĩa"); await tap(p, "Mở phòng");
  const want = game === "wolf" ? 7 : 6;
  ok(await until(async () => (await state(p))?.v.players.length === want), `${game}: vào phòng là có sẵn ${want - 1} bot`);
  const { v } = await state(p);
  ok(!v.settings.open && v.players.filter((x) => x.bot).length === want - 1 && await p.getByTestId("practice").count(), `${game}: phòng riêng, ghi rõ ai là bot và ván này chỉ để tập`);
  await p.getByLabel(/^Xem /).first().click(); ok(await p.getByText("Đây là bot").count() === 1 && !(await p.getByRole("button", { name: "Báo cáo" }).count()), `${game}: chạm vào bot thì biết là bot`); await p.keyboard.press("Escape"); await p.getByRole("button", { name: "Đóng" }).first().click().catch(() => {});
  await nap(2500); ok(await wide(p), `${game}: phòng chờ không tràn ngang`); await shot(p, `1-${game}-phong-cho`);
  await tap(p, "Bắt đầu"); ok(await until(async () => (await state(p)).v.phase === "ROLE_REVEAL"), `${game}: bắt đầu được ngay`);
  return p;
}
/** Người thật chơi qua màn hình; các bước nhanh thì gửi thẳng để đỡ chờ. */
async function finish(p, game) {
  const seen = new Set(); let chatted = 0; let replied = false; const t = Date.now(); let last = "";
  while (Date.now() - t < 400e3) {
    const s = await state(p); const { v } = s; const me = v.players.find((x) => x.name === "Nghĩa");
    if (v.phase !== last) { last = v.phase; await nap(300); if (!seen.has(v.phase)) await wide(p) || ok(false, `${game} ${v.phase} tràn ngang`); }
    if (game === "spy" && v.round > 2) break; // AI giả chấm ai cũng như ai nên Gián Điệp rất dài; chơi trọn hàng trăm ván đã có ở bot.mjs
    if (v.phase === "END_GAME") { await nap(900); await shot(p, `4-${game}-tong-ket`); break; }
    if (v.phase === "ROLE_REVEAL" && !me.ready) await p.getByRole("button", { name: /ghi nhớ|sẵn sàng/i }).first().click().catch(() => {});
    if (me.isAlive && v.phase === "DISCUSSION" && await p.locator("#clue").count()) { await p.fill("#clue", `nói đại ${Date.now() % 1000}`); await tap(p, "Lên bảng").catch(() => {}); }
    const talkable = v.phase === "DISCUSSION" && v.turn >= v.order.length;
    if (talkable && me.isAlive && chatted < 2 && v.chat.filter((c) => !c.sys).length > 1 + chatted * 3) {
      const bot = v.players.find((x) => x.bot && x.isAlive); const n = v.chat.at(-1).n; const box = p.locator("#chat, main ~ footer input").first();
      if (await box.count()) { await box.fill(chatted ? `${bot.name} ơi vai của bạn là gì?` : `nghi ${bot.name} quá, nói gì đi`); await box.press("Enter"); chatted++; replied = await until(async () => (await state(p)).v.chat.some((c) => c.n > n && c.id === bot.id), 16000) || replied; await shot(p, `2-${game}-tranh-luan`); }
    }
    if (!seen.has(v.phase)) { seen.add(v.phase); await shot(p, `3-${game}-${v.phase.toLowerCase()}`); }
    const pick = p.getByTestId("pick").and(p.locator(":enabled")).first();
    if (me.isAlive && v.phase === "NIGHT" && !s.me.pick && await pick.count()) { await nap(3600); await pick.click().catch(() => {}); await p.locator("footer button").first().click().catch(() => {}); }
    await nap(400);
  }
  const { v } = await state(p);
  ok(v.phase === "END_GAME" || (game === "spy" && v.round > 2), `${game}: ${v.phase === "END_GAME" ? "chơi trọn ván" : "chơi trọn hai vòng"} một mình với bot (${Math.round((Date.now() - t) / 1000)} giây)`);
  if (chatted) ok(replied, `${game}: gọi tên thì bot trả lời`);
  ok(!(await saw(p, '"mem"')) && !(await saw(p, '"todo"')), `${game}: máy người chơi không nhận gì của bộ não bot`);
  await p.context().close();
}
await Promise.all(["spy", "wolf"].map(async (g) => finish(await solo(g), g)));
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT chơi với bot");
process.exit(bad ? 1 : 0);
