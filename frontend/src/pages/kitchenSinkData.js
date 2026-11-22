/**
 * Dữ liệu mẫu để minh hoạ JobCard và WeekGrid ở trang /kitchen-sink (chỉ dùng cho giao diện, không gọi API).
 * Hạn nộp tính tương đối theo ngày hiện tại để luôn thấy đủ các biến thể.
 */

const daysFromNow = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(23, 59, 0, 0);
  return date.toISOString();
};

export const DEMO_JOBS = [
  {
    job: {
      id: 101,
      slug: 'phuc-vu-quan-ca-phe',
      title: 'Phục vụ quán cà phê ca tối',
      salaryMin: 25000,
      salaryMax: 30000,
      salaryUnit: 'hour',
      ward: 'Phường Xuân Hòa',
      province: 'TP. Hồ Chí Minh',
      scheduleSummary: 'Tối T2, T4, T7',
      employerName: 'Cà Phê Sáng',
      employerVerifiedAt: '2026-08-20T09:00:00.000Z',
      deadline: daysFromNow(3),
      status: 'open',
    },
    matchScore: 92,
  },
  {
    job: {
      id: 102,
      slug: 'gia-su-toan-lop-9',
      title: 'Gia sư Toán lớp 9',
      salaryMin: 200000,
      salaryMax: null,
      salaryUnit: 'shift',
      ward: 'Phường Cầu Giấy',
      province: 'Hà Nội',
      scheduleSummary: 'Chiều T3, T5',
      employerName: 'Trung tâm Học Tốt',
      employerVerifiedAt: '2026-07-02T09:00:00.000Z',
      deadline: daysFromNow(12),
      status: 'open',
    },
    matchScore: null,
    saved: true,
  },
  {
    job: {
      id: 103,
      slug: 'nhan-vien-ban-hang-cuoi-tuan',
      title: 'Nhân viên bán hàng cuối tuần',
      salaryMin: 220000,
      salaryMax: 250000,
      salaryUnit: 'day',
      ward: 'Phường Hải Châu',
      province: 'Đà Nẵng',
      scheduleSummary: 'Cả ngày T7, CN',
      employerName: 'Cửa hàng Thời Trang Mây',
      employerVerifiedAt: null,
      deadline: daysFromNow(0),
      status: 'open',
    },
    applied: true,
  },
  {
    job: {
      id: 104,
      slug: 'cong-tac-vien-nhap-lieu',
      title: 'Cộng tác viên nhập liệu tại nhà',
      salaryMin: null,
      salaryMax: null,
      salaryUnit: 'task',
      ward: 'Phường Ninh Kiều',
      province: 'Cần Thơ',
      scheduleSummary: 'Linh hoạt',
      employerName: 'Công ty Dữ Liệu Xanh',
      employerVerifiedAt: '2026-06-11T09:00:00.000Z',
      deadline: daysFromNow(20),
      status: 'closed',
    },
  },
  {
    job: {
      id: 105,
      slug: 'phat-to-roi-su-kien',
      title: 'Phát tờ rơi sự kiện',
      salaryMin: 150000,
      salaryMax: 150000,
      salaryUnit: 'day',
      ward: 'Phường Thủ Đức',
      province: 'TP. Hồ Chí Minh',
      scheduleSummary: 'Sáng CN',
      employerName: 'Sự Kiện Vui',
      employerVerifiedAt: null,
      deadline: daysFromNow(-2),
      status: 'open',
    },
  },
  {
    job: {
      id: 106,
      slug: 'tro-giang-tieng-anh',
      title: 'Trợ giảng tiếng Anh thiếu nhi',
      salaryMin: 4000000,
      salaryMax: 6000000,
      salaryUnit: 'month',
      ward: 'Phường Ba Đình',
      province: 'Hà Nội',
      scheduleSummary: 'Tối T2–T6',
      employerName: 'Anh Ngữ Ban Mai',
      employerVerifiedAt: '2026-05-30T09:00:00.000Z',
      deadline: daysFromNow(30),
      status: 'hidden',
    },
  },
];

/** Lịch rảnh mẫu của sinh viên */
export const DEMO_AVAILABILITY = [
  { dayOfWeek: 1, start: '18:00', end: '22:00' },
  { dayOfWeek: 3, start: '13:30', end: '17:00' },
  { dayOfWeek: 3, start: '18:00', end: '22:00' },
  { dayOfWeek: 6, start: '08:00', end: '12:00' },
  { dayOfWeek: 7, start: '08:00', end: '20:00' },
];

/** Khung giờ của một tin tuyển dụng mẫu (để so sánh) */
export const DEMO_JOB_SCHEDULE = [
  { dayOfWeek: 1, start: '17:00', end: '21:00' },
  { dayOfWeek: 4, start: '18:00', end: '22:00' },
  { dayOfWeek: 7, start: '10:00', end: '16:00' },
];
