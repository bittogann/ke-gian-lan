/** Chạy mọi bài thử với một máy chủ thử riêng. npm test */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "./may.mjs";

const ADMIN = "mat-khau-chi-de-thu";
const data = mkdtempSync(join(tmpdir(), "kgl-test-"));
const srv = await serve(process.cwd(), 8790, data, ["--var", `ADMIN_PASSWORD:${ADMIN}`]);
const run = (f) => new Promise((done) => {
  let out = "";
  const p = spawn(process.execPath, [`tests/${f}.mjs`], { env: { ...process.env, KGL_URL: srv.url, KGL_ADMIN: ADMIN } });
  p.stdout.on("data", (d) => { out += d; }); p.stderr.on("data", (d) => { out += d; });
  p.on("exit", (c) => { console.log(`\n${c ? "✗" : "✓"} ${f}\n${c ? out : out.trim().split("\n").at(-1)}`); done(c); });
});
const codes = [...await Promise.all(["luat", "ma-soi", "hoa-si", "hoa-si-phong", "boom", "boom-trum", "boom-mang", "boom-phong", "bit", "dong-tac", "bit-mang", "bit-phong", "vo", "vo-mang", "vo-phong", "bot", "cam-xuc", "phong", "tai-khoan", "quen-mat-khau", "ban-be", "xu", "tang-xu", "nhiem-vu", "claude"].map(run)), ...await Promise.all(["choi", "tai-khoan-man-hinh"].map(run)), await run("quen-mat-khau-man-hinh"), await run("tang-xu-man-hinh"), await run("claude-man-hinh"), await run("cai-game"), ...await Promise.all(["ma-soi-man-hinh", "ban-be-man-hinh"].map(run)), ...await Promise.all(["cam-xuc-man-hinh", "cam-xuc-gian-diep", "xu-man-hinh", "chat-sanh"].map(run)), await run("hoa-si-man-hinh"), await run("thi-ve"), await run("boom-man-hinh"), await run("bit-man-hinh"), await run("vo-man-hinh"), await run("boom-do-man-hinh"), await run("boom-trum-man-hinh"), await run("boom-nhac"), await run("choi-nhanh"), await run("bot-man-hinh"), await run("trang-tri-man-hinh"), await run("cap-nhat")];
await srv.stop(); rmSync(data, { recursive: true, force: true });
const n = codes.filter(Boolean).length;
console.log(n ? `\n${n} bài hỏng` : "\nTất cả đều đạt");
process.exit(n ? 1 : 0);
