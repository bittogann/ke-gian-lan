/** Tài khoản, xếp hạng, báo cáo, quản trị: gọi thẳng các đường dẫn API trên một máy chủ thử riêng. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bad, ok, serve } from "./may.mjs";

const data = mkdtempSync(join(tmpdir(), "kgl-tk-"));
const ADMIN = "bittogan";
const PASS = "mat-khau-chi-de-thu"; // chỉ có trong bản chạy thử này
const boot = (pass) => serve(process.cwd(), 8795, data, pass ? ["--var", `ADMIN_PASSWORD:${pass}`] : []);
let srv = await boot(PASS);
const K = (c) => c.repeat(64);
const enc = new TextEncoder();
const stretch = async (user, pass) => Buffer.from(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(`kgl|${user}`), iterations: 300000 }, await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]), 256)).toString("hex");
/** Một máy: tự giữ cookie. */
const client = () => {
  const f = async (method, path, body, headers = {}) => {
    const r = await fetch(`${srv.url}/api${path}`, { method, headers: { "content-type": "application/json", cookie: f.cookie, ...headers }, body: method === "GET" ? undefined : JSON.stringify(body || {}) });
    const set = r.headers.get("set-cookie");
    if (set) { f.cookie = set.split(";")[0]; f.raw = set; }
    return { s: r.status, ...(await r.json()) };
  };
  f.cookie = "";
  return f;
};

