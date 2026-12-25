-- Các cặp từ AI vừa tạo cho mọi phòng, để những ván sau không gặp lại. Chỉ giữ 200 cặp mới nhất.
CREATE TABLE words (id INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT NOT NULL, b TEXT NOT NULL);
