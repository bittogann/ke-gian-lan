/** Tài khoản qua giao diện: tạo tài khoản, ảnh, đổi tên trong phòng, tìm phòng, xếp hạng, đăng xuất, và mở hai cửa sổ. */
import { writeFileSync } from "node:fs";
import { bad, browser, device, errors, nap, ok, state, tap, until, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const X = Date.now().toString(36).slice(-6);
const b = await browser();
const pix = "/tmp/kgl-anh.png";
try {
  const h = await device(b, url, "Chủ", { store: { acct: "" } });
  writeFileSync(pix, await h.screenshot());
  const register = async (p, user, name, photo) => {
    await p.fill("#user", user); await p.fill("#pass", "matkhau1"); await p.fill("#again", "matkhau1"); await p.keyboard.press("Enter");
    await p.locator("#account-name").waitFor(); await p.fill("#account-name", name);
    if (photo) { await p.setInputFiles("#photo", photo); await p.getByText("Đổi ảnh").waitFor(); }
    await p.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  };
  const sent = []; h.on("request", (r) => sent.push(r.postData() || ""));
  await tap(h, "Tạo phòng"); await h.getByTestId("game-spy").click(); if (await h.locator("#player-name").count()) await tap(h, "Tạo tài khoản"); else await tap(h, "Tạo tài khoản");
  await register(h, `chu${X}`, `Chủ ${X}`, pix);
  ok(!sent.join().includes("matkhau1") && !(await h.evaluate(() => JSON.stringify(localStorage))).includes("matkhau1"), "mật khẩu gốc không rời khỏi máy, không bị lưu lại");
  await tap(h, "Mở phòng"); await h.getByText("chạm để mời").waitFor(); const code = await h.getByTestId("code").textContent();
  const g = await device(b, url, "Khách");
  await tap(g, "Tìm phòng"); await g.getByText(`Chủ ${X}`).first().click(); await g.fill("#player-name", "Khách A"); await tap(g, "Vào phòng"); await g.getByText("Chờ chủ phòng").waitFor();
  ok((await state(g)).v.code === code, "vào phòng từ danh sách Tìm phòng");
  ok(await until(() => g.locator("main svg image").count(), 5000), "khách thấy ảnh đại diện của chủ phòng");
  await tap(g, "Cài đặt"); await tap(g, /^Tài khoản/); await tap(g, "Tạo tài khoản"); await register(g, `an${X}`, "An", pix);
  ok(await until(async () => (await state(h)).v.players[1]?.name === "An" && (await h.locator("main svg image").count()) === 2, 6000), "đăng ký ngay trong phòng chờ: cả phòng thấy tên và ảnh mới");
  ok((await state(h)).v.players.length === 2, "đổi tài khoản không làm mất chỗ ngồi");
  await tap(g, "Cài đặt"); await tap(g, /^Tài khoản/); await tap(g, "Đăng xuất");
  ok(await until(async () => /^Khách/.test((await state(h)).v.players[1].name) && !(await state(h)).v.players[1].pid, 6000), "đăng xuất trong phòng thì thành khách");
  await h.reload(); await h.getByTestId("code").waitFor(); ok((await state(h)).v.players.find((p) => p.host).name === `Chủ ${X}`, "F5 vẫn là chủ phòng");
  const twin = await h.context().newPage(); await twin.addInitScript((s) => { if (s) sessionStorage["kgl:seat"] = s; }, await h.evaluate(() => sessionStorage["kgl:seat"])); await twin.goto(url); await twin.getByText("chạm để mời").waitFor();
  await h.getByText("ở một cửa sổ khác").waitFor(); await nap(500); ok((await state(g)).v.players.length === 2, "mở hai cửa sổ: cửa sổ cũ được báo, phòng không thừa người");
  const y = await device(b, url, "Xem", { width: 320, height: 568 });
  await tap(y, "Xếp hạng"); await y.getByText("Chơi nhiều nhất").waitFor(); ok(await wide(y) && (await y.getByText("BOT", { exact: true }).count()) === 0, "xếp hạng chung mở được, không có bot trong bảng");
  await y.screenshot({ path: "/tmp/kgl-hang.png" });
  await y.reload(); await tap(y, "Tìm phòng"); await y.fill("#find-code", "ZZZZZ"); await tap(y, /^Vào$/); await tap(y, "Vào phòng"); await y.getByText("không còn mở").waitFor(); ok(1, "mã phòng sai: báo rõ, không treo");
  if (process.env.KGL_ADMIN) {
    const q = await device(b, url, "Quản trị", { store: { acct: "" } });
    await tap(q, "Tạo phòng"); await q.getByTestId("game-spy").click(); await tap(q, /^Tạo tài khoản/); await tap(q, "Đã có tài khoản"); await q.fill("#user", "bittogan"); await q.fill("#pass", process.env.KGL_ADMIN); await q.keyboard.press("Enter");
    await q.getByTestId("who").waitFor(); await tap(q, "Quay lại"); await tap(q, "Cài đặt"); await tap(q, /^Quản trị$/); await q.getByText(/Báo cáo/).first().waitFor();
    ok(1, "quản trị đăng nhập lần đầu bằng khóa đặt trên máy chủ, mở được trang quản trị");
  }
} catch (e) { ok(false, e.message.slice(0, 400)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/kgl-tm-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT tài khoản trên màn hình");
process.exit(bad ? 1 : 0);
