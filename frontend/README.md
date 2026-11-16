# Frontend — Đợt 0: Nền tảng giao diện

ReactJS 18 + Vite + JavaScript (ES6+) + React Router DOM v6 + Axios + Bootstrap 5.3 + Bootstrap Icons + CSS thuần.
Không dùng TypeScript, Tailwind, Sass hay thư viện state/form/data-fetching bên ngoài.

## Chạy dự án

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
| `VITE_USE_MOCK` | `false` (mặc định) = gọi backend thật; `true` = dùng API giả lập trong `src/mocks/mockAdapter.js` (chỉ để làm giao diện khi chưa có backend) |

| `VITE_MOCK_PATHS` | Khi `VITE_USE_MOCK=false`: các API có đường dẫn bắt đầu bằng các tiền tố này vẫn dùng giả lập (backend chưa làm). Mặc định `/admin/catalog,/catalog,/files`. Xoá tiền tố khi backend đã có API tương ứng. |

### Đợt 1 — Bước 1: Danh mục

- **`/admin/danh-muc`** (Admin): tab Ngành nghề · Kỹ năng · Khu vực · Loại hình công việc · Loại giấy tờ xác minh · Lý do báo cáo. Tab, ô tìm kiếm, bộ lọc, số trang và tỉnh/quận đang chọn đều nằm trên URL.
- **Thành phần chọn danh mục** (`src/components/catalog/`): `LocationPicker`, `IndustrySelect`, `SkillPicker`, `JobTypeSelect`, `DocumentTypeSelect` — tự gọi `/catalog/:type` và cache trong bộ nhớ (`catalogCache.js`). Xem thử ở `/kitchen-sink`.
- Dữ liệu giả lập: `src/mocks/catalogData.js`, API giả lập: `src/mocks/catalogMock.js`. Tình huống thử:
  - Tìm kiếm `loi` ở trang quản trị → lỗi máy chủ (alert + "Thử lại").
  - Sửa ngành **Bán hàng** → lần lưu đầu luôn gặp `409 VERSION_CONFLICT` ("Dữ liệu đã được người khác cập nhật" + "Tải lại").
  - Thêm tên trùng khác dấu/hoa thường (ví dụ `phuc vu`) → cảnh báo ngay khi gõ, server từ chối khi lưu.
  - Nhập CSV khu vực: tiêu đề `code,name,parent_code,level`, ví dụ dòng `26743,Phường Tân Định,760,ward`.
- Dữ liệu giả lập nằm trong bộ nhớ: tải lại trang (F5) sẽ về dữ liệu ban đầu.

### Đợt 1 — Bước 2: Hồ sơ đơn vị, xác minh NTD, duyệt xác minh

| Đường dẫn | Vai trò | Nội dung |
| --- | --- | --- |
| `/ntd` | NTD | Tổng quan: banner theo trạng thái xác minh, checklist 3 bước, 3 thẻ số liệu tin |
| `/ntd/ho-so` | NTD | Hồ sơ đơn vị + khung xem trước trang công khai; hỏi lại khi rời trang còn thay đổi chưa lưu |
| `/ntd/xac-minh` | NTD | Wizard 4 bước (tự lưu nháp mỗi khi chuyển bước) hoặc trang trạng thái + lịch sử các lần gửi |
| `/admin/xac-minh`, `/admin/xac-minh/:id` | Admin | Hàng đợi duyệt xác minh: danh sách · nội dung · thanh quyết định; phím tắt J/K/A; Hoàn tác trong 5 giây |

- API giả lập: `src/mocks/verificationMock.js` (hồ sơ, xác minh, hàng đợi Admin), `src/mocks/filesMock.js` (`POST /files`, `GET /files/:id/view-url`). Giấy tờ mẫu trong hàng đợi là ảnh SVG / PDF sinh tự động.
- Thử trọn luồng trong **một phiên** (không F5): NTD gửi xác minh → đăng xuất, đăng nhập Admin → quyết định → đăng xuất, đăng nhập NTD → thấy kết quả.
- Lưu hồ sơ với tên đơn vị `Thử xung đột` → `409 VERSION_CONFLICT` ("Dữ liệu đã được người khác cập nhật" + "Tải lại").
- Thành phần mới dùng lại được: `FileDropzone`, `RadioCardGroup`, `AppModal`, `ReviewQueueLayout`, `DocumentViewer`; hook `useUnsavedChanges`, `useDeferredActions`.

### Đợt 1 — Bước 3: Tin tuyển dụng và kiểm duyệt tin

| Đường dẫn | Vai trò | Nội dung |
| --- | --- | --- |
| `/ntd/tin` | NTD | Danh sách tin: tab trạng thái có số đếm, tìm theo tiêu đề, sắp xếp, menu ⋯ theo trạng thái (tạm dừng, mở lại, đóng tin có lý do, nhân bản, rút về nháp…) |
| `/ntd/tin/moi`, `/ntd/tin/:id/sua` | NTD | Soạn tin 7 nhóm: mục lục dính có dấu tích (≥ 992px) / thanh thao tác dính đáy (mobile), tự lưu nháp mỗi 30 giây và khi chuyển nhóm, xem trước toàn màn hình, panel kiểm tra lỗi trước khi gửi, cảnh báo từ khoá nhạy cảm |
| `/admin/kiem-duyet-tin`, `/admin/kiem-duyet-tin/:id` | Admin | Kiểm duyệt tin: 5 tab, cảnh báo tự động, bản sửa xem "Chỉ phần thay đổi" / "Toàn bộ", thẻ NTD, lịch sử; Phê duyệt · Yêu cầu chỉnh sửa · Từ chối · Ẩn / Bỏ ẩn; J/K/A; Hoàn tác 5 giây |

