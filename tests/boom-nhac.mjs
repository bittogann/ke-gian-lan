/** Nhạc và tiếng động của Đặt Boom: chỉ tải khi chơi game này, đổi nhạc ở 30 giây cuối rồi trả lại, tiếng boss, nghe theo cài đặt. */
import { chromium } from "playwright-core";
import { bad, device, errors, nap, ok, room, tap } from "./may.mjs";

const url = process.env.KGL_URL;
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || (process.platform === "linux" ? "/opt/pw-browsers/chromium" : undefined), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
/** Ghi lại mọi tệp được phát: bài nào, từ giây nào, lặp hay không. Tệp nào thì nhận ra nhờ độ dài. */
const LONG = { "boom-1": 300.3, "boom-2": 127, "boom-3": 298.8, "boom-cuoi": 65.2, "boss-hien": 3.27, "boss-danh": 1.12, "mo-dau": 0 };
const ear = async (p) => { await p.addInitScript((LONG) => {
  window.__play = []; const name = (d) => Object.keys(LONG).find((k) => Math.abs(LONG[k] - d) < 0.4) || "khac"; const { start, stop } = AudioBufferSourceNode.prototype;
  AudioBufferSourceNode.prototype.start = function (at, from) { if (this.buffer.duration > 0.6) { this.__e = { k: name(this.buffer.duration), at: performance.now(), from: from || 0, loop: this.loop }; window.__play.push(this.__e); } return start.apply(this, arguments); };
  AudioBufferSourceNode.prototype.stop = function () { if (this.__e) this.__e.end = performance.now(); return stop.apply(this, arguments); };
}, LONG); p.files = []; p.on("request", (r) => { const m = r.url().match(/nhac\/(.+)\.mp3/); if (m) p.files.push(m[1]); }); };
const plays = (p, k) => p.evaluate((k) => window.__play.filter((x) => !k || k.test?.(x.k) || x.k.startsWith(k)), k);
/** Bài nền đang phát. */
const now = (p) => p.evaluate(() => window.__play.findLast((x) => x.k.startsWith("boom-") && !x.end)?.k || "");
const until = async (f, ms) => { for (const end = Date.now() + ms; Date.now() < end; await nap(100)) if (await f()) return true; return false; };

const store = { boom: { rounds: 2, roundSec: 60 } };
const [h] = await room(b, url, [], { game: "boom", width: 844, height: 390, store }); await ear(h);
await h.reload(); await h.getByText("Đặt Boom").first().waitFor(); await h.mouse.click(5, 5);
const p = await device(b, url, "Bình", { code: h.code, width: 844, height: 390 });
ok(!h.files.some((f) => f.startsWith("bo")), "ở phòng chờ đấu lẻ chưa tải nhạc trận và tiếng boss");
await tap(h, "Bắt đầu"); await h.locator("[data-testid=arena][data-state=ok]").waitFor();
ok(await until(async () => /^boom-[123]$/.test(await now(h)), 20000), "vào trận thì phát một trong ba bài nền"); const song = await now(h);
ok(!h.files.some((f) => /^(van-|bo-phieu|boss)/.test(f)) && h.files.filter((f) => /^boom-[123]$/.test(f)).length === 1, `chỉ tải bài đang cần (${h.files.join(", ")})`);
ok(await until(async () => (await now(h)) === "boom-cuoi", 60000), "30 giây cuối đổi sang bài gay cấn");
const clock = await h.getByTestId("clock").textContent(); ok(/^0:(30|29|28)$/.test(clock), `đổi nhạc đúng lúc đồng hồ còn ${clock}`);
ok((await plays(h, "boom-cuoi")).at(-1).from === 0, "bài gay cấn phát từ đầu");
ok(await until(async () => (await now(h)) === song, 45000), "hết hiệp thì bài nền lúc nãy phát tiếp"); ok((await plays(h, song)).at(-1).from > 15, "phát tiếp đúng chỗ đang dở");
await tap(h, "Cài đặt"); await h.locator("#music").click(); ok(await until(async () => (await now(h)) === "", 5000), "tắt nhạc nền trong cài đặt thì im"); await h.close(); await p.close();

const [s] = await room(b, url, [], { game: "boom", width: 844, height: 390, store: { boom: { rounds: 1, roundSec: 60, mode: "boss", map: "ha-long" }, prefs: { music: true, vol: 80 } } }); await ear(s);
await s.reload(); await s.getByTestId("bosses").waitFor(); await s.mouse.click(5, 5); ok(await until(() => s.files.includes("boss-hien") && s.files.includes("boss-danh"), 8000), "phòng đánh boss tải sẵn hai tiếng boss");
await tap(s, "Bắt đầu"); ok(await until(async () => (await plays(s, "boss-hien")).length === 1, 20000), "boss xuất hiện thì cười");
ok(await until(async () => (await plays(s, "boss-danh")).length >= 2, 30000), "boss đánh thì có tiếng"); await nap(8000);
const hits = await plays(s, "boss-danh"); ok(hits.every((x, i) => !i || x.at - hits[i - 1].at > 850), "tiếng boss đánh không chồng lên nhau"); ok((await plays(s, "boss-hien")).length === 1, "mỗi con chỉ cười một lần");
ok(!errors.length, `không có lỗi trên trang ${errors.join(" | ").slice(0, 200)}`);
await b.close();
console.log(bad ? `${bad} mục hỏng` : "Nhạc Đặt Boom: đạt");
process.exit(bad ? 1 : 0);
