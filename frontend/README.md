# Frontend — Việc Làm SV (Đợt 0 + Đợt 1)

ReactJS 18 + Vite + JavaScript (ES6+) + React Router DOM v6 + Axios + Bootstrap 5.3 + Bootstrap Icons + CSS thuần.
Không dùng TypeScript, Tailwind, Sass hay thư viện state/form/data-fetching bên ngoài.

## Chạy dự án

Giao diện luôn gọi **backend thật** (`backend/`), không còn dữ liệu giả lập. Chạy backend trước:

```powershell
cd backend
npx prisma migrate deploy
npm run prisma:seed      # vai trò + danh mục (ngành, kỹ năng, khu vực…)
npm run seed:demo        # (tuỳ chọn) tài khoản demo + 51 tin; mật khẩu Demo1234
npm run dev              # http://localhost:5000
```

Rồi chạy frontend:

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev          # http://localhost:5173
npm run lint         # ESLint (không được có cảnh báo)
npm run build        # build production vào dist/
```

### Biến môi trường (`.env`)

| Biến | Ý nghĩa |
| --- | --- |
| `VITE_API_URL` | Địa chỉ REST API, ví dụ `http://localhost:5000/api/v1` |

Tài khoản demo (sau `npm run seed:demo`, mật khẩu `Demo1234`): `admin@demo.vn` · `ntd@demo.vn` (chưa xác minh) · `ntd2@demo.vn` (đã xác minh) · `ntd-cho@demo.vn` (đang chờ duyệt xác minh) · `sv@demo.vn`. Danh sách API Đợt 1: [backend/README.md](../backend/README.md) và Swagger `http://localhost:5000/api-docs`.

### Đợt 1 — Bước 1: Danh mục

- **`/admin/danh-muc`** (Admin): tab Ngành nghề · Kỹ năng · Khu vực · Loại hình công việc · Loại giấy tờ xác minh · Lý do báo cáo. Tab, ô tìm kiếm, bộ lọc, số trang và tỉnh/quận đang chọn đều nằm trên URL.
- **Thành phần chọn danh mục** (`src/components/catalog/`): `LocationPicker`, `IndustrySelect`, `SkillPicker`, `JobTypeSelect`, `DocumentTypeSelect` — tự gọi `/catalog/:type` và cache trong bộ nhớ (`catalogCache.js`). Xem thử ở `/kitchen-sink`.
- API: `src/api/catalogApi.js`. Thử:
  - Thêm tên trùng khác dấu/hoa thường (ví dụ `phuc vu`) → cảnh báo ngay khi gõ, server từ chối khi lưu.
  - Sửa cùng một mục ở hai tab trình duyệt: tab lưu sau gặp `409 VERSION_CONFLICT` ("Dữ liệu đã được người khác cập nhật" + "Tải lại").
  - Nhập CSV khu vực: tiêu đề `code,name,parent_code,level`, ví dụ dòng `26743,Phường Tân Định,760,ward`.

### Đợt 1 — Bước 2: Hồ sơ đơn vị, xác minh NTD, duyệt xác minh

| Đường dẫn | Vai trò | Nội dung |
| --- | --- | --- |
| `/ntd` | NTD | Tổng quan: banner theo trạng thái xác minh, checklist 3 bước, 3 thẻ số liệu tin |
| `/ntd/ho-so` | NTD | Hồ sơ đơn vị + khung xem trước trang công khai; hỏi lại khi rời trang còn thay đổi chưa lưu |
| `/ntd/xac-minh` | NTD | Wizard 4 bước (tự lưu nháp mỗi khi chuyển bước) hoặc trang trạng thái + lịch sử các lần gửi |
| `/admin/xac-minh`, `/admin/xac-minh/:id` | Admin | Hàng đợi duyệt xác minh: danh sách · nội dung · thanh quyết định; phím tắt J/K/A; Hoàn tác trong 5 giây |

- API: `src/api/employerApi.js`, `src/api/adminVerificationApi.js`, `src/api/filesApi.js` (`POST /files`; giấy tờ riêng tư chỉ xem qua `GET /files/:id/view-url` — link có chữ ký, có hạn).
- Thử trọn luồng: `ntd@demo.vn` gửi xác minh → `admin@demo.vn` quyết định ở `/admin/xac-minh` → NTD thấy kết quả ở `/ntd` và `/ntd/xac-minh`.
- Thành phần mới dùng lại được: `FileDropzone`, `RadioCardGroup`, `AppModal`, `ReviewQueueLayout`, `DocumentViewer`; hook `useUnsavedChanges`, `useDeferredActions`.

