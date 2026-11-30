/**
 * Dữ liệu danh mục mặc định (Đợt 1). Dùng bởi prisma/seed.js.
 * Mã khu vực theo mã đơn vị hành chính mới (từ 01/07/2025), cấu trúc 2 cấp tỉnh → phường/xã.
 */

/** [tên ngành cha, thứ tự, [ngành con]] */
export const INDUSTRIES = [
  ['Dịch vụ ăn uống', 1, ['Phục vụ', 'Pha chế', 'Phụ bếp', 'Thu ngân']],
  ['Bán lẻ', 2, ['Bán hàng', 'Kho - kiểm hàng']],
  ['Giáo dục', 3, ['Gia sư', 'Trợ giảng']],
  ['Văn phòng', 4, ['Nhập liệu', 'Hành chính']],
  ['Marketing - Truyền thông', 5, ['Phát tờ rơi', 'Cộng tác viên nội dung', 'Chăm sóc fanpage']],
  ['Sự kiện', 6, ['PG/PB', 'Hỗ trợ sự kiện']],
  ['Giao hàng', 7, []],
  ['Chăm sóc khách hàng', 8, ['Tổng đài viên', 'Lễ tân']],
];

export const SKILLS = [
  'Giao tiếp', 'Tiếng Anh giao tiếp', 'Tiếng Trung', 'Tin học văn phòng', 'Excel', 'Word', 'Pha chế cà phê',
  'Pha chế trà sữa', 'Bán hàng', 'Chăm sóc khách hàng', 'Thu ngân', 'Nấu ăn cơ bản', 'Lái xe máy', 'Thiết kế Canva',
  'Photoshop', 'Viết nội dung', 'Chụp ảnh', 'Quay dựng video', 'Quản lý fanpage', 'Dạy kèm Toán', 'Dạy kèm Tiếng Anh',
  'Làm việc nhóm', 'Chịu được áp lực', 'Đúng giờ', 'Nhập liệu nhanh', 'Kiểm kho', 'Tổ chức sự kiện',
  'Dẫn chương trình (MC)', 'Thuyết trình',
];

export const JOB_TYPES = [
  ['theo_gio', 'Theo giờ'],
  ['theo_ca', 'Theo ca'],
  ['cuoi_tuan', 'Cuối tuần'],
  ['thoi_vu', 'Thời vụ'],
  ['tu_xa', 'Làm từ xa'],
];

export const DOCUMENT_TYPES = [
  ['giay_phep_kinh_doanh', 'Giấy phép đăng ký kinh doanh'],
  ['giay_chung_nhan_ho_kinh_doanh', 'Giấy chứng nhận đăng ký hộ kinh doanh'],
  ['cccd_nguoi_dai_dien', 'CCCD người đại diện'],
  ['anh_cua_hang', 'Ảnh mặt tiền cửa hàng'],
  ['giay_uy_quyen', 'Giấy uỷ quyền'],
  ['khac', 'Giấy tờ khác'],
];

export const REPORT_REASONS = [
  ['deposit_request', 'Yêu cầu đặt cọc hoặc chuyển tiền bất thường', 3],
  ['id_retention', 'Có dấu hiệu giữ giấy tờ cá nhân trái quy định', 3],
  ['other_scam', 'Dấu hiệu lừa đảo khác', 3],
  ['fake_company', 'Thông tin doanh nghiệp không chính xác', 2],
  ['job_mismatch', 'Công việc thực tế khác đáng kể so với mô tả', 2],
  ['inappropriate', 'Nội dung không phù hợp', 1],
  ['spam', 'Tin tuyển dụng spam hoặc trùng lặp', 1],
];

/**
 * Toạ độ trung tâm một số tỉnh/thành: [mã, tên, vĩ độ, kinh độ].
 * Danh sách khu vực đầy đủ (tỉnh → phường/xã, theo đơn vị hành chính từ 01/07/2025) nằm ở prisma/data/vn-locations.json.
 */
export const LOCATIONS = [
  ['79', 'TP. Hồ Chí Minh', 10.7769, 106.7009],
  ['01', 'Hà Nội', 21.0285, 105.8542],
  ['48', 'Đà Nẵng', 16.0544, 108.2022],
  ['92', 'Cần Thơ', 10.0452, 105.7469],
  ['31', 'Hải Phòng', 20.8449, 106.6881],
];
