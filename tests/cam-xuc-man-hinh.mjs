/** Thả cảm xúc qua giao diện thật, 5 máy: phòng chờ, ban ngày Ma Sói; ẩn người, cỡ chữ lớn, giảm chuyển động. */
import { bad, browser, errors, nap, ok, room, state, tap, until, wide } from "./may.mjs";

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
  const all = await room(b, url, ["An", "Bình", "Cường", "Dũng"], { game: "wolf", account: true, store: { wolf: { voteSec: 15, minutes: 3, nightSec: 60, reveal: true } } });
  const [h, a, x, c, d] = all;
  /* Phòng chờ */
  await open(h, "An"); await nap(350); await snap(h, "bang-phong-cho"); await toss(h, "Cà chua"); await falls(all, "tomato");
  ok(!(await h.getByRole("dialog").count()), "chọn xong thì bảng tự đóng"); ok(await onFace(x), "cà chua rơi đúng mặt người bị ném");
  await open(h, "Bình"); ok(await h.getByTestId("toss-row").getByRole("button").first().isDisabled(), "vừa thả thì phải chờ"); await h.getByRole("button", { name: "Đóng" }).click();
  await nap(150); await snap(x, "bay"); await nap(650); await snap(x, "vo"); await until(async () => !(await x.getByTestId("toss").count()), 4000); ok(!(await x.getByTestId("toss").count()), "diễn xong thì tự biến mất");
 
  // Đang mở bảng khác che mất ô: hiện mặt người bị thả ở phía trên
  await open(x, "Cường"); await open(a, "Bình"); await toss(a, "Vỗ tay"); await falls(all, "clap");
  ok(await x.locator("[data-testid=toss][data-bubble=true]").count() === 1 && await c.locator("[data-testid=toss][data-bubble=false]").count() === 1, "ô bị che thì hiện mặt ở phía trên, máy khác vẫn diễn đúng ô");
  await nap(500); await snap(x, "bi-che"); await snap(c, "vo-tay"); await x.getByRole("button", { name: "Đóng" }).click();
  // Ẩn một người thì không thấy họ thả nữa
  await open(d, "An"); await tap(d, "Ẩn chat và ảnh"); await d.getByRole("button", { name: "Đóng" }).click(); await nap(2600);
  await open(a, "Dũng"); await toss(a, "Nghi ngờ"); await falls([h, x, c], "doubt"); ok(!(await d.getByTestId("toss").count()), "đã ẩn ai thì không thấy người đó thả"); await nap(700); await snap(h, "nghi-ngo");
  // Chữ lớn vẫn rơi đúng chỗ; giảm chuyển động thì đứng yên nhưng vẫn thấy
  await tap(c, "Cài đặt"); await c.getByRole("switch", { name: /chữ/i }).click().catch(() => tap(c, /Chữ lớn|Lớn/)); await c.getByRole("button", { name: "Đóng" }).click();
  await d.emulateMedia({ reducedMotion: "reduce" }); await nap(1500);
  await open(h, "Bình"); await toss(h, "Cà chua"); await falls(all, "tomato"); ok(await onFace(c), "bật chữ lớn vẫn rơi đúng mặt"); await nap(300); await snap(d, "giam-chuyen-dong"); await nap(500); await snap(c, "chu-lon");

  /* Ma Sói: đêm không có, ngày mới có, người chết không được thả */
  await tap(h, "Bắt đầu"); await Promise.all(all.map((p) => tap(p, "ghi nhớ"))); await until(async () => (await state(h)).v.phase === "NIGHT");
  const id = {}; const role = {}; for (const p of all) { const { v, me } = await state(p); id[p.n] = v.players.find((q) => q.name === p.n).id; role[me.role] = p; p.role = me.role; }
  await until(async () => !(await h.getByTestId("nightfall").count()), 6000);
  await h.evaluate((to) => window.__ws.at(-1).send(JSON.stringify({ t: "ACT", n: 9000, type: "THROW", data: { to, k: "tomato" } })), id.An); await nap(500);
  ok(!(await state(a)).v.throws.length && !(await a.getByTestId("toss").count()), "ban đêm gửi thẳng lên máy chủ cũng bị từ chối");
  const dead = all.find((p) => p.role === "villager"); const live = all.filter((p) => p !== dead);
  await h.reload(); await h.getByTestId("pick").first().waitFor();
  for (const p of all) { const t = p.role === "wolf" ? id[dead.n] : p.role === "guard" ? id[p.n] : id[role.wolf.n]; await p.locator(`[data-testid=pick][data-id="${t}"]`).click(); await tap(p, /^(Cắn|Soi|Che|Nghi)/); }
  await until(async () => (await state(h)).v.phase === "DISCUSSION", 15000);
  const [p1, p2] = live.filter((p) => p.n !== "An"); // Dũng đang ẩn An nên không thấy An thả
  await p1.getByRole("button", { name: `Xem ${p2.n}`, exact: true }).waitFor();
  await open(p1, p2.n); await nap(350); await snap(p1, "bang-ban-ngay"); await toss(p1, "Cà chua"); await falls(all, "tomato"); ok(1, "ban ngày thả được, người chết cũng xem được"); await nap(800); await snap(p2, "ban-ngay");
  await open(dead, p1.n); ok(!(await dead.getByTestId("toss-row").count()), "người chết không có nút thả"); await dead.getByRole("button", { name: "Đóng" }).click();
  await open(p1, dead.n); ok(!(await p1.getByTestId("toss-row").count()), "không thả vào người chết"); await p1.getByRole("button", { name: "Đóng" }).click();
  await p1.setViewportSize({ width: 320, height: 568 }); await open(p1, p2.n); await nap(350); ok(await wide(p1), "màn 320 px không tràn ngang"); await snap(p1, "bang-nho");
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/cx-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT thả cảm xúc nhiều máy");
process.exit(bad ? 1 : 0);
