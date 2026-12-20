# Việc Làm SV — Nền tảng việc làm bán thời gian cho sinh viên

**Student Part-time Job Platform**

Website kết nối sinh viên đang tìm việc làm thêm với các cửa hàng, doanh nghiệp cần tuyển nhân sự bán thời gian. Hệ thống quản lý từ đăng tin, ứng tuyển, phỏng vấn đến khi sinh viên nhận việc.

---

## Mục lục

1. [Giới thiệu dự án](#giới-thiệu-dự-án)
2. [Tính năng chính](#tính-năng-chính)
3. [Đối tượng sử dụng](#đối-tượng-sử-dụng)
4. [Công nghệ sử dụng](#công-nghệ-sử-dụng)
5. [Kiến trúc hệ thống](#kiến-trúc-hệ-thống)
6. [Cấu trúc thư mục](#cấu-trúc-thư-mục)
7. [Yêu cầu môi trường](#yêu-cầu-môi-trường)
8. [Hướng dẫn cài đặt](#hướng-dẫn-cài-đặt)
9. [Hướng dẫn chạy hệ thống](#hướng-dẫn-chạy-hệ-thống)
10. [Tài khoản demo](#tài-khoản-demo)
11. [Database & Prisma](#database--prisma)
12. [Tài liệu liên quan](#tài-liệu-liên-quan)

---

## Giới thiệu dự án

### Bối cảnh

Nhiều sinh viên cần việc làm thêm để trang trải chi phí học tập, nhưng phải đi làm xen giữa các buổi học. Trong khi đó, quán cà phê, cửa hàng, trung tâm, công ty tổ chức sự kiện… thường xuyên cần người làm theo ca, theo giờ hoặc cuối tuần.

### Vấn đề

- Tin tuyển dụng nằm rải rác trên các hội nhóm mạng xã hội, khó tìm theo khu vực và khung giờ rảnh.
- Thông tin nhà tuyển dụng không được kiểm chứng, sinh viên dễ gặp tin lừa đảo (đặt cọc, thu phí…).
- Ứng tuyển, hẹn phỏng vấn, nhận việc chủ yếu qua tin nhắn: khó theo dõi, dễ bị "bỏ ngang" không phản hồi.
- Nhà tuyển dụng khó sàng lọc ứng viên phù hợp với lịch làm việc của mình.

### Mục tiêu

- Một nơi tập trung tin việc làm bán thời gian, tìm được theo **khu vực, ngành, mức lương, khung giờ làm** và **lịch rảnh** của sinh viên.
- **Xác minh nhà tuyển dụng** (giấy phép kinh doanh, CCCD, eKYC) và **kiểm duyệt tin** trước khi đăng, có kênh **báo cáo vi phạm**.
- Số hoá toàn bộ quy trình tuyển dụng: ứng tuyển → xem xét → phỏng vấn → đề nghị nhận việc → nhận việc. Mọi bước có trạng thái rõ ràng, thông báo và email cho cả hai bên.

---

## Tính năng chính

**Tìm việc và ứng tuyển**
- Tìm kiếm tin theo từ khoá (không dấu), tỉnh/thành, phường/xã, ngành, kỹ năng, mức lương, khung giờ làm, nhà tuyển dụng đã xác minh.
- Hồ sơ sinh viên: thông tin cá nhân, kỹ năng, kinh nghiệm, nhiều CV, **lịch rảnh trong tuần**.
- **Điểm phù hợp** giữa sinh viên và tin (kỹ năng, lịch rảnh, khu vực, ngành, mức hoàn thiện hồ sơ).
- Ứng tuyển một chạm (lưu bản chụp hồ sơ và tin lúc nộp), lưu việc, theo dõi tiến trình đơn.

**Tuyển dụng**
- Soạn tin, gửi duyệt, sửa tin đang đăng (bản sửa được duyệt riêng, bản cũ vẫn hiển thị), tạm dừng, đóng, nhân bản tin.
- Quản lý ứng viên theo tin, lọc theo kỹ năng / điểm phù hợp, xử lý hàng loạt.
- **Hẹn phỏng vấn** có gợi ý khung giờ theo lịch rảnh của sinh viên, cảnh báo trùng lịch; sinh viên xác nhận hoặc xin đổi giờ.
- **Đề nghị nhận việc** có phiên bản và hạn phản hồi; sinh viên chấp nhận / từ chối ngay trên hệ thống.
- Thống kê phễu tuyển dụng, xuất CSV.

**Tin cậy và an toàn**
- Xác minh nhà tuyển dụng: giấy tờ pháp lý + đọc CCCD (OCR, QR) + quét khuôn mặt (eKYC) ngay trên trình duyệt.
- Kiểm duyệt tin với cờ cảnh báo tự động (từ khoá nhạy cảm, lương bất thường, tin trùng, NTD chưa xác minh / từng bị báo cáo).
- Báo cáo vi phạm có bằng chứng; Admin cảnh báo, yêu cầu sửa, ẩn tin hoặc khoá tài khoản.
- Nhật ký hoạt động (audit log) cho mọi thao tác quan trọng.

**Hệ thống**
- Đăng ký, xác thực email bằng OTP, đăng nhập "ghi nhớ", quản lý phiên trên nhiều thiết bị, quên mật khẩu.
- Thông báo trong hệ thống + email (có email gộp theo ngày), tự bật / tắt theo loại.
- Tác vụ định kỳ: hết hạn đề nghị, nhắc lịch phỏng vấn, nhắc việc đã lưu sắp hết hạn.
- Quản lý danh mục: ngành nghề (2 cấp), kỹ năng, loại hình công việc, đơn vị hành chính, lý do báo cáo.

---

## Đối tượng sử dụng

| Vai trò | Làm được gì |
| --- | --- |
| **Khách** (chưa đăng nhập) | Xem trang chủ, tìm việc, xem chi tiết tin và trang nhà tuyển dụng |
| **Sinh viên** | Lập hồ sơ và lịch rảnh, tải CV, ứng tuyển, lưu việc, theo dõi đơn, xác nhận / xin đổi lịch phỏng vấn, chấp nhận / từ chối đề nghị, báo cáo vi phạm |
| **Nhà tuyển dụng** | Lập hồ sơ đơn vị, xác minh, đăng và quản lý tin, xử lý ứng viên, hẹn phỏng vấn, gửi đề nghị, xem thống kê |
| **Quản trị viên** | Duyệt xác minh nhà tuyển dụng, kiểm duyệt tin, xử lý báo cáo, khoá / mở khoá tài khoản, quản lý danh mục, xem thống kê và nhật ký hoạt động |

---

## Công nghệ sử dụng

| Phần | Công nghệ |
| --- | --- |
| Frontend | ReactJS 18, Vite 8, JavaScript (ES6+), React Router DOM 6, Axios, Bootstrap 5.3, Bootstrap Icons, CSS thuần |
| eKYC trên trình duyệt | tesseract.js (OCR CCCD), jsQR (đọc mã QR), @vladmandic/face-api (nhận diện khuôn mặt) |
| Backend | Node.js, Express 5, JavaScript (ES Modules), JWT (access token + refresh token httpOnly cookie), bcryptjs, Multer, Nodemailer |
| API docs | Swagger (swagger-jsdoc, swagger-ui-express) |
| Database | MySQL 8, Prisma ORM 6 |
| Lưu tệp | Cloudinary hoặc thư mục `backend/uploads/` trên máy |
| Công cụ | ESLint, Nodemon, Concurrently |

---

## Kiến trúc hệ thống

```mermaid
flowchart LR
  U[Trình duyệt<br/>Sinh viên · NTD · Admin]
  subgraph FE[Frontend — React + Vite :5173]
    P[pages / components] --> A[api/ — Axios client]
  end
  subgraph BE[Backend — Express :5000]
    R[routes] --> C[controller] --> S[service] --> RP[repository]
    S --> N[notifier · audit · scheduler]
  end
  DB[(MySQL 8<br/>Prisma ORM)]
  ST[(Cloudinary /<br/>uploads/)]
  M[SMTP]

  U --> FE
  A -- "REST JSON /api/v1" --> R
  RP --> DB
  S --> ST
  N --> M
```

- **Frontend** là ứng dụng một trang (SPA). Gọi backend qua REST API `/api/v1`. Access token giữ trong bộ nhớ, refresh token nằm trong cookie httpOnly và được xoay vòng mỗi lần làm mới.
- **Backend** chia theo **module nghiệp vụ** (`auth`, `jobs`, `applications`, `interviews`, `offers`, `reports`…). Mỗi module chia **tầng**:

  | File | Trách nhiệm |
  | --- | --- |
  | `*.routes.js` | Khai báo endpoint, middleware xác thực / phân quyền, tài liệu Swagger |
  | `*.controller.js` | Nhận request, trả response |
  | `*.service.js` | Xử lý nghiệp vụ, kiểm tra trạng thái, transaction |
  | `*.repository.js` | Truy vấn database qua Prisma |
  | `*.validation.js` | Kiểm tra dữ liệu đầu vào |
  | `*.presenter.js` | Chuyển dữ liệu DB sang định dạng API |

- **Database**: MySQL 8, quản lý cấu trúc bằng Prisma migration. Các thao tác ghi nhiều bảng chạy trong transaction, có khoá lạc quan (`version`) để chống ghi đè.
- Phản hồi API thống nhất: `{ success, message, data }`; lỗi: `{ success: false, code, message, ... }`.

---

## Cấu trúc thư mục

```
student-part-time-platform/
├── frontend/                  # Ứng dụng React (Vite)
│   ├── public/                # Tệp tĩnh (favicon)
│   └── src/
│       ├── api/               # Hàm gọi API theo nhóm (Axios)
│       ├── app/               # Router, cấu hình ứng dụng
│       ├── components/        # Component dùng chung (theo nhóm: catalog, jobs, offers…)
│       ├── constants/         # Hằng số
│       ├── context/           # React Context (đăng nhập, thông báo…)
│       ├── hooks/             # Custom hooks
│       ├── i18n/              # Toàn bộ câu chữ giao diện (vi.js)
│       ├── layouts/           # Khung trang theo khu vực (công khai, sinh viên, NTD, Admin)
│       ├── pages/             # Trang theo vai trò: public, auth, student, employer, admin
│       ├── styles/            # CSS chung
│       └── utils/             # Hàm tiện ích
├── backend/                   # API Node.js + Express
│   ├── email-templates/       # Mẫu email
│   ├── prisma/
│   │   ├── schema.prisma      # Mô hình dữ liệu (40 bảng)
│   │   ├── migrations/        # Lịch sử thay đổi cấu trúc database
│   │   ├── data/              # Dữ liệu danh mục (đơn vị hành chính…)
│   │   └── seed.js            # Nạp danh mục + dữ liệu mẫu
│   ├── src/
│   │   ├── app.js / server.js # Khởi tạo Express, gắn routes, chạy server
│   │   ├── config/            # Cấu hình và luật nghiệp vụ (giới hạn, trọng số, thông báo…)
│   │   ├── middlewares/       # Xác thực, phân quyền, xử lý lỗi, upload
│   │   ├── modules/           # Module nghiệp vụ (routes/controller/service/repository…)
│   │   ├── services/          # Dịch vụ dùng chung: email, lưu tệp, thông báo, scheduler…
│   │   └── utils/             # Hàm tiện ích, enum, giờ Việt Nam
│   ├── tests/                 # Kiểm thử API theo đợt (node:test)
│   └── uploads/               # Tệp tải lên khi không dùng Cloudinary (không commit)
├── .editorconfig
├── .gitignore
├── package.json               # Script chạy chung cho cả dự án
└── README.md
```

---

## Yêu cầu môi trường

| Thành phần | Phiên bản |
| --- | --- |
| Node.js | **20.19+** hoặc **22.12+** (Vite 8 yêu cầu; đã chạy với Node.js 24) |
| npm | 10+ (đi kèm Node.js) |
| MySQL | 8.0+ |
| Git | Bất kỳ |
| Tuỳ chọn | Tài khoản Cloudinary (lưu tệp), máy chủ SMTP (gửi email thật) |

Trình duyệt: Chrome / Edge / Firefox bản mới. Bước eKYC cần quyền camera.

---

## Hướng dẫn cài đặt

Các lệnh dưới đây chạy trên Windows (PowerShell). Trên macOS / Linux thay `copy` bằng `cp` và `\` bằng `/`.

### 1. Lấy mã nguồn

```powershell
git clone <địa-chỉ-repository> student-part-time-platform
cd student-part-time-platform
```

### 2. Cài dependencies

```powershell
npm run install:all   # cài cho thư mục gốc, frontend và backend
```

### 3. Tạo file môi trường

```powershell
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```

Sửa `backend\.env`, tối thiểu các biến sau:

| Biến | Ý nghĩa |
| --- | --- |
| `DATABASE_URL` | Chuỗi kết nối MySQL, ví dụ `mysql://root:matkhau@localhost:3306/student_part_time_platform` |
| `JWT_SECRET` | Chuỗi bí mật ký token. Tạo nhanh: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `CLIENT_URL` | Địa chỉ frontend (mặc định `http://localhost:5173`) |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` | Để trống thì mã OTP / link đặt lại mật khẩu được in ra console backend |
| `CLOUDINARY_URL` | Để trống thì tệp lưu ở `backend/uploads/` |

`frontend\.env` chỉ có `VITE_API_URL` (mặc định `http://localhost:5000/api/v1`).

Giải thích đầy đủ các biến có trong `backend/.env.example`.

### 4. Tạo database và nạp dữ liệu

```sql
-- Chạy trong MySQL Workbench / MySQL Command Line Client
CREATE DATABASE IF NOT EXISTS student_part_time_platform
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

```powershell
cd backend
npx prisma migrate deploy   # tạo bảng từ các migration
npm run prisma:seed         # danh mục + tài khoản, tin, đơn mẫu
cd ..
```

Chỉ nạp danh mục, không nạp dữ liệu mẫu: `npm run prisma:seed -- --catalog-only`.

---

## Hướng dẫn chạy hệ thống

| Lệnh (tại thư mục gốc) | Mô tả |
| --- | --- |
| `npm run dev` | Chạy đồng thời Frontend và Backend |
| `npm run dev:frontend` | Chỉ chạy Frontend — http://localhost:5173 |
| `npm run dev:backend` | Chỉ chạy Backend (tự reload) — http://localhost:5000 |
| `npm run build:frontend` | Build Frontend ra `frontend/dist/` |
| `npm run start:backend` | Chạy Backend (không tự reload) |

Hoặc chạy riêng trong từng thư mục:

```powershell
cd backend
npm run dev

# cửa sổ khác
cd frontend
npm run dev
```

Kiểm tra sau khi chạy:

| Địa chỉ | Nội dung |
| --- | --- |
| http://localhost:5173 | Giao diện website |
| http://localhost:5000/api/v1/health | Backend còn sống |
| http://localhost:5000/api-docs | Tài liệu API (Swagger) |

Kiểm thử API (cần database đã migrate, chạy trong `backend`): `npm run test:auth`, `npm run test:dot1` … `npm run test:dot5`.

---

## Tài khoản demo

Có sau khi chạy `npm run prisma:seed`. Mật khẩu chung: **`Matkhau123`** (đã xác thực email).

| Email | Vai trò | Ghi chú |
| --- | --- | --- |
| `admin@example.com` | Quản trị viên | |
| `ntd@example.com` | Nhà tuyển dụng | "Cà Phê Sáng" — **chưa xác minh**, dùng để thử quy trình xác minh |
| `ntd2@example.com` … `ntd7@example.com` | Nhà tuyển dụng | Có tin đang tuyển; `ntd7` chưa xác minh |
| `ntd-cho@example.com` | Nhà tuyển dụng | Hồ sơ xác minh đang chờ Admin duyệt |
| `sv@example.com` | Sinh viên | Hồ sơ đầy đủ, 3 CV, 9 đơn ứng tuyển đủ các trạng thái, việc đã lưu |
| `sv-moi@example.com` | Sinh viên | Tài khoản mới, hồ sơ trống |

Muốn tạo tài khoản mới: dùng chức năng **Đăng ký**, nhập mã OTP gửi về email (hoặc in ở console backend nếu chưa cấu hình SMTP).

---

## Database & Prisma

Schema nằm tại `backend/prisma/schema.prisma`, gồm 40 bảng:

| Nhóm | Bảng |
| --- | --- |
| Tài khoản | `users` (vai trò là cột `role`), `user_tokens` (OTP, đặt lại mật khẩu), `refresh_tokens`, `account_status_histories` |
| Danh mục | `locations` (Tỉnh/Thành → Phường/Xã), `industries`, `skills`, `job_types`, `report_reasons` |
| Tệp | `files` |
| Sinh viên | `student_profiles`, `student_skills`, `student_preferred_areas`, `student_preferred_industries`, `student_availabilities`, `student_experiences`, `student_cvs`, `profile_views` |
| Nhà tuyển dụng | `employer_profiles`, `employer_industries`, `employer_verification_requests`, `employer_verification_documents` |
| Tin tuyển dụng | `job_posts`, `job_post_revisions`, `job_moderation_logs`, `job_post_types`, `job_post_skills`, `job_post_schedules`, `saved_jobs` |
| Tuyển dụng | `applications`, `application_histories`, `interviews`, `interview_reschedule_requests`, `job_offers` |
| Báo cáo vi phạm | `reports`, `report_evidences`, `report_actions` |
| Hệ thống | `notifications` (cài đặt email nằm ở `users.notification_prefs`), `idempotency_records`, `audit_logs` |

> Tài khoản MySQL cần quyền `CREATE DATABASE` vì `prisma migrate dev` tạo một shadow database tạm thời. Dùng tài khoản `root` khi phát triển là đơn giản nhất.

Các lệnh thường dùng (chạy trong `backend`):

| Lệnh | Mô tả |
| --- | --- |
| `npx prisma format` | Định dạng lại `schema.prisma` |
| `npx prisma validate` | Kiểm tra schema hợp lệ |
| `npx prisma generate` | Sinh lại Prisma Client (sau khi sửa schema) |
| `npx prisma migrate dev --name <ten_thay_doi>` | Tạo migration mới sau khi sửa model |
| `npx prisma migrate deploy` | Áp dụng các migration có sẵn (khi clone dự án về máy khác) |
| `npx prisma migrate reset` | **Xoá toàn bộ dữ liệu**, chạy lại migration và seed (chỉ dùng trên máy phát triển) |
| `npx prisma studio` | Xem và sửa dữ liệu trên trình duyệt |

> Thư mục `prisma/migrations/` phải được commit lên Git để các thành viên khác có cùng cấu trúc database.

---

## Tài liệu liên quan

| Tài liệu | Nội dung |
| --- | --- |
| [backend/README.md](backend/README.md) | Chi tiết backend: cài đặt, migration và dữ liệu khởi tạo, định dạng response, phiên đăng nhập, API theo từng đợt phát triển |
| [frontend/README.md](frontend/README.md) | Chi tiết frontend: chạy dự án, biến môi trường, các màn hình theo từng đợt phát triển |
| [backend/.env.example](backend/.env.example) | Giải thích toàn bộ biến môi trường backend |
| http://localhost:5000/api-docs | Tài liệu API (Swagger), có khi backend đang chạy |
