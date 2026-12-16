# Backend — Student Part-time Job Platform

Node.js + Express 5 (ES Modules) + Prisma ORM + MySQL 8.

## Cài đặt và chạy (Windows)

```powershell
cd backend
npm install
copy .env.example .env          # sửa DATABASE_URL, JWT_SECRET
npx prisma migrate deploy       # tạo toàn bộ 40 bảng
npm run prisma:seed             # danh mục + dữ liệu demo (chỉ danh mục: npm run prisma:seed -- --catalog-only)
npm run dev                     # http://localhost:5000  —  kiểm tra: GET /api/v1/health
```

### Migration và dữ liệu khởi tạo

- **Migration:** `20261202100000_init` (gộp từ các migration cũ ngày 02/12/2026) và `20261214100000_employer_industries` (đơn vị chọn nhiều ngành), `20261215100000_job_post_job_types` (tin chọn nhiều loại hình). Sửa `schema.prisma` → `npm run prisma:migrate -- --name <ten_thay_doi>` để tạo migration mới.
- **Seed:** một file `prisma/seed.js`, chạy lại nhiều lần không bị trùng (danh mục upsert, phần demo bỏ qua nếu đã có):
  1. Danh mục: ngành nghề, kỹ năng, loại hình, lý do báo cáo, 34 tỉnh/thành + 3.321 phường/xã
  2. Demo: Admin, 8 NTD, 51 tin (44 đang tuyển), 1 yêu cầu xác minh chờ duyệt
  3. Demo: sv@demo.vn có hồ sơ, 3 CV, 9 đơn đủ 8 trạng thái, việc đã lưu; sv-moi@demo.vn hồ sơ trống

**CSDL tạo từ các migration cũ** (trước 02/12/2026) — chọn một trong hai cách:

```powershell
# Cách 1 — tạo lại từ đầu (MẤT dữ liệu đang có)
npx prisma migrate reset          # xoá CSDL, chạy migration init và seed

# Cách 2 — giữ dữ liệu, CHỈ khi CSDL đã khớp schema hiện tại (lệnh dưới in "No difference detected"; còn khác → dùng cách 1)
npx prisma migrate diff --from-url "<DATABASE_URL>" --to-schema-datamodel prisma/schema.prisma
# rồi trong MySQL: DELETE FROM _prisma_migrations;
npx prisma migrate resolve --applied 20261202100000_init
npx prisma migrate status         # "Database schema is up to date!"
```

## Tài liệu API (Swagger)

- Giao diện: **http://localhost:5000/api-docs** — xem và gọi thử mọi API ("Try it out").
- File OpenAPI (JSON): http://localhost:5000/api-docs.json — import được vào Postman.
- API cần đăng nhập: gọi `/auth/login`, chép `accessToken`, bấm **Authorize** và dán vào ô `bearerAuth`. Cookie refresh token được trình duyệt tự gửi khi thử `/auth/refresh`, `/auth/logout`.
- Tắt ở production, trừ khi đặt `SWAGGER_ENABLED=true`.
- Viết tài liệu cho API mới: thêm block `@openapi` ngay trên các route trong `src/modules/<module>/<module>.routes.js` (xem mẫu ở `auth.routes.js`). Schema dùng chung (`User`, `Error`, `ValidationError`…) khai báo trong `src/config/swagger.js`.

## Tài khoản

Sau `npm run prisma:seed` có sẵn các tài khoản demo (mật khẩu `Demo1234`): `admin@demo.vn` · `ntd@demo.vn` (chưa xác minh) · `ntd2@demo.vn` (đã xác minh) · `ntd-cho@demo.vn` (chờ duyệt xác minh) · `sv@demo.vn` (có đơn ứng tuyển) · `sv-moi@demo.vn` (hồ sơ trống). Tài khoản mới: dùng chức năng **Đăng ký** trên giao diện, xác thực email bằng mã OTP rồi đăng nhập.

Khi chưa cấu hình `SMTP_HOST`, mã OTP và liên kết đặt lại mật khẩu được **in ra console** của server, ví dụ:
`📧 [Email chưa cấu hình SMTP] To: ban@gmail.com | ... | OTP: 482913`

