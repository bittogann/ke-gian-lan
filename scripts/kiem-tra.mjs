/** Kiểm tra một máy chủ đang chạy: trang game, phòng, kết nối, tìm phòng. Dùng sau mỗi lần deploy.  node scripts/kiem-tra.mjs https://dia-chi */
const base = (process.argv[2] || "").replace(/\/+$/, "");
if (!/^https?:\/\//.test(base)) { console.error("Cần địa chỉ, ví dụ: npm run check -- https://ke-gian-lan.ten-cua-ban.workers.dev"); process.exit(1); }
const step = async (name, run) => { try { const note = await run(); console.log(`  ĐẠT   ${name}${note ? `: ${note}` : ""}`); } catch (e) { console.log(`  HỎNG  ${name}: ${e.message}`); process.exitCode = 1; } };
const need = (c, why) => { if (!c) throw new Error(why); };
const call = async (method, path, body) => { const r = await fetch(`${base}/api${path}`, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) }); need(r.ok, `lỗi ${r.status}`); return r.json(); };
const sit = (code, name) => new Promise((done, no) => {
  const ws = new WebSocket(`${base.replace(/^http/, "ws")}/api/room?code=${code}`, { headers: { origin: base } });
  const me = { ws, at: 0 };
  setTimeout(() => no(new Error("quá 15 giây không vào được phòng")), 15000).unref();
  ws.onerror = () => no(new Error("không mở được kết nối"));
  ws.onopen = () => ws.send(JSON.stringify({ t: "HELLO", seat: crypto.randomUUID(), name, avatar: 1 }));
  ws.onmessage = ({ data }) => { if (data === "pong") { me.pong?.(); return; } const m = JSON.parse(data); if (m.t === "STATE") { me.v = m.v; done(me); } };
});

console.log(`Kiểm tra ${base}`);
await step("trang game", async () => { const html = await (await fetch(base)).text(); const { build } = await call("GET", "/build"); need(html.includes(`KGL_BUILD="${build}"`), "trang và máy chủ không cùng bản, đợi một phút rồi thử lại"); return `bản ${build}`; });
await step("nhạc", async () => { need((await fetch(`${base}/nhac/van-1.mp3`, { method: "HEAD" })).ok, "không thấy tệp nhạc"); });
await step("icon", async () => { for (const f of ["favicon.ico", "icon.svg", "apple-touch-icon.png", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-512-tron.png", "the-bitparty.webp", "the-vodai.webp", "vo-gay.webp"]) need((await fetch(`${base}/${f}`, { method: "HEAD" })).ok, `không thấy ${f}`); });
await step("cơ sở dữ liệu", async () => { await call("GET", "/top"); });
await step("phòng chơi", async () => {
  const { code } = await call("POST", "/rooms", { settings: { open: false } });
  const a = await sit(code, "Thử Một");
  const b = await sit(code, "Thử Hai");
  for (let i = 0; i < 50 && a.v.players.length < 2; i++) await new Promise((r) => { setTimeout(r, 100); });
  need(a.v.players.length === 2, "hai máy không thấy nhau");
  const t = performance.now(); const pong = new Promise((r) => { a.pong = r; }); a.ws.send("ping"); await pong;
  a.ws.send(JSON.stringify({ t: "ACT", n: 1, type: "CLOSE" })); b.ws.close();
  return `hai máy thấy nhau, một vòng đi về ${Math.round(performance.now() - t)} ms`;
});
