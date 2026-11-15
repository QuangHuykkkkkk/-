# Backend — Student Part-time Job Platform

Node.js + Express 5 (ES Modules) + Prisma ORM + MySQL 8.

## Cài đặt và chạy (Windows)

```powershell
cd backend
npm install
copy .env.example .env          # sửa DATABASE_URL, JWT_SECRET
npx prisma migrate deploy       # tạo bảng (hoặc: npm run prisma:migrate khi đang phát triển)
npm run prisma:seed             # BẮT BUỘC: tạo 3 vai trò ADMIN / STUDENT / EMPLOYER
npm run dev                     # http://localhost:5000  —  kiểm tra: GET /api/v1/health
```

## Tài liệu API (Swagger)

- Giao diện: **http://localhost:5000/api-docs** — xem và gọi thử mọi API ("Try it out").
- File OpenAPI (JSON): http://localhost:5000/api-docs.json — import được vào Postman.
- API cần đăng nhập: gọi `/auth/login`, chép `accessToken`, bấm **Authorize** và dán vào ô `bearerAuth`. Cookie refresh token được trình duyệt tự gửi khi thử `/auth/refresh`, `/auth/logout`.
- Tắt ở production, trừ khi đặt `SWAGGER_ENABLED=true`.
- Viết tài liệu cho API mới: thêm block `@openapi` ngay trên các route trong `src/modules/<module>/<module>.routes.js` (xem mẫu ở `auth.routes.js`). Schema dùng chung (`User`, `Error`, `ValidationError`…) khai báo trong `src/config/swagger.js`.

## Tài khoản

Không có tài khoản dựng sẵn: tạo tài khoản bằng chức năng **Đăng ký** trên giao diện (sinh viên hoặc nhà tuyển dụng), xác thực email bằng mã OTP rồi đăng nhập.

Khi chưa cấu hình `SMTP_HOST`, mã OTP và liên kết đặt lại mật khẩu được **in ra console** của server, ví dụ:
`📧 [Email chưa cấu hình SMTP] To: ban@gmail.com | ... | OTP: 482913`

Tài khoản Admin không tự đăng ký được: đăng ký một tài khoản rồi đổi vai trò trong CSDL (ví dụ bằng `npx prisma studio`, sửa `role_id` của user sang id của vai trò ADMIN).

Kiểm thử API xác thực (dùng CSDL trong `.env`, tự tạo và xoá tài khoản `*@authtest.local`):

```powershell
npm run test:auth
```

## API xác thực — `/api/v1/auth`

Khớp đặc tả API mục B3 của prompt giao diện Đợt 0.

| Method | Đường dẫn | Body | Thành công | Lỗi |
| --- | --- | --- | --- | --- |
| POST | `/register` | `{ email, password, role: 'student'\|'employer' }` | `201 { userId }` | `409 EMAIL_TAKEN` |
| POST | `/verify-email` | `{ email, otp }` | `200 { accessToken, user }` + cookie | `400 OTP_INVALID {attemptsLeft}` · `410 OTP_EXPIRED` · `429 TOO_MANY_ATTEMPTS {retryAfterSeconds}` · `409 ALREADY_VERIFIED` |
| POST | `/resend-otp` | `{ email }` | `204` | `429 RESEND_TOO_SOON {retryAfterSeconds}` · `429 TOO_MANY_ATTEMPTS {retryAfterSeconds}` |
| POST | `/login` | `{ email, password, remember }` | `200 { accessToken, user }` + cookie | `401 INVALID_CREDENTIALS` · `403 ACCOUNT_LOCKED {lockReason}` · `403 EMAIL_UNVERIFIED` |
| POST | `/refresh` | (cookie `refreshToken`) | `200 { accessToken }` + cookie mới | `401 REFRESH_INVALID` · `403 ACCOUNT_LOCKED {lockReason}` |
| POST | `/logout` | — | `204` (thu hồi refresh token, xoá cookie) | — |
| GET | `/me` | Header `Authorization: Bearer <accessToken>` | `200 { user }` | `401 UNAUTHORIZED` |
| POST | `/forgot-password` | `{ email }` | `204` (luôn 204 — không tiết lộ email có tồn tại) | — |
| POST | `/reset-password` | `{ token, password }` | `204` (đăng xuất mọi thiết bị) | `410 TOKEN_EXPIRED` |

