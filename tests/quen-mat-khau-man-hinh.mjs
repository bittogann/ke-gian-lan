/** Quên mật khẩu qua giao diện: người chơi xin mã, quản trị gửi mã, người chơi đặt mật khẩu mới. Chạy sau tai-khoan-man-hinh. */
import { bad, browser, device, errors, nap, ok, tap, until, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const X = Date.now().toString(36).slice(-6);
const b = await browser();
const shot = async (p, n) => { await nap(500); return p.screenshot({ path: `/tmp/kgl-qmk-${n}.png` }); };
const login = async (p) => { await tap(p, "Cài đặt"); await tap(p, /^Tài khoản/); await p.getByRole("dialog").getByRole("button", { name: /^Đăng nhập$/ }).first().click(); };
const users = (n) => ({ users: { [n]: { cloud: 1 } } });
try {
  const q = await device(b, url, "Quản trị");
  await login(q); await q.fill("#user", "bittogan"); await q.fill("#pass", process.env.KGL_ADMIN); await q.keyboard.press("Enter");
  await until(() => q.evaluate(() => localStorage["kgl:who"] === '"bittogan"'));

  const user = `quen${X}`;
  const own = await device(b, url, "Minh Tú", { store: users(user) });
  await own.evaluate((u) => fetch("/api/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ user: u, key: "ab".repeat(32), name: "Minh Tú", avatar: 4 }) }).then(() => fetch("/api/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })), user);
  // Có sẵn một người bạn, để quản trị có thứ mà hỏi lại.
  const pal = await device(b, url, "Lan Anh", { account: true });
  const post = (p, path, body) => p.evaluate(([x, y]) => fetch(`/api${x}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(y) }).then((r) => r.json()), [path, body]);
  const id = (await post(own, "/login", { user, key: "ab".repeat(32) })).id;
  await post(pal, "/friends/ask", { user }); await post(own, "/friends/act", { id: await pal.evaluate(() => fetch("/api/me").then((r) => r.json()).then((u) => u.id)), action: "accept" }); await post(own, "/logout", {});
  ok(!!id, "tạo xong tài khoản thử");
  await login(own); await own.getByText("Quên mật khẩu?").waitFor(); await shot(own, "1-dang-nhap");
  await tap(own, "Quên mật khẩu?"); await own.fill("#user", user); await own.fill("#contact", "0912 345 678"); await shot(own, "2-xin-ma"); ok(await wide(own), "màn xin mã vừa bề ngang");
  await tap(own, "Xin mã"); await own.getByText("Đã gửi yêu cầu").waitFor(); await shot(own, "3-da-gui"); await tap(own, "Xong");

  await q.reload(); await q.waitForTimeout(800); await tap(q, "Cài đặt"); ok(await q.getByRole("button", { name: /Quản trị \(\d+\)/ }).count(), "nút Quản trị báo có việc đang chờ"); await tap(q, /^Quản trị/); await tap(q, "Mật khẩu");
  const card = q.getByTestId("reset").filter({ hasText: user }); await card.waitFor(); await shot(q, "4-quan-tri"); ok((await card.textContent()).includes("Bạn bè: Lan Anh"), "quản trị thấy bạn bè để hỏi lại"); ok(await wide(q), "trang quản trị vừa bề ngang");
  ok(await card.getByRole("link", { name: "Mở Zalo" }).getAttribute("href") === "https://zalo.me/0912345678", "số điện thoại có nút mở Zalo");
  await card.getByRole("button", { name: "Tạo mã" }).click(); const text = await card.getByTestId("reset-text").textContent(); await shot(q, "5-loi-nhan");
  const code = /[A-Z2-9]{4}-[A-Z2-9]{4}/.exec(text)?.[0]; ok(code && text.includes(user) && text.includes(url), "lời nhắn soạn sẵn có mã, tên đăng nhập và địa chỉ game");

  await login(own); await tap(own, "Quên mật khẩu?"); ok(await own.locator("#user").inputValue() === user, "quay lại thì vào thẳng chỗ nhập mã, tên đăng nhập điền sẵn");
  await own.fill("#reset-code", "AAAA-AAAA"); await own.fill("#pass", "matkhaumoi"); await tap(own, "Lưu và đăng nhập"); await own.getByText("Mã không đúng").waitFor(); ok(1, "sai mã thì báo rõ");
  await own.fill("#reset-code", code.toLowerCase()); await shot(own, "6-nhap-ma"); await tap(own, "Lưu và đăng nhập");
  ok(await until(() => own.evaluate((u) => localStorage["kgl:who"] === JSON.stringify(u), user)), "đặt mật khẩu mới xong là đăng nhập luôn");
  ok(!(await own.evaluate(() => JSON.stringify(localStorage))).includes("matkhaumoi"), "mật khẩu mới không bị lưu lại trên máy");

  await tap(q, "Người chơi"); await q.fill("#find-user", user); await q.getByTestId("user-row").filter({ hasText: user }).getByRole("button").first().click(); await tap(q, "Tạo mã đặt lại mật khẩu"); await q.getByTestId("reset-text").waitFor(); await shot(q, "7-nguoi-choi"); ok(1, "tạo mã thẳng từ mục Người chơi");
  const s = await device(b, url, "Nhỏ", { width: 320, height: 568, store: users("x") }); await login(s); await tap(s, "Quên mật khẩu?"); await tap(s, "Đã có mã"); await shot(s, "8-may-nho"); ok(await wide(s), "máy nhỏ không tràn ngang");
  await q.setViewportSize({ width: 320, height: 568 }); ok(await wide(q), "quản trị trên máy nhỏ không tràn ngang"); await shot(q, "9-quan-tri-nho");
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/kgl-qmk-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT quên mật khẩu trên màn hình");
process.exit(bad ? 1 : 0);
