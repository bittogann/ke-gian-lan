/** Chơi nhanh: chọn đúng phòng, không vào phòng riêng, phòng đang chơi, phòng có người đã chặn nhau; bấm cùng lúc thì gặp nhau. */
import { Bot, PAIR, api, nap, open, table } from "./phong.mjs";

let bad = 0;
const ok = (c, t) => { console.log(c ? "  ĐẠT " : "  HỎNG", t); if (!c) bad++; };
const quick = (cookie = "", skip = []) => api("POST", "/quick", { skip }, cookie);
const leave = async (...bots) => { bots.forEach((b) => b.send({ t: "LEAVE" })); await nap(400); };
const X = Date.now().toString(36).slice(-6);
const signUp = (n) => api("POST", "/register", { user: `cn${n}${X}`, key: `${n}`.repeat(64), name: `Cn ${n}` });

const one = await quick(); ok(one.made && one.code.length === 5, "chưa có phòng nào: mở phòng mới");
const a = new Bot(one.code, "An"); await a.until((x) => x.v); ok(a.host && a.v.settings.open, "người đầu tiên làm chủ một phòng công khai");
await nap(300); const two = await quick(); ok(two.code === one.code && !two.made, "người bấm sau vào cùng phòng");
ok((await quick("", [one.code])).code !== one.code, "phòng vừa rời thì không bị xếp lại vào");
a.act("SETTINGS", { open: false }); await nap(400); const three = await quick(); ok(three.code !== one.code, "chủ phòng chuyển thành phòng riêng thì không ai lạc vào");
await leave(a);
const priv = await table(3, { settings: { open: false } }); const seen = await Promise.all(Array.from({ length: 5 }, () => quick())); ok(seen.every((r) => r.code !== priv.code), "không bao giờ vào phòng riêng"); await leave(...priv.all);

const small = await table(2); const big = await table(4); await nap(300); ok((await quick()).code === big.code, "ưu tiên phòng đông hơn, vì sắp đủ người");
big.all[0].act("DEAL", PAIR); await big.all[0].until((x) => x.v.phase === "ROLE_REVEAL"); await nap(300); ok((await quick()).code === small.code, "phòng đang chơi thì bỏ qua");
await leave(...big.all, ...small.all);

const [A, B, C] = [await signUp(1), await signUp(2), await signUp(3)];
const code = await open(); const h = new Bot(code, "x", { cookie: A.cookie }); await h.until((x) => x.v); await nap(300);
await api("POST", "/friends/act", { id: A.id, action: "block" }, B.cookie); ok((await quick(B.cookie)).code !== code, "không vào phòng của người mình đã chặn");
await api("POST", "/friends/act", { id: C.id, action: "block" }, A.cookie); ok((await quick(C.cookie)).code !== code, "không vào phòng của người đã chặn mình"); ok((await quick()).code === code, "người khác vẫn vào được");
await api("POST", "/friends/act", { id: A.id, action: "unblock" }, B.cookie); const k = new Bot(code, "x", { cookie: B.cookie }); await k.until((x) => x.v); h.act("KICK", k.id); await k.until((x) => x.closed); await nap(200); ok((await quick(B.cookie)).code !== code, "bị mời ra rồi thì không quay lại phòng đó");
h.ws.close(); await nap(500); ok((await quick()).code !== code, "phòng không còn ai thì bỏ qua"); 

// Nhiều người bấm cùng lúc khi chưa có phòng nào đang chờ
const rooms = (await api("GET", "/rooms")).rows.map((r) => r.code);
const crowd = await Promise.all(Array.from({ length: 8 }, async (_, i) => { const r = await quick("", rooms); const b = new Bot(r.code, `Đông ${i}`); await b.until((x) => x.v || x.closed); return r.code; }));
const sizes = Object.values(Object.groupBy(crowd, (c) => c)).map((l) => l.length); console.log("     tám người bấm cùng lúc chia thành các phòng:", sizes.join(", "));
ok(Math.max(...sizes) >= 6, "bấm cùng lúc vẫn gặp nhau, không mỗi người một phòng");
console.log(bad ? `HỎNG ${bad}` : "ĐẠT chơi nhanh");
process.exit(bad ? 1 : 0);
