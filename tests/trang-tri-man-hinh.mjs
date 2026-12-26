/** Chơi nhanh, bảng Nhiệm vụ và đồ trang trí qua giao diện thật, có cả khách và màn nhỏ. */
import { bad, browser, device, errors, nap, ok, state, tap, until, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const shots = process.env.KGL_ANH || "/tmp";
const b = await browser();
const snap = async (p, name, ms = 350) => { await nap(ms); await p.screenshot({ path: `${shots}/tt-${name}.png` }); };
const rich = (p, n) => fetch(`${url}/api/thu/xu?user=${p.user}&n=${n}`);
const close = (p) => p.getByRole("button", { name: "Đóng", exact: true }).last().click();
const size = { width: 375, height: 740 };
const pick = (p, k) => p.locator(`[data-decor=${k}]`).click();
try {
  // Điểm danh, mua và đeo đồ
  const a = await device(b, url, "An", { ...size, account: true });
  await a.getByTestId("checkin-dot").waitFor(); await snap(a, "nha", 1200); ok(await wide(a), "màn hình chính không tràn ngang");
  await tap(a, "Nhiệm vụ"); await a.getByTestId("quests").locator("li").nth(2).waitFor(); await snap(a, "nhiem-vu");
  await tap(a, "Điểm danh, nhận 5 xu"); await a.getByTestId("checked").waitFor(); await snap(a, "da-diem-danh"); await close(a); ok(!(await a.getByTestId("checkin-dot").count()), "điểm danh xong thì hết chấm đỏ");
  await tap(a, "Cửa hàng"); await a.getByTestId("coins").getByText("35 xu").waitFor(); ok(1, "xu điểm danh vào ví ngay");
  await pick(a, "vuong-mien"); await a.getByText("Còn thiếu 215 xu").waitFor(); ok(1, "thử được trước khi mua, thiếu xu thì nói thiếu bao nhiêu"); await close(a);
  await rich(a, 900); await tap(a, "Cửa hàng"); await a.getByTestId("coins").getByText("900 xu").waitFor();
  await pick(a, "mu-phu-thuy"); await a.getByRole("button", { name: /^Mua Mũ phù thủy/ }).click(); await tap(a, "Tháo ra"); await tap(a, "Đeo Mũ phù thủy"); await a.getByRole("button", { name: "Tháo ra" }).waitFor(); await snap(a, "mu");
  await tap(a, /^Kính$/); await pick(a, "kinh-tim"); await a.getByRole("button", { name: /^Mua Kính/ }).click(); await a.getByRole("button", { name: "Tháo ra" }).waitFor(); await snap(a, "kinh");
  await tap(a, /^Khung$/); await pick(a, "khung-lua"); await a.getByRole("button", { name: /^Mua Khung/ }).click(); await a.getByRole("button", { name: "Tháo ra" }).waitFor(); await snap(a, "khung");
  await tap(a, /^Vào phòng$/); await pick(a, "vao-tham-do"); await a.getByRole("button", { name: /^Mua Thảm/ }).click(); await a.getByRole("button", { name: "Tháo ra" }).waitFor(); await snap(a, "vao", 2200);
  ok(await a.getByTestId("coins").textContent() === "280 xu", "mua bốn món: trừ đúng xu"); await close(a);
  // Chơi nhanh
  const g = await device(b, url, "Khách", { ...size, store: { gname: "Bình" } }); await g.getByRole("button", { name: "Chơi nhanh" }).waitFor();
  await tap(g, "Chơi nhanh"); await g.getByTestId("waiting").waitFor(); ok((await state(g)).v.players.length === 1, "chưa có phòng nào: một chạm là có phòng riêng để chờ"); await snap(g, "cho");
  await tap(a, "Chơi nhanh"); await g.getByTestId("enter").waitFor(); await snap(g, "hieu-ung", 900); ok((await state(a)).v.code === (await state(g)).v.code, "người thứ hai bấm Chơi nhanh: vào cùng phòng, người chờ thấy hiệu ứng");
  await g.getByTestId("enter").waitFor({ state: "detached" }); await snap(g, "phong"); ok(await g.locator("[data-worn=mu-phu-thuy]").count() > 0 && await g.locator("[data-worn=kinh-tim]").count() > 0, "cả phòng thấy mũ và kính");
  const n = await device(b, url, "Mới", { ...size }); await n.evaluate(() => localStorage.removeItem("kgl:acct")); await n.addInitScript(() => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.removeItem("kgl:acct"); } }); await n.reload(); await tap(n, "Chơi nhanh"); await n.getByText("Bạn là ai?").waitFor(); await tap(n, "Chơi khách"); await n.getByText("Chờ chủ phòng").waitFor(); ok((await state(n)).v.code === (await state(g)).v.code, "người mới tinh: chọn chơi khách xong là vào thẳng phòng");
  // Đổi đồ ngay trong phòng
  await a.getByRole("button", { name: "Xem Bình", exact: true }).click(); await tap(a, "Mua thêm"); await tap(a, "Trang trí"); await pick(a, "mu-phu-thuy"); await tap(a, "Tháo ra"); ok(await until(async () => !(await g.locator("[data-worn=mu-phu-thuy]").count()), 8000), "tháo mũ trong phòng chờ: người khác thấy ngay"); await close(a);
  // Rời rồi bấm lại thì không quay về phòng cũ
  const old = (await state(g)).v.code; await n.getByRole("button", { name: "Quay lại" }).first().click(); await n.getByRole("dialog").getByRole("button", { name: /Rời/ }).first().click(); await tap(n, "Chơi nhanh"); await n.getByTestId("waiting").waitFor(); ok((await state(n)).v.code !== old, "vừa rời phòng nào thì không bị xếp lại vào phòng đó");
  // Khách và màn nhỏ
  await n.getByRole("button", { name: "Quay lại" }).first().click(); await n.setViewportSize({ width: 320, height: 568 }); await n.getByRole("button", { name: "Chơi nhanh" }).waitFor(); ok(await wide(n), "màn 320 px: màn hình chính không tràn"); await snap(n, "nha-nho");
  await tap(n, "Nhiệm vụ"); await n.getByText("Tạo tài khoản để nhận xu").waitFor(); ok(await wide(n), "màn 320 px: bảng nhiệm vụ không tràn"); await snap(n, "nhiem-vu-khach"); await close(n);
  await tap(n, "Cửa hàng"); await pick(n, "non-la"); await n.getByText("Tạo tài khoản để mua").waitFor(); ok(await wide(n), "khách thử đồ được, được mời tạo tài khoản"); await snap(n, "khach");
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/tt-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT chơi nhanh, nhiệm vụ, trang trí trên màn hình");
process.exit(bad ? 1 : 0);
