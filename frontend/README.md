# Frontend — Việc Làm SV (Student Part-time Job Platform)

Tài liệu cho người phát triển giao diện: tổ chức mã nguồn React, các trang giao diện, cách kết nối Backend và quy trình chạy ứng dụng.
Tổng quan toàn hệ thống: [README gốc](../README.md) · Backend và danh sách API: [backend/README.md](../backend/README.md).

## Mục lục

1. [Giới thiệu Frontend](#1-giới-thiệu-frontend)
2. [Công nghệ sử dụng](#2-công-nghệ-sử-dụng)
3. [Kiến trúc Frontend](#3-kiến-trúc-frontend)
4. [Cấu trúc thư mục](#4-cấu-trúc-thư-mục)
5. [Yêu cầu môi trường](#5-yêu-cầu-môi-trường)
6. [Cấu hình môi trường](#6-cấu-hình-môi-trường)
7. [Cài đặt dependencies](#7-cài-đặt-dependencies)
8. [Hướng dẫn chạy Frontend](#8-hướng-dẫn-chạy-frontend)
9. [Các nhóm giao diện](#9-các-nhóm-giao-diện)
10. [Kết nối Backend](#10-kết-nối-backend)
11. [Điều hướng và phân quyền](#11-điều-hướng-và-phân-quyền)
12. [Quản lý trạng thái](#12-quản-lý-trạng-thái)
13. [Quy chuẩn giao diện](#13-quy-chuẩn-giao-diện)
14. [Build và triển khai](#14-build-và-triển-khai)

---

## 1. Giới thiệu Frontend

Frontend là **ứng dụng một trang (SPA)** viết bằng React, là nơi khách, sinh viên, nhà tuyển dụng (NTD) và quản trị viên dùng hệ thống. Nhiệm vụ:

- Hiển thị tin tuyển dụng, tìm kiếm và lọc; cho sinh viên lập hồ sơ, lịch rảnh và ứng tuyển.
- Cho NTD soạn tin, xác minh đơn vị (kèm eKYC chạy ngay trên trình duyệt), xử lý ứng viên, hẹn phỏng vấn, gửi đề nghị.
- Cho Admin duyệt xác minh, kiểm duyệt tin, xử lý báo cáo, quản lý người dùng, danh mục, xem thống kê và nhật ký.
- Giữ phiên đăng nhập an toàn: access token chỉ nằm trong bộ nhớ, tự làm mới bằng cookie httpOnly.
- Chỉ hiển thị nút thao tác mà backend cho phép (`allowedActions`). Luật nghiệp vụ nằm ở backend, giao diện không tự suy ra.

Toàn bộ dữ liệu lấy từ backend thật, không có dữ liệu giả lập (trừ trang thử giao diện `/kitchen-sink` khi chạy dev).

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ |
| --- | --- |
| Thư viện UI | React 18 (JavaScript ES6+, JSX; không dùng TypeScript) |
| Công cụ build | Vite 8 (`@vitejs/plugin-react`) |
| Điều hướng | React Router DOM 6 (`createBrowserRouter`, nested routes, `useBlocker`) |
| Gọi API | Axios (instance dùng chung, interceptor) |
| Giao diện | Bootstrap 5.3 (CSS + JS bundle), Bootstrap Icons, CSS thuần theo component; font Be Vietnam Pro |
| Biểu đồ | SVG / CSS tự viết (`components/charts/`), không dùng thư viện biểu đồ |
| eKYC trên trình duyệt | tesseract.js (OCR CCCD), jsQR (mã QR trên CCCD), @vladmandic/face-api (so khớp khuôn mặt) |
| Chất lượng code | ESLint 9 (react-hooks, react-refresh) |

Không dùng Tailwind, Sass hay thư viện quản lý state / form / data-fetching bên ngoài.

## 3. Kiến trúc Frontend

```
main.jsx
 └─ ToastProvider → AuthProvider → StudentProvider → RouterProvider
     └─ app/router.jsx
         └─ ReportProvider + NotificationsRoot      (hộp thoại báo cáo, chuông thông báo dùng chung)
             ├─ PublicLayout / AuthLayout / StudentLayout / DashboardLayout / ErrorLayout
             │   └─ RequireAuth / GuestOnly          (bảo vệ route)
             │       └─ pages/…                      (một trang = một màn hình)
             │           ├─ components/…             (thành phần dùng lại)
             │           ├─ hooks/…                  (useFetch, useAuth, useUrlFilters…)
             │           └─ api/<nhóm>Api.js         (hàm gọi API)
             │               └─ api/client.js        (Axios: token, refresh, chuẩn hoá lỗi)
             └─ i18n/vi.js · utils/ · config.js      (câu chữ, hàm tiện ích, cấu hình)
```

| Lớp | Vai trò | Quy ước |
| --- | --- | --- |
| **Pages** (`pages/`) | Một màn hình ứng với một route: lấy dữ liệu, giữ state của trang, ghép component | Đặt tên `<Tên>Page.jsx`; gọi `useDocumentTitle` |
| **Layouts** (`layouts/`) | Khung theo khu vực: navbar, sidebar, footer, `<Outlet />` | Menu khai báo trong `layouts/menus.js` |
| **Components** (`components/`) | Thành phần dùng lại, nhận props, ít biết về API | Nhóm theo nghiệp vụ: `catalog`, `jobs`, `offers`… |
| **API services** (`api/`) | Mỗi file một nhóm API, mỗi hàm một endpoint, trả dữ liệu đã bóc vỏ | `client.get(...).then(unwrap)`; JSDoc ghi mã lỗi có thể gặp |
| **Hooks** (`hooks/`) | Logic dùng chung: gọi API, debounce, polling, bộ lọc trên URL, cảnh báo rời trang | Tên `use…` |
| **Context** (`context/`) | Trạng thái toàn ứng dụng: phiên, thông báo, Toast, dữ liệu sinh viên | Mỗi context một file `*-context.js` + Provider |
| **i18n** (`i18n/vi.js`) | Toàn bộ câu chữ tiếng Việt | Không viết cứng chuỗi trong component |
| **utils** (`utils/`) | Hàm thuần: định dạng, trạng thái, kiểm tra dữ liệu, CSV, ICS | Không phụ thuộc React |

## 4. Cấu trúc thư mục

```
frontend/
├── index.html                 Khung HTML, nạp font Be Vietnam Pro
├── vite.config.js             Cổng 5173, plugin phục vụ / chép model khuôn mặt (face-api) vào dist/models/face
├── eslint.config.js
├── public/                    Tệp tĩnh (favicon.svg)
└── src/
    ├── main.jsx               Nạp Bootstrap CSS/JS, Bootstrap Icons, theme.css; bọc các Provider; khôi phục chế độ sáng/tối
    ├── config.js              Tên ứng dụng, API_URL, giới hạn tệp, OTP, trang chủ theo vai trò, cấu hình tin / hồ sơ
    ├── app/router.jsx         Toàn bộ route
    ├── api/
    │   ├── client.js          Axios instance + interceptor (gắn token, refresh khi 401, chuẩn hoá lỗi)
    │   ├── unwrap.js          Bóc { success, message, data } → data
    │   └── *Api.js            authApi, publicApi, studentApi, applicationsApi, employerApi, employerJobsApi,
    │                          employerApplicationsApi, interviewsApi, offersApi, notificationsApi, reportsApi,
    │                          adminVerificationApi, adminModerationApi, adminUsersApi, auditApi, statsApi,
    │                          catalogApi, filesApi, accountApi, dashboardApi
    ├── context/               AuthContext, NotificationsContext, StudentContext, ReportContext (+ *-context.js, toast-context.js)
    ├── hooks/                 useAuth, useFetch, useDebounce, usePolling, useUrlFilters, useUnsavedChanges,
    │                          usePendingSave, useDocumentTitle, useMediaQuery, useToast, useReport, useStudent…
    ├── layouts/               PublicLayout, AuthLayout, StudentLayout, DashboardLayout (NTD/Admin), ErrorLayout,
    │                          AppNavbar, UserMenu, SiteFooter, Brand, menus.js
    ├── components/
    │   ├── common/            RequireAuth, GuestOnly, JobCard, StatusBadge, Pagination, ConfirmDialog, AppModal,
    │   │                      EmptyState, LoadError, FileDropzone, WeekGrid, MoneyInput, ToastHost, SplashScreen…
    │   ├── catalog/           IndustrySelect, IndustryMultiSelect, SkillPicker, LocationPicker, AreaSelect,
    │   │                      JobTypeChecklist, catalogCache.js (cache danh mục trong bộ nhớ)
    │   ├── jobs/              JobDetailView, JobPreviewModal, JobActions, RichText
    │   ├── student/           ApplicationCard, ApplicationProgress, InterviewCard…
    │   ├── offers/            OfferLetter
    │   ├── notifications/     NotificationBell, NotificationPanel, NotificationItem
    │   ├── reports/           ReportButton, ReportModal, EvidenceUploader
    │   ├── review/            ReviewQueueLayout, DocumentViewer (hàng đợi duyệt của Admin)
    │   ├── charts/            BarChart, LineChart, FunnelBars, StatCard, DateRangePicker…
    │   ├── audit/             AuditLog, AuditDetailPanel
    │   └── admin/             LockAccountModal
    ├── pages/
    │   ├── public/            JobSearchPage, JobDetailPage, EmployerPublicPage (+ HomePage.jsx ở pages/)
    │   ├── auth/              RegisterPage, VerifyEmailPage, LoginPage, ForgotPasswordPage, ResetPasswordPage
    │   ├── student/           Hồ sơ, lịch rảnh, ứng tuyển, đơn, việc đã lưu, phỏng vấn, đề nghị
    │   ├── employer/          Tổng quan, hồ sơ, xác minh, tin, ứng viên, phỏng vấn, đề nghị, thống kê
    │   ├── admin/             Tổng quan, người dùng, xác minh, kiểm duyệt, báo cáo, danh mục, thống kê, nhật ký
    │   ├── account/           Bảo mật, liên hệ, phiên đăng nhập, quyền riêng tư (dùng chung SV / NTD)
    │   ├── errors/            403, 404, 500, tài khoản bị khoá, tin không còn
    │   └── NotificationsPage, NotificationSettingsPage, MyReportsPage, ComingSoonPage,
    │       KitchenSinkPage, EmailPreviewPage (2 trang cuối chỉ có khi dev)
    ├── i18n/                  vi.js (gộp viDot45.js) — toàn bộ chuỗi giao diện
    ├── styles/theme.css       Design tokens, ghi đè biến Bootstrap, chế độ tối
    ├── constants/             Hằng số dùng chung
    └── utils/                 format, status (nhãn + màu trạng thái), validators, apiErrors, jobSearch,
                               availability, csv, ics, download, slug, stats, queueCounts…
```

## 5. Yêu cầu môi trường

| Thành phần | Phiên bản |
| --- | --- |
| Node.js | **20.19+** hoặc **22.12+** (Vite 8 yêu cầu; đã chạy với 24) |
| npm | 10+ |
| Backend | Đang chạy và truy cập được (mặc định `http://localhost:5000`), xem [backend/README.md](../backend/README.md) |
| Trình duyệt | Chrome / Edge / Firefox bản mới; bước eKYC cần camera |

## 6. Cấu hình môi trường

```powershell
copy .env.example .env      # macOS / Linux: cp .env.example .env
```

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:5000/api/v1` | Địa chỉ gốc REST API, đọc trong `src/config.js` (`API_URL`) |

- Chỉ biến có tiền tố `VITE_` được đưa vào code trình duyệt, và được **gắn cứng lúc build**: đổi giá trị thì phải chạy lại `npm run dev` hoặc build lại.
- Không đặt bí mật (khoá API, mật khẩu) vào `.env` của frontend, vì ai cũng đọc được trong bản build.
- Các thông số giao diện khác (giới hạn tệp, OTP, số kỹ năng tối đa…) nằm trong `src/config.js`, phải khớp với cấu hình backend.

## 7. Cài đặt dependencies

```powershell
cd frontend
npm install
```

Hoặc từ thư mục gốc: `npm run install:all` (cài cho gốc, frontend, backend).

## 8. Hướng dẫn chạy Frontend

Chạy backend trước (database đã migrate + seed), sau đó:

| Lệnh | Mục đích |
| --- | --- |
| `npm run dev` | Development, tự tải lại khi sửa code — http://localhost:5173 |
| `npm run lint` | Kiểm tra ESLint |
| `npm run build` | Build production vào `dist/` |
| `npm run preview` | Chạy thử bản build `dist/` trên máy — http://localhost:4173 |

Từ thư mục gốc: `npm run dev` chạy cùng lúc frontend và backend.

**Chỉ có khi `npm run dev`:**
- `/kitchen-sink`: mọi thành phần dùng chung ở mọi trạng thái, công tắc chế độ tối, nút thử "nhiều request cùng gặp 401 chỉ refresh một lần".
- `/kitchen-sink/email`: xem trước mẫu email của backend.

**Tài khoản mẫu** (sau `npm run prisma:seed` ở backend, mật khẩu `Matkhau123`): `admin@example.com`, `ntd@example.com` (chưa xác minh), `ntd2@example.com` (đã xác minh), `ntd-cho@example.com` (chờ duyệt xác minh), `sv@example.com`, `sv-moi@example.com`. Đăng ký tài khoản mới: chưa cấu hình SMTP thì mã OTP được in ở console backend.

## 9. Các nhóm giao diện

### Công khai và tài khoản

| Đường dẫn | Màn hình |
| --- | --- |
| `/` | Trang chủ: tìm nhanh, tin nổi bật, tin mới, NTD tiêu biểu |
| `/viec-lam` | Tìm việc: bộ lọc (từ khoá, khu vực, ngành, lương, khung giờ, kỹ năng, đã xác minh) nằm trên URL |
| `/viec-lam/:slugId` | Chi tiết tin, nút ứng tuyển / lưu / báo cáo, tin tương tự |
| `/nha-tuyen-dung/:slug` | Trang công khai của NTD |
| `/dang-ky`, `/xac-thuc-email`, `/dang-nhap`, `/quen-mat-khau`, `/dat-lai-mat-khau` | Đăng ký (chọn vai trò), OTP, đăng nhập, khôi phục mật khẩu |
| `/thong-bao` | Trung tâm thông báo (mọi vai trò đã đăng nhập) |
| `/403`, `/500`, `/tai-khoan-bi-khoa`, `/tin-khong-ton-tai`, `*` | Trang lỗi |

### Sinh viên — `/sinh-vien`

| Đường dẫn | Màn hình |
| --- | --- |
| `/sinh-vien` | Trang của tôi: việc cần làm (đề nghị chờ phản hồi, lịch sắp tới, việc đã lưu sắp hết hạn) |
| `/sinh-vien/ho-so` | Hồ sơ: thông tin, học vấn, giới thiệu, kỹ năng, kinh nghiệm, CV, mong muốn, mức hoàn thiện |
| `/sinh-vien/lich-ranh` | Lịch rảnh trong tuần (lưới kéo chọn `WeekGrid`) |
| `/viec-lam/:slugId/ung-tuyen` | Xác nhận ứng tuyển: chọn CV, lời nhắn, kiểm tra hồ sơ đủ điều kiện |
| `/sinh-vien/don-ung-tuyen[/:id]` | Danh sách đơn theo tab; chi tiết đơn có tiến trình, lịch sử, phỏng vấn, đề nghị, rút đơn |
| `/sinh-vien/viec-da-luu` | Việc đã lưu |
| `/sinh-vien/lich-phong-van` | Lịch phỏng vấn: xác nhận, xin đổi giờ, thêm vào lịch (.ics) |
| `/sinh-vien/de-nghi/:offerId` | Thư đề nghị nhận việc: chấp nhận / từ chối |
| `/sinh-vien/tai-khoan/*` | Bảo mật, liên hệ, quyền riêng tư, ai xem hồ sơ, phiên đăng nhập, cài đặt thông báo |
| `/sinh-vien/bao-cao` | Báo cáo vi phạm đã gửi |

### Nhà tuyển dụng — `/ntd`

| Đường dẫn | Màn hình |
| --- | --- |
| `/ntd` | Tổng quan "Cần xử lý": đơn mới, lịch cần ghi kết quả, yêu cầu đổi giờ, đề nghị sắp hết hạn |
| `/ntd/ho-so` | Hồ sơ đơn vị |
| `/ntd/xac-minh` | Wizard xác minh: thông tin pháp lý, giấy tờ, eKYC (chụp CCCD + khuôn mặt) |
| `/ntd/tin`, `/ntd/tin/moi`, `/ntd/tin/:id/sua` | Danh sách tin theo trạng thái; soạn / sửa tin có mục lục, lưu nháp, xem trước, gửi duyệt |
| `/ntd/tin/:id/ung-vien` | Ứng viên của tin: lọc, sắp xếp theo điểm phù hợp, xử lý hàng loạt |
| `/ntd/ung-vien/:applicationId` | Chi tiết ứng viên: hồ sơ, CV, ghi chú, hẹn phỏng vấn, gửi đề nghị, từ chối |
| `/ntd/ung-vien/:applicationId/de-nghi` | Soạn đề nghị nhận việc |
| `/ntd/de-nghi`, `/ntd/lich-phong-van` | Danh sách đề nghị; lịch phỏng vấn dạng danh sách / tuần |
| `/ntd/thong-ke` | Thống kê, phễu tuyển dụng, xuất CSV |
| `/ntd/cai-dat/*`, `/ntd/bao-cao` | Tài khoản; báo cáo đã gửi |

### Quản trị viên — `/admin`

| Đường dẫn | Màn hình |
| --- | --- |
| `/admin` | Tổng quan: việc chờ xử lý, thẻ số liệu, biểu đồ (tự làm mới mỗi 60 giây) |
| `/admin/xac-minh/:id?` | Hàng đợi duyệt xác minh NTD, xem giấy tờ và kết quả eKYC |
| `/admin/kiem-duyet-tin/:id?` | Kiểm duyệt tin: tab tin mới / bản sửa / cần sửa / đang đăng / đã ẩn, cờ cảnh báo, so sánh thay đổi |
| `/admin/bao-cao/:id?` | Hàng đợi báo cáo 3 cột, gom theo đối tượng, kết luận (hoàn tác trong 5 giây, trừ khoá tài khoản) |
| `/admin/nguoi-dung[/:id]` | Người dùng: tìm, lọc, xuất CSV; chi tiết, khoá 2 bước, mở khoá, phiên đăng nhập |
| `/admin/danh-muc` | Danh mục: ngành nghề, kỹ năng, khu vực, loại hình, lý do báo cáo |
| `/admin/thong-ke`, `/admin/nhat-ky`, `/admin/tai-khoan` | Thống kê theo tab; nhật ký hoạt động; bảo mật tài khoản |

Mục menu chưa có trang rơi vào route `*` của khu vực và hiển thị `ComingSoonPage`.

## 10. Kết nối Backend

### Axios client (`src/api/client.js`)

- `baseURL = VITE_API_URL`, `withCredentials: true` (gửi cookie refresh token), `timeout: 15000`.
- **Request interceptor:** gắn `Authorization: Bearer <accessToken>`. Access token giữ trong biến module, **không lưu localStorage**.
- **Response interceptor:**
  - Gặp `401` thì gọi `/auth/refresh` **một lần** (các request đồng thời chờ chung một Promise), rồi gửi lại request.
  - Refresh thất bại thì xoá phiên; trang cần đăng nhập tự chuyển về `/dang-nhap`.
  - Gặp `403 ACCOUNT_LOCKED` ở bất kỳ request nào thì chuyển sang `/tai-khoan-bi-khoa`.
- Mọi lỗi được **chuẩn hoá** thành `{ status, code, message, data }`. `status = 0` là lỗi mạng, `data` là body lỗi của backend.

### API services (`src/api/*Api.js`)

```js
// src/api/employerJobsApi.js
import client from './client';
import unwrap from './unwrap';

/** Lưu nháp — kèm version; 409 VERSION_CONFLICT, 422 {fields} */
export const updateEmployerJob = (id, payload) => client.put(`/employer/jobs/${id}`, payload).then(unwrap);
```

- Mỗi hàm ứng với một endpoint, trả thẳng `data` (`unwrap` bóc `{ success, message, data }`).
- Trang không gọi `axios` trực tiếp, luôn qua các hàm trong `api/`.
- API cần chống bấm hai lần (nộp đơn, gửi / chấp nhận đề nghị, từ chối hàng loạt…) gửi header `Idempotency-Key` sinh ở phía client.

### Xử lý response trong trang

```jsx
const { data, loading, error, reload } = useFetch(() => getEmployerJob(id), [id]);

if (loading && !data) return <SkeletonBlocks />;
if (error) return <LoadError error={error} onRetry={reload} />;
```

| Tình huống | Cách xử lý |
| --- | --- |
| `422 VALIDATION_ERROR` | `getFieldErrors(error)` (`utils/apiErrors.js`) → hiện lỗi dưới từng ô, cuộn tới ô đầu tiên |
| `409 VERSION_CONFLICT` | `isVersionConflict(error)` → báo dữ liệu đã đổi ở nơi khác, mời tải lại |
| `409` chuyển trạng thái, `410` tin đã đóng | Hiện thông báo, tải lại dữ liệu hoặc chuyển `/tin-khong-ton-tai` |
| Lỗi mạng (`status 0`) | Thông báo chung + nút thử lại |
| Thành công | Toast (`useToast`) hoặc cập nhật lạc quan rồi đồng bộ lại |

Danh mục (ngành, kỹ năng, khu vực, loại hình) được cache trong bộ nhớ (`components/catalog/catalogCache.js`): mỗi bộ chỉ gọi API một lần mỗi lần tải trang.

## 11. Điều hướng và phân quyền

Toàn bộ route khai báo ở `src/app/router.jsx` bằng `createBrowserRouter`. Mỗi khu vực là một route cha có layout riêng, trang con hiển thị qua `<Outlet />`:

| Khu vực | Tiền tố | Layout | Bảo vệ |
| --- | --- | --- | --- |
| Công khai | `/`, `/viec-lam`, `/nha-tuyen-dung` | `PublicLayout` | Không |
| Xác thực | `/dang-nhap`, `/dang-ky`… | `AuthLayout` | `GuestOnly` |
| Sinh viên | `/sinh-vien`, `/viec-lam/:slugId/ung-tuyen` | `StudentLayout` | `RequireAuth roles={['student']}` |
| NTD | `/ntd` | `DashboardLayout` + `EMPLOYER_MENU` | `RequireAuth roles={['employer']}` |
| Admin | `/admin` | `DashboardLayout` + `ADMIN_MENU` | `RequireAuth roles={['admin']}` |
| Lỗi | `/403`, `/500`, `*` | `ErrorLayout` | Không |

### Protected routes

```jsx
// Cả khu vực
{ path: 'ntd', element: <RequireAuth roles={['employer']} />, children: [ ... ] }

// Một trang lẻ, mọi vai trò đã đăng nhập
{ path: 'thong-bao', element: <RequireAuth><NotificationsPage /></RequireAuth> }

// Chỉ khách
{ element: <GuestOnly />, children: [{ path: 'dang-nhap', element: <LoginPage /> }] }
```

`RequireAuth` (`components/common/RequireAuth.jsx`) kiểm tra theo thứ tự:

1. Chưa đăng nhập → `/dang-nhap?next=<url hiện tại>`
2. Chưa xác thực email → `/xac-thuc-email`
3. Tài khoản bị khoá → `/tai-khoan-bi-khoa` (kèm lý do)
4. Sai vai trò → `/403`

`GuestOnly`: đã đăng nhập → về `?next=` (chỉ nhận đường dẫn nội bộ của đúng khu vực) hoặc trang chủ theo vai trò (`/sinh-vien`, `/ntd`, `/admin`, xem `ROLE_HOME` trong `config.js`).

Khi tải ứng dụng, `AuthProvider` gọi `/auth/me` để khôi phục phiên (interceptor tự refresh bằng cookie) và hiện `SplashScreen` trong lúc chờ, nên không bị nháy trang đăng nhập.

> Ẩn nút và route theo quyền ở giao diện chỉ là lớp phụ: backend vẫn kiểm tra quyền ở mọi API.

### Thêm một trang mới

1. Tạo `src/pages/<khu-vực>/<Tên>Page.jsx`, gọi `useDocumentTitle('Tên trang')` (tiêu đề tab: `"<Tên trang> | Việc Làm SV"`).
2. Thêm route vào mảng `studentChildren` / `employerChildren` / `adminChildren` (hoặc `PublicLayout`) trong `router.jsx`.
3. Nếu trang có trong menu: thêm `{ to, label, icon, end?, badge? }` vào `layouts/menus.js`.
4. Câu chữ đặt trong `i18n/vi.js`; hàm gọi API đặt trong `api/<nhóm>Api.js`.

Trang có biểu mẫu dài dùng `useUnsavedChanges(dirty)` để cảnh báo khi rời trang chưa lưu (cả chuyển trang trong ứng dụng lẫn đóng tab).

## 12. Quản lý trạng thái

Dùng **React Context + hooks** có sẵn của React, không dùng Redux hay thư viện ngoài.

| Context / hook | Dữ liệu | Dùng ở |
| --- | --- | --- |
| `AuthContext` → `useAuth()` | `user`, `status` (loading / authenticated / guest), `login`, `logout`, `register`, `verifyEmail` | Mọi nơi cần biết người dùng |
| `NotificationsContext` → `useNotifications()` | Số thông báo chưa đọc (hỏi lại mỗi 30 giây khi tab đang mở), Toast cho thông báo quan trọng | Chuông, `/thong-bao` |
| `StudentContext` → `useStudent()` | `savedIds` (tin đã lưu), `toggleSave` (cập nhật lạc quan), số đơn có cập nhật mới | `JobCard`, menu sinh viên |
| `ReportContext` → `useReport()` | `openReport(target)`: một hộp thoại báo cáo dùng chung | Nút "Báo cáo" ở mọi trang |
| `toast-context` → `useToast()` | Hiện thông báo nhỏ góc màn hình | Sau thao tác thành công / lỗi |

Trạng thái khác:

- **Dữ liệu từ server:** `useFetch(fn, deps)` trong từng trang (loading, error, reload; bỏ qua response về muộn). Không có cache toàn cục, trừ danh mục (`catalogCache.js`).
- **Bộ lọc, tab, trang, tìm kiếm:** lưu trên **URL** (`useUrlFilters`, `useSearchParams`) để tải lại hay chia sẻ link vẫn giữ nguyên.
- **Form:** `useState` cục bộ trong trang; dữ liệu gửi kèm `version` để chống ghi đè.
- **Tuỳ chọn giao diện:** thu gọn sidebar, chế độ sáng / tối lưu trong `localStorage` (`STORAGE_KEYS` trong `config.js`). Token **không** lưu ở đây.

## 13. Quy chuẩn giao diện

### CSS và design tokens

- Bootstrap 5.3 là nền; màu, font, bo góc ghi đè qua biến CSS trong `src/styles/theme.css` (`:root` và `[data-bs-theme="dark"]` cho chế độ tối).
- CSS riêng của component đặt cạnh file (`JobCard.css`, `SkillPicker.css`…), import trong component; dùng biến `var(--bs-…)` thay vì mã màu cứng.

| Token | Giá trị | Dùng cho |
| --- | --- | --- |
| `--bs-primary` | `#1D4ED8` | Màu thương hiệu |
| `--bs-warning` | `#EA7A12` | Cần hành động (nút cam dùng chữ đen để đủ tương phản) |
| `--status-progress` | `#7C3AED` | Trạng thái "Mời phỏng vấn" |
| `--bs-font-sans-serif` | `Be Vietnam Pro` | Font chữ |
| `--app-content-max` | `1200px` | Chiều rộng tối đa trang công khai (`.app-container`) |
| `--app-sidebar-w` / `--app-sidebar-w-collapsed` | `240px` / `64px` | Sidebar NTD / Admin |

Màu trạng thái dùng lớp `.badge-soft-<tone>`; bảng trạng thái của từng nghiệp vụ (nhãn, tone, icon) ở `utils/status.js`:

| tone | Ý nghĩa |
| --- | --- |
| `neutral` | Nháp, chưa bắt đầu, đã rút |
| `info` | Đang chờ, đang xem xét |
| `progress` | Mời phỏng vấn |
| `warning` | Cần hành động |
| `success` | Đã tuyển, đã xác minh, đang tuyển |
| `danger` | Từ chối, bị ẩn, bị khoá |

### Responsive

- Dùng lưới và tiện ích của Bootstrap (`row`, `col-md-*`, `d-lg-*`). Mốc chính `992px`: dưới mốc này sidebar NTD / Admin thành menu trượt, bộ lọc tìm việc chuyển vào khung trượt toàn màn hình (Offcanvas của Bootstrap).
- `useMediaQuery` cho trường hợp cần đổi hành vi bằng JS.
- Màn hình cảm ứng (`pointer: coarse`) có vùng bấm tối thiểu ~40px; tôn trọng `prefers-reduced-motion`.

### Validation biểu mẫu

- Kiểm tra phía client bằng hàm trong `utils/validators.js` (email, mật khẩu, SĐT Việt Nam, mã số thuế, CCCD, tệp…) và `validate…` riêng của form. Lỗi hiện dưới ô (`is-invalid` + `invalid-feedback`); ô được đánh dấu khi người dùng rời ô hoặc bấm gửi.
- **Backend là nơi kiểm tra cuối cùng:** lỗi `422 { fields }` được map về đúng ô bằng `getFieldErrors`, rồi trang cuộn tới ô đầu tiên có lỗi.
- Giới hạn (độ dài, số kỹ năng, dung lượng tệp) đọc từ `config.js` để khớp backend.

### Khả năng truy cập và câu chữ

- Mọi ô nhập có `<label>`; lỗi gắn `aria-invalid` + `aria-describedby`; ô gợi ý dùng `role="combobox"` / `listbox`, điều khiển được bằng bàn phím.
- Icon trang trí có `aria-hidden="true"`; nút chỉ có icon phải có `aria-label`.
- Mọi chuỗi hiển thị đặt trong `i18n/vi.js`; ngày giờ, tiền tệ định dạng qua `utils/format.js` theo giờ Việt Nam.

### Kiểm tra code

`npm run lint` phải sạch trước khi tạo Pull Request.

## 14. Build và triển khai

```powershell
# .env (hoặc biến môi trường lúc build) trỏ tới API thật
#   VITE_API_URL=https://api.ten-mien.vn/api/v1
npm ci
npm run build        # → dist/ (HTML, JS, CSS, model khuôn mặt trong dist/models/face/)
npm run preview      # chạy thử bản build trên máy
```

Bản build là **tệp tĩnh**, triển khai lên bất kỳ máy chủ web / dịch vụ hosting tĩnh nào (Nginx, Apache, Netlify, Vercel, Cloudflare Pages…). Cần lưu ý:

1. **Mọi đường dẫn không phải tệp phải trả về `index.html`**, vì router chạy ở trình duyệt (SPA fallback). Ví dụ Nginx:

   ```nginx
   server {
     listen 80;
     server_name ten-mien.vn;
     root /var/www/vieclam-sv/dist;

     location / {
       try_files $uri $uri/ /index.html;
     }

     location /assets/ {
       expires 1y;
       add_header Cache-Control "public, immutable";
     }
   }
   ```

   Netlify / Cloudflare Pages: thêm tệp `_redirects` với dòng `/* /index.html 200`. Vercel: rewrite mọi đường dẫn về `/index.html`.

2. **Backend phải cho phép domain frontend:** đặt `CLIENT_URL=https://ten-mien.vn` ở backend (CORS + link trong email).
3. **Cookie refresh token:** backend production đặt cookie `secure`, nên **cả hai phải chạy HTTPS**. Frontend và backend khác domain gốc thì backend phải đổi cookie sang `SameSite=None`.
4. `VITE_API_URL` được gắn vào bản build: đổi địa chỉ API thì phải **build lại**.
5. Thư mục `dist/` không commit (đã có trong `.gitignore`).
