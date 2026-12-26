/** Quên mật khẩu: xin mã, quản trị tạo mã, nhập mã. Gọi thẳng API trên một máy chủ thử riêng. */
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bad, ok, serve } from "./may.mjs";

const data = mkdtempSync(join(tmpdir(), "kgl-qmk-"));
const PASS = "mat-khau-chi-de-thu";
const srv = await serve(process.cwd(), 8797, data, ["--var", `ADMIN_PASSWORD:${PASS}`]);
const K = (c) => c.repeat(64);
const sha = async (s) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).toString("hex");
const client = () => {
  const f = async (method, path, body) => {
    const r = await fetch(`${srv.url}/api${path}`, { method, headers: { "content-type": "application/json", cookie: f.cookie }, body: method === "GET" ? undefined : JSON.stringify(body || {}) });
    const set = r.headers.get("set-cookie");
    if (set) f.cookie = set.split(";")[0];
    return { s: r.status, ...(await r.json()) };
  };
  f.cookie = "";
  return f;
};
/** Sửa thẳng dữ liệu, để thử mã hết hạn mà không phải đợi 24 giờ. */
const sql = (s) => {
  const dir = join(data, "v3/d1/miniflare-D1DatabaseObject");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sqlite") && x !== "metadata.sqlite")) {
    const db = new DatabaseSync(join(dir, f));
    try { db.exec("PRAGMA busy_timeout = 3000"); return /^SELECT/.test(s) ? db.prepare(s).all() : db.exec(s); } finally { db.close(); }
  }
  throw new Error("không thấy cơ sở dữ liệu thử");
};

