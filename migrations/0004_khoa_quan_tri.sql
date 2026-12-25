-- Dấu vết của khóa ADMIN_PASSWORD đã dùng, để mỗi giá trị chỉ tạo quản trị được một lần.
ALTER TABLE users ADD COLUMN setup TEXT NOT NULL DEFAULT '';