Dữ liệu sai định dạng ở mọi API: `400 VALIDATION_ERROR` kèm `errors: { field: message }`.

### Định dạng response

```jsonc
// Thành công (API 204 không có body)
{ "success": true, "message": "Đăng nhập thành công", "data": { "accessToken": "…", "user": { … } } }

// Lỗi: code + message, các trường bổ sung nằm ở cấp cao nhất
{ "success": false, "code": "OTP_INVALID", "message": "Mã không đúng, còn 3 lần thử.", "attemptsLeft": 3 }
```

### Đối tượng `user`

```json
{
  "id": 1,
  "email": "sv@demo.vn",
  "role": "student",
  "status": "active",
  "emailVerifiedAt": "2026-11-09T02:00:00.000Z",
  "lockReason": null,
  "displayName": "Nguyễn Minh Anh",
  "unreadNotifications": 0
}
```

- `role`: `student` | `employer` | `admin`; `status`: `unverified` | `active` | `locked` (chữ thường; CSDL lưu chữ hoa).
- `displayName` = họ tên → tên đơn vị (NTD) → phần trước `@` của email.
- `unreadNotifications`: số thông báo chưa đọc (cho chuông trên navbar).

### Phiên đăng nhập

- **Access token**: JWT ngắn hạn (`JWT_EXPIRES_IN`, mặc định 15 phút), payload `{ sub, role }`, gửi qua header Bearer.
- **Refresh token**: chuỗi ngẫu nhiên, chỉ nằm trong cookie `httpOnly; SameSite=Lax; Path=/api/v1/auth`, CSDL lưu bản băm (`refresh_tokens`).
  - `remember: true` → cookie lưu `REFRESH_TOKEN_REMEMBER_TTL_DAYS` ngày (mặc định 30); không → cookie phiên, hết hạn sau `REFRESH_TOKEN_TTL_DAYS` ngày.
  - Mỗi lần `/refresh` token cũ bị thu hồi và cấp token mới (xoay vòng).
- **OTP**: 6 chữ số, hết hạn sau 10 phút, sai 5 lần → khoá nhập 15 phút, gửi lại cách nhau ≥ 60 giây (chỉnh trong `.env`). CSDL lưu bản băm (`email_verification_otps`).
- **Đặt lại mật khẩu**: token dùng một lần, hết hạn sau 30 phút (`password_reset_tokens`); liên kết gửi tới `CLIENT_URL/dat-lai-mat-khau?token=…`.
- Đăng ký **không** tạo hồ sơ nhà tuyển dụng — NTD bổ sung ở bước "Hoàn thiện hồ sơ đơn vị". Sinh viên được tạo hồ sơ trống.

### Middleware cho các module khác

```js
import { authenticate, authorize } from '../../middlewares/auth.middleware.js';
router.get('/', authenticate, authorize('admin'), controller.list); // req.user = { id, role }
```

## Cấu trúc

```
src/
  app.js, server.js
  config/        prisma.js, auth.js (thông số OTP, token, cookie)
  middlewares/   auth.middleware.js, validate.middleware.js, error.middleware.js
  modules/auth/  auth.routes / controller / service / repository / validation
  services/      emailService.js (Nodemailer; in ra console khi chưa có SMTP)
  utils/         ApiError.js, jwt.js, crypto.js
prisma/          schema.prisma, migrations/, seed.js
tests/           auth.api.test.js
```

## Xác minh nhà tuyển dụng (eKYC)

Nhà tuyển dụng hoàn thiện **Hồ sơ đơn vị** (`/ntd/ho-so-don-vi`) rồi gửi **Xác minh** (`/ntd/xac-minh`); admin duyệt tại `/admin/duyet-xac-minh`.

Mọi nhà tuyển dụng (công ty hoặc hộ kinh doanh — không nhận cá nhân không có giấy phép) phải xác minh **cả hai**: **giấy phép kinh doanh** (giấy chứng nhận đăng ký doanh nghiệp / hộ kinh doanh) **và danh tính người đại diện** (CCCD 2 mặt + quét khuôn mặt). Người trên CCCD phải là người đại diện pháp luật / chủ hộ ghi trên giấy phép.

