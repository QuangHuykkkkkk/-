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

- **`/admin/danh-muc`** (Admin): tab Ngành nghề · Kỹ năng · Khu vực · Loại hình công việc · Loại giấy tờ xác minh · Lý do báo cáo. Tab, ô tìm kiếm, bộ lọc, số trang và tỉnh đang chọn đều nằm trên URL.
- **Thành phần chọn danh mục** (`src/components/catalog/`): `LocationPicker`, `IndustrySelect`, `SkillPicker`, `JobTypeChecklist`, `DocumentTypeSelect` — tự gọi `/catalog/:type` và cache trong bộ nhớ (`catalogCache.js`). Xem thử ở `/kitchen-sink`.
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

### Đợt 3 — Bước 1: NTD xem và xử lý ứng viên

Mã nguồn ở `src/pages/employer/applicants/`, API ở `src/api/employerApplicationsApi.js`. Vào từ `/ntd/tin` (menu ⋯ → "Xem ứng viên" hoặc bấm số đơn, với tin đang tuyển / tạm dừng / đã đóng).

| Đường dẫn | Nội dung |
| --- | --- |
| `/ntd/tin/:id/ung-vien` | Ứng viên theo tin: tiêu đề + trạng thái tin + "Cần tuyển X · Đã tuyển Y", 6 ô thống kê bấm để lọc nhóm, ghi chú "Điểm chỉ mang tính tham khảo…". **Bảng cột** (`?xem=cot`, mặc định): 5 cột + cột "Đã kết thúc" thu gọn, mỗi cột cuộn riêng; trên điện thoại là nav-pills + danh sách. **Bảng dòng** (`?xem=bang`): chọn nhiều → thanh dính đáy "Chuyển sang Đang xem xét" / "Từ chối" (lý do bắt buộc + "Gửi lý do cho ứng viên"), báo số đơn bị bỏ qua. Bộ lọc trong Offcanvas (phải trên desktop, toàn màn hình trên điện thoại), giữ trên URL: `nhom`, `ky-nang`, `truong`, `khu-vuc`, `lich` (chọn trên WeekGrid), `tu`/`den`, `diem`, `q`, `sap-xep` (moi/diem/lich), `trang` |
| `/ntd/ung-vien/:applicationId` | Chi tiết ứng viên: ≥ 1200px hai cột (nội dung `col-xl-8` + thanh xử lý dính `col-xl-4`); nhỏ hơn thì thanh dính đáy "Hành động ▾" mở Offcanvas đáy. Trước / tiếp theo đúng danh sách + bộ lọc vừa xem (`location.state.listQuery`), phím J / K. Mở trang → `POST /seen`. Bản chụp hồ sơ lúc ứng tuyển, liên hệ bị che khi sinh viên chưa cho xem, điểm phù hợp + 5 thanh thành phần, WeekGrid so sánh lịch, kỹ năng khớp / thiếu, kinh nghiệm, giới thiệu, CV nhúng qua link có hạn (`/files/:id/view-url?applicationId=`). Thanh xử lý: trạng thái, nút theo `allowedActions`, ghi chú nội bộ tự lưu, lịch phỏng vấn, lịch sử xử lý |

- Chỉ hiện nút có trong `allowedActions`. "Mời phỏng vấn", "Gửi đề nghị", "Sửa / Thu hồi đề nghị" đang khoá kèm tooltip (làm ở bước sau); "Xem đề nghị đã gửi" mở modal.
- Chuyển trạng thái gửi `Idempotency-Key`, chống bấm hai lần; 409 (`VERSION_CONFLICT` / `TRANSITION_NOT_ALLOWED`) → Toast "Dữ liệu vừa được cập nhật…" và tải lại.
- Hộp thoại từ chối (`RejectDialog.jsx`): lý do mẫu (Chưa phù hợp lịch / Thiếu kỹ năng yêu cầu / Đã tuyển đủ / Khác — "Khác" bắt buộc ghi rõ), "Chia sẻ lý do với ứng viên" mặc định tắt.
- Ngày giờ hiển thị theo giờ Việt Nam (`Asia/Ho_Chi_Minh`) trong `utils/format.js`. Phía NTD: "Đã từ chối ứng viên" (đỏ) khác "Ứng viên từ chối đề nghị" (xám).
- `WeekGrid` có thêm prop `legends` để đổi chữ chú thích ở chế độ so sánh; thêm tiện ích `.min-w-0` trong `theme.css`. Trên desktop, Toast tự đẩy lên khi trang có thanh dính đáy.