try {
  const [a, b, d, guest, boss] = [client(), client(), client(), client(), client()];
  let r = await a("POST", "/register", { user: "TestA", key: K("a"), name: "Nguyễn Hoàng Phương Bốn" });
  const A = r;
  ok(r.s === 200 && r.user === "testa" && r.name === "Nguyễn Hoàng Phương" && !r.hash && !r.salt && r.admin === false, "đăng ký: tên cắt còn 3 từ, không lộ mật khẩu đã băm");
  ok(/HttpOnly; Secure; SameSite=Strict/.test(a.raw), "cookie đăng nhập được khóa chặt");
  ok((await b("POST", "/register", { user: "testa", key: K("b") })).s === 409, "trùng tên đăng nhập bị chặn");
  const B = await b("POST", "/register", { user: "testb", key: K("b"), name: "Bình" });
  await d("POST", "/register", { user: "testc", key: K("c") });
  ok((await b("POST", "/register", { user: "x y", key: K("b") })).s === 400 && (await b("POST", "/register", { user: "xyz1", key: "matkhau" })).s === 400, "dữ liệu sai bị chặn");
  ok((await a("PUT", "/me", { name: "A", avatar: 3, photo: "data:text/html;base64,AAAA" })).s === 400, "ảnh lạ bị chặn");
  ok((await a("PUT", "/me", { name: "An", avatar: 3, photo: `data:image/jpeg;base64,${"A".repeat(31000)}` })).photo.length > 31000, "ảnh hợp lệ được lưu");
  ok((await a("PUT", "/me", { name: "x" }, { origin: "https://xau.example" })).s === 403 && (await guest("PUT", "/me", { name: "x" })).s === 401, "trang lạ và người chưa đăng nhập bị chặn");
  r = await a("PUT", "/me", { name: "An", avatar: 0, admin: 1, points: 999 }); ok(r.admin === false && r.points === 0, "không tự cộng điểm hay tự phong quản trị được");
  ok((await a("PUT", "/me", { name: "địt", avatar: 0 })).s === 400, "tên tục bị chặn");
  r = await a("GET", "/top"); ok(!JSON.stringify(r.rows).includes("testa") && r.rows.every((x) => !x.user && !x.photo), "bảng xếp hạng không lộ tên đăng nhập và ảnh");
  ok((await guest("GET", "/top?by=games")).me === null, "khách xem được bảng xếp hạng");

  const a2 = client();
  ok((await a2("POST", "/login", { user: "testa", key: K("a") })).id === A.id, "đăng nhập ở máy khác thấy đúng hồ sơ");
  ok((await a("POST", "/password", { old: K("b"), key: K("d") })).s === 401 && (await a("POST", "/password", { old: K("a"), key: K("d") })).s === 200, "đổi mật khẩu cần mật khẩu cũ");
  ok((await a2("GET", "/me")).s === 401 && (await a("GET", "/me")).s === 200, "đổi mật khẩu thì máy khác bị đăng xuất");
  const old = d.cookie; await d("POST", "/logout"); d.cookie = old; ok((await d("GET", "/me")).s === 401, "đăng xuất thì phiên cũ hết tác dụng");
  for (let i = 0; i < 11; i++) r = await a2("POST", "/login", { user: "testc", key: K("e") }); // eslint-disable-line no-await-in-loop
  ok(r.s === 429, "dò mật khẩu bị chặn sau 10 lần");
  ok((await guest("GET", "/nope")).s === 404 && (await a("POST", "/login", "'")).s === 400, "đường dẫn và dữ liệu lạ không làm sập máy chủ");

  // Không ai dùng hết lượt AI miễn phí của cả ngày
  process.env.KGL_URL = srv.url;
  const { table } = await import("./phong.mjs");
  const { all: [h] } = await table(3);
  for (let i = 0; i < 30; i++) { const n = h.got.length; h.act("THINK", "hong"); await h.until((x) => x.got.slice(n).some((m) => m.t === "STATE" && !m.v.busy && m.v.error)); }
  h.act("THINK", ""); await h.until((x) => /đủ 30 ván/.test(x.v.error)); ok(!/key|\bAI\b/.test(h.v.error) && h.v.needKey && h.v.phase === "LOBBY", "quá 30 ván một ngày thì cần key riêng");
  const other = (await table(3)).all[0]; other.act("THINK", ""); await other.until((x) => /đủ 30 ván/.test(x.v.error)); ok(other.v.phase === "LOBBY", "mở phòng khác cũng không lách được");

  // Quản trị
  ok((await guest("POST", "/register", { user: ADMIN, key: K("a") })).s === 409, "không ai đăng ký được tên quản trị");
  const key = await stretch(ADMIN, PASS);
  const proof = async (pass) => Buffer.from(await crypto.subtle.digest("SHA-256", enc.encode(`kgl-setup|${ADMIN}|${pass}`))).toString("hex");
  r = await boss("POST", "/login", { user: ADMIN, key }); ok(r.s === 401 && r.setup === true, "lần đầu: máy chủ hỏi bằng chứng biết khóa bí mật");
  ok((await guest("POST", "/login", { user: ADMIN, key: K("a"), proof: await proof("doan-mo-12345") })).s === 401, "đoán sai khóa bí mật thì không thành quản trị");
  r = await boss("POST", "/login", { user: ADMIN, key, proof: await proof(PASS) }); ok(r.s === 200 && r.admin === true, "đúng khóa bí mật: tài khoản quản trị được tạo");
  ok((await boss("POST", "/password", { old: key, key: K("9") })).s === 200, "quản trị đổi mật khẩu");
  r = await guest("POST", "/login", { user: ADMIN, key, proof: await proof(PASS) }); ok(r.s === 401 && !r.setup, "đổi mật khẩu rồi thì khóa cũ trên Cloudflare hết tác dụng");
  const doors = [["GET", "/admin/flags"], ["GET", "/admin/users"], ["GET", "/admin/logs"], ["POST", "/admin/act"]];
  ok((await Promise.all(doors.map(([m, p]) => a(m, p)))).every((x) => x.s === 403) && (await Promise.all(doors.map(([m, p]) => guest(m, p)))).every((x) => x.s === 401), "người thường và khách bị chặn ở mọi lệnh quản trị");
  await b("PUT", "/me", { name: "Bình", avatar: 1, photo: `data:image/jpeg;base64,${"A".repeat(400)}` });
  const flag = { room: "phong123", pid: B.id, name: "giả", reason: "photo", note: "xấu", lines: ["một", "hai"] };
  await a("POST", "/report", flag); await a("POST", "/report", flag); await guest("POST", "/report", { ...flag, reason: "chat" });
  const mine = (await boss("GET", "/admin/flags")).rows.filter((x) => x.uid === B.id);
  ok(mine.length === 2 && mine[1].name === "Bình" && mine[1].photo && mine[0].total === 2, "báo cáo tới trang quản trị, báo trùng chỉ tính một");
  ok((await boss("POST", "/admin/act", { flag: mine[1].id, action: "photo" })).s === 200 && (await b("GET", "/me")).photo === "", "quản trị xóa ảnh");
  ok((await boss("POST", "/admin/act", { flag: mine[0].id, action: "ban", days: 7 })).s === 200 && (await b("GET", "/me")).s === 401, "khóa tài khoản: bị đẩy ra ngay");
  ok((await b("POST", "/login", { user: "testb", key: K("b") })).s === 403, "tài khoản bị khóa không đăng nhập được");
  await boss("POST", "/admin/act", { uid: B.id, action: "unban" }); ok((await b("POST", "/login", { user: "testb", key: K("b") })).s === 200, "mở khóa");
  r = await boss("GET", "/admin/logs"); ok(["register", "report", "admin", "admin_login"].every((x) => r.rows.some((y) => y.kind === x)) && !/\d+\.\d+\.\d+\.\d+/.test(JSON.stringify(r)), "có nhật ký, không ghi địa chỉ mạng");
  ok((await a("POST", "/delete", { key: K("a") })).s === 401 && (await a("POST", "/delete", { key: K("d") })).s === 200 && (await a("GET", "/me")).s === 401, "xóa tài khoản cần mật khẩu");
  // Quên mật khẩu: đặt khóa mới trên Cloudflare rồi đăng nhập bằng khóa đó
  await srv.stop(); srv = await boot("khoa-moi-de-thu");
  r = await boss("POST", "/login", { user: ADMIN, key: await stretch(ADMIN, "khoa-moi-de-thu"), proof: await proof("khoa-moi-de-thu") }); ok(r.s === 200 && r.admin === true, "quên mật khẩu quản trị: đặt khóa mới là vào lại được");
  ok(!(await boss("GET", "/admin/logs?kind=error")).rows.length, "máy chủ không ghi lỗi nào");
} catch (e) { ok(false, e.message); }
await srv.stop(); rmSync(data, { recursive: true, force: true });
console.log(bad ? `HỎNG ${bad}` : "ĐẠT tài khoản và quản trị");
process.exit(bad ? 1 : 0);
