/** Cập nhật code và khởi động lại máy chủ ngay giữa ván: không mất phòng, không mất tài khoản, trang cũ tự lên bản mới. */
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { bad, browser, clues, errors, nap, ok, room, serve, start, state, tap, until } from "./may.mjs";

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "kgl-cn-"));
for (const f of ["src", "tests", "nhac", "icon", "migrations", "scripts", "wrangler.jsonc", "package.json", "tailwind.config.cjs"]) cpSync(join(root, f), join(dir, f), { recursive: true });
symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
const build = () => execFileSync(process.execPath, ["scripts/build.mjs"], { cwd: dir, encoding: "utf8" });
const edit = (f, a, z) => { const p = join(dir, f); const s = readFileSync(p, "utf8"); if (!s.includes(a)) throw new Error(`không thấy "${a}"`); writeFileSync(p, s.replace(a, z)); };
const port = 8793;
build();
let srv = await serve(dir, port, join(dir, "data"));
const b = await browser();
try {
  const reg = await fetch(`${srv.url}/api/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ user: "giulai", key: "ab".repeat(32), name: "Giữ Lại", avatar: 3 }) });
  ok(reg.ok, "tạo một tài khoản trước khi cập nhật");
  const all = await room(b, srv.url, ["An", "Bình"], { store: { waves: 3, minutes: 5 } });
  const [h, a, x] = all;
  await start(h, all);
  const before = await Promise.all(all.map(state));
  const page0 = await a.evaluate(() => window.KGL_BUILD);

  // 1. Máy chủ chết hẳn rồi chạy lại, cùng bản
  await srv.stop(); await a.getByText("Đang nối lại phòng").waitFor(); ok(1, "máy chủ dừng: máy chơi báo đang nối lại");
  srv = await serve(dir, port, join(dir, "data"));
  await Promise.all(all.map((p) => p.getByText("Đang nối lại phòng").waitFor({ state: "detached" })));
  await until(async () => (await state(h)).v.players.every((p) => p.connected));
  const mid = await Promise.all(all.map(state));
  ok(mid.every((s, i) => s.me.word === before[i].me.word && s.v.gid === before[i].v.gid && s.v.phase === "DISCUSSION") && mid[0].v.players.length === 3, "chạy lại: đúng ván cũ, đúng từ, đủ người");

  // 2. Bản mới đổi giao diện
  await srv.stop(); edit("src/ui/KeGianLan.jsx", "Nhắn với cả bàn", "Nhắn cho cả bàn (bản mới)"); build();
  srv = await serve(dir, port, join(dir, "data"));
  const fresh = await until(async () => (await Promise.all(all.map((p) => p.evaluate(() => window.KGL_BUILD).catch(() => page0)))).filter((v) => v !== page0).length >= 2, 25000);
  ok(fresh, "trang đang mở tự lên bản mới, trừ người đang tới lượt");
  await nap(1500); const [s1, s2, s3] = await Promise.all(all.map(state));
  ok([s1, s2, s3].every((s, i) => s.me.word === before[i].me.word && s.v.gid === before[i].v.gid), "lên bản mới vẫn đúng ván, đúng từ");
  await clues(all); ok((await state(h)).v.clues.length >= 3, "ván chơi tiếp bình thường sau khi cập nhật");
  ok(await until(async () => (await Promise.all(all.map((p) => p.evaluate(() => window.KGL_BUILD)))).every((v) => v !== page0), 8000), "người đang tới lượt lên bản mới sau khi nói xong");

  // 3. Bản mới đổi cấu trúc ván
  await srv.stop(); edit("src/game/engine.js", "const SCHEMA = 1;", "const SCHEMA = 2;"); writeFileSync(join(dir, "migrations", "0999_thu.sql"), "-- thử\nALTER TABLE users ADD COLUMN thu INTEGER NOT NULL DEFAULT 7;\nCREATE TABLE thu (a INTEGER);\n"); build();
  srv = await serve(dir, port, join(dir, "data"));
  await Promise.all([a, x].map((p) => p.getByText("Chờ chủ phòng").waitFor({ timeout: 25000 })));
  await until(async () => (await state(a).catch(() => null))?.v); const s = await state(a); ok(s.v.phase === "LOBBY" && s.v.players.length === 3 && s.v.settings.waves === 3 && s.v.players[0].host, "đổi cấu trúc ván: phòng về phòng chờ, giữ người và cài đặt");
  await start(h, all); ok(1, "bắt đầu ván mới được ngay");

  const login = await fetch(`${srv.url}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ user: "giulai", key: "ab".repeat(32) }) }).then((r) => r.json());
  ok(login.name === "Giữ Lại", "tài khoản còn nguyên sau ba lần cập nhật");
  const d1 = join(dir, "data", "v3", "d1", "miniflare-D1DatabaseObject");
  const rows = readdirSync(d1).filter((f) => f.endsWith(".sqlite")).map((f) => { const db = new DatabaseSync(join(d1, f), { readOnly: true }); try { return db.prepare("SELECT u.name, u.thu, (SELECT COUNT(*) FROM d1_migrations WHERE name = '0999_thu.sql') AS n FROM users u").all(); } catch { return []; } finally { db.close(); } }).flat();
  ok(rows.length === 1 && rows[0].thu === 7 && rows[0].n === 1, "bản mới có thêm bảng: máy chủ tự thêm đúng một lần, dữ liệu cũ còn nguyên");
  await tap(a, "Cài đặt"); await tap(a, /Rời/); await tap(a, "Rời đi");
} catch (e) { ok(false, e.message.slice(0, 400)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/kgl-cn-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close(); await srv.stop(); rmSync(dir, { recursive: true, force: true });
console.log(bad ? `HỎNG ${bad}` : "ĐẠT cập nhật giữa ván");
process.exit(bad ? 1 : 0);