Tài khoản Admin không tự đăng ký được: đăng ký một tài khoản rồi đổi vai trò trong CSDL (ví dụ bằng `npx prisma studio`, sửa cột `role` của user thành `ADMIN`).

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
- Tệp ≤ 10 MB, loại tệp kiểm tra theo **nội dung** (không tin Content-Type). Tệp riêng tư (giấy tờ xác minh, CV, bằng chứng báo cáo) chỉ xem qua link có chữ ký của backend, hết hạn sau `FILE_VIEW_URL_TTL_SECONDS`; Admin xem tệp của người khác được ghi vào nhật ký hoạt động.
- **Nơi lưu tệp:** có `CLOUDINARY_URL` trong `.env` → lưu trên Cloudinary (logo / ảnh đại diện công khai qua CDN; tệp riêng tư loại `authenticated`, backend tự tải về rồi trả cho người xem, không lộ URL Cloudinary). Không có → lưu ở `uploads/public/` (phục vụ tại `/uploads/public/…`) và `uploads/private/`. Tệp cũ trên ổ đĩa vẫn đọc được sau khi chuyển; chuyển hết lên Cloudinary: `npm run storage:to-cloudinary -- --dry-run` rồi `npm run storage:to-cloudinary`.
- Không lưu số CCCD đầy đủ — chỉ 4 số cuối.
- Sửa tin đang tuyển: nội dung mới nằm ở `working_copy` → gửi duyệt thành `job_post_revisions` (kind `EDIT`); trang công khai vẫn hiện bản cũ tới khi Admin duyệt.

## Khu vực 2 cấp (đơn vị hành chính từ 01/07/2025)

Danh mục khu vực theo đơn vị hành chính mới: **34 tỉnh/thành phố → 3.321 phường/xã/đặc khu**, không còn cấp quận/huyện.
Dữ liệu nằm ở `prisma/data/vn-locations.json` (`[[mã tỉnh, tên, [[mã phường/xã, tên]]]]`, nguồn: provinces.open-api.vn v2).

- Mọi chuỗi địa chỉ trong API là `{ provinceId, wardId }` (bỏ `districtId`); thẻ tin trả `ward` + `province`.
- Tìm việc lọc theo `province` và `ward` (thay cho `district`); khu vực mong muốn của sinh viên là phường/xã.
## Đợt 2 — Sinh viên ứng tuyển được

Khớp đặc tả API trong prompt UI Đợt 2 (Bước 1–4). Chi tiết từng API: Swagger `/api-docs` (nhóm **Student - …**).

