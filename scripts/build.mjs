/** Đóng gói game vào public/. Chạy: npm run build */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import * as esbuild from "esbuild";

/** Tách một tệp .sql thành từng câu lệnh. Không dùng dấu chấm phẩy bên trong một câu. */
const statements = (sql) => sql.replace(/--.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean);
/** Dựng thử mọi bảng trên một cơ sở dữ liệu trống: tệp .sql viết sai thì hỏng ngay ở đây, không lên tới máy chủ. */
function tryTables(tables) {
  const db = new DatabaseSync(":memory:");
  for (const [name, list] of tables) for (const s of list) try { db.exec(s); } catch (e) { throw new Error(`${name}: ${e.message}`); }
  db.close();
}

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
// Mã cơ sở dữ liệu lấy từ biến D1_ID đặt trên Cloudflare, nên tải code mới lên không bao giờ làm mất liên kết với dữ liệu.
if (process.env.WORKERS_CI) {
  const id = (process.env.D1_ID || "").trim();
  const config = readFileSync("wrangler.jsonc", "utf8");
  if (config.includes("CHUA-CO-MA")) {
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
      console.error("\nTHIẾU MÃ CƠ SỞ DỮ LIỆU. Trên Cloudflare, mở Worker này, vào Settings, mục Build, thêm biến D1_ID với giá trị là Database ID, rồi build lại.\n");
      process.exit(1);
    }
    writeFileSync("wrangler.jsonc", config.replace("CHUA-CO-MA", id));
  }
}
const tmp = mkdtempSync(join(tmpdir(), "kgl-build-"));
try {
  execFileSync(process.execPath, ["node_modules/tailwindcss/lib/cli.js", "-i", "src/ui/in.css", "-o", join(tmp, "out.css"), "--minify", "-c", "tailwind.config.cjs"], { stdio: ["ignore", "ignore", "pipe"] });
  const css = readFileSync(join(tmp, "out.css"), "utf8");
  const bundle = await esbuild.build({ entryPoints: ["src/ui/main.jsx"], bundle: true, minify: true, charset: "utf8", target: ["es2020", "safari15"], define: { "process.env.NODE_ENV": '"production"' }, write: false, logLevel: "warning" });
  const js = bundle.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
  // Khung cảnh 2.5D của Đặt Boom, BitParty và Võ Đài Loạn Đả chung một tệp riêng (vo-canh.js kéo theo bit-canh.js và boom-canh.js), chỉ người chơi ba game đó mới tải.
  const boom = (await esbuild.build({ entryPoints: ["src/ui/vo-canh.js"], bundle: true, minify: true, charset: "utf8", target: ["es2020", "safari15"], format: "iife", legalComments: "none", write: false, logLevel: "warning" })).outputFiles[0].text;
  const boomFile = `boom-${createHash("sha256").update(boom).digest("hex").slice(0, 12)}.js`;

  // Mã bản game: đổi mỗi khi giao diện, luật chơi hoặc nền online đổi. Trang cũ thấy mã khác thì tự tải lại.
  const hash = createHash("sha256").update(js).update(css).update(boomFile);
  const tables = readdirSync("migrations").filter((f) => f.endsWith(".sql")).sort().map((name) => [name, statements(readFileSync(join("migrations", name), "utf8"))]);
  tryTables(tables);
  hash.update(JSON.stringify(tables));
  for (const dir of ["src/game", "src/online"]) for (const f of readdirSync(dir).sort()) if (f !== "build.js") hash.update(readFileSync(join(dir, f)));
  const build = hash.digest("hex").slice(0, 12);
  writeFileSync("src/online/build.js", `// Tự sinh khi đóng gói, đừng sửa.\nexport const BUILD = "${build}";\nexport const TABLES = ${JSON.stringify(tables, null, 1)};\n`);

  const page = (online) => `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><title>Kẻ Gian Lận</title>
<meta name="description" content="Game tiệc tùng online tiếng Việt: mỗi người một từ khóa bí mật, tìm ra kẻ cầm từ khác.">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#090D16"><meta name="color-scheme" content="dark">${online ? `
<link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black"><meta name="apple-mobile-web-app-title" content="Kẻ Gian Lận">` : ""}
<style>${css}html,body{height:100%;margin:0;background:#090D16;overflow:hidden}</style></head>
<body><div id="root"></div><script>window.KGL_MUSIC="nhac/mo-dau.mp3";window.KGL_BOOM_SRC="${online ? "/" : ""}${boomFile}"${online ? `;window.KGL_API="/api";window.KGL_BUILD="${build}"` : ""}</script><script>${js}</script></body></html>`;
  rmSync("public", { recursive: true, force: true });
  mkdirSync("public/nhac", { recursive: true });
  cpSync("nhac", "public/nhac", { recursive: true });
  cpSync("icon", "public", { recursive: true }); // các tệp icon phải nằm ngay ngoài cùng, trình duyệt tự tìm ở đó
  writeFileSync("public/index.html", page(true));
  writeFileSync(join("public", boomFile), boom);
  writeFileSync("public/_headers", `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Content-Security-Policy: frame-ancestors 'none'
/nhac/*
  Cache-Control: public, max-age=604800
/boom-*
  Cache-Control: public, max-age=31536000, immutable
`);
  // Bản chỉ để xem giao diện, không có máy chủ.
  if (process.argv.includes("--xem")) { mkdirSync("xem", { recursive: true }); writeFileSync("xem/index.html", page(false)); writeFileSync(join("xem", boomFile), boom); cpSync("nhac", "xem/nhac", { recursive: true }); cpSync("icon", "xem", { recursive: true }); }
  console.log(`Đã đóng gói bản ${build}.`);
  // Trên Cloudflare: luật chơi hỏng thì dừng, bản đang chạy vẫn giữ nguyên.
  if (process.env.WORKERS_CI) for (const t of ["luat", "ma-soi", "hoa-si", "boom", "boom-trum", "boom-mang", "bit", "vo"]) execFileSync(process.execPath, [`tests/${t}.mjs`], { stdio: "inherit", env: { ...process.env, LUAT: "1" } });
} finally { rmSync(tmp, { recursive: true, force: true }); }