Luồng: (1) tải giấy phép → hệ thống đọc MST, tên, địa chỉ, người đại diện + tra cứu Cục Thuế; (2) tải CCCD 2 mặt → điền sẵn Số CCCD, Họ tên, Ngày sinh, Giới tính, Nơi thường trú, Quê quán, Ngày hết hạn, Cấp bởi, Ngày cấp (QR + OCR, người dùng sửa được) → quét khuôn mặt → `POST /employers/me/verification/face-check` trả trạng thái ngay; (3) xác nhận & gửi.

Hệ thống tự kiểm tra trước khi đưa cho admin:

| Kiểm tra | Cách làm | Không đạt |
| --- | --- | --- |
| Ảnh đọc được | Kích thước, độ nét (Laplacian), độ sáng, lóa — `sharp` | Chặn, yêu cầu chụp lại |
| Mã số thuế | Định dạng + chữ số kiểm tra; tra cứu `api.vietqr.io` (tên, địa chỉ, tình trạng hoạt động) | Sai / không tồn tại / ngừng hoạt động → chặn |
| Tên đơn vị | So với tên đăng ký thuế | Đánh dấu rủi ro |
| MST trên giấy phép | Đọc chữ (OCR tiếng Việt — `tesseract.js`) | Khác MST đã khai → rủi ro cao |
| CCCD | Mã QR (`jsqr`): số CCCD, họ tên, ngày sinh, giới tính, ngày cấp phải khớp; OCR đọc quê quán, ngày hết hạn, nơi cấp; thẻ phải còn hạn (theo ngày in hoặc tính theo mốc tuổi 25/40/60) | Chặn |
| Giấy phép ↔ CCCD | Người đại diện / chủ hộ đọc trên giấy phép phải trùng họ tên trên CCCD | Khác → rủi ro cao (cần giấy uỷ quyền) |
| Người thật | Server cấp 3 động tác ngẫu nhiên (nhìn thẳng / quay trái / quay phải), hạn 3 phút, dùng 1 lần | Chặn |
| Khuôn mặt | So với ảnh chân dung trên CCCD (`@vladmandic/face-api`, chạy trên server) ngay sau khi quét; kết quả giữ 15 phút, khi gửi phải đúng các ảnh đã xác thực | Không khớp → chặn; khớp một phần → admin xem kỹ |
| Chống gian lận | Ảnh trùng với tài khoản khác (SHA-256), một CCCD đứng tên nhiều tài khoản, một MST chỉ một tài khoản | Đánh dấu rủi ro |

Bảo vệ dữ liệu: file CCCD / khuôn mặt / giấy phép lưu **mã hoá AES-256-GCM** trong `backend/storage/` (không có URL công khai, chỉ admin xem qua API); chỉ lưu bản băm + 4 số cuối của số CCCD; ảnh khuôn mặt bị xoá sau khi duyệt; người dùng phải tích đồng ý xử lý dữ liệu nhạy cảm (NĐ 13/2023).

**Biến môi trường** (xem `.env.example`): đặt `FILE_ENCRYPTION_KEY` (64 ký tự hex) — **không đổi khoá khi đã có file**. Lần chạy đầu, OCR tải dữ liệu tiếng Việt (vài MB) từ CDN về `storage/.cache`.

**Giới hạn:** nhận diện khuôn mặt miễn phí chặn được ảnh tĩnh, sai người, sai động tác — nhưng chưa chống được video giả / deepfake tinh vi. Khi cần mức đó, thêm nhà cung cấp eKYC (FPT.AI, VNPT eKYC…) trong `src/services/verification/face.js` (`FACE_PROVIDER`). Tra cứu MST qua dịch vụ miễn phí có giới hạn số lần gọi; khi không tra cứu được, hồ sơ được đánh dấu để admin tra cứu thủ công.

Kiểm thử (cần mạng ở lần đầu):

```powershell
npm run test:verification
```

## Đăng tin tuyển dụng

Dữ liệu nền (chạy `npm run prisma:seed`): 34 tỉnh/thành (sau sắp xếp 01/07/2025), 16 ngành nghề, 30 kỹ năng.

| Ai | Trang | API |
| --- | --- | --- |
| Nhà tuyển dụng | `/ntd/tin-tuyen-dung` (danh sách), `/tao-moi`, `/:id`, `/:id/sua` | `/api/v1/employers/me/jobs` |
| Admin | `/admin/kiem-duyet-tin` | `/api/v1/admin/jobs` |
| Mọi người | `/viec-lam` (tìm việc), `/viec-lam/:slug-:id` | `/api/v1/jobs`, `/api/v1/jobs/meta` |

