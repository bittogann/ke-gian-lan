/** Chat ở phòng chờ: luật (cả hai game), rồi giao diện thật: nhắn, số tin mới, ẩn cả khi đã rời, đuổi, F5, vào ván. */
import { openGame, swapGame } from "../src/game/games.js";
import { bad, browser, device, errors, nap, ok, room, saw, state, tap, until, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const shots = process.env.KGL_ANH || "/tmp";

/* Luật */
const real = Date.now; let now = real(); Date.now = () => now;
for (const kind of ["spy", "wolf"]) {
  let e = openGame(kind, null, "ABCDE");
  const [a, x] = ["An", "Bình", "Cường", "Dũng", "Giang"].map((name) => e.addPlayer({ name, avatar: 1 }));
  const talk = () => e.view().talk.map((c) => c.text);
  e.act(x.id, "TALK", "  chào   cả nhà "); e.act(x.id, "TALK", "dồn dập"); e.act(a.id, "TALK", "vcl"); e.act(a.id, "TALK", { a: 1 }); e.act("lạ", "TALK", "hi");
  ok(talk().join("|") === "chào cả nhà|***", `${kind}: gọn khoảng trắng, che lời tục, bỏ tin dồn, tin rác và người lạ`);
  e = swapGame(e, kind === "spy" ? "wolf" : "spy"); ok(talk().length === 2, `${kind}: đổi game vẫn còn chat`);
  e = openGame(e.kind, JSON.parse(JSON.stringify(e.save())), "ABCDE"); ok(talk().length === 2, `${kind}: máy chủ dựng lại vẫn còn chat`);
  const old = JSON.parse(JSON.stringify(e.save())); delete old.g.talk; delete old.g.talkNo;
  const up = openGame(e.kind, old, "ABCDE"); up.act(x.id, "TALK", "mới"); ok(up.view().talk[0]?.n === 1, `${kind}: phòng mở từ bản trước vẫn chat được`);
  e.g.phase = "VOTING"; now += 5000; e.act(a.id, "TALK", "trong ván"); ok(!talk().length && e.g.talk.length === 2, `${kind}: đang chơi thì không gửi, không nhận`);
  e.g.phase = "END_GAME"; e.act(a.id, "LOBBY"); ok(e.g.phase === "LOBBY" && talk().length === 2, `${kind}: xong ván về phòng chờ thì chat cũ còn nguyên`);
  for (let i = 0; i < 80; i++) { now += 1000; e.act(a.id, "TALK", `tin ${i}`); } ok(talk().length === 60 && talk().at(-1) === "tin 79", `${kind}: chỉ giữ 60 tin gần nhất`);
  now += 1000; e.act(x.id, "TALK", "sắp bị đuổi"); e.act(a.id, "KICK", x.id); ok(!talk().includes("sắp bị đuổi"), `${kind}: mời ra thì lời đã nhắn cũng mất`);
}
Date.now = real;

/* Giao diện */
const b = await browser();
const snap = async (p, n) => { await nap(350); await p.screenshot({ path: `${shots}/sanh-${n}.png` }); };
const bar = (p) => p.getByTestId("talk-bar");
const say = async (p, t) => { await p.fill("#talk", t); await p.keyboard.press("Enter"); await p.getByTestId("chat").getByText(t).waitFor(); };
const close = (p) => tap(p, "Đóng");
try {
  const [h, a, x, c] = await room(b, url, ["An", "Bình", "Cường"], { store: { waves: 1, minutes: 1, voteSec: 15, white: false } });
  await bar(h).getByText("Nhắn với cả phòng").waitFor(); await snap(h, "trong");
  await bar(a).click(); await say(a, "Chào mọi người nhé");
  await Promise.all([h, x, c].map((p) => bar(p).getByText("Chào mọi người nhé").waitFor())); ok(await h.getByTestId("talk-new").textContent() === "1", "tin tới mọi máy, dải ở đáy hiện nội dung và số tin mới");
  ok(!(await a.getByTestId("talk-new").count()), "tin của chính mình không tính là mới");
  await a.fill("#talk", "Tin thứ hai"); await a.keyboard.press("Enter"); ok(await a.inputValue("#talk") === "Tin thứ hai", "gửi quá nhanh thì chữ còn nguyên trong ô"); await nap(1100); await a.keyboard.press("Enter"); await bar(x).getByText("Tin thứ hai").waitFor();
  await snap(h, "co-tin"); await bar(h).click(); await say(h, "Đợi thêm một người rồi bắt đầu"); await snap(h, "mo-chu"); await close(h); ok(!(await h.getByTestId("talk-new").count()), "mở ra đọc thì hết số tin mới");
  await bar(x).click(); await say(x, `${"rất dài ".repeat(18)}hết`.trim()); await x.setViewportSize({ width: 320, height: 568 }); ok(await wide(x), "màn 320 px không tràn ngang"); await snap(x, "nho"); await close(x); await snap(x, "nho-dai"); ok(await wide(x), "dải chat với tin dài không tràn ngang"); 
  // Vào sau, F5
  const d = await device(b, url, "Dũng", { code: h.code }); await bar(d).getByText("Đợi thêm một người").waitFor(); ok(!(await d.getByTestId("talk-new").count()), "người vào sau đọc được tin cũ, không bị báo là mới");
  await d.reload(); await bar(d).getByText("Đợi thêm một người").waitFor(); ok(1, "tải lại trang vẫn còn chat");
  // Ẩn một người, người đó rời phòng thì vẫn ẩn; máy khác vẫn thấy đúng tên
  await d.getByRole("button", { name: "Xem An", exact: true }).click(); await tap(d, "Ẩn chat và ảnh"); await close(d);
  await tap(a, "Đóng"); await tap(a, "Quay lại"); await tap(a, "Rời đi"); await until(async () => (await state(d)).v.players.length === 4);
  await bar(d).click(); await bar(h).click(); ok(!(await d.getByTestId("chat").getByText("Chào mọi người").count()), "ẩn rồi thì họ rời phòng cũng không hiện lại");
  ok(/An:.*Chào mọi người/.test(await h.getByTestId("chat").innerText()), "người đã rời vẫn đúng tên"); await snap(h, "mo-day"); await close(h); await close(d);
  // Đuổi
  await bar(c).click(); await say(c, "LOI_BI_DUOI"); await tap(h, "Xóa Cường"); await until(async () => !(await x.getByText("LOI_BI_DUOI").count())); ok(!(await x.getByText("LOI_BI_DUOI").count()), "bị mời ra thì lời đã nhắn biến mất");
  // Vào ván rồi quay lại
  await tap(h, "Bắt đầu"); const all = [h, x, d]; await Promise.all(all.map((p) => tap(p, "ghi nhớ"))); await h.getByTestId("board").waitFor();
  ok(!(await bar(h).count()) && !(await state(h)).v.talk.length, "vào ván thì không còn chat phòng chờ");
  await h.evaluate(() => window.__ws.at(-1).send(JSON.stringify({ t: "ACT", n: 9000, type: "TALK", data: "LEN_VAO_VAN" }))); await nap(400);
  ok(!(await saw(x, "LEN_VAO_VAN")), "đang chơi mà gửi thẳng lên máy chủ cũng bị từ chối");
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/sanh-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT chat phòng chờ");
process.exit(bad ? 1 : 0);
