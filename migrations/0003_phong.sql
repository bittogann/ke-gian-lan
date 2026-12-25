-- Tin treo ở mục Tìm phòng. Ván chơi nằm trong Durable Object, bảng này chỉ để liệt kê.
CREATE TABLE rooms (code TEXT PRIMARY KEY, info TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX rooms_at ON rooms (at);
