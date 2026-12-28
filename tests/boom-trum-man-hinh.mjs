/** Đánh boss trên trình duyệt thật: một mình chọn boss rồi vào đánh, thanh máu, số mạng, bị nhốt, hết ván, có người vào cùng. */
import { chromium } from "playwright-core";
import { bad, device, errors, nap, ok, room, tap } from "./may.mjs";

const url = process.env.KGL_URL; const shots = process.env.ANH;
const shot = (p, name) => (shots ? p.screenshot({ path: `${shots}/${name}.png` }) : null);
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || (process.platform === "linux" ? "/opt/pw-browsers/chromium" : undefined), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const [h] = await room(b, url, [], { game: "boom", width: 390, height: 844, touch: true, store: { boom: { rounds: 1, roundSec: 60 } } });
ok(await h.getByRole("button", { name: "Bắt đầu" }).count() === 0, "đấu lẻ thì một mình chưa bắt đầu được");
await tap(h, "Đánh boss"); await h.getByTestId("bosses").waitFor();
ok(await h.getByTestId("bosses").getByRole("button").count() === 8, "có 7 boss và nút ngẫu nhiên");
ok(await h.waitForFunction(() => document.querySelectorAll("[data-testid=bosses] img").length === 7, null, { timeout: 30000 }).then(() => true, () => false), "boss nào cũng có ảnh"); await shot(h, "boss-chon");
await tap(h, "Bọ Cạp Cát"); await h.getByRole("button", { name: "Bọ Cạp Cát", pressed: true }).waitFor(); ok(await h.getByText("Đánh 1 boss, mỗi con 3:00").count() === 1, "phòng chờ ghi đúng cách chơi");
ok(await h.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "phòng chờ không tràn ngang");
await tap(h, "Bắt đầu"); await h.locator("[data-testid=arena][data-state=ok]").waitFor();
const box = async (id) => { const r = await h.getByTestId(id).first().boundingBox(); return r && r.x >= 0 && r.y >= 0 && r.x + r.width <= 390 && r.y + r.height <= 844; };
ok(await box("boss-hp") && await box("clock") && await box("drop"), "thanh máu, đồng hồ và nút bom nằm trọn màn hình");
ok((await h.getByTestId("special").textContent()).includes("đàn con"), "đếm ngược có lời dặn cách đánh");
await h.waitForFunction(() => /^14\D?|^18\/18/.test(document.querySelector("[data-testid=boss-hp]").dataset.hp || ""), null, { timeout: 15000 });
ok((await h.getByTestId("lives").textContent()).startsWith("4"), "một mình có 4 mạng"); await nap(2500); await shot(h, "boss-tran");
// Đứng yên thì boss tìm tới: mất mạng dần rồi thua.
ok(await h.getByTestId("stuck").waitFor({ timeout: 60000 }).then(() => true, () => false), "trúng đòn thì bị nhốt"); await shot(h, "boss-nhot");
ok(await h.waitForFunction(() => document.querySelector("[data-testid=lives]")?.textContent.startsWith("3"), null, { timeout: 15000 }).then(() => true, () => false), "không ai cứu thì mất một mạng");
const p = await device(b, url, "Bình", { width: 844, height: 390, touch: true }); await p.goto(`${url}/#${h.code}`); await p.reload(); await p.fill("#player-name", "Bình"); await tap(p, "Vào phòng"); await p.locator("[data-testid=arena][data-state=ok]").waitFor();
await nap(1500); await shot(p, "boss-xem"); ok(await p.getByText("Bạn sẽ vào đấu từ hiệp sau").waitFor().then(() => true, () => false) && /\/18$/.test(await p.waitForFunction(() => document.querySelector("[data-testid=boss-hp]").dataset.hp).then((x) => x.jsonValue())), "người vào giữa trận thấy boss và được xem");
ok(await h.locator("[data-testid=round-result][data-boss=lose]").waitFor({ timeout: 190000 }).then(() => true, () => false), "hết mạng thì thua hiệp"); await nap(1300); await shot(h, "boss-thua");
await h.getByText("Tổng kết").first().waitFor({ timeout: 15000 }); ok((await h.getByTestId("winner").textContent()) === "Boss thắng rồi!", "tổng kết đúng"); await shot(h, "boss-tong-ket");
await tap(h, "Ván mới"); await p.getByTestId("lives").first().waitFor({ timeout: 20000 }); ok(await p.getByTestId("lives").count() === 2 && (await p.getByTestId("lives").first().textContent()).startsWith("3"), "hai người cùng đánh, mỗi người 3 mạng");
ok(!errors.length, `không có lỗi nào trên trang ${errors.join(" | ").slice(0, 300)}`);
await b.close();
console.log(bad ? `${bad} mục hỏng` : "Màn hình đánh boss: đạt");
process.exit(bad ? 1 : 0);
