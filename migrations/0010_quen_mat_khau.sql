-- Xin đặt lại mật khẩu. contact: cách liên lạc người chơi để lại, chỉ quản trị thấy, xóa cùng dòng này khi xong hoặc khi quá hạn.
-- code: mã đã băm, trống là chưa tạo mã. proven: gửi từ máy đang đăng nhập đúng tài khoản đó.
CREATE TABLE resets (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, contact TEXT NOT NULL, proven INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, code TEXT NOT NULL DEFAULT '', until INTEGER NOT NULL DEFAULT 0, UNIQUE (uid, contact));
