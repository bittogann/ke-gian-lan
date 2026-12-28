/** Mục AI trong Quản trị, bằng trình duyệt thật. Claude là máy chủ giả. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fakeClaude } from "./claude-gia.mjs";
import { bad, browser, device, errors, nap, ok, serve, tap, until, wide } from "./may.mjs";

const PASS = "mat-khau-chi-de-thu";
const c = await fakeClaude(8813); const b = await browser();
const shot = async (p, n) => { await nap(400); return p.screenshot({ path: `/tmp/kgl-ai-${n}.png` }); };
async function open(port, more) {
  const data = mkdtempSync(join(tmpdir(), "kgl-aim-")); const srv = await serve(process.cwd(), port, data, ["--var", `ADMIN_PASSWORD:${PASS}`, ...more]);
  const q = await device(b, srv.url, "Quản trị");
  await tap(q, "Cài đặt"); await tap(q, /^Tài khoản/); await q.getByRole("dialog").getByRole("button", { name: /^Đăng nhập$/ }).first().click();
  await q.fill("#user", "bittogan"); await q.fill("#pass", PASS); await q.keyboard.press("Enter");
  await until(() => q.evaluate(() => localStorage["kgl:who"] === '"bittogan"')); await q.reload(); await nap(800);
  await tap(q, "Cài đặt"); await tap(q, /^Quản trị/); await q.getByRole("button", { name: "AI", exact: true }).click(); await q.getByTestId("admin-ai").waitFor();
  return { q, now: q.getByTestId("ai-now"), stop: async () => { await srv.stop(); rmSync(data, { recursive: true, force: true }); } };
}
let s;
try {
  s = await open(8812, []); ok((await s.now.textContent()) === "Chưa có khóa Claude" && !(await s.q.getByText("Thử Claude", { exact: true }).count()), "chưa có khóa thì chỉ cách thêm, không có nút thừa"); await shot(s.q, "1-chua-co-khoa"); await s.stop();
  s = await open(8812, ["--var", "ANTHROPIC_API_KEY:khoa-gia-chi-de-thu", "--var", `ANTHROPIC_BASE_URL:${c.url}`]); const { q } = s;
  await s.now.getByText("Claude đang bật").waitFor(); await tap(q, "Thử Claude"); await q.getByText("Claude trả lời: Chào cả nhà").waitFor(); ok(1, "bấm thử thấy câu trả lời"); ok(await wide(q), "vừa bề ngang"); await shot(q, "2-dang-bat");
  await tap(q, "Sonnet 5.6"); await until(async () => (await q.getByRole("button", { name: "Sonnet 5.6" }).getAttribute("aria-pressed")) === "true"); await q.getByRole("button", { name: "1", exact: true }).click(); await q.getByTestId("ai-used").getByText("trên 1 đô la").waitFor(); ok(1, "đổi loại và mức tiêu");
  c.mode = "money"; await tap(q, "Thử Claude"); await q.getByRole("status").getByText("hết tiền").waitFor(); ok((await s.now.textContent()).includes("bị lỗi"), "hết tiền thì báo rõ"); await shot(q, "3-het-tien");
  await q.setViewportSize({ width: 320, height: 568 }); await nap(300); ok(await wide(q), "màn 320 px không tràn ngang"); ok(await q.evaluate(() => [...document.querySelectorAll('[role="group"]')].every((g) => g.scrollWidth <= g.clientWidth + 1)), "các nút chọn không bị tràn"); await shot(q, "4-nho");
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, x] of b.contexts().entries()) await x.pages()[0]?.screenshot({ path: `/tmp/kgl-ai-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await s?.stop(); await b.close(); c.stop();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT Claude trên màn hình");
process.exit(bad ? 1 : 0);