### Đợt 3 — Bước 2: Lịch phỏng vấn (NTD ↔ SV)

API ở `src/api/interviewsApi.js` (gửi giờ dạng ISO `+07:00`, hiển thị theo giờ Việt Nam).

| Nơi | Nội dung |
| --- | --- |
| Form hẹn / sửa lịch (`pages/employer/interviews/InterviewFormSheet.jsx`) | Offcanvas bên phải, mở từ Chi tiết ứng viên ("Mời phỏng vấn" / "Thêm vòng phỏng vấn"), nút "Mời PV" trên thẻ / bảng ứng viên, và trang lịch. Ứng viên + tin + vòng (tự tăng) chỉ đọc; chip gợi ý 3–5 khung giờ trong lịch rảnh của SV (`interview-draft`, đổi thời lượng thì gợi ý lại); ngày, giờ bắt đầu, thời lượng 15/30/45/60/tự nhập, giờ kết thúc tự tính; cảnh báo mềm do server tính (`interview-check`): "Ứng viên không rảnh vào giờ này", "Bạn đã có lịch với … lúc …"; Trực tiếp (địa chỉ điền sẵn từ tin) / Trực tuyến (link https); ghi chú + mẫu chọn nhanh. Sửa lịch: alert-info, đổi giờ thì về "Chờ xác nhận", nút "Huỷ lịch" (bắt buộc lý do) |
| `/ntd/lich-phong-van` | Khối "Cần xử lý" (yêu cầu đổi giờ, lịch đã qua giờ chưa ghi kết quả). **Danh sách** (mặc định): nhóm Hôm nay · Ngày mai · Tuần này · Sau đó. **Tuần** (`?xem=tuan&tuan=yyyy-mm-dd`, chỉ ≥ 768px): lưới CSS Grid 7 cột 07:00–22:00, khối lịch đặt theo giờ, lịch trùng giờ xếp làn; tuần trước / hôm nay / tuần sau. Lọc `tin`, `trang-thai`, `tu`/`den` trên URL |
| Modal xử lý đổi giờ | Khung SV đề xuất (khung đã qua bị khoá) + lời nhắn → "Chấp nhận khung này" / "Từ chối và giữ giờ cũ" / "Đề xuất giờ khác" (mở form sửa) |
| Modal ghi kết quả | Chỉ hiện sau giờ kết thúc: Đạt / Không đạt / Chưa quyết định, "Ứng viên vắng mặt", ghi chú nội bộ (SV không xem được). Sau khi lưu: Đạt → "Gửi đề nghị ngay?"; Không đạt / vắng mặt → "Từ chối ứng viên?" mở hộp thoại từ chối |
| `/sinh-vien/lich-phong-van` | Tab Sắp tới · Đã qua · Đã huỷ (`?tab=`) có số đếm. Thẻ lịch (`components/student/InterviewCard.jsx`): ngày giờ lớn, "Còn n ngày", giờ cũ gạch ngang + "Đã thay đổi", NTD + VerifiedBadge, vòng; Trực tiếp + "Chỉ đường" (Google Maps), Trực tuyến + "Vào phòng họp" (chỉ bật từ 15 phút trước đến lúc kết thúc); "Xác nhận tham gia", "Xin đổi giờ", "Thêm vào lịch" (file `.ics` tạo bằng Blob, `utils/ics.js`). Lịch huỷ: thẻ mờ + lý do |
| Xin đổi giờ (`components/student/RescheduleRequestModal.jsx`) | 1–3 khung giờ (gợi ý từ lịch rảnh của bạn), lời nhắn bắt buộc; đang chờ thì hiện "Đã gửi đề xuất, chờ NTD phản hồi" |

- Chi tiết đơn của SV dùng thẻ lịch dạng rút gọn thay khối giữ chỗ `InterviewSummary` (đã xoá).
- Nhãn trạng thái phỏng vấn theo phía xem: NTD "Chờ xác nhận / Ứng viên xin đổi giờ", SV "Chờ bạn xác nhận / Đã gửi đề xuất đổi giờ"; Đã xác nhận (xanh lá), Đã huỷ (xám), Đã phỏng vấn, Vắng mặt (đỏ).
- Thao tác lịch chỉ theo `allowedActions` của từng lịch (`InterviewActions.jsx`); toàn bộ form / hộp thoại do `useInterviewManager.jsx` điều phối, tự đóng khi chuyển sang ứng viên khác.
- Thêm `components/common/OffcanvasPanel.jsx` (Offcanvas điều khiển bằng prop, render vào `<body>`) và `hooks/useNow.js`. Khi có Offcanvas bên phải đang mở, Toast chuyển sang góc trái để không che nút ở chân form.

