# Student Part-time Job Platform

Nền tảng kết nối việc làm bán thời gian dành cho sinh viên.

> Giai đoạn hiện tại: **khởi tạo codebase** (cấu trúc thư mục + cấu hình cơ bản). Chưa có chức năng nghiệp vụ.

## Công nghệ

| Phần | Công nghệ |
| --- | --- |
| Frontend | ReactJS, Vite, JavaScript (ES6+), React Router DOM, Axios, Bootstrap 5, CSS |
| Backend | Node.js, Express.js, JavaScript (ES Modules), Prisma ORM |
| Database | MySQL 8 |

## Cấu trúc thư mục

```
student-part-time-platform/
├── frontend/        # ReactJS + Vite (Feature-based)
├── backend/         # Node.js + Express + Prisma (Module-based + Layered)
├── database/        # Tài liệu / script liên quan đến cơ sở dữ liệu
├── docs/            # Tài liệu dự án
├── scripts/         # Script hỗ trợ
├── .editorconfig
├── .gitignore
├── package.json     # Script chạy chung cho cả dự án
└── README.md
```

Mỗi module backend (`backend/src/modules/<module>/`) gồm các tầng:

| File | Trách nhiệm |
| --- | --- |
| `*.routes.js` | Khai báo endpoint |
| `*.controller.js` | Nhận request, trả response |
| `*.service.js` | Xử lý logic nghiệp vụ |
| `*.repository.js` | Truy vấn database qua Prisma |
| `*.validation.js` | Kiểm tra dữ liệu đầu vào |

## Yêu cầu

- Node.js >= 20 (đã kiểm tra với Node.js 24)
- MySQL 8 (chỉ cần khi bắt đầu làm việc với database)

## Cài đặt (Windows)

```powershell
# 1. Cài dependencies cho root, frontend và backend
npm run install:all

# 2. Tạo file môi trường từ file mẫu
copy frontend\.env.example frontend\.env
copy backend\.env.example backend\.env
```

Sau đó mở `backend\.env` và sửa `DATABASE_URL` theo tài khoản MySQL trên máy:

```
DATABASE_URL="mysql://USER:PASSWORD@localhost:3306/student_part_time_platform"
```

## Chạy dự án

| Lệnh (tại thư mục gốc) | Mô tả |
| --- | --- |
| `npm run dev` | Chạy đồng thời Frontend và Backend |
| `npm run dev:frontend` | Chỉ chạy Frontend — http://localhost:5173 |
| `npm run dev:backend` | Chỉ chạy Backend — http://localhost:5000 |
| `npm run build:frontend` | Build Frontend |
| `npm run start:backend` | Chạy Backend (không tự reload) |

Có thể chạy độc lập trong từng thư mục:

```powershell
cd frontend
npm run dev

cd backend
npm run dev
```

Kiểm tra backend: mở http://localhost:5000/api/v1/health

## Database & Prisma

Schema nằm tại `backend/prisma/schema.prisma`, gồm 40 bảng:

| Nhóm | Bảng |
| --- | --- |
| Tài khoản | `users` (vai trò là cột `role`), `user_tokens` (OTP, đặt lại mật khẩu), `refresh_tokens`, `account_status_histories` |
| Danh mục | `locations` (Tỉnh/Thành → Phường/Xã), `industries`, `skills`, `job_types`, `report_reasons` |
| Tệp | `files` |
| Sinh viên | `student_profiles`, `student_skills`, `student_preferred_areas`, `student_preferred_industries`, `student_availabilities`, `student_experiences`, `student_cvs`, `profile_views` |
| Nhà tuyển dụng | `employer_profiles`, `employer_industries`, `employer_verification_requests`, `employer_verification_documents` |
| Tin tuyển dụng | `job_posts`, `job_post_revisions`, `job_moderation_logs`, `job_post_job_types`, `job_post_skills`, `job_post_schedules`, `saved_jobs` |
| Tuyển dụng | `applications`, `application_histories`, `interviews`, `interview_reschedule_requests`, `job_offers` |
| Báo cáo vi phạm | `reports`, `report_evidences`, `report_actions` |
| Hệ thống | `notifications` (cài đặt email nằm ở `users.notification_prefs`), `idempotency_records`, `audit_logs` |

### 1. Tạo database MySQL

Mở MySQL Workbench hoặc MySQL Command Line Client và chạy:

```sql
CREATE DATABASE IF NOT EXISTS student_part_time_platform
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 2. Cấu hình kết nối

Sửa `DATABASE_URL` trong `backend\.env` (thay `USER`, `PASSWORD` bằng tài khoản MySQL của bạn):

```
DATABASE_URL="mysql://USER:PASSWORD@localhost:3306/student_part_time_platform"
```

> Tài khoản MySQL cần quyền `CREATE DATABASE` vì `prisma migrate dev` tạo một shadow database tạm thời. Dùng tài khoản `root` khi phát triển là đơn giản nhất.

### 3. Tạo bảng và nạp dữ liệu

```powershell
cd backend
npx prisma migrate deploy   # tạo 40 bảng từ các migration
npm run prisma:seed         # danh mục + tài khoản / tin / đơn demo (mật khẩu Demo1234)
```

Chỉ cần danh mục, không cần dữ liệu demo: `npm run prisma:seed -- --catalog-only`. CSDL tạo từ các migration cũ (trước 02/12/2026): xem mục **Migration và dữ liệu khởi tạo** trong `backend/README.md`.

### Các lệnh thường dùng

Chạy trong thư mục `backend`:

| Lệnh | Mô tả |
| --- | --- |
| `npx prisma format` | Định dạng lại `schema.prisma` |
| `npx prisma validate` | Kiểm tra schema hợp lệ |
| `npx prisma generate` | Sinh lại Prisma Client (sau khi sửa schema) |
| `npx prisma migrate dev --name <ten_thay_doi>` | Tạo migration mới sau khi sửa model |
| `npx prisma migrate deploy` | Áp dụng các migration có sẵn (khi clone dự án về máy khác) |
| `npx prisma migrate reset` | Xóa toàn bộ dữ liệu, chạy lại migration và seed |
| `npx prisma studio` | Xem và sửa dữ liệu trên trình duyệt |

> Thư mục `prisma/migrations/` phải được commit lên Git để các thành viên khác có cùng cấu trúc database.
