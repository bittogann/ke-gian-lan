/** Tặng xu qua giao diện: quản trị gõ số, xác nhận, hoàn tác; người chơi thấy lời báo. Chạy sau tai-khoan-man-hinh. */
import { bad, browser, device, errors, nap, ok, tap, until, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const b = await browser();
const shot = async (p, n) => { await nap(500); return p.screenshot({ path: `/tmp/kgl-tx-${n}.png` }); };
try {
  const a = await device(b, url, "Minh Tú", { account: true });
  const q = await device(b, url, "Quản trị");
  await tap(q, "Cài đặt"); await tap(q, /^Tài khoản/); await q.getByRole("dialog").getByRole("button", { name: /^Đăng nhập$/ }).first().click();
  await q.fill("#user", "bittogan"); await q.fill("#pass", process.env.KGL_ADMIN); await q.keyboard.press("Enter");
  await until(() => q.evaluate(() => localStorage["kgl:who"] === '"bittogan"')); await q.reload(); await nap(800);
  await tap(q, "Cài đặt"); await tap(q, /^Quản trị/); await tap(q, "Người chơi"); await q.fill("#find-user", a.user);
  const row = q.getByTestId("user-row").filter({ hasText: a.user }); await row.getByRole("button").first().click();
  const box = row.getByTestId("give-coins"); const press = (n) => box.getByRole("button", { name: n, exact: true });
  ok(await press("Tặng").isDisabled(), "chưa gõ số thì chưa bấm được"); await shot(q, "1-mo");
  await box.getByLabel("Số xu").fill("5000đ"); await press("Tặng").dblclick();
  await box.getByTestId("coins-ask").getByText("5.000 xu").waitFor(); await nap(300); ok((await box.textContent()).includes("Đang có 30 xu"), "chạm đúp vào Tặng không tự xác nhận"); await shot(q, "2-xac-nhan"); ok(await wide(q), "vừa bề ngang");
  await nap(400);
  // Lần gửi đầu tới máy chủ nhưng mất câu trả lời; bấm lại không được cộng hai lần.
  let lost = 0; await q.route("**/api/admin/coins", async (r) => { if (lost++) return r.continue(); await r.fetch(); return r.abort(); });
  await press("Xác nhận").click(); await box.getByRole("alert").waitFor(); await press("Xác nhận").click();
  await box.getByText("Đã tặng 5.000 xu, hiện có 5.030 xu").waitFor(); await box.getByText("Đang có 5.030 xu").waitFor(); ok(1, "mất mạng giữa chừng rồi bấm lại: chỉ cộng một lần"); await shot(q, "3-xong");
  await a.reload(); await a.getByTestId("gift").waitFor(); ok((await a.getByTestId("gift").textContent()).includes("5.000 xu"), "người chơi mở game thì thấy được tặng"); await shot(a, "4-nguoi-nhan");
  await a.getByTestId("gift").click(); ok(!(await a.getByTestId("gift").count()), "chạm vào thì ẩn"); await tap(a, "Cửa hàng"); await a.getByTestId("coins").getByText("5030 xu").waitFor(); ok(1, "ví có đủ xu");
  await press("Hoàn tác").click(); await box.getByText("Đã hoàn tác 5.000 xu, hiện có 30 xu").waitFor(); ok(1, "hoàn tác");
  await box.getByLabel("Số xu").fill("50"); await press("Trừ").click(); await nap(500); await shot(q, "5-tru"); await press("Xác nhận").click(); await box.getByText("Đã trừ 30 xu, hiện có 0 xu").waitFor(); ok(1, "trừ quá thì về 0");
  await q.fill("#find-user", "bittogan"); const own = q.getByTestId("user-row").filter({ hasText: "bittogan" }); await own.getByRole("button").first().click(); await own.getByTestId("give-coins").waitFor(); ok(!(await own.getByText("Khóa 1 ngày").count()), "tài khoản quản trị chỉ có phần xu");
  await tap(q, "Nhật ký"); await q.selectOption("#log-kind", "coins"); await q.getByText("Trừ 5.000 xu, còn 30 xu").first().waitFor(); ok(await q.getByTestId("log").count() >= 3, "nhật ký có đủ"); await shot(q, "6-nhat-ky");
  await q.setViewportSize({ width: 320, height: 568 }); await tap(q, "Người chơi"); await q.fill("#find-user", a.user); await row.getByRole("button").first().click(); await box.waitFor(); ok(await wide(q), "màn 320 px không tràn ngang"); await shot(q, "7-nho");
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/kgl-tx-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT tặng xu trên màn hình");
process.exit(bad ? 1 : 0);
