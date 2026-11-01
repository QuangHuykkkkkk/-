# Database

- Hệ quản trị: **MySQL 8**
- ORM: **Prisma** — schema tại `backend/prisma/schema.prisma`, migration tại `backend/prisma/migrations/`

## Tạo database trên máy (Windows)

Mở MySQL Workbench hoặc MySQL Command Line Client và chạy:

```sql
CREATE DATABASE IF NOT EXISTS student_part_time_platform
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Sau đó cập nhật `DATABASE_URL` trong `backend/.env`.

> Các bảng và quan hệ sẽ được thiết kế ở giai đoạn tiếp theo.