**Vòng đời tin:** Nháp → *gửi đăng* → Đang tuyển (nội dung sạch, tự duyệt) hoặc Chờ duyệt (có dấu hiệu) → admin Duyệt / Từ chối. Đang tuyển ⇄ Tạm dừng; Đóng tin; hết hạn nộp → tự đóng; admin có thể Ẩn / Khôi phục tin vi phạm. Nhân bản tin bất kỳ thành nháp mới; chỉ xoá được tin nháp / bị từ chối.

**Quy tắc chống lừa đảo:**
- Chỉ đơn vị **đã xác minh** (giấy phép + CCCD + khuôn mặt) mới gửi đăng được; chưa xác minh chỉ lưu nháp. Đơn vị mất xác minh → tin không còn hiện công khai.
- Kiểm tra dữ liệu: lương ≥ lương tối thiểu (vùng IV, `src/config/jobs.js`), hạn nộp từ ngày mai đến 60 ngày, ca làm 1–12 giờ không trùng nhau, mô tả ≥ 50 ký tự, tối đa 10 kỹ năng.
- Kiểm tra nội dung (`src/services/jobModeration.js`) → chờ admin duyệt khi có: thu phí / đặt cọc / giữ giấy tờ, đa cấp, "làm nhiệm vụ online", cờ bạc / tiền ảo, SĐT / Zalo / Telegram / email trong nội dung, lương cao bất thường, > 30 giờ/tuần, ca đêm.
- Giới hạn: 20 tin đang hoạt động / đơn vị, 10 lần gửi đăng / ngày. Sửa tin đang hiển thị mà nội dung mới có dấu hiệu → tạm ẩn chờ duyệt.

Kiểm thử: `npm run test:jobs`

## Khu vực quản trị (admin)

Đủ 8 mục trên menu `/admin` — mỗi chức năng là một module trong `src/modules/` theo cấu trúc routes → controller → service → repository → validation:

| Menu | Trang | API | Module |
| --- | --- | --- | --- |
| Dashboard | `/admin` | `/api/v1/admin/dashboard/{overview,pending,timeseries,breakdown}` | `dashboard` |
| Người dùng | `/admin/nguoi-dung` | `/api/v1/admin/users` | `users` |
| Duyệt xác minh | `/admin/duyet-xac-minh` | `/api/v1/admin/verifications` | `verifications` |
| Kiểm duyệt tin | `/admin/kiem-duyet-tin` | `/api/v1/admin/jobs` | `jobs` |
| Báo cáo vi phạm | `/admin/bao-cao-vi-pham` | `/api/v1/admin/reports` (người dùng gửi: `/api/v1/reports`) | `reports` |
| Danh mục | `/admin/danh-muc` | `/api/v1/admin/categories/{industries,skills,locations}` | `categories` |
| Thống kê | `/admin/thong-ke` | (dùng chung API dashboard) | `dashboard` |
| Nhật ký | `/admin/nhat-ky` | `/api/v1/admin/audit-logs` | `auditLogs` |

- **Số việc cần xử lý** trên menu là số thật (hồ sơ xác minh, tin chờ duyệt, báo cáo chưa xử lý), cập nhật mỗi phút.
- **Người dùng:** tìm kiếm / lọc; khoá (đăng xuất mọi thiết bị, chặn ngay cả token còn hạn; tin của NTD bị khoá biến khỏi trang tìm việc) / mở khoá; đổi vai trò; tạo tài khoản admin. Không tự khoá / tự đổi vai trò; luôn giữ ít nhất 1 admin hoạt động.
- **Báo cáo vi phạm:** sinh viên / NTD báo cáo tin từ trang chi tiết việc làm. Tin bị ≥ 3 người báo cáo → tự tạm gỡ chờ kiểm duyệt. Admin: nhận xử lý → xác nhận vi phạm (kèm ẩn tin / khoá NTD) hoặc không vi phạm; người báo cáo nhận thông báo kết quả.
- **Danh mục:** thêm / đổi tên; ngành nghề có "Ngừng dùng"; chỉ xoá được mục chưa dùng ở đâu.
- **Nhật ký:** mọi thao tác admin (và tự động của hệ thống) được ghi vào bảng `admin_audit_logs`, chỉ đọc qua API.

