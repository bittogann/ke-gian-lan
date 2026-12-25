-- Xu để mua đồ ném trong cửa hàng. Tách hẳn khỏi điểm xếp hạng. Ai cũng có sẵn 30 xu và 5 quả cà chua để thử.
ALTER TABLE users ADD COLUMN coins INTEGER NOT NULL DEFAULT 30;
ALTER TABLE users ADD COLUMN coin_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN coin_got INTEGER NOT NULL DEFAULT 0;
ALTER TABLE reports ADD COLUMN coins INTEGER NOT NULL DEFAULT 0;
CREATE TABLE items (uid TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (uid, k)) WITHOUT ROWID;
INSERT INTO items (uid, k, n) SELECT id, 'tomato', 5 FROM users;