- API giả lập: `src/mocks/jobsMock.js`. Hàm gọi API: `src/api/employerJobsApi.js`, `src/api/adminModerationApi.js`.
- Mặc định NTD `ntd@demo.vn` **chưa xác minh** nên nút "Gửi duyệt" bị khoá. Để thử gửi duyệt khi chạy mock: mở console trình duyệt, gõ `window.__mock.verifyEmployer()` rồi chuyển trang (không F5).
- Tin đang tuyển / tạm dừng: sửa nội dung tạo bản sửa chờ duyệt (bản công khai vẫn hiển thị); **Số lượng** và **Hạn nộp** đổi được ngay bằng nút "Lưu ngay" (không cần duyệt lại).
- Lưu tin có tiêu đề `Thử xung đột` → `409 VERSION_CONFLICT` ("Dữ liệu đã được người khác cập nhật" + "Tải lại").
- Danh sách từ khoá nhạy cảm và các ngưỡng (tự lưu, hạn nộp tối đa 90 ngày, lương giờ thấp, số kỹ năng) nằm trong `src/config.js` (`SENSITIVE_KEYWORDS`, `JOB_CONFIG`).
- Khi chạy backend thật, thêm `/admin/moderation` vào `VITE_MOCK_PATHS` (đã có trong `.env.example`); `/employer` đã bao gồm các API tin của NTD.

### Đợt 1 — Bước 4: Trang công khai

| Đường dẫn | Nội dung |
| --- | --- |
| `/` | Trang chủ: hero + tìm kiếm 3 trường, chip Buổi tối / Cuối tuần / Gần tôi, việc nổi bật (cuộn ngang trên điện thoại), 8 việc mới, NTD đã xác minh, 3 bước, 2 khối lợi ích, số liệu thật (API lỗi thì ẩn) |
| `/viec-lam` | Tìm việc: mọi bộ lọc nằm trên URL (Back khôi phục đúng trạng thái); cột lọc ≥ 992px, Offcanvas toàn màn hình trên điện thoại; không có kết quả thì gợi ý "Bỏ lọc … → N việc" |
| `/viec-lam/:slugId` | Chi tiết việc làm (`JobDetailView` mode `public`); sai slug tự chuyển đúng slug; tin đóng / ẩn / hết hạn / không tồn tại → "Tin không còn nhận hồ sơ" + 3 việc tương tự |
| `/nha-tuyen-dung/:slug` | Trang NTD: ảnh bìa, khối "Thông tin đã xác minh" (MST che số giữa) tách khỏi "Giới thiệu", lưới tin đang tuyển |

- API giả lập: `src/mocks/publicMock.js`, dùng chung dữ liệu với `jobsMock.js` (41 tin đang tuyển ở Hà Nội, Đà Nẵng, TP. HCM, hơn 10 ngành; có tin hết hạn, bị ẩn, đã đóng; NTD đã và chưa xác minh). Tin Admin vừa duyệt hiện ngay ở trang công khai trong cùng phiên.
- Chuyển đổi URL ↔ bộ lọc ↔ tham số API: `src/utils/jobSearch.js`. Ví dụ: `/viec-lam?q=phuc+vu&tinh=79&nganh=3,5&luong-don-vi=hour&luong-tu=25000&khung-gio=toi,cuoi-tuan&xac-minh=1`.
- Nút Ứng tuyển / Lưu: khách → `/dang-nhap?next=…` (có câu ngữ cảnh); sinh viên → trang "Sắp có" (Đợt 1); NTD / Admin không thấy hai nút này.
- Tình huống thử: tìm từ khoá `loi-may-chu` → lỗi máy chủ; mở `/?mock-home-loi=1` → API trang chủ lỗi.
- Khi chạy backend thật: `/jobs`, `/employers`, `/home` đã có trong `VITE_MOCK_PATHS` của `.env.example`.

### Đăng ký và đăng nhập

Mặc định giao diện gọi trực tiếp backend (`backend/`). Cần chạy backend trước (`npm run dev` trong `backend`, đã chạy `npm run prisma:seed`), sau đó:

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
  mocks/
    mockAdapter.js       giả lập API khi VITE_USE_MOCK=true
    demoData.js          dữ liệu giả cho JobCard/WeekGrid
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
    HomePage.jsx, WelcomePage.jsx, ComingSoonPage.jsx, KitchenSinkPage.jsx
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

## Tắt mock khi đã có backend

1. Đặt `VITE_USE_MOCK=false` và `VITE_API_URL` trỏ tới backend **trong file `.env`** (Vite ưu tiên file `.env` hơn biến đặt trên dòng lệnh), rồi chạy lại `npm run dev`.
2. Backend trong `backend/` đã cài đặt đủ các endpoint ở mục B3 — xem [backend/README.md](../backend/README.md). Nhớ chạy `npm run prisma:seed` ở backend (tạo vai trò; thêm tài khoản demo nếu cần). Khi chưa cấu hình SMTP, mã OTP và liên kết đặt lại mật khẩu được in ra console của backend.
3. `authApi.js` chấp nhận cả response thô (`{ accessToken, user }`) lẫn dạng bọc `{ success, message, data }`.
4. Backend phải bật CORS cho `http://localhost:5173` với `credentials: true` để cookie refresh token hoạt động.