### Đợt 3 — Bước 3: Đề nghị nhận việc (NTD ↔ SV)

API ở `src/api/offersApi.js`. Nội dung đề nghị bất biến sau khi gửi; sửa = gửi phiên bản mới (bản cũ "Đã được thay thế").

| Nơi | Nội dung |
| --- | --- |
| `components/offers/OfferLetter.jsx` | Thư đề nghị dùng chung cho xem trước phía NTD và trang SV: logo + tên NTD + VerifiedBadge, "Đề nghị nhận việc", ngày gửi, phiên bản; bảng Vị trí · Mức lương (lớn, đậm) · Hình thức trả lương · Địa điểm · Ngày bắt đầu · Thời gian làm việc dự kiến; Nội dung, Điều kiện. Trường khác tin đã đăng (`diffFromJob`) có badge "Khác tin đăng" + tooltip giá trị trong tin |
| `/ntd/ung-vien/:applicationId/de-nghi` | Trang riêng, 2 bước Soạn → Xem trước. Điền sẵn từ tin (`offer-draft`), khi sửa thì từ đề nghị đang mở + alert-warning "Ứng viên sẽ nhận phiên bản mới…". Lương có dấu chấm ngăn cách + đơn vị, hình thức trả lương, địa điểm, ngày bắt đầu (sau hôm nay), thời gian làm việc dự kiến + WeekGrid lịch tin để tham khảo, nội dung, điều kiện, hạn phản hồi 1–14 ngày (mặc định 7). Cảnh báo mềm "Mức lương thấp hơn tin đã đăng (…)". "Xem trước" gọi `offers/preview` (đúng giao diện SV), "Gửi đề nghị" qua ConfirmDialog, kèm `Idempotency-Key`, `replacesOfferId` khi sửa; hỏi lại khi rời trang còn thay đổi |
| Chi tiết ứng viên | Thẻ "Đề nghị đã gửi" (`OfferManageCard.jsx`): phiên bản, trạng thái, hạn phản hồi + đếm ngược (đỏ khi < 24 giờ), Xem / Sửa / Thu hồi (bắt buộc lý do). Lịch sử phiên bản: bấm để xem lại; "So sánh" hai bản liền nhau (`OfferCompare.jsx`) — bản cũ / bản mới cạnh nhau, mục khác nhau tô màu |
| `/ntd/de-nghi` | Tab Chờ phản hồi · Đã chấp nhận · Bị từ chối · Hết hạn · Đã thu hồi (`?tab=`), có số đếm. Cột ứng viên, tin, lương, ngày gửi, hạn (đỏ khi còn dưới 24 giờ), phiên bản (bấm để xem), trạng thái; dạng thẻ trên điện thoại |
| `/sinh-vien/de-nghi/:offerId` | Thanh đếm ngược "Còn 2 ngày 5 giờ để phản hồi" (theo giờ server; < 24 giờ chuyển màu warning), OfferLetter, hai nút "Chấp nhận" / "Từ chối" ngang nhau, dính đáy trên điện thoại. Chấp nhận: hộp thoại + checkbox bắt buộc "Tôi đã đọc kỹ nội dung đề nghị phiên bản N" → chi tiết đơn với khối "Chúc mừng! Bạn đã được tuyển". Từ chối: lý do tuỳ chọn. Bản đã thay thế / thu hồi / hết hạn / đã phản hồi: ẩn nút, hiện thông báo tương ứng ("Xem phiên bản mới"). 409 → "Đề nghị vừa thay đổi" và tự tải lại |

- Chi tiết đơn của SV: `OfferSummary` thành thẻ tóm tắt đề nghị thật + nút "Xem và phản hồi"; trạng thái Đã tuyển hiện khối chúc mừng kèm vị trí, ngày bắt đầu, liên hệ NTD và "Các bước tiếp theo bạn trao đổi trực tiếp với nhà tuyển dụng."
- Nhãn trạng thái đề nghị: Chờ phản hồi (vàng), Đã chấp nhận (xanh lá), Ứng viên từ chối / Đã được thay thế / Hết hạn (xám), Đã thu hồi (đỏ).
- Sau khi ghi kết quả phỏng vấn "Đạt", nút "Soạn đề nghị" mở thẳng trang gửi đề nghị. Nút gửi / sửa / thu hồi đề nghị trên thẻ và bảng ứng viên đã được bật.

### Đợt 3 — Bước 4: Trung tâm thông báo + email

