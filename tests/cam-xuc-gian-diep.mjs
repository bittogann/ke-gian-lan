/** Thả cảm xúc trong Gián Điệp qua giao diện thật, 3 máy: bảng gợi ý, lúc bỏ phiếu, màn tổng kết. */
import { bad, browser, errors, nap, ok, room, state, tap, until } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const shots = process.env.KGL_ANH || "/tmp";
const b = await browser();
const snap = (p, name) => p.screenshot({ path: `${shots}/cx-${name}.png` });
const open = (p, name) => p.getByRole("button", { name: `Xem ${name}`, exact: true }).click();
const toss = async (p, k) => { const x = p.getByTestId("toss-row").getByRole("button", { name: k }); await until(() => x.isEnabled(), 5000); await x.click(); };
const falls = (list, k) => Promise.all(list.map((p) => p.locator(`[data-testid=toss][data-k=${k}]`).first().waitFor({ timeout: 4000 })));
/** Tâm cảnh diễn có nằm trên mặt người bị thả không. */
const onFace = (p) => p.evaluate(() => {
  const t = document.querySelector("[data-testid=toss]"); const r = t.getBoundingClientRect();
  const f = document.querySelector(`[data-who="${t.dataset.to}"] svg[viewBox="0 -4 100 104"]`).getBoundingClientRect();
  return Math.hypot(r.x + r.width / 2 - f.x - f.width / 2, r.y + r.height / 2 - f.y - f.height / 2) < f.width * 0.3;
});
try {
  /* Gián Điệp: chạm một ô gợi ý; màn tổng kết */
  const spy = await room(b, url, ["An", "Bình"], { store: { white: false, clown: false, waves: 1, minutes: 1, voteSec: 15 } });
  const [s, t, u] = spy; await tap(s, "Bắt đầu"); await Promise.all(spy.map((p) => tap(p, "ghi nhớ"))); await s.getByTestId("board").waitFor();
  const cell = (p, name) => p.getByTestId("board").getByRole("button", { name: new RegExp(name) }).click();
  await cell(s, "An"); await s.getByTestId("file").waitFor(); await nap(350); await snap(s, "bang-gian-diep"); await toss(s, "Nghi ngờ"); await falls(spy, "doubt"); ok(await onFace(u), "Gián Điệp: hiện đúng ô trên bảng gợi ý"); await nap(700); await snap(u, "gian-diep");
  await cell(t, "Bạn"); ok(!(await t.getByTestId("toss-row").count()), "không tự thả vào mình"); await t.getByRole("button", { name: "Đóng" }).click();
  await tap(t, "Bỏ phiếu khẩn cấp"); await tap(t, "Bấm lần nữa"); await s.getByText("Ai là kẻ gian?").waitFor(); await s.getByRole("button", { name: "Xem mọi gợi ý của An" }).click(); ok(!(await s.getByTestId("toss-row").count()), "lúc bỏ phiếu không có nút thả"); await s.getByRole("button", { name: "Đóng" }).click();
  for (const p of [s, u]) { await p.getByRole("button", { name: /^An/ }).click(); await tap(p, "Loại An"); }
  const over = await until(async () => { if (await t.locator("#guess").count()) { await t.fill("#guess", "sai"); await tap(t, "Chốt đáp án"); } return (await state(s)).v.phase === "END_GAME"; }, 45000);
  ok(over, "ván Gián Điệp kết thúc"); await open(s, "Bình"); await nap(300); await toss(s, "Vỗ tay"); await falls(spy, "clap"); await nap(500); await snap(s, "tong-ket"); ok(1, "màn tổng kết thả được");
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/cxgd-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT thả cảm xúc trong Gián Điệp");
process.exit(bad ? 1 : 0);
