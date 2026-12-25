CREATE TABLE users (
  id TEXT PRIMARY KEY,              -- mã công khai, gửi vào phòng chơi để nhận ra cùng một người
  user TEXT NOT NULL UNIQUE,        -- tên đăng nhập
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  name TEXT NOT NULL,
  avatar INTEGER NOT NULL DEFAULT 0,
  photo TEXT NOT NULL DEFAULT '',
  points INTEGER NOT NULL DEFAULT 0,
  games INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  last_game INTEGER NOT NULL DEFAULT 0,
  made INTEGER NOT NULL
);
CREATE INDEX users_points ON users (points DESC, wins DESC);
CREATE INDEX users_games ON users (games DESC, wins DESC);

CREATE TABLE sessions (token TEXT PRIMARY KEY, uid TEXT NOT NULL, until INTEGER NOT NULL);
CREATE INDEX sessions_uid ON sessions (uid);

-- Mỗi người có tài khoản tự báo kết quả ván mình vừa chơi; chỉ cộng điểm khi có ít nhất hai bản báo giống hệt nhau.
CREATE TABLE reports (
  game TEXT NOT NULL, uid TEXT NOT NULL, hash TEXT NOT NULL,
  gain INTEGER NOT NULL, won INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL,
  PRIMARY KEY (game, uid)
) WITHOUT ROWID;

-- Đếm số lần thử để chặn dò mật khẩu và tạo tài khoản hàng loạt. Địa chỉ mạng chỉ lưu dạng băm, xóa sau một ngày.
CREATE TABLE tries (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL) WITHOUT ROWID;
