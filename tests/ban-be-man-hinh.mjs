/** Bạn bè qua giao diện: kết bạn trong phòng và bằng tên, mời vào phòng, chặn, bảng tuần. */
import { bad, browser, device, errors, nap, ok, state, tap, until, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const X = Date.now().toString(36).slice(-6);
const b = await browser();
const shot = async (p, n) => { await nap(350); await p.screenshot({ path: `/tmp/kgl-ban-${n}.png` }); };
const signUp = async (p, user, name) => {
  await tap(p, "Tạo tài khoản"); await p.fill("#user", user); await p.fill("#pass", "matkhau1"); await p.fill("#again", "matkhau1"); await p.keyboard.press("Enter");
  await p.locator("#account-name").waitFor(); await p.fill("#account-name", name); await p.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
};
const close = (p) => tap(p, "Đóng");
try {
  const [an, binh] = await Promise.all([device(b, url, "An"), device(b, url, "Bình", { width: 320, height: 568 })]);
  await tap(an, "Bạn bè"); await an.getByText("Kết bạn cần có tài khoản").waitFor(); await shot(an, "khach"); ok(await an.locator("#pal").count() === 0, "khách được báo cần tài khoản");
  await signUp(an, `an${X}`, "An");
  await tap(binh, "Bạn bè"); await signUp(binh, `binh${X}`, "Bình");
  await tap(an, "Bạn bè"); await an.fill("#pal", "khong.co"); await tap(an, /^Kết bạn$/); await an.getByText("Không có tài khoản nào").waitFor();
  await an.fill("#pal", `binh${X}`); await an.keyboard.press("Enter"); await an.getByText("Đã gửi lời mời tới Bình").waitFor();
  await binh.reload(); await binh.getByTestId("asks").waitFor(); ok(await wide(binh), "màn 320 px: thấy số lời mời kết bạn, không tràn ngang"); await shot(binh, "nha");
  await tap(binh, "Bạn bè"); await binh.getByText("Muốn kết bạn với bạn").waitFor(); await shot(binh, "loi-moi"); ok(await wide(binh), "bảng bạn bè không tràn ngang ở 320 px");
  await tap(binh, "Đồng ý"); await binh.getByText("Đang online").waitFor(); await close(binh);
  ok(await until(() => an.getByText("Đang online").count(), 25000), "người kia đồng ý: danh sách tự hiện bạn đang online"); await shot(an, "ds"); await close(an);

  await tap(an, "Tạo phòng"); await an.getByTestId("game-spy").click(); await tap(an, "Mở phòng"); const code = await an.getByTestId("code").textContent(); await shot(an, "phong");
  await tap(an, "Mời bạn bè"); await tap(an, /^Mời$/); await an.getByText("Đã mời").waitFor(); await shot(an, "moi"); await close(an);
  await binh.getByTestId("invite").waitFor({ timeout: 30000 }); await shot(binh, "thanh"); ok(await wide(binh), "lời mời hiện ở màn hình chính");
  await tap(binh, /^Vào$/); await binh.getByText("Chờ chủ phòng").waitFor(); ok((await state(binh)).v.code === code && await binh.getByTestId("invite").count() === 0, "bấm Vào là vào đúng phòng, lời mời biến mất");

  // Kết bạn ngay trong phòng, rồi chặn
  const cuong = await device(b, url, "Cường"); await tap(cuong, "Bạn bè"); await signUp(cuong, `cuong${X}`, "Cường");
  await tap(cuong, "Tìm phòng"); await cuong.fill("#find-code", code); await tap(cuong, /^Vào$/); await tap(cuong, "Vào phòng"); await cuong.getByText("Chờ chủ phòng").waitFor();
  const open = async (p, name) => p.locator("main").getByRole("button", { name: new RegExp(name) }).first().click();
  await open(cuong, "^Xem An"); await cuong.getByRole("button", { name: "Kết bạn" }).waitFor(); await shot(cuong, "nguoi"); await tap(cuong, "Kết bạn"); await cuong.getByText("Đã gửi lời mời tới An").waitFor(); ok(1, "chạm người cùng phòng là kết bạn được");
  await close(cuong); await tap(an, "Mời bạn bè"); await an.getByText("Muốn kết bạn với bạn").waitFor(); await an.getByRole("button", { name: "Chặn" }).first().click(); await until(async () => !(await an.getByText("Muốn kết bạn").count())); await close(an);
  await open(an, "^Xem Cường"); ok(await until(() => an.getByRole("button", { name: "Bỏ chặn" }).count(), 5000), "chặn trong bảng bạn bè thì trong phòng cũng ghi đã chặn"); await close(an);

  await tap(an, "Quay lại"); await tap(an, /Rời đi/); await tap(an, "Xếp hạng"); await an.getByText("Bảng tuần bắt đầu lại").waitFor(); await shot(an, "tuan");
  ok(await an.getByRole("button", { name: "Tuần này" }).getAttribute("aria-pressed") === "true" && await an.getByTestId("myweek").count() === 1, "xếp hạng mở ở bảng tuần, có điểm tuần của mình");
  await tap(an, "Mọi lúc"); await until(async () => !(await an.getByText("Bảng tuần bắt đầu lại").count())); ok(1, "chuyển sang bảng mọi lúc");
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/kgl-bb-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT bạn bè trên màn hình");
process.exit(bad ? 1 : 0);