### Đợt 1 — Bước 3: Tin tuyển dụng và kiểm duyệt tin

| Đường dẫn | Vai trò | Nội dung |
| --- | --- | --- |
| `/ntd/tin` | NTD | Danh sách tin: tab trạng thái có số đếm, tìm theo tiêu đề, sắp xếp, menu ⋯ theo trạng thái (tạm dừng, mở lại, đóng tin có lý do, nhân bản, rút về nháp…) |
| `/ntd/tin/moi`, `/ntd/tin/:id/sua` | NTD | Soạn tin 7 nhóm: mục lục dính có dấu tích (≥ 992px) / thanh thao tác dính đáy (mobile), tự lưu nháp mỗi 30 giây và khi chuyển nhóm, xem trước toàn màn hình, panel kiểm tra lỗi trước khi gửi, cảnh báo từ khoá nhạy cảm |
| `/admin/kiem-duyet-tin`, `/admin/kiem-duyet-tin/:id` | Admin | Kiểm duyệt tin: 5 tab, cảnh báo tự động, bản sửa xem "Chỉ phần thay đổi" / "Toàn bộ", thẻ NTD, lịch sử; Phê duyệt · Yêu cầu chỉnh sửa · Từ chối · Ẩn / Bỏ ẩn; J/K/A; Hoàn tác 5 giây |

- API: `src/api/employerJobsApi.js`, `src/api/adminModerationApi.js`.
- `ntd@demo.vn` **chưa xác minh** nên nút "Gửi duyệt" bị khoá; dùng `ntd2@demo.vn` (đã xác minh) hoặc để Admin duyệt xác minh trước.
- Tin đang tuyển / tạm dừng: sửa nội dung tạo bản sửa chờ duyệt (bản công khai vẫn hiển thị); **Số lượng** và **Hạn nộp** đổi được ngay bằng nút "Lưu ngay" (không cần duyệt lại).
- Sửa cùng một tin ở hai tab: tab lưu sau gặp `409 VERSION_CONFLICT` ("Dữ liệu đã được người khác cập nhật" + "Tải lại").
- Danh sách từ khoá nhạy cảm và các ngưỡng (tự lưu, hạn nộp tối đa 90 ngày, lương giờ thấp, số kỹ năng) nằm trong `src/config.js` (`SENSITIVE_KEYWORDS`, `JOB_CONFIG`).

### Đợt 1 — Bước 4: Trang công khai

| Đường dẫn | Nội dung |
| --- | --- |
| `/` | Trang chủ: hero + tìm kiếm 3 trường, chip Buổi tối / Cuối tuần / Gần tôi, việc nổi bật (cuộn ngang trên điện thoại), 8 việc mới, NTD đã xác minh, 3 bước, 2 khối lợi ích, số liệu thật (API lỗi thì ẩn) |
| `/viec-lam` | Tìm việc: mọi bộ lọc nằm trên URL (Back khôi phục đúng trạng thái); cột lọc ≥ 992px, Offcanvas toàn màn hình trên điện thoại; không có kết quả thì gợi ý "Bỏ lọc … → N việc" |
| `/viec-lam/:slugId` | Chi tiết việc làm (`JobDetailView` mode `public`); sai slug tự chuyển đúng slug; tin đóng / ẩn / hết hạn / không tồn tại → "Tin không còn nhận hồ sơ" + 3 việc tương tự |
| `/nha-tuyen-dung/:slug` | Trang NTD: ảnh bìa, khối "Thông tin đã xác minh" (MST che số giữa) tách khỏi "Giới thiệu", lưới tin đang tuyển |

- API: `src/api/publicApi.js`. Tin Admin vừa duyệt hiện ngay ở trang công khai.
- Chuyển đổi URL ↔ bộ lọc ↔ tham số API: `src/utils/jobSearch.js`. Ví dụ: `/viec-lam?q=phuc+vu&tinh=79&nganh=3,5&luong-don-vi=hour&luong-tu=25000&khung-gio=toi,cuoi-tuan&xac-minh=1`.
  - Khung giờ chọn nhanh và lịch tự chọn (`lich=1.1800-2200` trên URL) gửi chung trong tham số `slots` của `GET /jobs`: `slots=toi,1@18:00-22:00`.
  - Nhóm lọc khu vực khi gọi `GET /jobs/count-without` có tên `filter=area`.
