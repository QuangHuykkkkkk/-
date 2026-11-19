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

## Đợt 1 — Tin tuyển dụng công khai

Khớp đặc tả API trong prompt UI Đợt 1; frontend gọi trực tiếp các API này (không còn dữ liệu giả lập). Chi tiết từng API: Swagger `/api-docs`.

```powershell
npx prisma migrate deploy   # migration 20261116120000_dot1_catalog_verification_jobs
npm run prisma:seed         # vai trò + danh mục (ngành, kỹ năng, loại hình, giấy tờ, lý do báo cáo, khu vực 3 cấp)
npm run seed:demo           # (tuỳ chọn) tài khoản demo + 51 tin; mật khẩu Demo1234
npm run test:dot1           # kiểm thử luồng Đợt 1 với CSDL trong .env (tự dọn dữ liệu tạm)
```

Tài khoản demo: `admin@demo.vn` · `ntd@demo.vn` (chưa xác minh) · `ntd2@demo.vn` (đã xác minh) · `ntd-cho@demo.vn` (đang chờ duyệt xác minh) · `sv@demo.vn`.

Frontend chỉ cần `VITE_API_URL` trong `frontend/.env` trỏ tới backend (ví dụ `http://localhost:5000/api/v1`).

| Nhóm | API |
| --- | --- |
| Tệp | `POST /files` (multipart `file`, `purpose`: `logo` \| `verification_document`) · `GET /files/:id/view-url` · `GET /files/:id/content?expires&sig` |
| Danh mục (Admin) | `GET/POST /admin/catalog/:type` · `PATCH /admin/catalog/:type/:id` · `GET /admin/catalog/:type/check-name` · `POST /admin/catalog/locations/import[?dryRun=true]` |
| Danh mục (công khai) | `GET /catalog/:type?parentId=&q=` |
| NTD | `GET/PUT /employer/profile` · `GET /employer/overview` · `GET /employer/verification` · `PUT /employer/verification/draft` · `POST /employer/verification/submit` |
| Admin xác minh | `GET /admin/verifications` · `GET /admin/verifications/:id` · `POST /admin/verifications/:id/decision` |
| Tin của NTD | `GET/POST /employer/jobs` · `GET/PUT/DELETE /employer/jobs/:id` · `PATCH …/quick` · `POST …/submit` · `…/withdraw-revision` · `…/status` · `…/duplicate` |
| Admin kiểm duyệt | `GET /admin/moderation/jobs?tab=` · `GET /admin/moderation/jobs/:id` · `POST /admin/moderation/jobs/:id/decision` |
| Công khai | `GET /jobs` · `GET /jobs/count-without` · `GET /jobs/:id` (404 / 410 `{ reason, title }`) · `GET /jobs/:id/similar` · `GET /employers/:slug` · `GET /employers/:slug/jobs` · `GET /home` |

Quy ước chung:

- Lỗi theo từng ô: `422 { code: 'VALIDATION_ERROR', fields: { tenTruong: 'thông báo' } }` (gửi xác minh thiếu giấy tờ có thêm `missingDocuments`).
- Sửa đồng thời: bản ghi có `version`; sai version → `409 VERSION_CONFLICT { currentVersion }`.
- Tìm kiếm không phân biệt dấu / hoa thường (server chuẩn hoá chuỗi).
- Tệp ≤ 10 MB, loại tệp kiểm tra theo **nội dung** (không tin Content-Type). Logo công khai tại `/uploads/public/…`; giấy tờ xác minh nằm ở `uploads/private/`, chỉ xem qua link có chữ ký, hết hạn sau `FILE_VIEW_URL_TTL_SECONDS`, mỗi lần cấp link ghi vào `file_view_logs`.
- Không lưu số CCCD đầy đủ — chỉ 4 số cuối.
- Sửa tin đang tuyển: nội dung mới nằm ở `working_copy` → gửi duyệt thành `job_post_revisions` (kind `EDIT`); trang công khai vẫn hiện bản cũ tới khi Admin duyệt.

## Đợt 2 — Sinh viên ứng tuyển được

Khớp đặc tả API trong prompt UI Đợt 2 (Bước 1–4). Chi tiết từng API: Swagger `/api-docs` (nhóm **Student - …**).

```powershell
npx prisma migrate deploy   # migration 20261119090000_dot2_student_applications
npx prisma generate
npm run seed:dot2           # (tuỳ chọn, sau seed:demo) hồ sơ + 9 đơn đủ 8 trạng thái cho sv@demo.vn; thêm sv-moi@demo.vn (hồ sơ trống)
npm run test:dot2           # kiểm thử luồng Đợt 2 với CSDL trong .env (tự dọn dữ liệu tạm)
```

