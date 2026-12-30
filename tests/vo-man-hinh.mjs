/** Võ Đài Loạn Đả trên trình duyệt thật: phòng chờ, chọn phái, cần điều khiển và bàn phím, luôn nằm ngang, nối lại, chiêu cuối, kết trận, bảng hạng. */
import { chromium } from "playwright-core";
import { bad, device, errors, nap, ok, room, state, tap } from "./may.mjs";

const url = process.env.KGL_URL; const shots = process.env.ANH; // thư mục để lưu ảnh chụp, bỏ trống thì không chụp
const shot = (p, name) => (shots ? p.screenshot({ path: `${shots}/${name}.png` }) : null);
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || (process.platform === "linux" ? "/opt/pw-browsers/chromium" : undefined), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const phase = (x, k, ms = 40000) => x.waitForFunction((w) => { const m = window.__in.findLast((y) => y.includes('"t":"STATE"')); return m && JSON.parse(m).v.phase === w; }, k, { timeout: ms });
const box = (x, id) => x.getByTestId(id).boundingBox(); const inside = (r, w, h) => r && r.x >= -0.5 && r.y >= -0.5 && r.x + r.width <= w + 0.5 && r.y + r.height <= h + 0.5;
/** Chỗ đứng của mình theo máy chủ. */
const spot = (x) => x.evaluate(() => { const l = window.__in.filter((m) => m.includes('"t":"LIVE"')).map((m) => JSON.parse(m).d); const w = window.__in.filter((m) => m.includes('"WELCOME"')).map((m) => JSON.parse(m)).at(-1); const { ids } = l.findLast((d) => d.all).all; const q = l.findLast((d) => d.p).p[ids.indexOf(w.id)]; return { x: q[3] / 1000, y: q[4] / 1000 }; });
const fall = async (x) => { const { x: at } = await spot(x); const k = at > 0 ? "ArrowRight" : "ArrowLeft"; await x.keyboard.down(k); await phase(x, "END_GAME", 60000); await x.keyboard.up(k); };

