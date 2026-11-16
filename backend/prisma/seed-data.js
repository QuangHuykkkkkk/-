/**
 * Dữ liệu danh mục mặc định (Đợt 1). Dùng bởi prisma/seed.js.
 * Mã khu vực theo mã đơn vị hành chính (trước sáp nhập 2025), cấu trúc 3 cấp tỉnh → quận → phường.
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
  ['lua_dao', 'Lừa đảo, chiếm đoạt tài sản', 3],
  ['thu_phi', 'Yêu cầu đóng phí / đặt cọc', 3],
  ['thong_tin_sai', 'Thông tin tuyển dụng sai sự thật', 2],
  ['noi_dung_khong_phu_hop', 'Nội dung không phù hợp', 2],
  ['phan_biet_doi_xu', 'Phân biệt đối xử', 2],
  ['spam', 'Đăng tin trùng lặp / spam', 1],
  ['khac', 'Lý do khác', 1],
];

/** [mã, tên, vĩ độ, kinh độ, [[mã quận, tên, [[mã phường, tên]]]]] */
export const LOCATIONS = [
  ['79', 'TP. Hồ Chí Minh', 10.7769, 106.7009, [
    ['760', 'Quận 1', [['26734', 'Phường Bến Nghé'], ['26737', 'Phường Bến Thành'], ['26740', 'Phường Đa Kao']]],
    ['770', 'Quận 3', [['27142', 'Phường Võ Thị Sáu'], ['27154', 'Phường 9']]],
    ['769', 'TP. Thủ Đức', [['26794', 'Phường Linh Trung'], ['26800', 'Phường Linh Chiểu']]],
    ['778', 'Quận 7', [['27475', 'Phường Tân Phong'], ['27478', 'Phường Tân Hưng']]],
    ['765', 'Quận Bình Thạnh', [['26905', 'Phường 25'], ['26911', 'Phường 22']]],
  ]],
  ['01', 'Hà Nội', 21.0285, 105.8542, [
    ['005', 'Quận Cầu Giấy', [['00157', 'Phường Dịch Vọng'], ['00160', 'Phường Dịch Vọng Hậu'], ['00163', 'Phường Quan Hoa']]],
    ['001', 'Quận Ba Đình', [['00001', 'Phường Phúc Xá'], ['00004', 'Phường Trúc Bạch']]],
    ['006', 'Quận Đống Đa', [['00199', 'Phường Láng Thượng'], ['00226', 'Phường Trung Liệt']]],
  ]],
  ['48', 'Đà Nẵng', 16.0544, 108.2022, [
    ['492', 'Quận Hải Châu', [['20227', 'Phường Hải Châu I'], ['20230', 'Phường Hải Châu II']]],
    ['490', 'Quận Liên Chiểu', [['20194', 'Phường Hòa Khánh Bắc']]],
  ]],
  ['92', 'Cần Thơ', 10.0452, 105.7469, [['916', 'Quận Ninh Kiều', [['31117', 'Phường Xuân Khánh']]]]],
  ['31', 'Hải Phòng', 20.8449, 106.6881, []],
];