Tạo admin đầu tiên: đăng ký tài khoản thường → `npx prisma studio` → đổi `role_id` sang vai trò ADMIN. Các admin sau tạo ngay trên trang Người dùng.

Kiểm thử: `npm run test:admin` (toàn bộ: `test:auth`, `test:verification`, `test:jobs`, `test:admin`).

## Khu vực nhà tuyển dụng — tuyển dụng

Đủ 8 mục trên menu `/ntd`:

| Menu | Trang | API | Module |
| --- | --- | --- | --- |
| Tổng quan | `/ntd` | `/api/v1/employers/me/dashboard/{overview,pending}` | `employerDashboard` |
| Hồ sơ đơn vị · Xác minh | `/ntd/ho-so-don-vi`, `/ntd/xac-minh` | `/api/v1/employers/me/{profile,verification}` | `employers` |
| Tin tuyển dụng | `/ntd/tin-tuyen-dung` | `/api/v1/employers/me/jobs` | `jobs` |
| Ứng viên | `/ntd/ung-vien`, `/ntd/ung-vien/:id` | `/api/v1/employers/me/applications` | `applications` |
| Lịch phỏng vấn | `/ntd/lich-phong-van` | `/api/v1/employers/me/interviews`, `…/applications/:id/interviews` | `interviews` |
| Đề nghị | `/ntd/de-nghi` | `/api/v1/employers/me/offers`, `…/applications/:id/offers` | `offers` |
| Thống kê | `/ntd/thong-ke` | `/api/v1/employers/me/dashboard/stats` | `employerDashboard` |

Phía sinh viên (để luồng chạy trọn): ứng tuyển ở trang chi tiết việc làm (`POST /api/v1/jobs/:id/apply`), trang **Đơn ứng tuyển** `/sinh-vien/don-ung-tuyen` (xác nhận / xin đổi lịch phỏng vấn, nhận / từ chối đề nghị, rút đơn). Mọi vai trò: trang **Thông báo** `/thong-bao` (`/api/v1/notifications`).

**Luồng hồ sơ:** Mới ứng tuyển → Đang xem xét (NTD mở hồ sơ) → Danh sách ngắn → Mời phỏng vấn (hẹn lịch) → Đã gửi đề nghị → Đã tuyển (SV nhận việc). NTD từ chối được ở mọi bước (kèm lý do, tự huỷ lịch / thu hồi đề nghị); SV rút đơn được trước khi nhận việc và ứng tuyển lại sau.

**Quy tắc:** phỏng vấn ≥ 30 phút nữa, ≤ 60 ngày, không trùng giờ với buổi khác của NTD; online phải có link họp, trực tiếp phải có địa điểm; mỗi hồ sơ một lịch đang hiệu lực. Đề nghị: lương ≥ lương tối thiểu, hạn trả lời 1–14 ngày, quá hạn tự hết hiệu lực; báo NTD khi tuyển đủ số lượng. Mọi bước đều gửi thông báo cho bên kia.

Kiểm thử: `npm run test:recruitment`

## Tài khoản của tôi & trang doanh nghiệp công khai

| API | Mô tả |
| --- | --- |
| `GET/PUT /auth/account` | Xem / sửa họ tên, số điện thoại (chuẩn hoá 0xxxxxxxxx, không trùng tài khoản khác) — mọi vai trò |
| `POST /auth/account/change-password` | Đổi mật khẩu: phải đúng mật khẩu cũ; giữ phiên hiện tại, đăng xuất thiết bị khác, huỷ link quên mật khẩu còn hạn, gửi thông báo cảnh báo |
| `POST /auth/account/logout-others` | Đăng xuất mọi thiết bị khác |
| `GET /companies` | Danh sách nhà tuyển dụng **đã xác minh** (lọc tên, tỉnh, ngành, đang tuyển) |
| `GET /companies/:id` | Trang doanh nghiệp: giới thiệu, số liệu (tin đã đăng, đã nhận việc); không trả email / SĐT liên hệ |
| `GET /jobs?employerId=` | Việc đang tuyển của một doanh nghiệp |

Module tài khoản đặt dưới `/auth` vì cookie refresh token chỉ gửi kèm đường dẫn `/api/v1/auth` — cần để biết phiên nào là phiên hiện tại.

Kiểm thử: `npm run test:account`