| Nhóm | API |
| --- | --- |
| Tệp | `POST /files` thêm `purpose`: `avatar` (ảnh, công khai) · `cv` (chỉ PDF, riêng tư) — chỉ sinh viên |
| Hồ sơ | `GET /student/profile` · `PATCH /student/profile/basic` · `…/education` · `…/bio` · `PUT /student/profile/skills` |
| Kinh nghiệm | `POST /student/experiences` · `PUT/DELETE /student/experiences/:id` |
| CV | `POST /student/cvs` · `PATCH /student/cvs/:id` · `POST /student/cvs/:id/archive` · `…/restore` |
| Khác | `PUT /student/preferences` · `PATCH /student/privacy` · `GET/PUT /student/availability` · `GET /student/overview` · `GET /catalog/schools?q=` |
| Ứng tuyển | `GET /jobs/:id/apply-eligibility` · `GET /jobs/:id/apply-preview` · `POST /applications` (header `Idempotency-Key`) |
| Đơn của tôi | `GET /student/applications?tab=&q=&sort=&page=` · `GET /student/applications/:id` · `POST …/:id/seen` · `POST …/:id/withdraw` |
| Việc đã lưu | `GET /student/saved-jobs/ids` · `GET /student/saved-jobs?q=&filter=&sort=&page=` · `PUT/DELETE /student/saved-jobs/:jobId` · `POST /student/saved-jobs/bulk-delete` |

Quy ước và nguyên tắc nghiệp vụ:

- Mọi API sửa hồ sơ trả về **toàn bộ hồ sơ** như `GET /student/profile` (kèm `completeness` và `version` mới). `basic`, `education`, `bio` bắt buộc gửi `version` (sai → `409 VERSION_CONFLICT`).
- Mức hoàn thiện do server tính (`config/students.js` → `COMPLETENESS_ITEMS`, tổng trọng số 100); `missing[].section` là thẻ cần cuộn tới.
- **CV không xoá được, chỉ lưu trữ.** Luôn có đúng một CV mặc định trong các CV đang dùng (tối đa 5 → `422 MAX_CVS`).
- **Lịch rảnh** lưu cả lịch một lần; khung chồng nhau → `422 OVERLAP { slots }`; ca qua đêm gửi thành 2 khung (`22:00–23:59` + `00:00–02:00` hôm sau). `isStale = true` khi cập nhật lần cuối quá 120 ngày.
- **Bản chụp:** khi nộp, đơn lưu `profile_snapshot` (hồ sơ, kỹ năng, kinh nghiệm, lịch rảnh, CV) và `job_snapshot` (nội dung tin). Chi tiết đơn trả `snapshot`, `jobRevision`; `job.hasNewerRevision` cho biết tin đã sửa sau khi nộp.
- **Không trùng đơn:** cột `active_slot` (= 1 khi đơn còn hiệu lực, NULL khi đã kết thúc) + unique `(job_post_id, student_profile_id, active_slot)` → CSDL chặn 2 đơn còn hiệu lực cho cùng một tin, nộp lại được sau khi rút / bị từ chối / từ chối đề nghị (`STUDENT_CONFIG.allowReapplyAfter…`).
- **Chống bấm hai lần / mất mạng:** cùng `Idempotency-Key` → trả lại đơn đã tạo (`200 { replayed: true }`), không tạo đơn mới.
- **Rút hồ sơ** chỉ khi `applied` / `reviewing`; trạng thái vừa đổi → `409 TRANSITION_NOT_ALLOWED { currentStatus }`. Frontend dựa vào `allowedActions` (`withdraw`, `reapply`), không tự suy ra.
- Trạng thái đơn (API): `applied | reviewing | interviewing | offered | hired | rejected | withdrawn | offer_declined` (`SHORTLISTED` trong CSDL hiển thị là `reviewing`).
- Điểm phù hợp (`services/schedule.js` → `computeMatch`) chỉ để tham khảo; `null` khi hồ sơ chưa có lịch rảnh hoặc kỹ năng.
- `GET /jobs`, `/home`, `/jobs/:id/similar`, `/employers/:slug/jobs` nhận token sinh viên (không bắt buộc): thẻ tin có thêm `applied`, `saved`; `/jobs`, `/home` có thêm `appliedJobIds`, `savedJobIds`.
- Ứng tuyển / rút đơn tạo thông báo cho NTD (`link: /ntd/tin/:jobId/ung-vien` — màn hình làm ở Đợt 3).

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
