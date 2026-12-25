ALTER TABLE users ADD COLUMN admin INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN banned INTEGER NOT NULL DEFAULT 0; -- khóa tới lúc nào

-- Báo cáo người chơi. Nội dung do máy người báo gửi lên nên chỉ là lời kể, không phải bằng chứng chắc chắn.
CREATE TABLE flags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  once TEXT NOT NULL UNIQUE,        -- một người báo cùng một người trong cùng phòng chỉ tính một lần
  by_user TEXT NOT NULL,            -- trống nếu người báo là khách
  uid TEXT NOT NULL,                -- trống nếu người bị báo là khách
  name TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT NOT NULL,
  lines TEXT NOT NULL,
  photo TEXT NOT NULL,              -- ảnh của tài khoản lúc bị báo, chỉ khi báo vì ảnh
  room TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  result TEXT NOT NULL DEFAULT '',
  closed_by TEXT NOT NULL DEFAULT '',
  closed_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX flags_done ON flags (done, id);
CREATE INDEX flags_uid ON flags (uid, done);

CREATE TABLE logs (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, who TEXT NOT NULL, target TEXT NOT NULL, detail TEXT NOT NULL);
CREATE INDEX logs_kind ON logs (kind, id);
