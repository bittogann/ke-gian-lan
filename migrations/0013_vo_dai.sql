-- Điểm hạng riêng của Võ Đài Loạn Đả, tách khỏi bảng xếp hạng chung. last: ván vừa tính, để một ván không bao giờ cộng hai lần.
CREATE TABLE vo (uid TEXT PRIMARY KEY, pts INTEGER NOT NULL DEFAULT 0, games INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, last TEXT NOT NULL DEFAULT '') WITHOUT ROWID
