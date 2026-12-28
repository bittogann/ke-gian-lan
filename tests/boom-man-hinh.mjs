/** Đặt Boom trên trình duyệt thật: phòng chờ, vào trận bằng cần điều khiển và bàn phím, luôn nằm ngang, nối lại, kết quả hiệp, tổng kết. */
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { bad, device, errors, nap, ok, room, tap } from "./may.mjs";

const url = process.env.KGL_URL;
const shots = process.env.ANH; // thư mục để lưu ảnh chụp, bỏ trống thì không chụp
const shot = (p, name) => (shots ? p.screenshot({ path: `${shots}/${name}.png` }) : null);
// Vẽ 3D bằng phần mềm, vì máy thử không có card đồ họa.
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || (process.platform === "linux" ? "/opt/pw-browsers/chromium" : undefined), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const [h] = await room(b, url, [], { game: "boom", width: 568, height: 320, store: { boom: { rounds: 2, roundSec: 60 } } });
const p = await device(b, url, "Bình", { code: h.code, width: 390, height: 844, touch: true }); // điện thoại khóa xoay: trang luôn thấy màn dọc
ok(await h.getByText("2 hiệp, mỗi hiệp 1:00").count() === 1, "nhớ cài đặt của lần trước");
ok(await p.evaluate(() => !!window.KGL_BOOM || new Promise((r) => { setTimeout(() => r(!!window.KGL_BOOM), 2000); })), "khung cảnh được tải sẵn ở phòng chờ");
ok(!readFileSync("public/index.html", "utf8").includes("WebGLRenderer"), "trang chính không kéo theo phần 3D");
await tap(h, "2 hiệp, mỗi hiệp 1:00"); await tap(h, "Cầu Rồng"); await h.getByRole("button", { name: "Cầu Rồng", pressed: true }).waitFor(); await shot(h, "chon-ban-do"); await tap(h, "Xong"); await p.getByText("Bản đồ: Cầu Rồng").waitFor(); ok(true, "chủ phòng chọn bản đồ, máy kia thấy ngay");


await tap(h, "Bắt đầu");
for (const x of [h, p]) await x.locator("[data-testid=arena][data-state=ok]").waitFor();
const state = (x) => x.evaluate(() => { const l = window.__in.filter((m) => m.includes('"t":"LIVE"')).map((m) => JSON.parse(m).d); const all = l.findLast((m) => m.all)?.all; const t = l.findLast((m) => m.p); return { ids: all?.ids, g: all?.g, w: all?.w, all: all?.p, p: t?.p, b: t?.b }; });
const meOf = (x) => x.evaluate(() => { const w = window.__in.map((m) => (m.includes('"WELCOME"') ? JSON.parse(m) : null)).filter(Boolean).at(-1); return w.id; });
const [idH, idP] = [await meOf(h), await meOf(p)];
const fight = (x) => x.waitForFunction(() => { const m = window.__in.findLast((y) => y.includes('"t":"STATE"')); return m && JSON.parse(m).v.phase === "FIGHT"; });
const box = async (x, id) => x.getByTestId(id).boundingBox();
const inside = (r, w, hh) => r && r.x >= 0 && r.y >= 0 && r.x + r.width <= w && r.y + r.height <= hh;
ok(inside(await box(h, "drop"), 568, 320) && inside(await box(h, "clock"), 568, 320), "cầm ngang trên máy nhỏ: nút bom và đồng hồ nằm trọn màn hình");
ok(inside(await box(p, "drop"), 390, 844) && inside(await box(p, "clock"), 390, 844), "điện thoại khóa xoay: nút bom và đồng hồ nằm trọn màn hình");
const flat = await p.getByTestId("arena").evaluate((el) => [el.offsetWidth, el.offsetHeight]); const [db, dc] = [await box(p, "drop"), await box(p, "clock")];
ok(flat[0] === 844 && flat[1] === 390 && db.y > 600 && db.x < 195 && dc.y > 600 && dc.x > 195, "điện thoại khóa xoay: trận đấu tự nằm ngang, nút bom ở tay phải");
await fight(h); await fight(p); await shot(h, "ngang"); await shot(p, "doc");

