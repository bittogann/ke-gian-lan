-- Xu quản trị tặng (n dương) hoặc trừ (n âm). id do trang quản trị đặt cho mỗi lần bấm, để gửi lại cũng chỉ cộng một lần.
-- done: đã vào ví. seen: người nhận đã được báo.
CREATE TABLE gifts (id TEXT PRIMARY KEY, uid TEXT NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
CREATE INDEX gifts_new ON gifts (uid) WHERE seen = 0;