const duel = async () => {
  const [h] = await room(b, url, [], { game: "vo", width: 568, height: 320, account: true, store: { vo: { minutes: 3, arena: "xe", items: false } } });
  const p = await device(b, url, "Bình", { code: h.code, width: 390, height: 844, touch: true, account: true }); await nap(600); await shot(p, "vo-sanh");
  ok(await h.getByText("trận 3 phút, 3 mạng").count() === 1, "phòng chờ nói đúng cài đặt, nhớ cài đặt lần trước"); ok(/Phàm Nhân/.test(await p.getByTestId("vo-rank").innerText()), "phòng chờ có hạng võ đài của mình"); await p.getByTestId("vo-rank").click(); await nap(500); await shot(p, "vo-nam-hang"); ok(await p.getByText("Thần Vương").count() > 0, "xem được năm hạng"); await tap(p, "Đóng"); await nap(300);
  await tap(h, "Bắt đầu"); await Promise.all([h, p].map((x) => x.getByTestId("pick").waitFor())); await nap(700); await h.locator("[data-school=lan]").tap?.().catch(() => h.locator("[data-school=lan]").click()); await nap(400);
  ok(/MÚA LÂN/i.test(await h.getByTestId("detail").innerText()) && inside(await box(h, "lock"), 568, 320) && inside(await box(p, "lock"), 390, 844) && inside(await box(p, "detail"), 390, 844), "bảng chọn phái vừa màn hình, chạm là xem được phái"); await shot(p, "vo-chon-doc"); await shot(h, "vo-chon-nho");
  await h.getByTestId("lock").click(); await p.getByTestId("lock").click(); await Promise.all([phase(h, "FIGHT"), phase(p, "FIGHT")]); await nap(500); await shot(p, "vo-dau-doc"); await shot(h, "vo-dau-nho");
  const flat = await p.getByTestId("vo").evaluate((el) => [el.offsetWidth, el.offsetHeight]); ok(flat[0] === 844 && flat[1] === 390, "cầm dọc thì cả trận vẫn nằm ngang"); for (const id of ["hit", "dodge", "jump", "skill", "hud"]) ok(inside(await box(h, id), 568, 320) && inside(await box(p, id), 390, 844), `${id} nằm trọn màn hình ở cả hai máy`);
  /* Cần điều khiển trên máy khóa xoay: sang phải của game là đi xuống dưới màn hình */
  const s0 = await spot(p); const way = s0.x > 0 ? -1 : 1; const z = await box(p, "stick"); const cx = z.x + z.width / 2; const cy = z.y + z.height / 2; await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx, cy + way * 40, { steps: 3 }); await nap(500); await p.mouse.up(); await nap(250);
  const s1 = await spot(p); ok((s1.x - s0.x) * way > 0.8, "kéo cần hướng nào thì chạy đúng hướng đó, dù khung bị xoay"); const jump = await p.getByTestId("jump").boundingBox(); await p.mouse.click(jump.x + jump.width / 2, jump.y + jump.height / 2); let top = s1.y; for (let i = 0; i < 8; i++) { await nap(50); top = Math.max(top, (await spot(p)).y); } ok(top > s1.y + 0.8, "nút NHẢY ăn ngay");
  const k0 = await spot(h); const key = k0.x > 0 ? "KeyA" : "KeyD"; await h.keyboard.down(key); await nap(450); await h.keyboard.up(key); await nap(250); ok(Math.abs((await spot(h)).x - k0.x) > 0.8, "phím WASD chạy được");
  await h.evaluate(() => { window.__in = window.__in.filter((m) => !m.includes('"all"')); const w = window.__ws.at(-1); w.close(); w.onclose?.(); }); await h.waitForFunction(() => window.__in.some((m) => m.includes('"all"'))); await nap(400); ok(await h.getByTestId("clock").count() === 1 && await h.getByTestId("vo").getAttribute("data-state") === "ok", "rớt mạng rồi nối lại, trận vẫn chạy");
  await p.setViewportSize({ width: 844, height: 390 }); await nap(400); ok(await p.getByTestId("vo").getAttribute("data-lie") === "false" && inside(await box(p, "hit"), 844, 390), "xoay máy thật thì khung không bị xoay hai lần");
  await nap(9000); await fall(p); await Promise.all([h, p].map((x) => x.getByTestId("end").waitFor())); await nap(2600); await shot(h, "vo-ket-nho"); await shot(p, "vo-ket-thua");
  ok(/THẮNG RỒI/i.test(await h.getByTestId("winner").innerText()) && /HẠNG 2/i.test(await p.getByTestId("winner").innerText()), "kết trận đúng người thắng trên cả hai máy"); const v = (await state(h)).v; ok(v.end.ranked === (await h.getByTestId("unranked").count() === 0), "nói rõ trận có tính điểm hạng hay không");
  await h.getByRole("button", { name: "Bảng điểm" }).click(); await nap(500); await shot(h, "vo-bang-diem"); ok(await h.getByText("Hạng võ đài").count() > 0, "bảng điểm có hạng võ đài"); await tap(h, "Đóng"); await nap(300);
  await h.getByTestId("again").click(); ok(await p.getByTestId("pick").waitFor().then(() => true, () => false), "bấm ĐÁNH TIẾP là cả phòng chọn phái lại");
};
/* Cùng ba bot, đứng nhìn tới khi có người tung chiêu cuối */
const watch = async () => {
  const [h] = await room(b, url, [], { game: "vo", width: 844, height: 390, store: { vo: { minutes: 2, arena: process.env.DAI || "dinh" } } }); await tap(h, "Thêm 3 bot"); await nap(500); await tap(h, "Bắt đầu"); await h.getByTestId("lock").click(); await phase(h, "FIGHT"); await nap(300);
  await h.getByTestId("cut").waitFor({ timeout: 60000 }); await nap(330); ok(/^Bạn|\S/.test(await h.getByTestId("cut").innerText()), "chiêu cuối hiện cho cả người không ra chiêu"); await shot(h, "vo-chieu-1"); await h.getByTestId("mini").waitFor(); await nap(500); await shot(h, "vo-chieu-2");
  await fall(h); await h.getByTestId("end").waitFor(); await nap(2500); await shot(h, "vo-ket-bot"); ok(await h.locator("[data-testid=end] li").count() === 4, "bảng kết quả đủ bốn người");
};
await Promise.all([duel, watch].filter((_, i) => !process.env.PHAN || process.env.PHAN.includes(i + 1)).map((f) => f().catch((e) => ok(false, e.message.slice(0, 400)))));
ok(!errors.length, "không có lỗi trên trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT Võ Đài Loạn Đả trên trình duyệt");
process.exit(bad ? 1 : 0);