/** Hướng nào đi được từ chỗ đang đứng. */
const way = (s, i) => { const [x, y] = s.all[i].map((v) => v / 1000); return [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => { const c = x + dx; const r = y + dy; return c >= 0 && r >= 0 && c < s.w && r < s.g.length / s.w && s.g[r * s.w + c] === "0"; }); };
const s0 = await state(p); const ip = s0.ids.indexOf(idP); const ih = s0.ids.indexOf(idH);
const [dx, dy] = way(s0, ip); const z = await box(p, "stick"); const cx = z.x + z.width / 2; const cy = z.y + z.height / 2;
await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx - dy * 40, cy + dx * 40); await nap(700); await p.mouse.up(); await nap(300);
const s1 = await state(p); ok(Math.abs(s1.p[ip][0] - s0.all[ip][0]) + Math.abs(s1.p[ip][1] - s0.all[ip][1]) > 900, "kéo cần điều khiển thì nhân vật chạy"); const go = [s1.p[ip][0] - s0.all[ip][0], s1.p[ip][1] - s0.all[ip][1]]; ok(Math.sign(go[0]) === dx && Math.sign(go[1]) === dy, "khung nằm ngang: kéo hướng nào chạy đúng hướng đó");
ok(!(s1.p[ip][3] & 4), "buông tay thì đứng lại");
const keyOf = ([x, y]) => (x ? (x > 0 ? "ArrowRight" : "ArrowLeft") : y > 0 ? "ArrowDown" : "ArrowUp");
const key = keyOf(way(s1, ih)); await h.keyboard.down(key); await nap(500); await h.keyboard.up(key); await nap(300);
const s2 = await state(h); ok(Math.abs(s2.p[ih][0] - s1.all[ih][0]) + Math.abs(s2.p[ih][1] - s1.all[ih][1]) > 700, "phím mũi tên chạy được");

/* Mất mạng giữa trận */
await h.evaluate(() => { window.__in = window.__in.filter((m) => !m.includes('"all"')); const w = window.__ws.at(-1); w.close(); w.onclose?.(); }); // báo đứt ngay như lúc mất sóng, khỏi đợi hai bên chào nhau
await h.waitForFunction(() => window.__in.some((m) => m.includes('"all"'))); await nap(300);
await h.keyboard.down(key === "ArrowRight" ? "ArrowLeft" : key === "ArrowLeft" ? "ArrowRight" : key === "ArrowUp" ? "ArrowDown" : "ArrowUp"); await nap(400);
const s3 = await state(h); ok(s3.p[ih][0] !== s2.p[ih][0] || s3.p[ih][1] !== s2.p[ih][1], "nối lại rồi vẫn điều khiển được"); await h.keyboard.up("ArrowLeft"); for (const k of ["ArrowRight", "ArrowUp", "ArrowDown"]) await h.keyboard.up(k);

