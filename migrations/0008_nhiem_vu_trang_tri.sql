-- Điểm danh: ngày nhận gần nhất và đang ở ngày thứ mấy của chuỗi. worn: đồ trang trí đang đeo, các tên cách nhau bằng dấu chấm.
ALTER TABLE users ADD COLUMN in_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN in_run INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN worn TEXT NOT NULL DEFAULT '';
-- Tiến độ nhiệm vụ từng ngày. paid: ván đã trả thưởng, trống là chưa trả, để không bao giờ trả hai lần.
CREATE TABLE quests (uid TEXT NOT NULL, day INTEGER NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL, goal INTEGER NOT NULL, coins INTEGER NOT NULL, paid TEXT NOT NULL DEFAULT '', PRIMARY KEY (uid, day, k)) WITHOUT ROWID;
