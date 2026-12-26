/** Một buổi chơi thật qua giao diện: 5 máy, người vào muộn, F5, rớt mạng, chat riêng, hết ván, ván mới, rời phòng. */
import { bad, browser, clues, device, errors, nap, ok, room, saw, start, state, tap, until, vote, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const b = await browser();
try {
  const all = await room(b, url, ["An", "Bình", "Cường", "Dũng"], { store: { white: false, waves: 1, minutes: 1, voteSec: 15 }, slow: 1500 });
  const [h, a, x, c, d] = all;
  const audio = []; h.on("request", (r) => { if (/nhac\//.test(r.url())) audio.push(r.url().split("/").pop()); });
  ok(await h.getByText("BOT", { exact: true }).count() === 0, "không ai bấm thì không có bot nào vào phòng");
  ok(await h.locator("#api-key").count() === 0, "chủ phòng không phải dán key");
  // Hết lượt AI miễn phí: hiện ô dán key, dùng key riêng. F5 đúng lúc AI của key riêng đang nghĩ.
  const topic = async (t) => { await tap(h, /Chỉnh/); await h.fill("#topic-hint", t); await tap(h, "Xong"); };
  await topic("het luot"); await tap(h, "Bắt đầu"); await Promise.all(all.map((p) => p.getByText("Hôm nay game đã hết lượt chơi").waitFor()));
  ok(await h.locator("#api-key").count() === 0, "hết lượt miễn phí: cả phòng đọc được lời báo, không ai bị hiện ô dán key"); await h.screenshot({ path: "/tmp/kgl-key.png" }); await a.screenshot({ path: "/tmp/kgl-key-khach.png" });
  ok(await a.getByText(/key/i).count() === 0, "người thường không thấy chữ nào về key");
  await tap(h, "Bạn có key AI riêng?"); await h.locator("#api-key").waitFor(); await h.screenshot({ path: "/tmp/kgl-key-sheet.png" });
  await h.fill("#api-key", "gsk_thu"); await tap(h, "Xong"); await tap(h, "Bắt đầu"); await a.getByText("AI đang soạn").waitFor(); await h.reload();
  ok(await until(async () => !(await state(a)).v.busy, 6000), "chủ phòng F5 lúc AI đang nghĩ: phòng không bị treo");
  await h.getByTestId("code").waitFor();
  await start(h, all); ok((await state(a)).v.phase === "DISCUSSION", "chơi tiếp được bằng key riêng");
  const words = await Promise.all(all.map(async (p) => (await state(p)).me.word));
  const cheat = all[words.findIndex((w) => w.startsWith("Gian"))];
  ok(words.filter((w) => w.startsWith("Gian")).length === 1 && words.every(Boolean), "mỗi máy một từ");
  const leaks = await Promise.all(all.map((p, i) => saw(p, words[i].startsWith("Gian") ? "Lành" : "Gian")));
  ok(!leaks.some(Boolean), "không máy nào nhận được từ của phe kia");
  const late = await device(b, url, "Muộn", {});
  await tap(late, "Tìm phòng"); await late.fill("#find-code", h.code); await tap(late, /^Vào$/); await late.fill("#player-name", "Muộn"); await tap(late, "Vào phòng");
  await late.getByText(/từ ván sau/).first().waitFor(); ok(!(await saw(late, "Lành")) && !(await saw(late, "Gian")), "người vào muộn ngồi xem, không thấy từ khóa");
  // F5 giữa ván
  const w0 = words[1]; await a.reload(); await a.getByTestId("board").waitFor(); ok((await state(a)).me.word === w0, "F5 giữa ván: về đúng chỗ, đúng từ");
  // Rớt mạng 3 giây rồi có lại
  const idX = (await state(x)).v.players.find((p) => p.name === "Bình").id;
  await x.evaluate(() => { window.__cut = true; window.__ws.at(-1).close(); });
  await x.getByText("Đang nối lại phòng").waitFor(); ok(!(await state(c)).v.players.find((p) => p.id === idX).connected, "rớt mạng: máy đó báo đang nối lại, máy khác thấy người đó vắng");
  await x.evaluate(() => { window.__cut = false; }); await x.getByText("Đang nối lại phòng").waitFor({ state: "detached" }); ok(1, "có mạng lại: tự nối, không phải bấm gì");
  await clues(all); ok((await state(h)).v.clues.length === 5, "cả bàn gợi ý xong");
  await d.fill("#chat", "chào cả bàn"); await d.keyboard.press("Enter"); await a.getByTestId("chat").getByText("chào cả bàn").waitFor(); ok(1, "chat tới mọi máy");
  await a.screenshot({ path: "/tmp/kgl-ban.png" });
  const good = all.filter((p) => p !== cheat && p !== h).slice(0, 1)[0];
  await tap(h, /^Bỏ phiếu/); await vote(all, good.n);
  await h.getByTestId("out").waitFor(); ok(await h.getByTestId("out").textContent() === good.n, "bỏ phiếu loại đúng người");
  await until(async () => (await state(h)).v.phase === "DISCUSSION", 14000);
  ok(await good.locator("#ghost").count() === 1 && await c.locator("#ghost").count() === (c === good ? 1 : 0), "chỉ người bị loại có khung chat riêng");
  await clues(all); await tap(h, /^Bỏ phiếu/); const next = all.filter((p) => p !== cheat && p !== h && p !== good)[0]; await vote(all, next.n);
  await until(async () => (await state(h)).v.phase === "DISCUSSION" && (await next.locator("#ghost").count()), 26000);
  await good.fill("#ghost", "BIMAT_1"); await good.getByRole("button", { name: "Gửi tin nhắn" }).click(); await next.getByTestId("ghost").getByText("BIMAT_1").waitFor();
  await nap(400); const alive = all.filter((p) => p !== good && p !== next); ok(!(await Promise.all([...alive, late].map((p) => saw(p, "BIMAT_1")))).some(Boolean), "người còn chơi và người xem không nhận được chat riêng");
  await clues(all); await tap(h, /^Bỏ phiếu/); await vote(all, cheat.n);
  await cheat.locator("#guess").waitFor({ timeout: 40000 });
  await cheat.fill("#guess", "sai rồi"); await tap(cheat, "Chốt đáp án");
  await Promise.all(all.map((p) => p.getByTestId("winner").waitFor())); ok(1, "hết ván trên mọi máy");
  { const p = all[0]; await tap(p, "Xem lại ván"); const told = await p.getByTestId("replay-page").textContent(); ok(told.includes("Vòng 1") && /Loại|Không loại ai/.test(told) && told.includes("phiếu"), "xem lại ván Gián Điệp: vòng nào ai bầu ai"); await nap(400); await p.screenshot({ path: `${process.env.KGL_ANH || "/tmp"}/gd-xem-lai.png` }); await p.getByRole("button", { name: "Quay lại" }).last().click(); await p.getByTestId("replay").waitFor({ state: "detached" }); }
  await h.screenshot({ path: "/tmp/kgl-het.png" }); ok(!/bot/i.test(await h.locator("body").innerText()), "màn hết ván không còn chữ bot");
  ok(audio.some((f) => f.startsWith("van-")) && audio.includes("bo-phieu.mp3"), "nhạc trong ván và lúc bỏ phiếu được tải");
  // Ván hai có cả người vào muộn; chủ phòng rời giữa ván
  await tap(h, /AI Tạo/i); await late.getByRole("button", { name: "ghi nhớ" }).waitFor();
  const peek = await device(b, url, "Ghé", {}); await tap(peek, "Tìm phòng"); await peek.fill("#find-code", h.code); await tap(peek, /^Vào$/); await tap(peek, "Vào phòng"); await peek.getByText(/từ ván sau/).first().waitFor(); ok(1, "vào phòng đúng lúc mọi người đang xem từ: ngồi xem được"); await peek.close();
  const six = [...all, late]; await Promise.all(six.map((p) => tap(p, "ghi nhớ"))); await late.getByTestId("board").waitFor(); ok((await state(late)).me.word, "ván sau: người vào muộn được chơi");
  await a.setViewportSize({ width: 320, height: 568 }); await nap(200); ok(await wide(a), "màn 320 px không tràn ngang");
  await tap(h, "Cài đặt"); await tap(h, /Rời/); await h.getByText("sẽ lên làm chủ phòng").waitFor(); await tap(h, "Rời đi"); await a.getByText("Bạn là chủ phòng mới").waitFor(); ok((await state(a)).v.phase !== "LOBBY", "chủ phòng rời: người kế lên thay ngay, ván chạy tiếp");
  ok(await h.getByRole("button", { name: "Tạo phòng" }).count() === 1, "người rời về màn hình chính");
  await a.evaluate(() => 0); await tap(a, "Cài đặt"); await tap(a, /Rời/); await tap(a, "Giải tán phòng"); await x.getByText("Chủ phòng đã giải tán phòng").waitFor(); ok(1, "giải tán phòng: mọi máy được báo");
} catch (e) { ok(false, e.message.slice(0, 400)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/kgl-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT chơi nhiều máy");
process.exit(bad ? 1 : 0);
