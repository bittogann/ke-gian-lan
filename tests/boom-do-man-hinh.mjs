/** Nhân vật, áo và bom mua bằng xu của Đặt Boom qua giao diện thật: thử, mua, dùng, tháo, mang vào trận; khách chọn nhân vật miễn phí. */
import { bad, browser, device, errors, nap, ok, state, tap, until, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const shots = process.env.KGL_ANH || "/tmp";
const b = await browser();
const snap = async (p, name, ms = 300) => { await nap(ms); await p.screenshot({ path: `${shots}/bd-${name}.png` }); };
const pick = (p, k) => p.locator(`[data-decor="${k}"]`).click();
const drawn = (p, n) => until(async () => (await p.getByTestId("decor").locator("img[data-doll]").count()) >= n, 60000);
const close = (p) => p.getByRole("button", { name: "Đóng", exact: true }).last().click();
const buy = async (p, k, name) => { await pick(p, k); await p.getByRole("button", { name: new RegExp(`^Mua ${name}`) }).click(); await p.getByRole("button", { name: "Tháo ra" }).waitFor(); };
try {
  const a = await device(b, url, "An", { width: 375, height: 740, account: true });
  await a.getByTestId("checkin-dot").waitFor(); await fetch(`${url}/api/thu/xu?user=${a.user}&n=900`);
  await tap(a, "Cửa hàng"); await tap(a, /^Đặt Boom$/); ok(await drawn(a, 18), "cửa hàng vẽ đủ 18 nhân vật"); await snap(a, "nhan-vat"); ok(await wide(a), "cửa hàng không tràn ngang");
  await buy(a, "nv-ho", "Hổ Con"); await snap(a, "mua-ho");
  await tap(a, /^Áo$/); ok(await drawn(a, 13), "vẽ đủ 12 áo và áo màu đội"); await buy(a, "ao-choang", "Áo choàng bay"); await snap(a, "ao");
  await tap(a, /^Bom$/); ok(await drawn(a, 12), "vẽ đủ 12 quả bom"); await buy(a, "bom-dua-hau", "Bom dưa hấu"); await snap(a, "bom");
  ok((await a.getByTestId("coins").textContent()) === "410 xu", "mua ba món: trừ đúng 490 xu");
  await tap(a, /^Trang trí$/); await pick(a, "non-la"); await a.getByRole("button", { name: /^Mua Nón lá/ }).click(); await a.getByRole("button", { name: "Tháo ra" }).waitFor(); await close(a);
  // Vào phòng Đặt Boom
  const g = await device(b, url, "Khách", { width: 375, height: 740, store: { gname: "Bình" } });
  await tap(a, "Tạo phòng"); await a.getByTestId("game-boom").click(); await tap(a, "Mở phòng"); await a.getByTestId("style").waitFor();
  const v = (await state(a)).v; const mine = v.players[0];
  ok(["nv-ho", "ao-choang", "bom-dua-hau", "non-la"].every((k) => String(mine.avatar).includes(k)), "máy chủ gửi đồ đang dùng cho cả phòng");
  await a.getByTestId("style").locator("[data-doll=nv-ho]").waitFor(); await a.locator("[data-who] [data-doll=nv-ho]").waitFor(); await snap(a, "phong-cho");
  await a.getByTestId("style").click(); await tap(a, /^Áo$/); await pick(a, "-"); await tap(a, "Dùng áo màu đội"); ok(await until(async () => !String((await state(a)).v.players[0].avatar).includes("ao-choang"), 8000), "đổi áo trong phòng chờ: cả phòng thấy ngay");
  await pick(a, "ao-choang"); await tap(a, "Dùng Áo choàng bay"); await a.getByRole("button", { name: "Tháo ra" }).waitFor(); await close(a);
  // Khách chỉ chọn được nhân vật miễn phí
  await tap(g, "Cửa hàng"); await tap(g, /^Đặt Boom$/); await pick(g, "nv-rong"); await g.getByText("Tạo tài khoản để mua").waitFor(); await pick(g, "-5"); await tap(g, "Dùng nhân vật này"); await g.getByRole("button", { name: "Đang dùng", exact: true }).waitFor(); await snap(g, "khach");
  ok(await g.evaluate(() => JSON.parse(localStorage.getItem("kgl:gavatar"))) === 5, "khách chọn được nhân vật miễn phí, món trả xu thì được mời tạo tài khoản");
  // Vào trận
  await a.setViewportSize({ width: 844, height: 390 }); await tap(a, "bot để chơi luôn"); await a.setViewportSize({ width: 375, height: 740 }); await snap(a, "phong-bot", 2500); await a.setViewportSize({ width: 844, height: 390 }); await tap(a, "Bắt đầu"); await a.locator("[data-testid=arena][data-state=ok]").waitFor({ timeout: 60000 });
  ok(await until(async () => (await a.locator("[data-testid=arena] [data-doll=nv-ho]").count()) > 0, 30000), "bảng người chơi trong trận hiện đúng nhân vật"); await until(async () => !(await a.locator(".count").count()), 20000); await a.keyboard.press("Space"); await snap(a, "tran", 700);
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${shots}/bd-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, `không có lỗi trang ${errors.slice(0, 2).join()}`);
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT nhân vật, áo và bom của Đặt Boom");
process.exit(bad ? 1 : 0);