- Nút Ứng tuyển / Lưu: khách → `/dang-nhap?next=…` (có câu ngữ cảnh); sinh viên → trang "Sắp có" (Đợt 1); NTD / Admin không thấy hai nút này.

### Đợt 2 — Sinh viên ứng tuyển được

Thiết kế cho điện thoại trước (360px), mọi màn hình dùng API thật của backend (`npm run seed:dot2` ở backend để có dữ liệu mẫu: `sv@demo.vn` có 9 đơn đủ 8 trạng thái, `sv-moi@demo.vn` hồ sơ trống).

| Đường dẫn | Nội dung |
| --- | --- |
| `/sinh-vien/ho-so` | Hồ sơ: thẻ "Mức hoàn thiện" (vòng % SVG, bấm mục còn thiếu → cuộn + mở đúng thẻ), mục lục dính có scrollspy + dấu tick (≥ 992px). Mỗi thẻ lưu riêng, mỗi lúc một thẻ ở chế độ sửa (đang có thay đổi thì hỏi lại). Ảnh đại diện (cắt vuông bằng canvas), học vấn (gợi ý tên trường), giới thiệu (câu gợi ý), kỹ năng (mức 1–5), kinh nghiệm, CV (chỉ PDF ≤ 10 MB, tối đa 5, một CV mặc định, lưu trữ / khôi phục, xem qua link có hạn), khu vực + ngành mong muốn, quyền riêng tư liên hệ. Hồ sơ trống → banner "Điền nhanh trong 2 phút" |
| `/sinh-vien/lich-ranh` | Lịch rảnh: lưới kéo để tô (≥ 768px), danh sách + Offcanvas đáy (điện thoại), mẫu nhanh, sao chép ngày, xoá tất cả (hỏi lại), ca qua đêm tự tách 2 khung, khung chồng nhau tự gộp (Toast), cảnh báo khung < 1 giờ, thanh dính đáy "Tổng … giờ/tuần" + Lưu lịch, nhắc theo học kỳ (> 120 ngày) |
| `/viec-lam/:slugId/ung-tuyen` | Xác nhận ứng tuyển (trang riêng): thông tin sẽ gửi, chọn CV / tải CV mới, độ khớp lịch (WeekGrid so sánh + điểm phù hợp "Vì sao?"), lời nhắn (nháp trong sessionStorage), quyền riêng tư; hồ sơ thiếu → Hồ sơ nhanh; gửi kèm `Idempotency-Key` |
| `/sinh-vien/don-ung-tuyen` | Đơn ứng tuyển: 3 tab có số đếm, đơn cần phản hồi lên đầu, chấm "Mới", tiến trình 5 chấm |
| `/sinh-vien/don-ung-tuyen/:id` | Chi tiết đơn: tiến trình 5 bước (dọc trên điện thoại, "Bỏ qua" phỏng vấn), khối "Bước tiếp theo" theo trạng thái (`InterviewSummary`, `OfferSummary` là khối giữ chỗ cho Đợt 3), rút hồ sơ theo `allowedActions`, tab Tiến trình / Hồ sơ đã gửi (bản chụp) / Tin tuyển dụng (bản lúc nộp). `?moi=1` → khối chúc mừng |
| `/sinh-vien/viec-da-luu` | Việc đã lưu: lọc + sắp xếp trên URL, banner sắp hết hạn, thẻ mờ cho tin đóng / hết hạn / ẩn, bỏ lưu có Hoàn tác, chọn nhiều để bỏ lưu |

- Nút ♡ trên mọi `JobCard` (`components/jobs/ConnectedJobCard.jsx`) và trang chi tiết đổi ngay (lạc quan), lỗi thì trả lại. Danh sách tin đã lưu lấy một lần từ `GET /student/saved-jobs/ids` (`context/StudentContext.jsx`). Khách bấm ♡ → đăng nhập → quay lại với `?luu=<id>` và tự lưu (`hooks/usePendingSave.js`).
- Nút ứng tuyển ở trang chi tiết tin theo `GET /jobs/:id/apply-eligibility`: Ứng tuyển ngay / Bạn đã ứng tuyển · Xem đơn / Ứng tuyển lại / vô hiệu kèm lý do.
- Menu khu sinh viên có ở cả trang công khai (avatar và ☰), badge "Đơn ứng tuyển" lấy từ `GET /student/overview`.
- Toast trên màn hình < 992px hiện ở trên cùng để không che các thanh dính đáy.

