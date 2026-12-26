/** Cửa hàng qua giao diện: mua, ném món vừa mua, hết hàng, khách, màn nhỏ. */
import { bad, browser, device, errors, nap, ok, room, tap, until, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const shots = process.env.KGL_ANH || "/tmp";
const b = await browser();
const snap = async (p, name) => { await nap(350); await p.screenshot({ path: `${shots}/xu-${name}.png` }); };
const open = (p, name) => p.getByRole("button", { name: `Xem ${name}`, exact: true }).click();
const close = (p) => p.getByRole("button", { name: "Đóng", exact: true }).last().click();
const button = (p, k) => p.locator(`[data-toss=${k}]`);
try {
  const g = await device(b, url, "Khách", { width: 360, height: 740 }); await g.getByRole("button", { name: "Tạo phòng" }).waitFor(); await nap(1200); await snap(g, "nha"); await tap(g, "Cửa hàng"); await tap(g, "Đồ ném"); await g.getByText("Có tài khoản thì").waitFor(); ok(!(await g.getByRole("button", { name: /^Mua/ }).count()), "khách xem được hàng, được mời tạo tài khoản"); await snap(g, "khach"); await g.context().close();
  const [h, a, x] = await room(b, url, ["An", "Bình"], { account: true });
  await open(h, "An"); await button(h, "tomato").getByText("5").waitFor(); ok(!(await button(h, "water").count()), "bảng chỉ hiện món đang có, kèm số lượng");
  await snap(h, "bang"); await tap(h, "Mua thêm"); await h.getByTestId("coins").getByText("30 xu").waitFor(); await snap(h, "cua-hang");
  await h.getByRole("button", { name: /^Mua 5 Bóng nước/ }).click(); await h.getByTestId("coins").getByText("10 xu").waitFor(); ok(await h.getByTestId("have-water").textContent() === "Đang có 5", "mua xong: trừ xu, thêm hàng ngay");
  ok(await h.getByRole("button", { name: /^Mua 5 Cà chua/ }).isDisabled(), "không đủ xu thì nút mua mờ đi"); await snap(h, "mua-xong"); await close(h);
  await button(h, "water").click(); await Promise.all([h, a, x].map((p) => p.locator("[data-testid=toss][data-k=water]").waitFor())); await nap(800); await snap(a, "bong-nuoc"); ok(1, "ném bóng nước: cả phòng thấy");
  await nap(3000); await open(h, "Bình"); ok(await until(async () => (await button(h, "water").getByTestId("left").textContent()) === "4", 3000), "số trên nút giảm đúng một");
  // Ném tới hết cà chua
  for (let i = 0; i < 5; i++) { const y = button(h, "tomato"); await until(() => y.isEnabled(), 5000); await y.click(); await nap(3100); await open(h, "Bình"); }
  ok(!(await button(h, "tomato").count()), "hết cà chua thì nút biến mất"); await close(h);
  // Kho đã hết trên máy khác mà trang này chưa biết
  await a.evaluate(() => { const ws = window.__ws.at(-1); ws.send(JSON.stringify({ t: "ACT", n: 9000, type: "THROW", data: { to: JSON.parse(window.__in.filter((m) => m.includes('"STATE"')).at(-1)).v.players[0].id, k: "cake" } })); });
  await a.getByText("Bạn đã hết bánh kem").waitFor(); ok(1, "hết hàng thì được báo");
  await h.setViewportSize({ width: 320, height: 568 }); await open(h, "An"); ok(await wide(h), "bảng ném ở màn 320 px không tràn ngang"); await snap(h, "bang-nho"); await tap(h, "Mua thêm"); ok(await wide(h), "cửa hàng ở màn 320 px không tràn ngang"); await snap(h, "cua-hang-nho");
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/xu-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT cửa hàng nhiều máy");
process.exit(bad ? 1 : 0);
