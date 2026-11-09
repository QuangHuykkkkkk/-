/**
 * Dữ liệu danh mục giả lập (Đợt 1 — Bước 1). Chỉ dùng trong mocks/catalogMock.js.
 * Mỗi mục có version để giả lập tranh chấp sửa đồng thời.
 */

let nextId = 1;
const item = (fields) => ({ id: nextId++, isActive: true, version: 1, ...fields });

// ---------------- Ngành nghề (cha – con) ----------------
const industryTree = [
  ['Dịch vụ ăn uống', 1, 0, [['Phục vụ', 12], ['Pha chế', 7], ['Phụ bếp', 3], ['Thu ngân', 4]]],
  ['Bán lẻ', 2, 0, [['Bán hàng', 9, { conflictOnce: true }], ['Kho - kiểm hàng', 2]]],
  ['Giáo dục', 3, 0, [['Gia sư', 15], ['Trợ giảng', 5]]],
  ['Văn phòng', 4, 0, [['Nhập liệu', 6], ['Hành chính', 0, { isActive: false }]]],
  ['Marketing - Truyền thông', 5, 0, [['Phát tờ rơi', 8], ['Cộng tác viên nội dung', 4], ['Chăm sóc fanpage', 2]]],
  ['Sự kiện', 6, 0, [['PG/PB', 3], ['Hỗ trợ sự kiện', 5]]],
  ['Giao hàng', 7, 11, []],
];

export const seedIndustries = () => {
  const list = [];
  for (const [name, sortOrder, jobCount, children] of industryTree) {
    const parent = item({ name, parentId: null, sortOrder, jobCount });
    list.push(parent);
    children.forEach(([childName, childJobs, extra = {}], index) => {
      list.push(item({ name: childName, parentId: parent.id, sortOrder: index + 1, jobCount: childJobs, ...extra }));
    });
  }
  return list;
};

// ---------------- Kỹ năng ----------------
const skillNames = [
  ['Giao tiếp', 34, 120], ['Tiếng Anh giao tiếp', 21, 85], ['Tiếng Trung', 4, 12], ['Tin học văn phòng', 18, 96],
  ['Excel', 11, 64], ['Word', 6, 70], ['Pha chế cà phê', 9, 18], ['Pha chế trà sữa', 6, 15],
  ['Bán hàng', 15, 40], ['Chăm sóc khách hàng', 17, 52], ['Thu ngân', 7, 20], ['Nấu ăn cơ bản', 3, 22],
  ['Lái xe máy', 12, 140], ['Thiết kế Canva', 5, 37], ['Photoshop', 3, 25], ['Viết nội dung', 6, 31],
  ['Chụp ảnh', 2, 19], ['Quay dựng video', 3, 16], ['Quản lý fanpage', 4, 14], ['Dạy kèm Toán', 8, 29],
  ['Dạy kèm Tiếng Anh', 7, 33], ['Làm việc nhóm', 10, 150], ['Chịu được áp lực', 6, 60], ['Đúng giờ', 9, 110],
  ['Nhập liệu nhanh', 5, 26], ['Kiểm kho', 2, 8], ['Tổ chức sự kiện', 3, 11], ['Dẫn chương trình (MC)', 1, 6],
  ['Thuyết trình', 2, 30], ['Lập trình web', 1, 0, false],
];

export const seedSkills = () =>
  skillNames.map(([name, jobCount, studentCount, isActive = true]) => item({ name, jobCount, studentCount, isActive }));

// ---------------- Loại hình công việc ----------------
export const seedJobTypes = () =>
  [
    ['theo_gio', 'Theo giờ', 40],
    ['theo_ca', 'Theo ca', 26],
    ['cuoi_tuan', 'Cuối tuần', 18],
    ['thoi_vu', 'Thời vụ', 9],
    ['tu_xa', 'Làm từ xa', 6],
    ['thuc_tap', 'Thực tập bán thời gian', 0, false],
  ].map(([code, name, jobCount, isActive = true]) => item({ code, name, jobCount, isActive }));

