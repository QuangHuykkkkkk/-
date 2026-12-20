# Backend — Việc Làm SV (Student Part-time Job Platform)

Tài liệu cho người phát triển và bảo trì phía máy chủ: cách tổ chức mã nguồn, xử lý nghiệp vụ, kết nối cơ sở dữ liệu và vận hành API.
Tổng quan toàn hệ thống: [README gốc](../README.md) · Frontend: [frontend/README.md](../frontend/README.md).

## Mục lục

1. [Giới thiệu Backend](#1-giới-thiệu-backend)
2. [Công nghệ sử dụng](#2-công-nghệ-sử-dụng)
3. [Kiến trúc Backend](#3-kiến-trúc-backend)
4. [Cấu trúc thư mục](#4-cấu-trúc-thư-mục)
5. [Yêu cầu môi trường](#5-yêu-cầu-môi-trường)
6. [Cấu hình biến môi trường](#6-cấu-hình-biến-môi-trường)
7. [Cài đặt dependencies](#7-cài-đặt-dependencies)
8. [Cấu hình Database](#8-cấu-hình-database)
9. [Hướng dẫn chạy Backend](#9-hướng-dẫn-chạy-backend)
10. [Danh sách API](#10-danh-sách-api)
11. [Xác thực và phân quyền](#11-xác-thực-và-phân-quyền)
12. [Xử lý lỗi và bảo mật](#12-xử-lý-lỗi-và-bảo-mật)
13. [Kiểm thử](#13-kiểm-thử)

---

## 1. Giới thiệu Backend

Backend là một **REST API** (tiền tố `/api/v1`) phục vụ ứng dụng web React cho ba vai trò: sinh viên, nhà tuyển dụng (NTD) và quản trị viên. Nhiệm vụ:

- **Xác thực và phiên đăng nhập:** đăng ký, OTP email, đăng nhập, làm mới token, quản lý thiết bị, đặt lại mật khẩu.
- **Nghiệp vụ tuyển dụng:** hồ sơ sinh viên và lịch rảnh, hồ sơ và xác minh NTD, vòng đời tin tuyển dụng và kiểm duyệt, ứng tuyển, xử lý ứng viên, phỏng vấn, đề nghị nhận việc.
- **Tin cậy:** báo cáo vi phạm, khoá / mở khoá tài khoản, nhật ký hoạt động (audit log).
- **Giữ luật nghiệp vụ ở server:** mọi chuyển trạng thái được kiểm tra ở backend; API trả `allowedActions` để frontend chỉ hiện nút hợp lệ.
- **Hạ tầng dùng chung:** lưu tệp (Cloudinary hoặc ổ đĩa), thông báo + email, tác vụ định kỳ, thống kê và xuất CSV, tài liệu API Swagger.

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ |
| --- | --- |
| Runtime | Node.js (ES Modules) |
| Web framework | Express 5 (lỗi trong handler `async` tự chuyển tới middleware xử lý lỗi) |
| ORM / Database | Prisma ORM 6 · MySQL 8 |
| Xác thực | jsonwebtoken (JWT access token), refresh token ngẫu nhiên trong cookie httpOnly, bcryptjs (băm mật khẩu) |
| Tệp | Multer (nhận tệp vào bộ nhớ), Cloudinary SDK hoặc thư mục `uploads/` |
| Email | Nodemailer (SMTP); không cấu hình SMTP thì in ra console |
| Tài liệu API | swagger-jsdoc + swagger-ui-express |
| Khác | cors, cookie-parser, dotenv, nodemon (dev) |
| Kiểm thử | `node:test` (có sẵn trong Node.js), gọi API thật với database trong `.env` |

## 3. Kiến trúc Backend

Tổ chức theo **module nghiệp vụ**, mỗi module chia **tầng**:

```
Request
  → app.js (cors, json, cookie, requestContext)
  → *.routes.js      khai báo endpoint + authenticate / authorize + tài liệu Swagger (@openapi)
  → *.controller.js  đọc req (params, query, body, user), gọi service, trả response qua `ok()` (`utils/http.js`)
  → *.service.js     nghiệp vụ: kiểm tra quyền sở hữu, trạng thái, version; mở transaction
  → *.repository.js  truy vấn Prisma (include / select, where)
  → MySQL
Response ← *.presenter.js (đổi dữ liệu DB sang định dạng API) ← service
Lỗi ở bất kỳ tầng nào → throw ApiError → error.middleware.js
```

| Tầng / file | Trách nhiệm | Không làm |
| --- | --- | --- |
| `*.routes.js` | URL, phương thức, middleware xác thực / phân quyền / upload, Swagger | Logic nghiệp vụ |
| `*.controller.js` | Lấy dữ liệu từ request, gọi service, định dạng HTTP | Truy vấn DB |
| `*.service.js` | Luật nghiệp vụ, transaction, ghi audit, tạo thông báo | Biết về `req` / `res` |
| `*.repository.js` | Câu truy vấn Prisma, `include` dùng chung | Kiểm tra quyền |
| `*.validation.js` | Kiểm tra và chuẩn hoá dữ liệu vào, trả `{ field: message }` | |
| `*.presenter.js` | Đổi tên trường, enum CSDL (chữ hoa) → API (chữ thường), tính `allowedActions` | |

Các cơ chế dùng chung (trong `src/services/`, `src/utils/`):

| Cơ chế | Ở đâu | Ý nghĩa |
| --- | --- | --- |
| Khoá lạc quan | cột `version` + `updateMany({ where: { id, version } })` | Hai người sửa cùng lúc → người sau nhận `409 VERSION_CONFLICT` |
| Idempotency | `services/idempotency.js`, bảng `idempotency_records` | Header `Idempotency-Key`: gửi lại cùng khoá trả kết quả cũ (`replayed: true`) |
| Thông báo + email | `services/notifier.js`, `config/notifications.js` | Ghi `notifications` trong transaction; email gửi **sau khi commit** (outbox) |
| Nhật ký hoạt động | `services/audit.js#writeAudit`, `config/audit.js` | Ghi `audit_logs` trong cùng transaction |
| Ngữ cảnh request | `services/requestContext.js` | IP, user-agent, người dùng hiện tại (cho audit, phiên) |
| Tác vụ định kỳ | `services/scheduler.js` | Hết hạn đề nghị, nhắc phỏng vấn, email gộp ngày… |
| Lưu tệp | `services/storage.js` | Cloudinary hoặc `uploads/`, URL xem tệp riêng tư có chữ ký |
| Danh mục trong bộ nhớ | `services/catalogLookup.js` | Tra tên ngành / khu vực / loại hình không cần join |
| Giờ Việt Nam | `utils/vnTime.js`, `utils/date.js` | "Hôm nay", hạn nộp, hạn đề nghị tính theo giờ VN |

## 4. Cấu trúc thư mục

```
backend/
├── email-templates/          Mẫu email HTML (layout.html + interview-*, offer-*, application-rejected, digest, generic)
├── prisma/
│   ├── schema.prisma         Mô hình dữ liệu (40 bảng, tên bảng / cột snake_case qua @@map / @map)
│   ├── migrations/           Lịch sử thay đổi cấu trúc database (phải commit)
│   ├── data/vn-locations.json  34 tỉnh/thành → 3.321 phường/xã (đơn vị hành chính từ 01/07/2025)
│   ├── seed.js               Nạp danh mục + dữ liệu mẫu
│   └── migrate-files-to-cloudinary.js  Chuyển tệp từ uploads/ lên Cloudinary
├── src/
│   ├── server.js             Nạp .env, chạy server, bật scheduler
│   ├── app.js                Cấu hình Express, Swagger, gắn routes, middleware lỗi
│   ├── config/               Cấu hình + LUẬT NGHIỆP VỤ có thể chỉnh
│   │   ├── auth.js           OTP, token, cookie, giới hạn đăng nhập sai
│   │   ├── jobs.js           Trạng thái tin, giới hạn trường, từ khoá nhạy cảm
│   │   ├── students.js       Mức hoàn thiện hồ sơ, giới hạn, trọng số điểm phù hợp, nộp lại đơn
│   │   ├── hiring.js         Giới hạn phỏng vấn / đề nghị
│   │   ├── verification.js   Giấy tờ bắt buộc theo loại hình NTD
│   │   ├── reports.js        Báo cáo vi phạm, kết luận, lý do mặc định
│   │   ├── notifications.js  Loại thông báo, nhóm, email mặc định, digest
│   │   ├── audit.js          Danh sách hành động ghi nhật ký
│   │   ├── uploads.js        Mục đích tệp, dung lượng, loại tệp
│   │   ├── swagger.js        Cấu hình OpenAPI, schema dùng chung
│   │   └── prisma.js         Prisma Client dùng chung
│   ├── middlewares/
│   │   ├── auth.middleware.js      authenticate, optionalAuthenticate, authorize
│   │   ├── validate.middleware.js  Chạy hàm validation cho body
│   │   ├── upload.middleware.js    Multer (1 tệp, giới hạn dung lượng)
│   │   └── error.middleware.js     notFound + errorHandler
│   ├── modules/              Mỗi thư mục một nhóm nghiệp vụ (xem bảng dưới)
│   ├── services/             Dịch vụ dùng chung (xem mục 3)
│   └── utils/                ApiError, http (ok/created/422), enums (map CSDL ↔ API), jwt, crypto, csv, text (bỏ dấu), vnTime…
├── tests/                    Kiểm thử API: auth + dot1…dot5
├── uploads/                  Tệp tải lên khi không dùng Cloudinary (không commit, chỉ giữ .gitkeep)
├── .env.example
└── package.json
```

| Module | Phụ trách |
| --- | --- |
| `auth` | Đăng ký, OTP, đăng nhập, refresh, đăng xuất, quên / đặt lại mật khẩu |
| `users` | Tài khoản của tôi (mật khẩu, liên hệ, phiên), Admin quản lý người dùng, khoá / mở khoá (`accountLock.js`) |
| `students` | Hồ sơ, kinh nghiệm, CV, lịch rảnh, mong muốn, quyền riêng tư, việc đã lưu |
| `employers` | Hồ sơ đơn vị, wizard xác minh + eKYC |
| `verifications` | Admin duyệt xác minh NTD |
| `jobs` | Tin công khai (`job.*`), tin của NTD (`employerJob.*`), kiểm duyệt (`moderation.*`), gỡ tin (`takedown.js`) |
| `applications` | Ứng tuyển, đơn của sinh viên, xử lý ứng viên của NTD; luật chuyển trạng thái chung ở `hiring.js` |
| `interviews` | Lịch phỏng vấn, xin đổi giờ, kết quả |
| `offers` | Đề nghị nhận việc có phiên bản |
| `notifications` | Thông báo, cài đặt email, xem trước mẫu email (dev) |
| `dashboard` | Trang tổng quan sinh viên / NTD |
| `reports` | Báo cáo vi phạm (người gửi + Admin xử lý) |
| `stats` | Tổng quan và thống kê Admin / NTD, xuất CSV |
| `audit` | Nhật ký hoạt động (chỉ đọc) |
| `catalog` | Danh mục công khai + Admin quản lý danh mục |
| `files` | Tải tệp, link xem tệp riêng tư có chữ ký |

## 5. Yêu cầu môi trường

| Thành phần | Phiên bản |
| --- | --- |
| Node.js | 20.19+ hoặc 22.12+ (đã chạy với 24). Cần hỗ trợ `node --env-file` cho script test |
| npm | 10+ |
| MySQL | 8.0+, tài khoản có quyền `CREATE DATABASE` (Prisma tạo shadow database khi `migrate dev`) |
| Tuỳ chọn | SMTP để gửi email thật; tài khoản Cloudinary để lưu tệp |

## 6. Cấu hình biến môi trường

```powershell
copy .env.example .env      # macOS / Linux: cp .env.example .env
```

| Biến | Bắt buộc | Mặc định | Ý nghĩa |
| --- | --- | --- | --- |
| `DATABASE_URL` | ✔ | | `mysql://USER:PASSWORD@localhost:3306/student_part_time_platform` |
| `JWT_SECRET` | ✔ | | Chuỗi ngẫu nhiên dài: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `PORT` | | `5000` | Cổng server |
| `NODE_ENV` | | `development` | `production` → cookie `secure`, tắt Swagger, tắt `/dev/*` |
| `CLIENT_URL` | | `http://localhost:5173` | Địa chỉ frontend (CORS + link trong email). Nhiều địa chỉ: ngăn cách bằng dấu phẩy |
| `APP_URL` | | `http://localhost:PORT` | Địa chỉ gốc backend để dựng URL tệp |
| `SWAGGER_ENABLED` | | `false` | `true` = bật Swagger ở production |
| `JWT_EXPIRES_IN` | | `15m` | Thời hạn access token |
| `REFRESH_TOKEN_TTL_DAYS` / `REFRESH_TOKEN_REMEMBER_TTL_DAYS` | | `1` / `30` | Thời hạn refresh token không / có "Ghi nhớ đăng nhập" |
| `OTP_TTL_MINUTES`, `OTP_MAX_ATTEMPTS`, `OTP_LOCK_MINUTES`, `OTP_RESEND_COOLDOWN_SECONDS` | | `10`, `5`, `15`, `60` | Luật OTP |
| `PASSWORD_RESET_TTL_MINUTES` | | `30` | Hạn link đặt lại mật khẩu |
| `LOGIN_MAX_FAILURES_PER_EMAIL`, `LOGIN_MAX_FAILURES_PER_IP`, `LOGIN_LIMIT_WINDOW_MINUTES` | | `5`, `30`, `15` | Chống dò mật khẩu |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | | trống | Trống `SMTP_HOST` → email in ra console |
| `NOTIFICATION_EMAILS` | | `true` | `false` = chỉ thông báo trong hệ thống (OTP / đặt lại mật khẩu vẫn gửi) |
| `CLOUDINARY_URL`, `CLOUDINARY_FOLDER`, `STORAGE_DRIVER` | | trống, `vieclam-sv`, tự chọn | Có `CLOUDINARY_URL` → lưu Cloudinary; `STORAGE_DRIVER=local\|cloudinary` để ép |
| `FILE_VIEW_URL_TTL_SECONDS` | | `300` | Hạn link xem tệp riêng tư |
| `VERIFICATION_SLA_TEXT` | | `1–2 ngày làm việc` | Dòng hiển thị khi hồ sơ xác minh đang chờ |
| `SCHEDULER_ENABLED`, `SCHEDULER_INTERVAL_MS` | | `true`, `60000` | Tác vụ định kỳ |
| `REPORT_DAILY_LIMIT`, `REPORT_URGENT_NOTICE` | | `10`, trống | Báo cáo vi phạm |

Không commit file `.env` (đã có trong `.gitignore`). Thêm biến mới thì cập nhật cả `.env.example`.

## 7. Cài đặt dependencies

```powershell
cd backend
npm install           # cũng chạy prisma generate (sinh Prisma Client)
```

Hoặc từ thư mục gốc: `npm run install:all` (cài cho gốc, frontend, backend).

## 8. Cấu hình Database

### Tạo database và bảng

```sql
CREATE DATABASE IF NOT EXISTS student_part_time_platform
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

```powershell
npx prisma migrate deploy   # tạo 40 bảng từ prisma/migrations
npm run prisma:seed         # danh mục + dữ liệu mẫu
```

### Prisma schema

- File `prisma/schema.prisma`. Tên model PascalCase, trường camelCase; tên bảng / cột snake_case qua `@@map` / `@map` (ví dụ `JobPost.applicationDeadline` ↔ `job_posts.deadline`).
- Enum lưu chữ hoa trong CSDL, API trả chữ thường; bảng chuyển đổi ở `src/utils/enums.js`.
- Nhóm bảng: tài khoản (`users`, `user_tokens`, `refresh_tokens`, `account_status_histories`), danh mục (`locations`, `industries`, `skills`, `job_types`, `report_reasons`), tệp (`files`), sinh viên (`student_*`, `saved_jobs`, `profile_views`), NTD (`employer_*`), tin (`job_posts`, `job_post_revisions`, `job_moderation_logs`, `job_post_types`, `job_post_skills`, `job_post_schedules`), tuyển dụng (`applications`, `application_histories`, `interviews`, `interview_reschedule_requests`, `job_offers`), báo cáo (`reports`, `report_evidences`, `report_actions`), hệ thống (`notifications`, `idempotency_records`, `audit_logs`).

### Dữ liệu khởi tạo (seed)

`prisma/seed.js` chạy lại nhiều lần không bị trùng (danh mục upsert, dữ liệu mẫu bỏ qua nếu đã có):

1. Danh mục: ngành nghề 2 cấp, kỹ năng, loại hình, lý do báo cáo, 34 tỉnh/thành + 3.321 phường/xã.
2. Dữ liệu mẫu: Admin, 8 NTD, 51 tin (44 đang tuyển), 1 yêu cầu xác minh chờ duyệt.
3. `sv@example.com` có hồ sơ, 3 CV, 9 đơn đủ 8 trạng thái, việc đã lưu; `sv-moi@example.com` hồ sơ trống.

Chỉ nạp danh mục (môi trường thật): `npm run prisma:seed -- --catalog-only`.

Tài khoản mẫu (mật khẩu `Matkhau123`): `admin@example.com` · `ntd@example.com` (chưa xác minh) · `ntd2@example.com`…`ntd7@example.com` · `ntd-cho@example.com` (chờ duyệt xác minh) · `sv@example.com` · `sv-moi@example.com`. Tài khoản Admin không tự đăng ký được: đăng ký rồi đổi cột `role` thành `ADMIN` (ví dụ bằng Prisma Studio).

## 9. Hướng dẫn chạy Backend

### Development

```powershell
npm run dev        # nodemon, tự khởi động lại khi sửa code — http://localhost:5000
```

| Địa chỉ | Nội dung |
| --- | --- |
| `GET /api/v1/health` | Kiểm tra server |
| `/api-docs` | Swagger UI — xem và gọi thử API ("Try it out") |
| `/api-docs.json` | File OpenAPI, import được vào Postman |
| `GET /api/v1/dev/email-templates[/:name]` | Xem trước mẫu email (chỉ ngoài production) |

Chưa cấu hình `SMTP_HOST` thì mã OTP và link đặt lại mật khẩu được in ra console, ví dụ
`📧 [Email chưa cấu hình SMTP] To: ban@gmail.com | ... | OTP: 482913`.

Dùng Swagger với API cần đăng nhập: gọi `POST /auth/login`, chép `accessToken`, bấm **Authorize** và dán vào `bearerAuth`.

### Production

```powershell
npm ci --omit=dev            # cài đúng phiên bản trong package-lock
npx prisma migrate deploy    # áp dụng migration (không dùng migrate dev / reset)
npm run prisma:seed -- --catalog-only   # lần đầu: chỉ nạp danh mục
$env:NODE_ENV="production"; npm start   # node src/server.js
```

Lưu ý khi triển khai:

- Đặt `JWT_SECRET` mạnh, `CLIENT_URL` đúng domain frontend, cấu hình SMTP và (nên) Cloudinary.
- `NODE_ENV=production` bật cookie `secure` → cần HTTPS. Frontend và backend khác domain thì đổi `sameSite` của cookie thành `'none'` trong `src/config/auth.js`.
- Scheduler và bộ đếm đăng nhập sai chạy **trong tiến trình**: chạy nhiều instance thì chỉ bật `SCHEDULER_ENABLED=true` ở một instance.
- Dùng Cloudinary hoặc ổ đĩa bền vững cho `uploads/` (thư mục này không nằm trong git).

## 10. Danh sách API

Mọi đường dẫn có tiền tố **`/api/v1`**. Chi tiết tham số và ví dụ: Swagger `/api-docs`.
Quyền: 🌐 công khai · 🌐+ công khai, nhận token sinh viên (không bắt buộc) · 🔑 đã đăng nhập · 🎓 sinh viên · 🏢 NTD · 🛡 Admin.

### Xác thực — `/auth`

| Method | Đường dẫn | Quyền | Mục đích |
| --- | --- | --- | --- |
| POST | `/auth/register` | 🌐 | Đăng ký (`role`: student / employer), gửi OTP → `201 { userId }` |
| POST | `/auth/verify-email` | 🌐 | Xác thực OTP, đăng nhập luôn → `{ accessToken, user }` + cookie |
| POST | `/auth/resend-otp` | 🌐 | Gửi lại OTP (cách nhau ≥ 60 giây) |
| POST | `/auth/login` | 🌐 | Đăng nhập `{ email, password, remember }` |
| POST | `/auth/refresh` | cookie | Cấp access token mới, xoay vòng refresh token |
| POST | `/auth/logout` | cookie | Thu hồi refresh token, xoá cookie |
| GET | `/auth/me` | 🔑 | Người dùng hiện tại |
| POST | `/auth/forgot-password` | 🌐 | Gửi link đặt lại mật khẩu (luôn `204`) |
| POST | `/auth/reset-password` | 🌐 | Đặt mật khẩu mới, đăng xuất mọi thiết bị |

### Tài khoản của tôi

| Method | Đường dẫn | Quyền | Mục đích |
| --- | --- | --- | --- |
| POST | `/me/password` | 🔑 | Đổi mật khẩu |
| GET, PATCH | `/me/contact` | 🔑 | Thông tin liên hệ |
| GET | `/me/sessions` | 🔑 | Danh sách thiết bị đang đăng nhập |
| DELETE | `/me/sessions/:id` | 🔑 | Đăng xuất một thiết bị |
| POST | `/me/sessions/revoke-others` | 🔑 | Đăng xuất mọi thiết bị khác |
| GET | `/me/reports` | 🔑 | Báo cáo vi phạm tôi đã gửi |

### Công khai, danh mục, tệp

| Method | Đường dẫn | Quyền | Mục đích |
| --- | --- | --- | --- |
| GET | `/home` | 🌐+ | Dữ liệu trang chủ |
| GET | `/jobs` | 🌐+ | Tìm việc (lọc `q`, `province`, `ward`, `industries`, `salary*`, `slots`, `skills`, `verified`, `sort`…) |
| GET | `/jobs/count-without` | 🌐 | Số kết quả nếu bỏ một bộ lọc |
| GET | `/jobs/:id` | 🌐+ | Chi tiết tin (`410 { reason }` khi đã đóng / hết hạn / bị ẩn) |
| GET | `/jobs/:id/similar` | 🌐+ | Tin tương tự |
| GET | `/employers/:slug`, `/employers/:slug/jobs` | 🌐+ | Trang NTD và tin của NTD |
| GET | `/catalog/:type` | 🌐 | Danh mục: `industries`, `skills`, `job-types`, `locations`, `report-reasons`, `schools`… (`?parentId=&q=`) |
| POST | `/files` | 🔑 | Tải tệp (multipart `file`, `purpose`: logo / avatar / cv / verification_document / report_evidence) |
| GET | `/files/:id/view-url` | 🔑 | Lấy link xem tệp riêng tư có chữ ký |
| GET | `/files/:id/content?expires&sig` | link ký | Tải nội dung tệp riêng tư |

### Sinh viên — `/student`, ứng tuyển

| Method | Đường dẫn | Mục đích |
| --- | --- | --- |
| GET | `/student/profile` | Hồ sơ đầy đủ (kèm `completeness`, `version`) |
| PATCH | `/student/profile/basic` · `/education` · `/bio` | Sửa từng phần hồ sơ (gửi `version`) |
| PUT | `/student/profile/skills` | Thay danh sách kỹ năng |
| POST · PUT · DELETE | `/student/experiences[/:id]` | Kinh nghiệm |
| POST · PATCH | `/student/cvs[/:id]` | Thêm / đổi tên, đặt mặc định CV |
| POST | `/student/cvs/:id/archive` · `/restore` | Lưu trữ / khôi phục CV (không xoá) |
| PUT | `/student/preferences` | Khu vực, ngành mong muốn |
| GET · PATCH | `/student/privacy` | Chia sẻ liên hệ, cho phép tính điểm phù hợp |
| GET · PUT | `/student/availability` | Lịch rảnh trong tuần (lưu cả lịch) |
| GET | `/student/overview` · `/student/dashboard` | Thông tin nhanh / trang tổng quan |
| GET | `/student/profile-views` | NTD đã xem hồ sơ |
| GET | `/student/saved-jobs` · `/saved-jobs/ids` | Việc đã lưu |
| PUT · DELETE | `/student/saved-jobs/:jobId` | Lưu / bỏ lưu |
| POST | `/student/saved-jobs/bulk-delete` | Bỏ lưu nhiều việc |
| GET | `/jobs/:id/apply-eligibility` · `/jobs/:id/apply-preview` | Kiểm tra điều kiện / xem trước khi ứng tuyển |
| POST | `/applications` | Nộp đơn (header `Idempotency-Key`) |
| GET | `/student/applications` · `/student/applications/:id` | Danh sách / chi tiết đơn |
| POST | `/student/applications/:id/seen` · `/withdraw` | Đánh dấu đã xem / rút đơn |
| GET | `/student/interviews` | Lịch phỏng vấn (`tab=upcoming\|past\|cancelled`) |
| POST | `/student/interviews/:id/confirm` · `/reschedule-request` | Xác nhận / xin đổi giờ |
| GET | `/student/interviews/:id/reschedule-suggestions` | Gợi ý khung giờ đổi |
| GET | `/student/offers/:id` | Xem đề nghị nhận việc |
| POST | `/student/offers/:id/accept` · `/decline` | Chấp nhận / từ chối đề nghị |

### Nhà tuyển dụng — `/employer`

| Method | Đường dẫn | Mục đích |
| --- | --- | --- |
| GET · PUT | `/employer/profile` | Hồ sơ đơn vị |
| GET | `/employer/overview` · `/employer/dashboard` | Thông tin nhanh / tổng quan "Cần xử lý" |
| GET | `/employer/verification` | Trạng thái xác minh + nháp |
| PUT | `/employer/verification/draft` | Lưu nháp wizard xác minh |
| POST | `/employer/verification/submit` | Gửi xác minh (giấy tờ + eKYC) |
| GET · POST | `/employer/jobs` | Danh sách tin / tạo nháp |
| GET · PUT · DELETE | `/employer/jobs/:id` | Xem / lưu / xoá nháp |
| PATCH | `/employer/jobs/:id/quick` | Sửa nhanh số lượng, hạn nộp (không cần duyệt lại) |
| POST | `/employer/jobs/:id/submit` · `/withdraw-revision` | Gửi duyệt / rút bản chờ duyệt |
| POST | `/employer/jobs/:id/status` | Tạm dừng / mở lại / đóng tin |
| POST | `/employer/jobs/:id/duplicate` | Nhân bản tin |
| GET | `/employer/jobs/:id/applications` | Ứng viên của tin (lọc, sắp xếp) |
| GET | `/employer/applications/:id` | Chi tiết ứng viên |
| POST | `/employer/applications/:id/seen` · `/transition` | Đánh dấu đã xem / chuyển trạng thái (xem xét, từ chối) |
| POST | `/employer/applications/bulk-transition` | Xử lý hàng loạt (≤ 100 đơn) |
| PUT | `/employer/applications/:id/note` | Ghi chú nội bộ |
| GET | `/employer/applications/:id/interview-draft` · `/interview-suggestions` · `/interview-check` | Chuẩn bị lịch PV, gợi ý giờ, kiểm tra trùng |
| POST | `/employer/interviews` | Tạo lịch phỏng vấn |
| GET | `/employer/interviews` · `/employer/interviews/:id` | Danh sách (list / week) / chi tiết |
| PUT | `/employer/interviews/:id` | Sửa lịch |
| POST | `/employer/interviews/:id/cancel` · `/result` | Huỷ (bắt buộc lý do) / ghi kết quả |
| POST | `/employer/interviews/:id/reschedule/:requestId` | Trả lời yêu cầu đổi giờ |
| GET | `/employer/applications/:id/offer-draft` | Nội dung gợi ý cho đề nghị |
| POST | `/employer/applications/:id/offers/preview` | Xem trước đề nghị |
| GET · POST | `/employer/applications/:id/offers` | Lịch sử / gửi đề nghị (phiên bản mới) |
| GET | `/employer/offers` · `/employer/offers/:id` | Danh sách / chi tiết đề nghị |
| POST | `/employer/offers/:id/revoke` | Thu hồi đề nghị |
| GET | `/employer/stats` · `/employer/stats/export.csv` | Thống kê tuyển dụng, xuất CSV |

### Quản trị — `/admin`

| Method | Đường dẫn | Mục đích |
| --- | --- | --- |
| GET | `/admin/dashboard` · `/admin/queue-counts` | Tổng quan, số việc chờ xử lý |
| GET | `/admin/verifications` · `/admin/verifications/:id` | Hàng đợi / chi tiết xác minh NTD |
| POST | `/admin/verifications/:id/decision` | Duyệt / yêu cầu bổ sung / từ chối |
| GET | `/admin/moderation/jobs?tab=` · `/admin/moderation/jobs/:id` | Hàng đợi kiểm duyệt tin (new / revisions / changes_requested / published / hidden) |
| POST | `/admin/moderation/jobs/:id/decision` | approve / request_changes / reject / hide / unhide |
| GET | `/admin/reports` · `/admin/reports/:id` | Hàng đợi / chi tiết báo cáo |
| POST | `/admin/reports/:id/assign` · `/actions` · `/resolve` | Nhận xử lý / ghi chú / kết luận |
| GET | `/admin/users` · `/admin/users/export.csv` · `/admin/users/:id` | Người dùng |
| GET | `/admin/users/:id/lock-impact` | Xem trước ảnh hưởng khi khoá |
| POST | `/admin/users/:id/lock` · `/unlock` · `/revoke-sessions` | Khoá / mở khoá / đăng xuất mọi thiết bị |
| GET | `/admin/audit-logs` · `/admin/audit-logs/export.csv` | Nhật ký hoạt động (phân trang con trỏ, CSV ≤ 10.000 dòng) |
| GET | `/admin/stats/:tab` · `/admin/stats/:tab/export.csv` | Thống kê theo tab, xuất CSV |
| GET · POST | `/admin/catalog/:type` | Danh mục: danh sách / thêm |
| PATCH | `/admin/catalog/:type/:id` | Sửa / bật / tắt mục danh mục |
| POST | `/admin/catalog/locations/import` | Nhập đơn vị hành chính từ tệp (`?dryRun=true`) |

### Thông báo, báo cáo (mọi vai trò đã đăng nhập)

| Method | Đường dẫn | Mục đích |
| --- | --- | --- |
| GET | `/notifications` · `/notifications/unread-count` | Danh sách / số chưa đọc |
| POST | `/notifications/:id/read` · `/notifications/read` · `/notifications/read-all` | Đánh dấu đã đọc |
| GET · PUT | `/notification-preferences` | Bật / tắt email theo loại thông báo |
| GET | `/reports/config` | Lý do báo cáo, giới hạn |
| POST | `/reports` | Gửi báo cáo tin / NTD (`Idempotency-Key`) |

### Quy ước chung của API

- **Thành công:** `{ "success": true, "message": "…", "data": { … } }`; API `204` không có body.
- **Lỗi:** `{ "success": false, "code": "OTP_INVALID", "message": "Mã không đúng, còn 3 lần thử.", "attemptsLeft": 3 }` — trường bổ sung ở cấp cao nhất.
- **Trạng thái và hành động là dữ liệu ở server:** màn hình dựa vào `allowedActions` (ví dụ đơn: `review | schedule_interview | send_offer | revoke_offer | reject`; SV: `withdraw | reapply | accept | decline`), không tự suy ra.
- **Enum API chữ thường:** trạng thái đơn `applied | reviewing | interviewing | offered | hired | rejected | withdrawn | offer_declined`; tin `draft | pending_review | changes_requested | open | paused | rejected | hidden | closed` (+ `expired` tính từ hạn nộp).
- **Ngày giờ:** ISO 8601 UTC; "hôm nay", hạn nộp, hạn đề nghị tính theo giờ Việt Nam.
- **Địa chỉ:** `{ provinceId, wardId }` (địa giới 2 cấp, không còn quận/huyện).
- **Tìm kiếm:** không phân biệt dấu / hoa thường.

## 11. Xác thực và phân quyền

### Token và phiên

- **Access token:** JWT ký bằng `JWT_SECRET`, hạn `JWT_EXPIRES_IN` (mặc định 15 phút), payload `{ sub: userId, role, sid: sessionId }`, gửi qua header `Authorization: Bearer <token>`.
- **Refresh token:** chuỗi ngẫu nhiên, chỉ nằm trong cookie `refreshToken` (`httpOnly; SameSite=Lax; Path=/api/v1/auth`, `secure` ở production). CSDL chỉ lưu **bản băm** (`refresh_tokens`).
  - Mỗi lần `/auth/refresh`: thu hồi token cũ, cấp token mới, **giữ nguyên `session_id`** (một thiết bị = một phiên).
  - `remember: true` → cookie lưu 30 ngày; không → cookie phiên, hết hạn sau 1 ngày.
- **OTP và đặt lại mật khẩu:** bảng `user_tokens` (mỗi người một token cho mỗi mục đích, lưu bản băm). OTP 6 số, hạn 10 phút, sai 5 lần khoá 15 phút. Link đặt lại mật khẩu dùng một lần, hạn 30 phút, gửi tới `CLIENT_URL/dat-lai-mat-khau?token=…`.
- Đăng ký không tạo hồ sơ: hồ sơ sinh viên / NTD được tạo trống ở lần đầu vào khu của mình.

### Middleware (`src/middlewares/auth.middleware.js`)

| Middleware | Hành vi |
| --- | --- |
| `authenticate` | Kiểm tra JWT; **đọc CSDL mỗi request** để chặn tài khoản `LOCKED` (`403 ACCOUNT_LOCKED { lockReason }`) và phiên đã đăng xuất (`401`). Gắn `req.user = { id, role, sessionId }` |
| `optionalAuthenticate` | Cho API công khai: có token hợp lệ thì gắn `req.user`, không có / hết hạn thì bỏ qua |
| `authorize(...roles)` | Chỉ cho các vai trò liệt kê, sai → `403 FORBIDDEN` |

```js
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';

router.use(authenticate, authorize('employer'));            // cả router
router.get('/admin/users', authenticate, authorize('admin'), controller.list);  // từng route
```

### Phân quyền theo vai trò (RBAC) và theo dữ liệu

- **Theo vai trò:** `student`, `employer`, `admin` (CSDL: `STUDENT`, `EMPLOYER`, `ADMIN`). Chỉ sinh viên và NTD tự đăng ký; Admin tạo bằng cách đổi `role` trong CSDL.
- **Theo quyền sở hữu (trong service):** NTD chỉ thấy tin / đơn / lịch / đề nghị của đơn vị mình; sinh viên chỉ thấy đơn của mình. Truy vấn luôn kèm điều kiện chủ sở hữu, không khớp → `404` (không lộ việc bản ghi tồn tại).
- **Theo trạng thái:** ví dụ NTD chưa xác minh không gửi duyệt tin được (`403 EMPLOYER_NOT_VERIFIED`); thao tác không hợp lệ với trạng thái hiện tại → `409 TRANSITION_NOT_ALLOWED`.
- **Dữ liệu nhạy cảm:** SĐT / email ứng viên bị che tới khi sinh viên đồng ý chia sẻ hoặc đơn tới bước phỏng vấn; NTD không bao giờ thấy người báo cáo; kết quả phỏng vấn chỉ NTD xem.

## 12. Xử lý lỗi và bảo mật

### Xử lý lỗi

- Mọi lỗi nghiệp vụ: `throw new ApiError(status, code, message, details?, errors?)` (`src/utils/ApiError.js`). Express 5 tự bắt lỗi trong hàm `async`.
- `error.middleware.js`: `ApiError` → body thống nhất; JSON hỏng → `400 INVALID_JSON`; lỗi khác → ghi log, trả `500 INTERNAL_ERROR` (không lộ chi tiết); đường dẫn không tồn tại → `404 NOT_FOUND`.
- Mã HTTP dùng nhất quán:

| Mã | Khi nào | Ví dụ `code` |
| --- | --- | --- |
| 400 | Dữ liệu sai định dạng (API xác thực) | `VALIDATION_ERROR { errors }`, `OTP_INVALID` |
| 401 | Chưa đăng nhập / token hết hạn | `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `REFRESH_INVALID` |
| 403 | Không có quyền / tài khoản bị khoá | `FORBIDDEN`, `ACCOUNT_LOCKED`, `EMAIL_UNVERIFIED`, `EMPLOYER_NOT_VERIFIED` |
| 404 | Không tìm thấy hoặc không thuộc về bạn | `NOT_FOUND` |
| 409 | Xung đột trạng thái / dữ liệu | `VERSION_CONFLICT { currentVersion }`, `TRANSITION_NOT_ALLOWED`, `ALREADY_APPLIED`, `EMAIL_TAKEN` |
| 410 | Đã hết hạn / không còn | `OTP_EXPIRED`, `TOKEN_EXPIRED`, tin đã đóng `{ reason }` |
| 422 | Dữ liệu nghiệp vụ không hợp lệ (theo từng ô) | `VALIDATION_ERROR { fields }`, `PROFILE_INCOMPLETE { missing }`, `REASON_REQUIRED` |
| 429 | Vượt giới hạn | `TOO_MANY_ATTEMPTS { retryAfterSeconds }`, `RESEND_TOO_SOON`, `DAILY_LIMIT` |

### Validation

- Mỗi module có `*.validation.js` trả `{ field: message }` (rỗng = hợp lệ) và chuẩn hoá dữ liệu (cắt khoảng trắng, ép kiểu, giới hạn độ dài).
- API xác thực dùng middleware `validate(validator)` → `400`; các module khác gọi `assertValid` / `validationError` (`src/utils/http.js`) → `422 { fields }`.
- Mã danh mục (ngành, kỹ năng, khu vực, loại hình) được kiểm tra tồn tại và đang dùng; nội dung tin kiểm tra lại đầy đủ khi gửi duyệt.

### Bảo mật

| Biện pháp | Chi tiết |
| --- | --- |
| Mật khẩu | bcrypt (10 vòng), tối thiểu 8 ký tự, có chữ và số; không bao giờ trả về API |
| Token | Chỉ lưu bản băm của refresh token, OTP, token đặt lại mật khẩu; refresh token xoay vòng |
| Chống dò | Đăng nhập sai quá 5 lần / email hoặc 30 lần / IP trong 15 phút → `429`; OTP giới hạn lần nhập và lần gửi; `forgot-password` luôn `204`; so mật khẩu cả khi email không tồn tại |
| Khoá tức thì | `authenticate` kiểm tra trạng thái tài khoản và phiên mỗi request; khoá tài khoản thu hồi mọi refresh token |
| CORS + cookie | Chỉ cho `CLIENT_URL`, `credentials: true`; cookie `httpOnly`, `SameSite=Lax`, giới hạn `Path=/api/v1/auth` |
| Tệp tải lên | ≤ 10 MB, 1 tệp / request; loại tệp xác định bằng **magic bytes**, không tin `Content-Type`; tệp riêng tư (CV, giấy tờ, bằng chứng) không phục vụ tĩnh, chỉ qua link có chữ ký HMAC hết hạn sau 5 phút; Admin xem tệp người khác được ghi audit |
| Dữ liệu cá nhân | Chỉ lưu 4 số cuối CCCD; email không chứa SĐT / CCCD; liên hệ ứng viên bị che theo quyền riêng tư |
| SQL injection | Mọi truy vấn qua Prisma (tham số hoá) |
| XSS trong email | Biến trong mẫu email được escape HTML (`{{ten}}`) |
| Đồng thời | Khoá lạc quan (`version`), cập nhật có điều kiện, ràng buộc unique (`active_slot`, `open_key`), idempotency key |
| Khác | Tắt header `X-Powered-By`; tắt Swagger và `/dev/*` ở production; mọi thao tác quan trọng ghi `audit_logs` |

## 13. Kiểm thử

Kiểm thử **tích hợp API** bằng `node:test`: mỗi file khởi động app, gọi API thật với **database trong `.env`**, tự tạo dữ liệu tạm và tự dọn khi xong. Không gửi email thật. Chưa có unit test riêng.

| Lệnh | Phạm vi |
| --- | --- |
| `npm run test:auth` | Đăng ký, OTP, đăng nhập, refresh, đặt lại mật khẩu |
| `npm run test:dot1` | Danh mục, hồ sơ và xác minh NTD, tin tuyển dụng, kiểm duyệt, trang công khai |
| `npm run test:dot2` | Hồ sơ sinh viên, CV, lịch rảnh, ứng tuyển, đơn của tôi, việc đã lưu |
| `npm run test:dot3` | Xử lý ứng viên, phỏng vấn, đề nghị, thông báo, tổng quan |
| `npm run test:dot4` | Báo cáo vi phạm, khoá / mở khoá, nhật ký |
| `npm run test:dot5` | Thống kê, tài khoản, phiên đăng nhập, quyền riêng tư |

Yêu cầu: database đã `migrate deploy` (và đã seed danh mục). Nên dùng database riêng cho test nếu không muốn lẫn dữ liệu.

Viết test mới: thêm `test('…', async () => { … })` vào file đợt tương ứng hoặc tạo `tests/<ten>.api.test.js` + script trong `package.json`. Dữ liệu tạm đặt email theo đuôi riêng (ví dụ `@authtest.local`) để dọn được.
