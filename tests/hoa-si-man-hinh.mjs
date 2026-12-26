/** Họa Sĩ Tay Mơ qua giao diện thật, 5 máy: tạo phòng, chọn từ, vẽ bằng chuột, đoán, bàn phím mở, đáp án, tổng kết. */
import { bad, browser, device, errors, nap, ok, room, state, tap, until, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const shots = process.env.KGL_ANH || "/tmp";
const b = await browser();
const snap = (p, name) => p.screenshot({ path: `${shots}/hs-${name}.png` });
const phase = async (p) => (await state(p)).v.phase;
/** Vẽ một đường qua các điểm, tính theo phần của bảng. */
async function line(p, pts) {
  const r = await p.getByTestId("paper").boundingBox();
  const at = ([x, y]) => [r.x + x * r.width, r.y + y * r.height];
  await p.mouse.move(...at(pts[0])); await p.mouse.down();
  for (const q of pts.slice(1)) await p.mouse.move(...at(q), { steps: 5 });
  await p.mouse.up();
}
const ring = (x, y, rx, ry = rx * 1.2) => Array.from({ length: 25 }, (_, i) => [x + rx * Math.cos((i / 24) * 6.283), y + ry * Math.sin((i / 24) * 6.283)]);
/** Điểm màu của tranh ở vài chỗ, để so hai máy. */
const look = (p) => p.getByTestId("paper").evaluate((c) => { const g = c.getContext("2d"); const out = []; for (let y = 25; y < 1000; y += 50) for (let x = 25; x < 1200; x += 50) out.push([...g.getImageData(x, y, 1, 1).data].slice(0, 3).join()); return out; });
const alike = async (p, q) => { const [m, n] = [await look(p), await look(q)]; return m.filter((v, i) => v === n[i]).length / m.length; };
const inside = (p) => p.evaluate(() => [...document.querySelectorAll("[data-tight] > *, [data-tight] input")].every((e) => { const r = e.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.right <= innerWidth + 13; }));
try {
  const all = await room(b, url, ["An", "Bình", "Cường", "Dũng"], { game: "draw", store: { draw: { rounds: 1, drawSec: 180 } } });
  const [h, a] = all;
  ok((await state(a)).v.settings.drawSec === 180, "phòng mở đúng game, nhớ cài đặt"); await snap(h, "phong-cho");
  ok(!(await h.getByRole("button", { name: /bot/ }).count()), "phòng chờ không mời thêm bot");
  await tap(h, /Chỉnh/); await nap(400); await snap(h, "cai-dat"); await tap(h, "Xong");
  const lone = await device(b, url, "Lẻ"); await tap(lone, "Cách chơi"); await tap(lone, "Họa Sĩ Tay Mơ"); await nap(300); await snap(lone, "cach-choi"); ok(await wide(lone), "bảng cách chơi không tràn"); await lone.getByRole("button", { name: "Đóng" }).click();
  await tap(lone, "Chơi với bot"); await lone.getByTestId("game-spy").waitFor(); ok(!(await lone.getByTestId("game-draw").count()), "Chơi với bot không có game này"); await tap(lone, "Quay lại"); await tap(lone, "Tạo phòng"); await nap(300); await snap(lone, "chon-game"); await lone.setViewportSize({ width: 320, height: 568 }); await nap(200); await snap(lone, "chon-game-nho"); await lone.context().close();

  await tap(h, "Bắt đầu"); await until(async () => (await phase(h)) === "PICK");
  for (const p of all) p.id = (await state(p)).v.players.find((x) => x.name === p.n).id;
  const painter = async () => { const { v } = await state(h); return all.find((p) => p.id === v.drawer); };
  let d = await painter(); let rest = all.filter((p) => p !== d);
  await d.getByTestId("choice").first().waitFor(); await nap(300); await snap(d, "chon-tu"); await snap(rest[0], "cho-chon");
  await d.getByTestId("choice").first().click(); await d.getByTestId("paper").waitFor(); const word = await d.getByTestId("word").textContent();
  // Con mèo
  await line(d, ring(0.5, 0.52, 0.26)); await tap(d, "Nét vừa");
  await line(d, [[0.29, 0.36], [0.28, 0.1], [0.42, 0.25]]); await line(d, [[0.58, 0.25], [0.72, 0.1], [0.71, 0.36]]);
  await d.getByRole("radio", { name: "Cam" }).click(); await tap(d, "Đổ màu"); { const r = await d.getByTestId("paper").boundingBox(); await d.mouse.click(r.x + r.width * 0.5, r.y + r.height * 0.6); }
  await d.getByRole("radio", { name: "Đen" }).click(); await tap(d, "Nét to"); await line(d, [[0.4, 0.46], [0.401, 0.46]]); await line(d, [[0.6, 0.46], [0.601, 0.46]]);
  await tap(d, "Nét mảnh"); await line(d, [[0.4, 0.66], [0.46, 0.72], [0.5, 0.64], [0.54, 0.72], [0.6, 0.66]]); await d.getByRole("radio", { name: "Tím" }).click(); for (const y of [0.56, 0.62]) { await line(d, [[0.33, y], [0.12, y - 0.03]]); await line(d, [[0.67, y], [0.88, y - 0.03]]); }
  await line(d, [[0.1, 0.9], [0.9, 0.9]]); await tap(d, "Bỏ nét vừa vẽ"); await nap(900);
  for (const p of rest) { const k = await alike(d, p); ok(k > 0.99, `${p.n} thấy đúng tranh của người vẽ (${(k * 100).toFixed(1)}%)`); }
  await snap(d, "dang-ve"); ok(await inside(d), "màn vẽ nằm gọn trong màn hình"); const g = rest[0];
  await g.fill("#guess", "con chó"); await g.keyboard.press("Enter"); await rest[1].getByText("con chó").waitFor(); await nap(550);
  await g.fill("#guess", `${word} nha`); await g.keyboard.press("Enter"); await g.getByText("gần đúng rồi").waitFor(); await nap(300); await snap(g, "dang-doan"); ok(await inside(g), "màn đoán nằm gọn trong màn hình");
  await g.setViewportSize({ width: 375, height: 390 }); await nap(300); await snap(g, "ban-phim"); ok(await inside(g) && (await g.locator("[data-tight=true]").count()) === 1, "bàn phím mở: tranh và ô đoán vẫn nằm gọn"); ok((await alike(d, g)) > 0.99, "đổi cỡ màn hình không làm mất tranh"); await g.setViewportSize({ width: 375, height: 667 });
  // Bàn phím kiểu iPhone: trang giữ nguyên, chỉ khung nhìn thu lại và trượt xuống
  await g.evaluate(() => { const v = window.visualViewport; Object.defineProperty(v, "height", { configurable: true, get: () => 380 }); Object.defineProperty(v, "offsetTop", { configurable: true, get: () => 90 }); v.dispatchEvent(new Event("resize")); }); await nap(200);
  const box = await g.locator("[data-tight]").boundingBox(); ok(Math.round(box.y) === 90 && Math.round(box.height) === 380, "bàn phím iPhone: khung bám đúng phần còn nhìn thấy"); await g.evaluate(() => { const v = window.visualViewport; delete v.height; delete v.offsetTop; v.dispatchEvent(new Event("resize")); });
  await rest[1].reload(); await rest[1].getByTestId("paper").waitFor(); await nap(900); ok((await alike(d, rest[1])) > 0.99, "F5 giữa lượt vẫn còn đủ tranh");
  await d.reload(); await d.getByTestId("paper").waitFor(); await nap(800); await tap(d, "Nét to"); await line(d, [[0.2, 0.95], [0.8, 0.95]]); await nap(900); ok((await alike(d, g)) > 0.99, "người vẽ F5 rồi vẽ tiếp, các máy vẫn khớp");
  await rest[1].setViewportSize({ width: 320, height: 568 }); await d.setViewportSize({ width: 320, height: 568 }); await nap(300); ok(await wide(d) && await wide(rest[1]) && await inside(d) && await inside(rest[1]), "màn 320 px không tràn"); await snap(rest[1], "doan-nho"); await snap(d, "ve-nho"); await d.setViewportSize({ width: 375, height: 667 });
  await tap(rest[2], "Tranh này có vấn đề"); await nap(300); await snap(rest[2], "la-co"); await tap(rest[2], "Đóng");
  await g.fill("#guess", word); await g.keyboard.press("Enter"); await g.getByTestId("answer").waitFor(); await rest[2].getByText(`${g.n} đoán ra rồi!`).waitFor(); await nap(500); await g.fill("#guess", "vẽ đẹp ghê"); await g.keyboard.press("Enter"); await nap(300); await snap(g, "da-doan-ra");
  ok(!(await rest[2].evaluate((w) => window.__in.some((m) => m.includes(w)) || document.body.innerText.includes("đẹp ghê"), word)), "máy chưa đoán ra không nhận được đáp án");
  for (const p of rest.slice(1)) { await p.fill("#guess", word); await p.keyboard.press("Enter"); }
  await rest[2].getByTestId("solved").waitFor(); await nap(500); await snap(rest[2], "dap-an"); ok(await inside(rest[2]), "màn đáp án nằm gọn");
  await rest[2].locator("[data-toss=clap]").click(); await g.getByTestId("toss").first().waitFor(); await nap(500); await snap(g, "vo-tay");
  // Các lượt sau: vẽ nhanh rồi đoán luôn
  for (let i = 0; i < 6; i++) {
    await until(async () => ["PICK", "END_GAME"].includes(await phase(h)), 14000); if ((await phase(h)) === "END_GAME") break;
    d = await painter(); rest = all.filter((p) => p !== d); await d.getByTestId("choice").nth(1).click(); await d.getByTestId("paper").waitFor(); const w = await d.getByTestId("word").textContent();
    await d.getByRole("radio", { name: ["Đỏ", "Xanh lá", "Xanh dương", "Hồng"][i % 4], exact: true }).click(); await line(d, ring(0.3 + i * 0.1, 0.4, 0.15)); await line(d, ring(0.6, 0.6, 0.2 - i * 0.02)); await nap(500);
    for (const p of rest) { await p.fill("#guess", w); await p.keyboard.press("Enter"); }
    await until(async () => (await phase(h)) === "SHOW");
  }
  await a.getByTestId("winner").waitFor(); await nap(900); await snap(h, "het"); ok((await a.getByTestId("gallery").locator("img").count()) === 5, "phòng tranh cuối ván đủ 5 bức");
  await a.getByTestId("gallery").scrollIntoViewIfNeeded(); await nap(300); await snap(a, "phong-tranh"); ok(await wide(a), "màn tổng kết không tràn");
  await tap(h, "Ván mới"); ok(await until(async () => { const { v } = await state(a); return v.phase === "PICK" && v.gid === 2; }), "chơi ván mới ngay được");
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/hs-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT Họa Sĩ Tay Mơ nhiều máy");
process.exit(bad ? 1 : 0);
