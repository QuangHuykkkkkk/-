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

## Prisma

```powershell
cd backend
npx prisma generate      # sinh Prisma Client
npx prisma migrate dev   # tạo migration khi đã có model (giai đoạn sau)
```

`backend/prisma/schema.prisma` hiện chỉ có cấu hình kết nối MySQL, chưa có model.