### Đăng ký và đăng nhập

Cần chạy backend trước (xem mục "Chạy dự án"), sau đó:

1. Vào `/dang-ky`, chọn vai trò, nhập email và mật khẩu.
2. Nhập mã OTP 6 số gửi tới email (khi backend chưa cấu hình SMTP, mã được in ra console của backend).
3. Đăng nhập tại `/dang-nhap`.

Trang **`/kitchen-sink`** (chỉ có khi chạy `npm run dev`) hiển thị mọi thành phần dùng chung ở mọi trạng thái, có công tắc chế độ tối và nút thử "nhiều request cùng gặp 401 chỉ refresh một lần".

## Cấu trúc thư mục

```
src/
  main.jsx               nạp Bootstrap CSS/JS, Bootstrap Icons, theme.css, ToastProvider, AuthProvider, RouterProvider
  config.js              tên nền tảng, thông số OTP, trang chủ theo vai trò, khoá localStorage
  app/router.jsx         khai báo routes
  api/
    client.js            Axios instance + interceptor (gắn token, refresh khi 401, chuẩn hoá lỗi)
    authApi.js           các hàm gọi API xác thực
  context/
    AuthContext.jsx      <AuthProvider> — phiên đăng nhập
    auth-context.js, toast-context.js   đối tượng createContext
  hooks/                 useAuth, useToast, useDocumentTitle, useLogout, useTooltip, useMediaQuery, useCountdown
  layouts/               PublicLayout, StudentLayout, DashboardLayout, AuthLayout, ErrorLayout,
                         AppNavbar, UserMenu, SiteFooter, Brand, menus.js
  components/common/     StatusBadge, VerifiedBadge, JobCard, WeekGrid, ConfirmDialog, EmptyState,
                         PageHeader, Pagination, FilterChips, ToastHost, RequireAuth, GuestOnly, SplashScreen
  pages/
    auth/                RegisterPage, VerifyEmailPage, LoginPage, ForgotPasswordPage, ResetPasswordPage (+ ô nhập dùng chung)
    errors/              ForbiddenPage, NotFoundPage, ServerErrorPage, LockedPage, JobGonePage
    HomePage.jsx, WelcomePage.jsx, ComingSoonPage.jsx, KitchenSinkPage.jsx (+ kitchenSinkData.js: dữ liệu mẫu chỉ để minh hoạ giao diện)
  utils/                 format.js, status.js, validators.js, slug.js, bootstrap.js
  i18n/vi.js             toàn bộ chuỗi tiếng Việt
  styles/theme.css       design tokens
```

## Design tokens (`src/styles/theme.css`)

Ghi đè biến CSS của Bootstrap trong `:root` và `[data-bs-theme="dark"]` (chế độ tối dùng thuộc tính `data-bs-theme` có sẵn của Bootstrap 5.3).

| Token | Giá trị | Dùng cho |
| --- | --- | --- |
| `--bs-primary` | `#1D4ED8` | Màu thương hiệu (xanh tin cậy) |
| `--bs-warning` | `#EA7A12` | Cần hành động (nút cam dùng chữ đen để đạt tương phản) |
| `--status-progress` | `#7C3AED` | Trạng thái "Mời phỏng vấn" |
| `--bs-font-sans-serif` | `Be Vietnam Pro` | Font chữ (nạp trong `index.html`) |
| `--app-content-max` | `1200px` | Chiều rộng tối đa trang công khai (`.app-container`) |
| `--app-sidebar-w` / `--app-sidebar-w-collapsed` | `240px` / `64px` | Sidebar NTD/Admin |

Màu ngữ nghĩa trạng thái — lớp `.badge-soft-<tone>` (nền nhạt + chữ đậm, tự đổi theo chế độ tối):

