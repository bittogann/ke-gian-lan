/** Thi Vẽ qua giao diện thật, 5 máy: chọn chế độ và chủ đề, cùng vẽ, F5 giữa chừng, chấm sao, kết quả, phòng tranh. */
import { bad, browser, device, errors, nap, ok, room, state, tap, until, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const shots = process.env.KGL_ANH || "/tmp";
const b = await browser();
const snap = (p, name) => p.screenshot({ path: `${shots}/tv-${name}.png` });
const phase = async (p) => (await state(p)).v.phase;
async function line(p, pts) {
  const r = await p.getByTestId("paper").boundingBox();
  const at = ([x, y]) => [r.x + x * r.width, r.y + y * r.height];
  await p.mouse.move(...at(pts[0])); await p.mouse.down();
  for (const q of pts.slice(1)) await p.mouse.move(...at(q), { steps: 3 });
  await p.mouse.up();
}
const ring = (x, y, rx, ry = rx * 1.2) => Array.from({ length: 25 }, (_, i) => [x + rx * Math.cos((i / 24) * 6.283), y + ry * Math.sin((i / 24) * 6.283)]);
const color = (p, name) => p.getByRole("radio", { name, exact: true }).click();
const look = (p) => p.getByTestId("paper").evaluate((c) => { const g = c.getContext("2d"); const out = []; for (let y = 25; y < 1000; y += 50) for (let x = 25; x < 1200; x += 50) out.push([...g.getImageData(x, y, 1, 1).data].slice(0, 3).join()); return out; });
const same = (m, n) => m.filter((v, i) => v === n[i]).length / m.length;
const inside = (p) => p.evaluate(() => [...document.querySelectorAll("[data-tight] > *, [data-tight] button")].filter((e) => !e.closest("[data-testid=rows]") && !e.closest("[data-testid=toss-row]")).every((e) => { const r = e.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && r.left >= -1; }));
/** Mỗi máy vẽ một bông hoa khác màu. */
async function paint(p, i) {
  const c = ["Đỏ", "Cam", "Xanh dương", "Tím", "Hồng"][i];
  await tap(p, "Nét vừa"); await color(p, "Xanh lá đậm"); await line(p, [[0.5, 0.6], [0.48 + i * 0.01, 0.95]]);
  await color(p, c); for (let k = 0; k < 3 + i; k++) { const a = (k / (3 + i)) * 6.283; await line(p, ring(0.5 + 0.17 * Math.cos(a), 0.4 + 0.2 * Math.sin(a), 0.09)); }
  await color(p, "Vàng"); await tap(p, "Nét to"); await line(p, ring(0.5, 0.4, 0.04));
}
try {
  const all = await room(b, url, ["An", "Bình"], { game: "draw", store: { draw: { rounds: 1, drawSec: 80 } } });
  const [h] = all;
  await h.getByRole("button", { name: "Thi Vẽ" }).click(); await until(async () => (await state(h)).v.settings.mode === "rate"); await snap(h, "phong-cho");
  for (const n of ["Cường", "Dũng"]) all.push(await device(b, url, n, { code: h.code }));
  await tap(h, "Chỉnh"); await tap(h, "Con vật"); ok((await h.inputValue("#topic-hint")) === "Con vật", "chọn nhanh chủ đề");
  for (let i = 0; i < 4; i++) await tap(h, "Giảm Thời gian vẽ"); await until(async () => (await state(h)).v.settings.drawSec === 20); ok((await state(h)).v.settings.drawSec === 20, "chỉnh được xuống 20 giây"); await nap(300); await snap(h, "cai-dat"); ok(await wide(h), "bảng cài đặt không tràn");
  for (let i = 0; i < 5; i++) await tap(h, "Tăng Thời gian vẽ"); await tap(h, "Xong"); await nap(300); await snap(h, "phong-cho-2");
  await tap(h, "Bắt đầu"); await Promise.all(all.map((p) => p.getByTestId("word").waitFor()));
  const words = await Promise.all(all.map((p) => p.getByTestId("word").textContent())); ok(new Set(words).size === 1, `cả phòng cùng một từ: ${words[0]}`); ok((await state(h)).v.theme === "Con vật", "chủ đề có trong ván");
  await Promise.all(all.map(paint)); await nap(900); await snap(all[1], "cung-ve"); ok(await inside(all[1]), "màn vẽ nằm gọn trong màn hình");
  const mine = await Promise.all(all.map(look));
  ok(await all[2].evaluate(() => !window.__in.some((m) => m.startsWith('{"t":"LIVE"') && JSON.parse(m).d.l)), "lúc đang vẽ không máy nào nhận được nét của người khác");
  await all[2].reload(); await all[2].getByTestId("paper").waitFor(); await nap(700); ok(same(mine[2], await look(all[2])) > 0.99, "F5 lúc đang vẽ vẫn còn tranh của mình");
  await all[3].setViewportSize({ width: 320, height: 568 }); await nap(200); ok(await wide(all[3]) && await inside(all[3]), "màn vẽ 320 px không tràn"); await snap(all[3], "ve-nho");
  await tap(all[0], "Vẽ xong rồi"); await all[0].getByRole("button", { name: "Vẽ tiếp" }).waitFor(); await snap(all[0], "da-xong"); for (const p of all.slice(1)) await tap(p, "Vẽ xong rồi");
  await until(async () => (await phase(h)) === "HANG"); await nap(400); await snap(h, "treo-tranh");
  let owners = 0; let fit = true; let match = true; let seen = 0;
  for (let i = 0; i < 5; i++) {
    await until(async () => { const { v } = await state(h); return v.phase === "RATE" && v.pic.at === i; }); await nap(500);
    const own = []; for (const p of all) if (await p.getByTestId("own").count()) own.push(p); owners += own.length;
    if (own.length === 1) { const src = mine[all.indexOf(own[0])]; for (const p of all) match &&= same(src, await look(p)) > 0.97; }
    const names = await all.find((p) => p !== own[0]).evaluate(() => { const m = window.__in.filter((x) => x.startsWith('{"t":"STATE"')).at(-1); const { v } = JSON.parse(m); return JSON.stringify([v.pic, v.show, v.drawer]); }); if (!/[A-Za-z0-9]{6}"/.test(names)) seen++;
    for (const p of all) fit &&= await inside(p);
    if (i === 0) await snap(own[0], "tranh-minh");
    const who = all.indexOf(own[0]);
    const raters = all.filter((p) => p !== own[0]);
    for (const [k, p] of raters.entries()) { if (i === 1 && k === 3) { await nap(300); await snap(raters[0], "cham-sao"); await raters[2].reload(); await raters[2].getByTestId("paper").waitFor(); await nap(600); match &&= same(mine[who], await look(raters[2])) > 0.97; ok((await raters[2].getByRole("radio", { checked: true }).count()) === 1, "F5 lúc chấm vẫn nhớ số sao đã cho"); } await p.getByRole("radio", { name: `${Math.max(1, Math.min(5, who + 1 + (k % 2)))} sao` }).click(); }
  }
  ok(owners === 5, "mỗi tranh chỉ đúng một máy biết là của mình"); ok(match, "mọi máy thấy đúng bức tranh đang chấm"); ok(seen === 5, "gói tin lúc chấm không có tên người vẽ"); ok(fit, "màn chấm nằm gọn, cả máy 320 px");
  await h.getByTestId("best").waitFor(); await nap(800); await snap(h, "ket-qua"); await snap(all[3], "ket-qua-nho"); ok(/Dũng/.test(await h.getByTestId("best").textContent()), "tranh nhiều sao nhất được nêu tên"); ok((await h.getByTestId("rows").locator("img").count()) === 5, "bảng kết quả có đủ 5 tranh nhỏ"); ok(await inside(h), "màn kết quả nằm gọn");
  ok(same(mine[4], await look(h)) > 0.97, "hiện đúng tranh đẹp nhất");
  await h.locator("[data-toss=clap]").click(); await all[1].getByTestId("toss").first().waitFor();
  await h.getByTestId("winner").waitFor(); await nap(900); await snap(h, "het"); ok(/Dũng/.test(await h.getByTestId("winner").textContent()), "người nhiều sao nhất thắng"); await h.getByTestId("gallery").scrollIntoViewIfNeeded(); await nap(300); await snap(h, "phong-tranh"); ok((await h.getByTestId("gallery").locator("img").count()) === 5, "phòng tranh đủ 5 bức");
  await tap(h, "Phòng chờ"); await tap(h, "Đoán Tranh"); await tap(h, "Bắt đầu"); ok(await until(async () => (await phase(h)) === "PICK"), "đổi lại Đoán Tranh chơi được ngay");
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/tv-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT Thi Vẽ nhiều máy");
process.exit(bad ? 1 : 0);