API ở `src/api/notificationsApi.js`. Trạng thái dùng chung ở `context/NotificationsContext.jsx` — là **phần tử gốc của router** (để Toast "Xem" điều hướng được), đọc qua `hooks/useNotifications.js`.

| Nơi | Nội dung |
| --- | --- |
| Chuông (`components/notifications/NotificationBell.jsx`) | Ở header PublicLayout / StudentLayout và topbar DashboardLayout. Badge số chưa đọc ("9+" khi > 9). Gọi `GET /notifications/unread-count` mỗi 30 giây khi tab hiển thị, dừng khi `document.hidden`, gọi ngay khi tab mở lại. Bấm → Dropdown 380px (≥ 768px; bấm ra ngoài / Esc để đóng) hoặc Offcanvas toàn màn hình (điện thoại): "Thông báo" + "Đánh dấu tất cả đã đọc", tab Tất cả · Chưa đọc, 10 mới nhất, "Xem tất cả". Thông báo quan trọng mới đến trong lúc đang dùng (`latestImportant`, lời mời PV, đề nghị, đơn mới…) → Toast có nút "Xem"; lần gọi đầu chỉ ghi mốc |
| Mục thông báo (`NotificationItem.jsx`) | Icon theo loại, màu theo nhóm (`notificationMeta.js`), tiêu đề đậm nếu chưa đọc, một dòng nội dung, thời gian tương đối, chấm xanh. Có `linkUrl` → bấm để đánh dấu đã đọc rồi chuyển trang; không có → không phải liên kết, có nút ✓ đánh dấu đã đọc |
| `/thong-bao` | Nhóm theo ngày (Hôm nay / Hôm qua / Tuần này / Cũ hơn, giờ VN), "Xem thêm" (20 mục / lần). Lọc trên URL: `?loc=chua-doc`, `?nhom=applications|interviews|offers|jobs|account`. Chọn nhiều → "Đánh dấu đã đọc (n)", "Đánh dấu tất cả đã đọc" |
| `/sinh-vien/tai-khoan/thong-bao`, `/ntd/cai-dat/thong-bao` | Bảng loại thông báo theo vai trò (API trả), nhóm theo nhóm. Cột Loại · Trong hệ thống (tick mờ, luôn bật) · Email (form-switch). Loại bắt buộc (`offer.sent`, `interview.scheduled`, `interview.cancelled`) bị khoá + tooltip "Bắt buộc vì ảnh hưởng tới kết quả tuyển dụng". "Gộp theo ngày" cho đơn mới phía NTD. Nút "Lưu" (chỉ gửi mục đã đổi), hỏi lại khi rời trang còn thay đổi. Link trong menu tài khoản và biểu tượng ⚙ ở chuông |
| `/kitchen-sink/email` (chỉ `npm run dev`) | Xem trước mẫu email backend gửi (`backend/email-templates/`: 6 mẫu theo đặc tả + `generic`, `digest`; bảng 600px, CSS inline, một nút qua `/dang-nhap?next=`, chân thư "Tắt email loại này" · "Mẹo an toàn khi tìm việc") với dữ liệu giả, lấy từ `GET /api/v1/dev/email-templates` (backend chỉ bật ngoài production); khung xem 600px / 360px |

- Toast: vùng chứa không chặn thao tác (chỉ ô toast nhận bấm); trên điện thoại hiện ngay dưới header để không che chuông / nút menu, và xuống đáy khi đang mở bảng thông báo toàn màn hình.

### Đợt 3 — Bước 5: Trang của tôi (SV) và Tổng quan (NTD)

API ở `src/api/dashboardApi.js` (`GET /student/dashboard`, `GET /employer/dashboard?jobId=`).