try {
  const [a, a2, b, guest, boss, thief] = [client(), client(), client(), client(), client(), client()];
  const A = await a("POST", "/register", { user: "quena", key: K("a"), name: "An" });
  await a2("POST", "/login", { user: "quena", key: K("a") });
  const B = await b("POST", "/register", { user: "quenb", key: K("b"), name: "Bình" });
  await boss("POST", "/login", { user: "bittogan", key: K("9"), proof: await sha(`kgl-setup|bittogan|${PASS}`) });
  const wait = () => boss("GET", "/admin/resets");
  let r = await wait(); ok(r.s === 200 && r.open === 0 && !r.rows.length, "chưa ai xin thì danh sách trống");

  const said = [await guest("POST", "/forgot", { user: "quena", contact: "0912 345 678" }), await guest("POST", "/forgot", { user: "khongcoai", contact: "0912 345 678" }), await guest("POST", "/forgot", { user: "bittogan", contact: "0912 345 678" })];
  ok(new Set(said.map((x) => JSON.stringify(x))).size === 1 && said[0].s === 200, "có hay không có tài khoản đều trả lời y như nhau");
  r = await wait(); ok(r.open === 1 && r.rows[0].user === "quena" && r.rows[0].contact === "0912 345 678" && !r.rows[0].proven && !r.rows[0].hash && !r.rows[0].code, "chỉ tài khoản có thật tới được trang quản trị, quản trị thì không");
  await guest("POST", "/forgot", { user: "quena", contact: "0912 345 678" }); ok((await wait()).open === 1, "gửi lại y hệt không sinh thêm yêu cầu");
  for (const c of ["facebook 2", "facebook 3", "facebook 4", "facebook 5"]) await thief("POST", "/forgot", { user: "quena", contact: c }); // eslint-disable-line no-await-in-loop
  ok((await wait()).open === 3, "mỗi tài khoản nhiều nhất 3 yêu cầu");
  await a("POST", "/forgot", { user: "quena", contact: "zalo của An" });
  r = await wait(); const own = r.rows[0]; ok(own.proven === 1 && own.total === 4 && own.contact === "zalo của An", "chủ thật đang đăng nhập luôn gửi được, và được đánh dấu đúng chủ");
  ok((await guest("POST", "/forgot", { user: "quena", contact: "x" })).s === 400, "thiếu cách liên lạc thì báo");

  const doors = [["GET", "/admin/resets"], ["POST", "/admin/reset"]];
  ok((await Promise.all(doors.map(([m, p]) => a(m, p, { uid: B.id })))).every((x) => x.s === 403) && (await Promise.all(doors.map(([m, p]) => guest(m, p, { uid: B.id })))).every((x) => x.s === 401), "người thường và khách không xem, không tạo mã được");
  const bossId = (await boss("GET", "/me")).id;
  ok((await boss("POST", "/admin/reset", { uid: bossId })).s === 403, "không tạo mã cho tài khoản quản trị được");
  await boss("POST", "/admin/reset", { id: r.rows[1].id, drop: true }); ok((await wait()).open === 3, "bỏ qua một yêu cầu");

  const m1 = await boss("POST", "/admin/reset", { id: own.id });
  ok(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/.test(m1.code) && m1.until > Date.now() + 23 * 3600e3, "mã 8 ký tự dễ đọc, hạn 24 giờ");
  r = await wait(); ok(r.open === 0 && r.rows.length === 1 && !JSON.stringify(r).includes(m1.code), "tạo mã xong thì các yêu cầu khác của tài khoản đó được dọn, mã không xem lại được");
  ok(!JSON.stringify(sql("SELECT * FROM resets")).includes(m1.code.replace("-", "")), "máy chủ chỉ giữ mã đã băm");
  const m2 = await boss("POST", "/admin/reset", { id: own.id });
  ok((await guest("POST", "/reset", { user: "quena", code: m1.code, key: K("c") })).s === 400, "tạo mã mới thì mã cũ hết tác dụng");
  ok((await guest("POST", "/reset", { user: "quenb", code: m2.code, key: K("c") })).s === 400, "mã của người này không dùng cho người khác được");
  ok((await a("GET", "/me")).s === 200 && (await a2("GET", "/me")).s === 200, "nhập sai không làm chủ thật bị đăng xuất");
  const both = await Promise.all([guest("POST", "/reset", { user: "QuenA", code: m2.code.toLowerCase().replace("-", " "), key: K("c") }), thief("POST", "/reset", { user: "quena", code: m2.code, key: K("d") })]);
  ok(both.filter((x) => x.s === 200).length === 1, "hai máy cùng nhập một mã: chỉ một máy được");
  const won = both[0].s === 200 ? ["c", guest] : ["d", thief];
  ok((await won[1]("GET", "/me")).id === A.id && (await a("GET", "/me")).s === 401 && (await a2("GET", "/me")).s === 401, "đặt lại xong thì vào luôn, mọi máy khác bị đăng xuất");
  ok((await a("POST", "/login", { user: "quena", key: K("a") })).s === 401 && (await a("POST", "/login", { user: "quena", key: K(won[0]) })).s === 200, "mật khẩu cũ hết dùng, mật khẩu mới vào được");
  ok(!(await wait()).rows.length && !sql("SELECT * FROM resets").length, "xong thì cách liên lạc bị xóa hẳn");

  const m3 = await boss("POST", "/admin/reset", { uid: B.id });
  sql(`UPDATE resets SET until = ${Date.now() - 1000}`);
  ok((await guest("POST", "/reset", { user: "quenb", code: m3.code, key: K("c") })).s === 400, "mã quá hạn không dùng được");
  const m4 = await boss("POST", "/admin/reset", { uid: B.id });
  await b("POST", "/login", { user: "quenb", key: K("b") });
  ok((await guest("POST", "/reset", { user: "quenb", code: m4.code, key: K("c") })).s === 400, "nhớ ra mật khẩu và đăng nhập được thì mã bị hủy");
  await guest("POST", "/forgot", { user: "quenb", contact: "zalo cũ" });
  sql(`UPDATE resets SET at = ${Date.now() - 8 * 86400e3}`); await wait(); ok(!sql("SELECT * FROM resets").length, "yêu cầu để quá 7 ngày tự xóa");
  const m5 = await boss("POST", "/admin/reset", { uid: B.id });
  await boss("POST", "/admin/act", { uid: B.id, action: "ban", days: 7 });
  ok((await guest("POST", "/reset", { user: "quenb", code: m5.code, key: K("c") })).s === 403, "tài khoản đang bị khóa thì mã không mở khóa được");
  for (let i = 0; i < 11; i++) r = await thief("POST", "/reset", { user: "quenc", code: "AAAAAAAA", key: K("e") }); // eslint-disable-line no-await-in-loop
  ok(r.s === 429, "dò mã bị chặn sau 10 lần");
  for (let i = 0; i < 20; i++) r = await thief("POST", "/forgot", { user: `ma${i}aa`, contact: "0912345678" }); // eslint-disable-line no-await-in-loop
  ok(r.s === 429, "gửi yêu cầu hàng loạt bị chặn");
  r = await boss("GET", "/admin/logs"); const text = JSON.stringify(r);
  ok(r.rows.some((x) => x.kind === "reset") && !/0912|zalo của|facebook/.test(text) && ![m1, m2, m3].some((m) => text.includes(m.code)), "nhật ký không có cách liên lạc, không có mã");
  ok(!(await boss("GET", "/admin/logs?kind=error")).rows.length, "máy chủ không ghi lỗi nào");
} catch (e) { ok(false, e.stack); }
await srv.stop(); rmSync(data, { recursive: true, force: true });
console.log(bad ? `HỎNG ${bad}` : "ĐẠT quên mật khẩu");
process.exit(bad ? 1 : 0);