```powershell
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
- Ứng tuyển / rút đơn tạo thông báo cho NTD (`application.submitted` / `application.withdrawn`, link `/ntd/ung-vien/:id`).

## Đợt 3 — Khép kín quy trình tuyển dụng

NTD xử lý ứng viên → hẹn phỏng vấn → gửi đề nghị → **SV chấp nhận thì thành Đã tuyển**. Kèm trung tâm thông báo + email và trang tổng quan "Cần xử lý". Phạm vi kết thúc ở "Đã tuyển" (không có ca làm, chấm công, lương, đánh giá). Chi tiết: Swagger nhóm **Employer - Applicants**, **Interviews**, **Offers**, **Notifications**, **Dashboard**.

```powershell
npm run test:dot3           # kiểm thử luồng Đợt 3 (không gửi email thật, tự dọn dữ liệu tạm)
```

| Nhóm | API |
| --- | --- |
| Ứng viên (NTD) | `GET /employer/jobs/:id/applications?status=&q=&skills=&school=&district=&slots=&from=&to=&minScore=&unseen=&sort=` · `GET /employer/applications/:id` · `POST …/:id/seen` · `POST …/:id/transition` · `POST /employer/applications/bulk-transition` · `PUT …/:id/note` · `GET /files/:id/view-url?applicationId=` (xem CV) |
| Phỏng vấn (NTD) | `GET /employer/applications/:id/interview-draft` · `…/interview-suggestions` · `…/interview-check` · `POST /employer/interviews` · `GET /employer/interviews?view=list\|week` · `GET/PUT /employer/interviews/:id` · `POST …/:id/cancel` · `POST …/:id/reschedule/:requestId` · `POST …/:id/result` |
| Phỏng vấn (SV) | `GET /student/interviews?tab=upcoming\|past\|cancelled` · `POST …/:id/confirm` · `POST …/:id/reschedule-request` · `GET …/:id/reschedule-suggestions` |
| Đề nghị (NTD) | `GET /employer/applications/:id/offer-draft` · `POST …/:id/offers/preview` · `POST/GET /employer/applications/:id/offers` · `GET /employer/offers?tab=` · `GET /employer/offers/:id` · `POST …/:id/revoke` |
| Đề nghị (SV) | `GET /student/offers/:id` · `POST …/:id/accept` · `POST …/:id/decline` |
| Thông báo | `GET /notifications?filter=&group=&page=` · `GET /notifications/unread-count?afterId=` · `POST /notifications/:id/read` · `POST /notifications/read-all` · `POST /notifications/read` · `GET/PUT /notification-preferences` |
| Tổng quan | `GET /student/dashboard` · `GET /employer/dashboard?jobId=` |
| Dev | `GET /dev/email-templates` · `GET /dev/email-templates/:name` (HTML xem trước, chỉ ngoài production) |

Quy ước và nguyên tắc nghiệp vụ:

- **Luồng hợp lệ là dữ liệu ở server:** mọi màn hình nhận `allowedActions` (đơn: `review | schedule_interview | send_offer | view_offer | revise_offer | revoke_offer | reject`; lịch: `update | cancel | respond_reschedule | record_result` / SV: `confirm | request_reschedule | add_to_calendar`; đề nghị SV: `accept | decline`). NTD **không có** hành động "Đã tuyển".
- Từ chối ứng viên bắt buộc lý do (`422 REASON_REQUIRED`), `shareReasonWithStudent` mặc định tắt; từ chối sẽ huỷ lịch PV sắp tới và thu hồi đề nghị đang mở. `rejected` (NTD từ chối) và `offer_declined` (SV từ chối đề nghị) là hai trạng thái khác nhau.
- **Liên hệ ứng viên** bị che (`contact.visible = false`, chỉ có bản che `phoneMasked`) khi SV chọn `on_interview` và đơn chưa tới bước phỏng vấn.
- **Lịch phỏng vấn:** chỉ tạo khi đơn `reviewing` / `interviewing`, nhiều vòng (`roundNo`), lịch đầu tiên chuyển đơn sang `interviewing`. Gợi ý khung giờ lấy từ lịch rảnh của SV (7 ngày tới, không trùng lịch khác); cảnh báo mềm `OUTSIDE_AVAILABILITY`, `EMPLOYER_CONFLICT`, `CANDIDATE_CONFLICT`. Đổi giờ → về "Chờ xác nhận", lưu `previous` để SV thấy giờ cũ gạch ngang. Mỗi lịch tối đa một yêu cầu đổi giờ đang chờ (`409 PENDING_EXISTS`). `mode` API: `onsite | online` (nhận thêm `offline` cũ).
- **Đề nghị:** mỗi đơn một đề nghị `sent`; sửa = phiên bản mới (`versionNo + 1`, bản cũ `superseded`, không phản hồi được). Thu hồi bắt buộc lý do, đơn giữ trạng thái. Hạn phản hồi = hết ngày (giờ VN) của hôm nay + `expiresInDays` (1–14, mặc định 7); quá hạn → `expired`. Chấp nhận cần `acknowledged: true` + đúng `versionNo`; đề nghị vừa đổi → `409 OFFER_NOT_OPEN { currentStatus, latestOfferId }`.
- **Idempotency-Key** cho các thao tác không hoàn tác được (từ chối, hàng loạt, gửi / thu hồi / chấp nhận / từ chối đề nghị, huỷ lịch): gửi lại cùng khoá → kết quả lần trước kèm `replayed: true` (bảng `idempotency_records`, tự xoá sau 7 ngày).
- **Thông báo:** `type` dạng `nhóm.sự_kiện` theo `config/notifications.js` (nhóm, nhãn, email mặc định, loại bắt buộc `offer.sent`, `interview.scheduled`, `interview.cancelled`, loại quan trọng để hiện Toast). Email gửi **sau** khi transaction thành công, theo cài đặt của người nhận; email "đơn mới" của NTD gộp theo ngày (gửi từ 8:00 giờ VN).
- **Mẫu email:** `email-templates/` (HTML thuần, bảng 600px, CSS inline): `layout.html` + `interview-scheduled`, `interview-updated`, `interview-cancelled`, `offer-sent`, `offer-accepted`, `application-rejected`, `generic`, `digest`. Không chứa SĐT / CCCD.
- **Tác vụ định kỳ** (`services/scheduler.js`, mỗi 60 giây khi chạy server): hết hạn đề nghị, nhắc đề nghị sắp hết hạn (24 giờ), nhắc phỏng vấn 24 giờ trước (SV + NTD), việc đã lưu sắp hết hạn / đã đóng, email gộp theo ngày. Mỗi nhắc nhở có `dedupe_key` nên không gửi trùng.
- Biến môi trường mới: `SCHEDULER_ENABLED=false` (tắt tác vụ định kỳ), `SCHEDULER_INTERVAL_MS`, `NOTIFICATION_EMAILS=false` (chỉ thông báo trong hệ thống, không gửi email).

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

## Đợt 4 + 5: Báo cáo vi phạm, quản trị, thống kê, tài khoản

```powershell
npm run test:dot4
npm run test:dot5
```

| Nhóm | API |
| --- | --- |
| Báo cáo (SV, NTD) | `GET /reports/config` · `POST /reports` (Idempotency-Key) · `GET /me/reports` · bằng chứng: `POST /files` với `purpose=report_evidence` |
| Báo cáo (Admin) | `GET /admin/reports?tab=&scope=&grouped=` · `GET /admin/reports/:id` · `POST …/assign` · `POST …/actions` · `POST …/resolve` |
| Người dùng | `GET /admin/users` · `GET /admin/users/export.csv` · `GET /admin/users/:id` · `GET …/lock-impact` · `POST …/lock` · `POST …/unlock` · `POST …/revoke-sessions` |
| Nhật ký (chỉ đọc) | `GET /admin/audit-logs` (con trỏ) · `GET /admin/audit-logs/export.csv` (tối đa 10.000 dòng) |
| Tổng quan, thống kê | `GET /admin/dashboard?range=` · `GET /admin/queue-counts` · `GET /admin/stats/:tab` · `GET /admin/stats/:tab/export.csv?chart=` · `GET /employer/stats` · `GET /employer/stats/export.csv` |
| Tài khoản | `POST /me/password` · `GET/PATCH /me/contact` · `GET /me/sessions` · `DELETE /me/sessions/:id` · `POST /me/sessions/revoke-others` · `GET/PATCH /student/privacy` · `GET /student/profile-views` |

Quy tắc chính:

- **Báo cáo:** mỗi người chỉ có một báo cáo đang mở cho một đối tượng (ràng buộc duy nhất `reports.open_key`), tối đa `REPORT_DAILY_LIMIT` báo cáo mỗi ngày theo giờ Việt Nam. Nhận xử lý là cập nhật có điều kiện nên hai Admin không thể cùng nhận một báo cáo. NTD không nhận được thông tin về người báo cáo.
- **Khoá tài khoản:** kết luận "Khoá tài khoản" và thao tác khoá nằm trong cùng một transaction. Khoá NTD sẽ ẩn tin đang công khai, huỷ lịch phỏng vấn sắp tới, thu hồi đề nghị đang mở và giữ nguyên đơn. Khi mở khoá, tin bị ẩn do khoá chuyển về "Cần chỉnh sửa".
- **Phiên đăng nhập:** access token có `sid`. Mỗi request cần đăng nhập đều kiểm tra tài khoản và phiên trong CSDL, nên khoá tài khoản hoặc đăng xuất thiết bị có hiệu lực ngay.
- **Nhật ký:** gọi `writeAudit(tx, …)` trong cùng transaction với thao tác. Hành động mới phải khai báo trong `src/config/audit.js`. Nhật ký bắt đầu từ lúc nâng cấp, không dựng lại thao tác cũ. Riêng lịch sử trạng thái tài khoản được dựng lại từ ngày xác thực email và các tài khoản đang bị khoá.
- **Chia sẻ liên hệ:** thay đổi áp dụng cho đơn mới và đơn NTD chưa mở. Server tự đánh dấu đã mở khi NTD xem chi tiết. Khi `isDiscoverable = false`, API không trả điểm phù hợp, kể cả điểm đã tính trước đó.
- **Thống kê:** ngày tính theo giờ Việt Nam. Phễu đếm đơn từng đạt bước trong kỳ. Tỷ lệ tuyển dùng mẫu số là đơn nộp trong kỳ. `locationLevel=district` trả về phường/xã vì hệ thống dùng địa giới 2 cấp.