| Đường dẫn | Nội dung |
| --- | --- |
| `/sinh-vien` (`pages/student/StudentHomePage.jsx`) | Thứ tự ưu tiên điện thoại: "Chào <tên>!" + "Bạn có N việc cần làm" → **Cần bạn xử lý** (thẻ hành động sắp theo hạn: lời mời PV — "Xác nhận" làm ngay tại chỗ, "Xin đổi giờ" mở trang lịch; đề nghị — đếm ngược + "Xem và phản hồi"; PV trong 24 giờ — "Vào phòng họp" (bật từ 15 phút trước) / "Chỉ đường"; tin đã lưu sắp hết hạn — "Ứng tuyển"; không có việc → "Bạn đã xử lý hết. Tìm thêm việc?") → **Đơn đang xử lý** (tối đa 3 thẻ, `components/student/ApplicationCard.jsx` tách từ Đợt 2) → **Lịch 7 ngày tới** → **Hoàn thiện hồ sơ** (chỉ khi < 80%: vòng % + mục thiếu quan trọng nhất, "Bổ sung ngay" → `/sinh-vien/ho-so?muc=<mục>` mở sẵn mục đó) → **Việc mới hợp lịch** (4 JobCard, "Xem thêm" → `/viec-lam?khop-lich=1&sap-xep=moi`; chưa khai lịch rảnh → nút "Khai lịch rảnh"). ≥ 992px: hai cột bằng CSS Grid (lịch + hồ sơ ở cột phải) |
| `/ntd` (`pages/employer/EmployerOverviewPage.jsx`, thay bản Đợt 1) | Banner xác minh (như Đợt 1, chỉ khi chưa xác minh). **Cần xử lý** (list-group: số đếm, mô tả, nút "Xem" tới danh sách đã lọc sẵn — đơn mới theo từng tin, yêu cầu đổi giờ, PV hôm nay, PV chưa ghi kết quả, đề nghị sắp hết hạn, tin cần sửa / bị từ chối, tin sắp hết hạn; trống → "Không có việc tồn đọng"). **Lịch hôm nay và ngày mai** + nút nhanh (Vào phòng họp, Ghi kết quả, Hồ sơ). **Phễu tuyển dụng**: chọn tin (`?tin=`, mặc định tất cả tin đang tuyển), 5 thanh ngang CSS Ứng tuyển → Xem xét → Phỏng vấn → Đề nghị → Đã tuyển, số lượng + tỷ lệ sang bước sau, Từ chối / Đã rút, ghi chú cách tính. **Tin đang tuyển**: tiêu đề, đơn mới / tổng, đã tuyển / cần tuyển, hạn nộp (≤ 3 ngày tô đỏ) |

- `linkUrl` của khối "Cần xử lý" do API trả dùng tên tham số API, nên frontend dựng lại đường dẫn theo tham số URL của mình từ `filter` (`todoLink` trong `EmployerOverviewPage.jsx`), ví dụ đơn mới → `/ntd/tin/:id/ung-vien?nhom=applied&chua-xem=1`.
- Trang "Ứng viên theo tin" có thêm bộ lọc **Chỉ hồ sơ chưa mở** (`?chua-xem=1` ↔ API `unseen=1`).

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

### Đợt 4 + 5: Báo cáo vi phạm, quản trị, thống kê, tài khoản

Các trang gọi thẳng API của backend, không có dữ liệu mock.

| Đường dẫn | Nội dung |
| --- | --- |
| Nút "Báo cáo" | Có ở chi tiết tin, trang NTD, menu ⋯ của thẻ đơn và trang đề nghị (`components/reports/ReportButton`). Khách đăng nhập xong thì form mở lại đúng đối tượng nhờ `?bao-cao=` |
| `/sinh-vien/bao-cao`, `/ntd/bao-cao` | Báo cáo đã gửi và kết quả chung |
| `/admin` | Việc cần xử lý, 8 thẻ số liệu, biểu đồ. Tự làm mới mỗi 60 giây khi tab đang hiển thị. Badge thanh bên dùng chung số liệu (`utils/queueCounts.js`) |
| `/admin/bao-cao/:id?` | Hàng đợi 3 cột, gom theo đối tượng, hoàn tác trong 5 giây (trừ khoá tài khoản) |
| `/admin/nguoi-dung`, `/admin/nguoi-dung/:id` | Danh sách, chi tiết, khoá 2 bước, mở khoá, phiên đăng nhập |
| `/admin/nhat-ky` | Nhật ký chỉ đọc (`components/audit/AuditLog`, dùng lại ở tab Hoạt động của người dùng) |
| `/admin/thong-ke`, `/ntd/thong-ke` | Thống kê. Khoảng thời gian nằm trên URL: `?tu=&den=&gom=ngay\|tuan\|thang\|quy&so-sanh=1` |
| `/sinh-vien/tai-khoan/*`, `/ntd/cai-dat/*` | Bảo mật, liên hệ, quyền riêng tư (SV), ai xem hồ sơ (SV), phiên đăng nhập, thông báo |

- **Biểu đồ:** `components/charts/` dùng SVG/CSS thuần, không có thư viện biểu đồ. Màu theo thứ tự cố định trong `chartUtils.js`, nền tối có sắc độ riêng trong `Charts.css`. Đổi màu thì cần kiểm tra lại độ tương phản và khả năng phân biệt của người mù màu.
- **Chuỗi giao diện:** nằm trong `i18n/viDot45.js` và được gộp vào `i18n/vi.js`.
