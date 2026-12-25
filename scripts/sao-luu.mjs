/** Tải một bản sao tài khoản, điểm và báo cáo về thư mục sao-luu/. Cần đăng nhập trước: npx wrangler login */
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
mkdirSync("sao-luu", { recursive: true });
const file = `sao-luu/${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.sql`;
const r = spawnSync("npx", ["wrangler", "d1", "export", "ke-gian-lan", "--remote", "--output", file], { stdio: "inherit", shell: process.platform === "win32" });
if (r.status === 0) console.log(`Đã lưu vào ${file}. Tệp có thông tin tài khoản, hãy giữ kín.`);
process.exit(r.status ?? 1);
