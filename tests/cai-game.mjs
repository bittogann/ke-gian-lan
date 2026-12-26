/** Cài lên màn hình điện thoại: hướng dẫn đúng máy, mở từ icon thì không hiện hướng dẫn, giữ đăng nhập và chỗ ngồi. */
import { browser, device, errors, nap, ok, bad } from "./may.mjs";

const URL = process.env.KGL_URL;
const SHOT = process.env.KGL_ANH;
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const CHROME = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const b = await browser();
const open = async (userAgent, { app = false, cookies, width = 375, height = 667 } = {}) => {
  const c = await b.newContext({ userAgent, viewport: { width, height }, isMobile: true, hasTouch: true, permissions: ["clipboard-write"] });
  if (cookies) await c.addCookies(cookies);
  await c.addInitScript((standalone) => {
    if (standalone) Object.defineProperty(navigator, "standalone", { value: true });
    setInterval(() => document.querySelector("[data-testid=intro]")?.click(), 40);
  }, app);
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(URL);
  await p.getByText("Tạo phòng").waitFor();
  await nap(900);
  return p;
};
const link = (p) => p.getByRole("button", { name: "Cài game" });
const shot = (p, name) => (SHOT ? p.screenshot({ path: `${SHOT}/${name}.png` }) : null);

const m = await (await fetch(`${URL}/manifest.webmanifest`)).json();
ok(m.display === "standalone" && m.start_url === "/", "tệp khai báo cho mở toàn màn hình");

await Promise.all([
  (async () => {
    for (const width of [320, 360, 390]) {
      const p = await open(SAFARI, { width });
      const tops = await Promise.all(["Cách chơi", "Cài game", "Người phát triển"].map((n) => p.getByRole("button", { name: n }).boundingBox()));
      ok(tops.every((x) => Math.abs(x.y - tops[0].y) < 2 && x.x >= 0 && x.x + x.width <= width), `rộng ${width}: ba nút nhỏ nằm gọn một hàng`);
      if (width === 390) { await shot(p, "nha"); await link(p).click(); await p.getByText("Thêm vào MH chính").waitFor(); ok(true, "iPhone: hiện cách thêm bằng nút Chia sẻ"); await nap(400); await shot(p, "iphone"); }
      await p.context().close();
    }
  })(),
  (async () => {
    const p = await open(`${SAFARI} Zalo iOS/500`);
    await link(p).click(); await p.getByText("Chép link game").click(); await p.getByText("Đã chép link").waitFor();
    ok(true, "mở trong Zalo: nhắc chuyển sang Safari và chép được link");
  })(),
  (async () => {
    const p = await open(CHROME);
    await link(p).click(); await p.getByText("ba chấm").waitFor(); ok(true, "Android: hiện cách thêm bằng nút ba chấm");
    await p.evaluate(() => { const e = new Event("beforeinstallprompt"); e.prompt = async () => { window.__asked = true; }; e.userChoice = Promise.resolve({ outcome: "accepted" }); window.dispatchEvent(e); });
    await p.getByRole("button", { name: "Cài ngay" }).click(); await nap(200);
    ok(await p.evaluate(() => window.__asked) && !(await p.getByText("Cài ngay").count()), "Android: bấm Cài ngay là bật hộp thoại của máy");
  })(),
  (async () => {
    const old = await device(b, URL, "Lan", { account: true });
    const cookies = await old.context().cookies(`${URL}/api/me`);
    const p = await open(SAFARI, { app: true, cookies });
    ok(!(await link(p).count()), "mở từ icon: không còn nút Cài game");
    ok(await p.evaluate(() => localStorage["kgl:acct"] === '"user"' && !!localStorage["kgl:who"]), "mở từ icon lần đầu: vào sẵn tài khoản đã đăng nhập ở Safari");
    const room = await p.evaluate(() => fetch("/api/rooms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ settings: { open: false } }) }).then((r) => r.json()));
    await p.goto(`${URL}/#${room.code}`); await p.reload();
    await p.getByRole("button", { name: "Vào phòng" }).click();
    await p.getByText(/Mời|mời/).first().waitFor();
    const kept = await p.evaluate(() => JSON.parse(localStorage["kgl:seat"] || "null"));
    ok(kept?.code === room.code, "mở từ icon: chỗ ngồi cất ở nơi không mất khi điện thoại tắt game");
    // Điện thoại tắt hẳn game rồi mở lại từ icon: trang mới, sessionStorage trống, không có mã phòng trên địa chỉ.
    const again = await p.context().newPage(); await p.close(); await again.goto(`${URL}/`);
    await again.getByText(room.code).first().waitFor();
    ok(true, "mở lại từ icon: về đúng phòng đang ngồi");
    await again.evaluate(() => { const s = JSON.parse(localStorage["kgl:seat"]); s.at -= 6 * 60000; window.stop(); localStorage["kgl:seat"] = JSON.stringify(s); });
    const late = await again.context().newPage(); await again.close(); 
    await late.addInitScript(() => { const s = JSON.parse(localStorage["kgl:seat"] || "null"); if (s) { s.at = Date.now() - 6 * 60000; localStorage["kgl:seat"] = JSON.stringify(s); } });
    await late.goto(`${URL}/`); await late.getByText("Tạo phòng").waitFor();
    ok(true, "để quá lâu mới mở lại: về màn hình chính");
  })(),
]);
ok(!errors.length, `không có lỗi trang ${errors.join(" | ")}`);
await b.close();
console.log(bad ? `${bad} chỗ hỏng` : "ĐẠT cài game lên màn hình");
process.exit(bad ? 1 : 0);
