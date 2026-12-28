/** Dựng máy chủ thử và các máy người chơi giả bằng trình duyệt thật. */
import { spawn } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

export let bad = 0;
export const ok = (c, t) => { console.log(c ? "  ĐẠT " : "  HỎNG", t); if (!c) bad++; };
export const nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
export const errors = [];

/** Máy chủ riêng cho một bài thử, dữ liệu để ở thư mục riêng. */
export async function serve(dir, port, data, more = []) {
  const config = `wrangler.thu-${port}.jsonc`; // mỗi máy chủ thử một tệp, để không làm nhau khởi động lại
  const real = readFileSync(join(dir, "wrangler.jsonc"), "utf8");
  writeFileSync(join(dir, config), real.replace("src/online/worker.js", "tests/worker-thu.js").replace(/^\s*"ai":.*\n/m, ""));
  const child = spawn("npx", ["wrangler", "dev", "-c", config, "--port", String(port), "--inspector-port", String(port + 1000), "--persist-to", data, ...more], { cwd: dir, stdio: "ignore", detached: true });
  const url = `http://localhost:${port}`;
  for (let i = 0; i < 80; i++) { if (await fetch(`${url}/api/build`).then((r) => r.ok, () => false)) break; await nap(250); }
  return { url, async stop() { process.kill(-child.pid, "SIGKILL"); rmSync(join(dir, config), { force: true }); await nap(500); } };
}

let k = 0;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
export const browser = () => chromium.launch({ executablePath: process.env.CHROMIUM || (process.platform === "linux" ? "/opt/pw-browsers/chromium" : undefined) });
export async function device(b, url, name, { code = "", width = 375, height = 667, store = {}, slow = 0, account = false, touch = false } = {}) {
  const c = await b.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  await c.addInitScript((set) => {
    localStorage["kgl:acct"] ??= '"guest"';
    Object.entries(set).forEach(([key, v]) => { localStorage[`kgl:${key}`] ??= JSON.stringify(v); });
    setInterval(() => document.querySelector("[data-testid=intro]")?.click(), 40);
    // Giữ lại mọi gói tin tới máy này để kiểm tra không lộ bí mật, và cho phép ngắt mạng giả.
    window.__in = []; window.__ws = [];
    const W = window.WebSocket;
    window.WebSocket = class extends W { constructor(...a) { super(...a); if (window.__cut) setTimeout(() => this.close(), 0); window.__ws.push(this); this.addEventListener("message", (e) => window.__in.push(String(e.data))); } };
  }, store);
  await c.route(/groq/, async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
    if (slow) await nap(slow);
    k++;
    return r.fulfill({ headers: CORS, body: JSON.stringify({ choices: [{ message: { content: JSON.stringify({ topic: "Đồ dùng", civilianWord: `Lành${k}`, impostorWord: `Gian${k}` }) } }] }) }).catch(() => {});
  });
  const p = await c.newPage();
  p.on("pageerror", (e) => { errors.push(`${name}: ${e.message}`); console.log("  LỖI TRANG", name, e.message); });
  p.setDefaultTimeout(20000);
  await p.goto(`${url}/${code ? `#${code}` : ""}`);
  p.n = name;
  if (account) { // có sẵn tài khoản, đăng nhập rồi
    p.user = await p.evaluate(async (n) => {
      const user = `thu${Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => x.toString(16).padStart(2, "0")).join("")}`;
      const u = await fetch("/api/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ user, key: "ab".repeat(32), name: n, avatar: Math.floor(Math.random() * 12) }) }).then((r) => r.json());
      const put = (k, v) => { localStorage[`kgl:${k}`] = JSON.stringify(v); };
      put("users", { [user]: { cloud: 1 } }); put("who", user); put("acct", "user"); put(`u.${user}.name`, u.name); put(`u.${user}.avatar`, u.avatar); put(`u.${user}.pid`, u.id);
      return user;
    }, name);
    await p.reload();
  }
  if (code) { if (!account) await p.fill("#player-name", name); await tap(p, "Vào phòng"); await p.getByText("Chờ chủ phòng").waitFor(); }
  return p;
}
export const tap = (p, name) => p.getByRole("button", { name }).first().click();
export async function room(b, url, names, opt = {}) {
  const h = await device(b, url, "Chủ", opt);
  await tap(h, "Tạo phòng"); await h.getByTestId(`game-${opt.game || "spy"}`).click(); if (!opt.account) await h.fill("#player-name", "Chủ"); await tap(h, "Mở phòng");
  await h.getByText("chạm để mời").waitFor();
  h.code = await h.getByTestId("code").textContent();
  const rest = [];
  for (const n of names) rest.push(await device(b, url, n, { code: h.code, account: opt.account }));
  return [h, ...rest];
}
export const state = (p) => p.evaluate(() => { const m = window.__in.filter((x) => x.includes('"t":"STATE"')).at(-1); return m ? JSON.parse(m) : null; });
export const saw = (p, t) => p.evaluate((x) => document.body.innerText.includes(x) || window.__in.some((m) => m.includes(x)), t);
export async function start(h, all) {
  await tap(h, "Bắt đầu");
  await Promise.all(all.map((p) => tap(p, "ghi nhớ")));
  await h.getByTestId("board").waitFor();
}
/** Chơi hết lượt gợi ý bằng cách gõ thật trên từng máy. */
export async function clues(all) {
  for (let i = 0; i < 60; i++) {
    const v = (await state(all[0]).catch(() => null))?.v;
    if (!v) { await nap(200); continue; } // trang đang tự tải lại
    if (v.phase !== "DISCUSSION" || v.turn >= v.order.length) return;
    for (const p of all) if (await p.locator("#clue").count()) { await p.fill("#clue", `ý ${i}`).catch(() => {}); await tap(p, "Lên bảng"); break; }
    await nap(120);
  }
}
export async function until(f, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await nap(120); } return false; }
/** Bầu loại một người, mọi máy còn sống cùng bấm. */
export async function vote(all, target) {
  await Promise.all(all.map(async (p) => {
    const me = await state(p);
    if (!(await p.getByText("Ai là kẻ gian?").waitFor({ timeout: 8000 }).then(() => true, () => false))) return;
    if (p.n === target || !me) return;
    const row = p.getByRole("button", { name: new RegExp(`^${target}`) });
    if (await row.count() && await row.first().isEnabled()) { await row.first().click(); await tap(p, `Loại ${target}`).catch(() => {}); }
  }));
}
export const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
