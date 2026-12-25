-- Bạn bè. Mỗi dòng là ý của a đối với b: 0 xin kết bạn, 1 là bạn (có đủ hai chiều), 2 chặn, 3 đã xin nhưng b từ chối (a không được báo).
CREATE TABLE friends (a TEXT NOT NULL, b TEXT NOT NULL, state INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (a, b)) WITHOUT ROWID;
CREATE INDEX friends_b ON friends (b, state);
-- Ai đang online: còn hạn là đang mở game. room là phòng đang ngồi, do chính phòng ghi; mã phòng không gửi cho ai.
CREATE TABLE seen (uid TEXT PRIMARY KEY, until INTEGER NOT NULL, room TEXT NOT NULL DEFAULT '') WITHOUT ROWID;
-- Lời mời vào phòng, tự hết hạn sau vài phút.
CREATE TABLE invites (uid TEXT NOT NULL, by_uid TEXT NOT NULL, code TEXT NOT NULL, game TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, by_uid)) WITHOUT ROWID;
-- Điểm từng tuần, tính từ 0 giờ thứ Hai giờ Việt Nam. Điểm mọi lúc vẫn nằm ở bảng users.
CREATE TABLE weeks (week INTEGER NOT NULL, uid TEXT NOT NULL, points INTEGER NOT NULL, games INTEGER NOT NULL, wins INTEGER NOT NULL, PRIMARY KEY (week, uid)) WITHOUT ROWID;
CREATE INDEX weeks_points ON weeks (week, points DESC, wins DESC);
CREATE INDEX weeks_games ON weeks (week, games DESC, wins DESC);
