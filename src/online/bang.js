/*
 * NỀN ONLINE: máy chủ tự thêm các bảng còn thiếu ngay lần đầu chạy sau mỗi lần cập nhật.
 * Muốn thêm bảng thì chỉ việc bỏ một tệp .sql mới vào migrations/. Mỗi tệp chạy trọn vẹn đúng một lần, hoặc không chạy gì.
 */
import { TABLES } from "./build.js";

let job = null;
export function ready(db) {
  job = job || migrate(db).catch((e) => { job = null; throw e; });
  return job;
}
const applied = async (db) => new Set((await db.prepare("SELECT name FROM d1_migrations").all()).results.map((r) => r.name));
async function migrate(db) {
  // Cùng tên và kiểu với bảng của lệnh "wrangler d1 migrations", nên dùng lẫn hai cách cũng không chạy trùng.
  const have = await applied(db).catch(async () => {
    await db.prepare("CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)").run();
    return applied(db);
  });
  for (const [name, list] of TABLES) {
    if (have.has(name)) continue;
    try {
      await db.batch([db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(name), ...list.map((s) => db.prepare(s))]);
    } catch (e) {
      // Nhiều máy chủ cùng chạy một lúc: máy khác vừa làm xong thì thôi.
      if (!(await applied(db)).has(name)) throw e;
    }
  }
}
