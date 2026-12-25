/** Phòng chơi trên máy chủ thật (wrangler dev): nối, chơi, rớt mạng, trùng, đuổi, đóng phòng, cộng điểm. */
const BASE = process.env.KGL_URL || "http://localhost:8787";
let bad = 0;
export const ok = (c, t) => { console.log(c ? "  ĐẠT " : "  HỎNG", t); if (!c) bad++; };
export const nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
export const PAIR = { topic: "Đồ uống", civilianWord: "Trà sữa", impostorWord: "Cà phê" };
export async function api(method, path, body, cookie = "") {
  const r = await fetch(`${BASE}/api${path}`, { method, headers: { "Content-Type": "application/json", origin: BASE, cookie }, body: body && JSON.stringify(body) });
  return { status: r.status, cookie: (r.headers.get("set-cookie") || "").split(";")[0], ...(await r.json()) };
}
export const open = async (settings = {}) => (await api("POST", "/rooms", { settings })).code;
export class Bot {
  constructor(code, name, { cookie = "", seat = crypto.randomUUID(), hello = true } = {}) {
    Object.assign(this, { code, name, cookie, seat, n: 0, got: [], raw: "", photos: {} });
    if (hello !== null) this.connect(hello);
  }
  connect(hello = true) {
    this.closed = false; this.id = null;
    const ws = new WebSocket(`${BASE.replace("http", "ws")}/api/room?code=${this.code}`, { headers: { origin: BASE, cookie: this.cookie } });
    this.ws = ws;
    ws.onopen = () => { if (hello) this.send({ t: "HELLO", seat: this.seat, name: this.name, avatar: 1 }); };
    ws.onclose = (e) => { this.closed = e.code || 1; };
    ws.onerror = () => {};
    ws.onmessage = ({ data }) => {
      this.raw += data;
      if (data === "pong") { this.pong = true; return; }
      const m = JSON.parse(data); this.got.push(m);
      if (m.t === "WELCOME") { this.id = m.id; this.n = m.seq; this.build = m.build; }
      if (m.t === "STATE") { this.v = m.v; this.me = m.me; }
      if (m.t === "PHOTO") this.photos[m.k] = m.data;
    };
  }
  send(m) { this.ws.send(JSON.stringify(m)); }
  act(type, data) { this.send({ t: "ACT", n: ++this.n, type, data }); }
  async until(f, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (f(this)) return true; await nap(25); } return false; }
  get host() { return this.v?.players.find((p) => p.id === this.id)?.host; }
  last(t) { return this.got.filter((m) => m.t === t).at(-1); }
}
export async function table(n, opt = {}) {
  const code = await open(opt.settings);
  const all = [];
  for (let i = 0; i < n; i++) { const b = new Bot(code, `Bạn ${i}`, { cookie: opt.cookies?.[i] }); await b.until((x) => x.v); all.push(b); }
  await all[0].until((x) => x.v.players.length === n);
  return { code, all };
}
/** Chơi hết ván: bầu người có từ khác. */
export async function play(all) {
  await all[0].until((b) => b.v.phase === "ROLE_REVEAL");
  await nap(100);
  all.forEach((b) => b.act("READY"));
  const by = (id) => all.find((b) => b.id === id);
  for (let i = 0; i < 400 && all[0].v.phase !== "END_GAME"; i++) {
    const v = all[0].v;
    if (v.phase === "DISCUSSION") { if (v.turn < v.order.length) by(v.order[v.turn]).act("END_TURN", "ngọt"); else all[0].act("EMERGENCY"); }
    else if (v.phase === "VOTING") { const cheat = all.find((b) => b.me.word === PAIR.impostorWord); all.forEach((b) => b.act("VOTE", b === cheat ? null : cheat.id)); await all[0].until((b) => b.v.phase !== "VOTING", 60000); }
    else if (v.phase === "COMEBACK") all.find((b) => b.id === v.players.find((p) => p.inGame && p.role === "cheat")?.id)?.act("GUESS", "nước lọc");
    await nap(60);
  }
}
const tests = {
  async "vào phòng và giữ bí mật"() {
    const { all } = await table(4, { settings: { voteSec: 15, waves: 1, minutes: 1 } });
    ok(all[0].host && !all[1].host, "người tạo làm chủ phòng");
    ok(all[1].v.settings.voteSec === 15 && all[1].v.settings.waves === 1, "cài đặt lúc tạo phòng được giữ");
    all[1].act("DEAL", PAIR); all[1].act("KICK", all[0].id); all[1].act("SETTINGS", { minutes: 8 }); await nap(300);
    ok(all[0].v.phase === "LOBBY" && all[0].v.players.length === 4 && all[0].v.settings.minutes === 1, "người thường không ra lệnh chủ phòng được");
    all[0].act("DEAL", PAIR);
    await Promise.all(all.map((b) => b.until((x) => x.me?.word)));
    const words = all.map((b) => b.me.word);
    ok(words.filter((w) => w === PAIR.impostorWord).length === 1 && words.every(Boolean), "mỗi người một từ, đúng một kẻ gian");
    ok(all.every((b) => !b.raw.includes(b.me.word === PAIR.civilianWord ? PAIR.impostorWord : PAIR.civilianWord)), "không máy nào nhận được từ của phe kia");
    const again = JSON.stringify({ t: "ACT", n: all[0].n + 1, type: "CHAT", data: "một lần" });
    all.forEach((b) => b.act("READY"));
    await all[0].until((b) => b.v.phase === "DISCUSSION");
    all[0].ws.send(again.replace(/"n":\d+/, `"n":${++all[0].n}`)); all[0].ws.send(again.replace(/"n":\d+/, `"n":${all[0].n}`)); await nap(400);
    ok(all[1].v.chat.filter((c) => c.text === "một lần").length === 1, "gửi trùng chỉ tính một lần");
    const [a] = all; const { id, seat } = a; const word = a.me.word;
    a.ws.close(); await all[1].until((b) => !b.v.players.find((p) => p.id === id).connected);
    ok(!all[1].v.players.find((p) => p.id === id).connected, "người khác thấy ai vừa mất mạng");
    a.connect(); await a.until((x) => x.id && x.me); 
    ok(a.id === id && a.me.word === word && a.seat === seat, "nối lại về đúng chỗ, đúng từ khóa");
    const dup = new Bot(a.code, "x", { seat }); await dup.until((x) => x.v); await nap(200);
    ok(dup.id === id && a.last("REJECT") && a.closed, "mở hai cửa sổ: chỉ giữ cửa sổ mới");
    all[0] = dup;
    all[2].ws.send("{hỏng"); all[2].ws.send("[]"); all[2].send({ t: "ACT", n: "x" }); all[2].act("CHAT", { a: 1 }); all[2].ws.send("ping"); await nap(200);
    ok(all[2].pong && !all[2].closed, "gói tin rác không làm hỏng phòng");
    const spy = new Bot(a.code, "lạ", { hello: false }); await nap(300); spy.act("CHAT", "hi"); await nap(200);
    ok(!spy.raw, "chưa vào phòng thì không nhận được gì");
    for (let i = 0; i < 60; i++) spy.ws.send("{}"); await spy.until((x) => x.closed);
    ok(spy.closed, "gửi dồn dập thì bị ngắt");
  },
  async "chủ phòng rời, rớt, đuổi, trao quyền, đóng phòng"() {
    const { code, all: [a, b, c, d] } = await table(4);
    a.act("CROWN", c.id); await c.until((x) => x.host); ok(c.host && !b.host, "trao quyền chủ phòng");
    c.act("KICK", d.id); await d.until((x) => x.closed); ok(d.last("REJECT")?.why.includes("mời bạn ra"), "đuổi khỏi phòng");
    d.connect(); await d.until((x) => x.closed); ok(!d.id, "người bị đuổi không vào lại bằng chỗ cũ");
    c.send({ t: "LEAVE" }); await a.until((x) => x.host); ok(a.host && a.v.players.length === 2, "chủ phòng rời: người kế lên thay ngay");
    a.ws.close(); const t = Date.now(); await b.until((x) => x.host, 40000); ok(b.host, `chủ phòng rớt mạng: người khác lên thay sau ${Math.round((Date.now() - t) / 1000)} giây`);
    b.act("CLOSE"); await b.until((x) => x.closed); await nap(200);
    const e = new Bot(code, "muộn"); await e.until((x) => x.closed); ok(e.last("REJECT")?.gone, "phòng đã đóng thì báo rõ");
    ok(!(await api("GET", "/rooms")).rows.some((r) => r.code === code), "phòng đã đóng không còn trong Tìm phòng");
  },
  async "tìm phòng, phòng đầy, phòng riêng"() {
    const { code, all } = await table(12);
    await nap(300);
    const row = (await api("GET", "/rooms")).rows.find((r) => r.code === code);
    ok(row?.n === 12 && row.host === "Bạn 0" && !JSON.stringify(row).includes("seat"), "phòng công khai hiện trong Tìm phòng");
    const x = new Bot(code, "thừa"); await x.until((y) => y.closed); ok(/đủ người/.test(x.last("REJECT")?.why), "phòng đủ 12 người thì từ chối");
    all[0].act("SETTINGS", { open: false }); await nap(400);
    ok(!(await api("GET", "/rooms")).rows.some((r) => r.code === code), "chuyển thành phòng riêng thì ẩn khỏi danh sách");
    all.forEach((b) => b.ws.close()); await nap(500);
    const back = new Bot(code, all[3].name, { seat: all[3].seat }); await back.until((y) => y.v); ok(back.id === all[3].id, "cả phòng rớt mạng rồi quay lại vẫn còn phòng");
  },
  async "tài khoản, ảnh và điểm"() {
    const key = "ab".repeat(32); const photo = `data:image/jpeg;base64,${"A".repeat(20000)}`;
    const names = [0, 1].map((i) => `t${Date.now().toString(36)}${i}`);
    const us = []; for (const user of names) us.push(await api("POST", "/register", { user, key, name: "Nam", avatar: 2 }));
    await api("PUT", "/me", { name: "Nam Ảnh", avatar: 2, photo }, us[0].cookie);
    const { all } = await table(4, { settings: { voteSec: 15, waves: 1, minutes: 1, white: false }, cookies: [us[0].cookie, us[1].cookie, "", ""] });
    ok(all[2].v.players[0].name === "Nam Ảnh", "tên tài khoản lấy từ máy chủ, không theo máy gửi lên");
    await all[2].until((b) => Object.keys(b.photos).length); ok(Object.values(all[2].photos)[0] === photo, "ảnh đại diện tới máy khác");
    all[0].act("DEAL", PAIR); await play(all);
    ok(all[0].v.phase === "END_GAME", "chơi hết ván");
    await all[0].until((b) => b.last("SCORE")); await nap(300);
    const mine = all[0].v.players.find((p) => p.id === all[0].id);
    const me = await api("GET", "/me", null, us[0].cookie);
    ok(me.points === mine.gain && me.games === 1 && me.wins === (mine.won ? 1 : 0), `điểm vào bảng xếp hạng do máy chủ tự ghi (${me.points} điểm)`);
    ok(all[0].last("SCORE").points === me.points && !all[2].last("SCORE"), "báo điểm mới cho đúng người");
    ok(all[2].got.filter((m) => m.t === "PHOTO").length === 1, "ảnh chỉ gửi một lần cho mỗi máy");
    ok((await api("POST", "/game", { game: "x", rows: [] }, us[0].cookie)).status === 404, "không còn cửa nào để máy người chơi tự báo điểm");
    all[0].ws.close(); await nap(200);
    const other = new Bot(all[0].code, "x", { cookie: us[0].cookie }); await other.until((b) => b.v); ok(other.id === all[0].id, "đổi sang máy khác, cùng tài khoản thì về lại chỗ cũ");
  },
  async "kết nối chết và phòng đang ngủ"() {
    const { all: [a, b, c] } = await table(3);
    a.act("DEAL", PAIR); await c.until((x) => x.me?.word);
    // a và b vẫn hỏi thăm máy chủ như trang thật, c im lặng như máy bị rút mạng.
    const beat = setInterval(() => { a.ws.send("ping"); b.ws.send("ping"); }, 12000);
    [a, b, c].forEach((x) => x.act("READY"));
    await c.until((x) => x.closed, 75000); await nap(300);
    const v = a.v.players; ok(c.closed && !v.find((p) => p.id === c.id).connected && v.filter((p) => p.connected).length === 2 && !a.closed, "máy im lặng quá lâu bị coi là rớt, máy còn hỏi thăm thì không");
    ok(await a.until((x) => x.v.clues.length === 1, 30000), "cả phòng ngồi im: máy chủ vẫn tự chuyển lượt khi hết 60 giây");
    clearInterval(beat);
  },
  async "AI trên máy chủ nghĩ từ"() {
    const { all: [a, b, c] } = await table(3);
    b.act("THINK", ""); await nap(300); ok(!a.v.busy, "người thường không gọi AI được");
    a.act("THINK", "cham"); a.act("THINK", "cham"); await b.until((x) => x.v.busy);
    ok(b.v.thinking && ![a, b, c].some((x) => /Lành|Gian\d/.test(x.raw)), "trong lúc AI nghĩ không máy nào biết từ, kể cả chủ phòng");
    a.send({ t: "LEAVE" }); await b.until((x) => x.host); const d = new Bot(b.code, "Bốn"); await d.until((x) => x.v);
    await Promise.all([b, c, d].map((x) => x.until((y) => y.me?.word)));
    ok([b, c, d].filter((x) => x.me.word.startsWith("Gian")).length === 1, "chủ phòng rời lúc AI đang nghĩ: ván vẫn bắt đầu, không cần key");
    ok([b, c, d].every((x) => !x.raw.includes(x.me.word.startsWith("Gian") ? "Lành" : "Gian")), "mỗi máy chỉ nhận từ của mình");
    const t = await table(3); t.all[0].act("THINK", "doi model"); await t.all[1].until((x) => x.me?.word); ok(t.all[1].v.phase === "ROLE_REVEAL", "model chính bận thì tự chuyển model khác");
    const u = await table(3); u.all[0].act("THINK", "hong"); await u.all[0].until((x) => x.v.error); ok(u.all[0].v.needKey && !u.all[0].v.busy && u.all[0].v.phase === "LOBBY", "AI hỏng hẳn: báo lỗi, cho dùng key riêng");
    u.all[0].act("BUSY", { on: true }); u.all[0].act("DEAL", PAIR); await u.all[1].until((x) => x.me?.word); ok(u.all[1].v.phase === "ROLE_REVEAL", "key riêng của chủ phòng vẫn dùng được");
  },
  async "nguồn lạ"() {
    const code = await open();
    const r = await new Promise((go) => { const w = new WebSocket(`${BASE.replace("http", "ws")}/api/room?code=${code}`, { headers: { origin: "https://xau.example" } }); w.onopen = () => go("open"); w.onerror = () => go("no"); });
    ok(r === "no", "trang web khác không mở được kết nối vào phòng");
    const s = new Bot("ZZZZZ", "x"); await s.until((x) => x.closed); ok(s.last("REJECT")?.gone, "mã phòng không có thì báo rõ");
  },
};
if (import.meta.url === `file://${process.argv[1]}`) {
  const t0 = Date.now();
  await Promise.all(Object.entries(tests).map(async ([name, run]) => { try { await run(); console.log(`— ${name}`); } catch (e) { bad++; console.log("  HỎNG", name, e); } }));
  console.log(bad ? `HỎNG ${bad}` : "ĐẠT phòng chơi", `${Math.round((Date.now() - t0) / 1000)} giây`);
  process.exit(bad ? 1 : 0);
}