| tone | Ý nghĩa |
| --- | --- |
| `neutral` | Nháp, chưa bắt đầu, đã rút |
| `info` | Đang chờ, đang xem xét |
| `progress` | Mời phỏng vấn |
| `warning` | Cần hành động |
| `success` | Đạt (đã tuyển, đã xác minh, đang tuyển) |
| `danger` | Từ chối, bị ẩn, bị khoá |

Bảng trạng thái của từng domain (nhãn + tone + icon) nằm trong `src/utils/status.js`; nhãn tiếng Việt nằm trong `src/i18n/vi.js` (`vi.status`).

Vì Bootstrap biên dịch sẵn một số màu (nút, focus, pagination, progress…), `theme.css` ghi đè lại các biến component tương ứng để toàn bộ giao diện dùng đúng màu thương hiệu.

## Thêm trang vào layout

Mỗi layout là một route cha dùng `<Outlet />`. Mở `src/app/router.jsx` và thêm route con:

```jsx
// Trang công khai
{ element: <PublicLayout />, children: [
  { path: 'viec-lam', element: <JobListPage /> },
]}

// Trang trong khu NTD — thêm vào children của DashboardLayout
{ path: 'tin-tuyen-dung', element: <EmployerJobsPage /> },
```

Nếu trang có trong menu, khai báo mục trong `src/layouts/menus.js` (`{ to, label, icon, end?, badge? }`). Mỗi trang gọi `useDocumentTitle('Tên trang')` để đặt tiêu đề tab theo mẫu `"<Tên trang> | Việc Làm SV"`, và đặt chuỗi hiển thị trong `src/i18n/vi.js`.

Các mục menu chưa có trang sẽ rơi vào route `*` của khu vực và hiển thị `ComingSoonPage`.

## Bảo vệ route: `RequireAuth` và `GuestOnly`

```jsx
// Chỉ vai trò student
{ path: 'sinh-vien', element: <RequireAuth roles={['student']} />, children: [...] }

// Bọc một trang lẻ, mọi vai trò đã đăng nhập
{ path: 'thong-bao', element: <RequireAuth><NotificationsPage /></RequireAuth> }

// Chỉ khách
{ element: <GuestOnly />, children: [{ path: 'dang-nhap', element: <LoginPage /> }] }
```

`RequireAuth` xử lý theo thứ tự:

1. Chưa đăng nhập → `/dang-nhap?next=<url hiện tại>`
2. `status === 'unverified'` → `/xac-thuc-email`
3. `status === 'locked'` → `/tai-khoan-bi-khoa` (kèm lý do khoá)
4. Sai vai trò → `/403`

`GuestOnly`: đã đăng nhập → về `?next=` (chỉ nhận đường dẫn nội bộ bắt đầu bằng `/`, không phải `//`) hoặc trang chủ của vai trò (`/sinh-vien`, `/ntd`, `/admin`).

> Ẩn nút/route theo quyền ở giao diện chỉ là lớp phụ — backend vẫn phải kiểm tra quyền ở mọi API.

## Phiên đăng nhập

- Access token chỉ giữ trong bộ nhớ (biến module `api/client.js` + AuthContext), không lưu `localStorage`.
- Refresh token do backend đặt trong cookie httpOnly (`withCredentials: true`).
- Gặp 401 → interceptor gọi `/auth/refresh` **một lần** (các request đồng thời chờ chung một Promise) rồi gửi lại request; refresh thất bại → xoá phiên, trang cần quyền tự chuyển về `/dang-nhap`.
- Khi tải ứng dụng, `AuthProvider` gọi `/auth/me` để khôi phục phiên và hiện màn hình chờ trong lúc đó.
- Lỗi API được chuẩn hoá thành `{ status, code, message, data }` (`status = 0` là lỗi mạng).

## Kết nối backend

1. `VITE_API_URL` trong file `.env` trỏ tới backend (Vite ưu tiên file `.env` hơn biến đặt trên dòng lệnh); đổi xong chạy lại `npm run dev`.
2. Khi backend chưa cấu hình SMTP, mã OTP và liên kết đặt lại mật khẩu được in ra console của backend.
3. Backend phải bật CORS cho địa chỉ frontend (`CLIENT_URL`, mặc định `http://localhost:5173`) với `credentials: true` để cookie refresh token hoạt động.
4. Response dạng bọc `{ success, message, data }` được `src/api/unwrap.js` tự bóc.