// ---------------- Loại giấy tờ xác minh ----------------
export const seedDocumentTypes = () =>
  [
    ['giay_phep_kinh_doanh', 'Giấy phép đăng ký kinh doanh', 31],
    ['cccd_nguoi_dai_dien', 'CCCD người đại diện', 44],
    ['anh_cua_hang', 'Ảnh mặt tiền cửa hàng', 12],
    ['giay_uy_quyen', 'Giấy uỷ quyền', 3],
    ['khac', 'Giấy tờ khác', 5],
  ].map(([code, name, usageCount]) => item({ code, name, usageCount }));

// ---------------- Lý do báo cáo ----------------
export const seedReportReasons = () =>
  [
    ['lua_dao', 'Lừa đảo, chiếm đoạt tài sản', 3, 6],
    ['thu_phi', 'Yêu cầu đóng phí / đặt cọc', 3, 9],
    ['thong_tin_sai', 'Thông tin tuyển dụng sai sự thật', 2, 4],
    ['noi_dung_khong_phu_hop', 'Nội dung không phù hợp', 2, 2],
    ['phan_biet_doi_xu', 'Phân biệt đối xử', 2, 1],
    ['spam', 'Đăng tin trùng lặp / spam', 1, 7],
    ['khac', 'Lý do khác', 1, 3],
  ].map(([code, name, severity, usageCount]) => item({ code, name, severity, usageCount }));

// ---------------- Khu vực (3 cấp) ----------------
const locationTree = [
  ['79', 'TP. Hồ Chí Minh', 10.7769, 106.7009, 320, [
    ['760', 'Quận 1', 48, [['26734', 'Phường Bến Nghé', 9], ['26737', 'Phường Bến Thành', 7], ['26740', 'Phường Đa Kao', 3]]],
    ['770', 'Quận 3', 36, [['27142', 'Phường Võ Thị Sáu', 5], ['27154', 'Phường 9', 2]]],
    ['769', 'TP. Thủ Đức', 41, [['26794', 'Phường Linh Trung', 12], ['26800', 'Phường Linh Chiểu', 4]]],
    ['778', 'Quận 7', 22, [['27475', 'Phường Tân Phong', 6]]],
    ['765', 'Quận Bình Thạnh', 27, []],
  ]],
  ['01', 'Hà Nội', 21.0285, 105.8542, 210, [
    ['005', 'Quận Cầu Giấy', 38, [['00157', 'Phường Dịch Vọng', 8], ['00160', 'Phường Dịch Vọng Hậu', 6], ['00163', 'Phường Quan Hoa', 2]]],
    ['001', 'Quận Ba Đình', 15, [['00001', 'Phường Phúc Xá', 1]]],
    ['006', 'Quận Đống Đa', 29, []],
  ]],
  ['48', 'Đà Nẵng', 16.0544, 108.2022, 64, [
    ['492', 'Quận Hải Châu', 30, [['20227', 'Phường Hải Châu I', 4]]],
    ['490', 'Quận Liên Chiểu', 12, []],
  ]],
  ['92', 'Cần Thơ', 10.0452, 105.7469, 18, [['916', 'Quận Ninh Kiều', 14, []]]],
  ['31', 'Hải Phòng', 20.8449, 106.6881, 9, []],
];

export const seedLocations = () => {
  const list = [];
  for (const [code, name, lat, lng, usageCount, districts] of locationTree) {
    const province = item({ code, name, level: 'province', parentId: null, lat, lng, usageCount });
    list.push(province);
    for (const [dCode, dName, dUsage, wards] of districts) {
      const district = item({ code: dCode, name: dName, level: 'district', parentId: province.id, lat: null, lng: null, usageCount: dUsage });
      list.push(district);
      for (const [wCode, wName, wUsage] of wards) {
        list.push(item({ code: wCode, name: wName, level: 'ward', parentId: district.id, lat: null, lng: null, usageCount: wUsage }));
      }
    }
  }
  return list;
};