/* Bình tự nổ, Chủ thắng hiệp */
await p.getByTestId("drop").dispatchEvent("pointerdown"); await nap(250); ok((await state(h)).b.length === 1, "bấm nút thì bom hiện trên máy kia");
await nap(2350); await shot(h, "no"); ok(!/BÙM/i.test(await h.getByTestId("arena").innerText()), "bom nổ không hiện chữ BÙM");
const doomed = async (id) => { for (let i = 0; i < 90 && !(await p.getByTestId(id).count()); i++) { await p.keyboard.press("Space"); await nap(300); } }; // đặt bom rồi đứng yên, lần đầu còn tự thoát khỏi bóng
await doomed("round-result"); await h.getByTestId("round-result").waitFor(); await nap(1300); ok(/Bạn thắng hiệp 1/.test(await h.getByTestId("round-result").innerText()) && /Chủ thắng hiệp 1/.test(await p.getByTestId("round-result").innerText()), "cả hai máy hiện đúng người thắng hiệp");
const card = await h.getByTestId("round-result").locator("> div").boundingBox(); ok(inside(card, 568, 320), "bảng kết quả hiệp vừa màn hình ngang nhỏ"); await shot(h, "ket-qua-hiep");
await p.setViewportSize({ width: 844, height: 390 }); await nap(400); ok(await p.getByTestId("arena").getAttribute("data-lie") === "false" && inside(await box(p, "drop"), 844, 390), "mở khóa xoay rồi xoay máy: khung không bị xoay hai lần");
await p.setViewportSize({ width: 390, height: 844 }); await nap(400); await p.getByRole("button", { name: "Cài đặt" }).last().click(); await nap(500); const sheet = await p.getByRole("dialog").boundingBox(); ok(inside(sheet, 390, 844) && sheet.height > sheet.width, "bảng cài đặt cũng nằm ngang theo"); await shot(p, "cai-dat"); await p.getByRole("button", { name: "Đóng" }).click();
await p.waitForFunction(() => { const m = window.__in.findLast((y) => y.includes('"t":"STATE"')); const v = JSON.parse(m).v; return v.phase === "FIGHT" && v.round === 2; });
await nap(400); await doomed("winner"); await p.getByTestId("winner").waitFor();
ok(/Chủ thắng!/.test(await p.getByTestId("winner").innerText()) && (await p.getByTestId("arena").count()) === 0, "hết ván thì tổng kết đúng người thắng"); ok(await p.evaluate(() => !document.querySelector(".kgl.lie")), "hết ván thì các màn khác trở lại màn dọc"); await shot(p, "tong-ket");
await tap(h, "Phòng chờ"); await h.getByTestId("game").waitFor(); await tap(h, "Đổi game"); ok(await h.getByTestId("game-boom").getAttribute("aria-pressed") === "true", "về phòng chờ, đổi game được"); await shot(h, "chon-game");
/* Chia đội */
await h.close(); await p.close();
const [h2] = await room(b, url, [], { game: "boom", width: 390, height: 844, store: { boom: { rounds: 1, map: "hoi-an" } } }); const p2 = await device(b, url, "Bình", { code: h2.code, width: 390, height: 844, touch: true });
await tap(h2, "Đội 2 đấu 2"); await p2.getByTestId("teams").waitFor(); await tap(h2, "Thêm 2 bot"); await h2.waitForFunction(() => document.querySelectorAll("[data-testid=teams] button").length === 4);
const teamOf = (x, name) => x.evaluate((n) => [...document.querySelectorAll("[data-testid=teams] section")].findIndex((t) => t.innerText.includes(n)), name); const was = await teamOf(h2, "Bình"); await shot(h2, "chia-doi");
await p2.getByTestId("teams").getByRole("button", { name: /^Bình/ }).click(); await h2.waitForFunction(([n, k]) => [...document.querySelectorAll("[data-testid=teams] section")].findIndex((t) => t.innerText.includes(n)) !== k, ["Bình", was]); ok(await h2.locator("[data-testid=teams] section").first().locator("button").count() === 2, "tự đổi đội được, bot nhường chỗ, hai đội vẫn đều"); await h2.setViewportSize({ width: 568, height: 320 });
await tap(h2, "Bắt đầu"); for (const x of [h2, p2]) await x.locator("[data-testid=arena][data-state=ok]").waitFor(); await h2.getByTestId("my-team").waitFor(); ok(await h2.locator("[data-team] [data-who]").count() === 4 && await h2.locator("[data-team=\"0\"] [data-who]").count() === 2, "vào trận thấy rõ hai đội, biết mình ở đội nào"); await nap(3500); await shot(h2, "doi-ngang"); await shot(p2, "doi-doc");

/* Bị nhốt, bị loại rồi ném bom từ ngoài vào */
let stuck = false; for (let i = 0; i < 400 && !(await h2.getByTestId("outside").count()); i++) { if (await h2.getByTestId("stuck").count()) { if (!stuck) await shot(h2, "bi-nhot"); stuck = true; } else await h2.keyboard.press("Space"); await nap(150); }
ok(stuck, "đứng trên bom của mình thì bị nhốt, có câu báo"); ok(await h2.getByTestId("outside").count() === 1 && await h2.getByRole("button", { name: "Ném bom vào bàn" }).count() === 1, "bị loại thì ra ngoài bàn, nút đổi thành ném bom");
await h2.waitForFunction(() => document.querySelector("[data-testid=cool]").hidden); await h2.keyboard.down("ArrowRight"); await nap(400); await h2.keyboard.up("ArrowRight"); await h2.keyboard.press("Space"); await nap(500); await shot(h2, "ngoai-ban");
await p2.waitForFunction(() => window.__in.some((m) => m.includes('["h",')), null, { timeout: 8000 }); ok(await h2.getByTestId("cool").evaluate((e) => !e.hidden), "ném được bom, máy kia nhận được, nút chuyển sang đếm giờ chờ");
ok(!errors.length, "không có lỗi trên trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT Đặt Boom trên trình duyệt");
process.exit(bad ? 1 : 0);
