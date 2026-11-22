import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Mẫu email HTML (backend/email-templates): layout.html + phần nội dung theo từng mẫu.
 * Biến: {{ten}} (được escape HTML), {{{ten}}} (HTML thô — chỉ dùng cho khối do server dựng sẵn đã escape).
 * Không đưa thông tin nhạy cảm (SĐT, CCCD) vào email.
 */

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../email-templates');

export const EMAIL_TEMPLATES = Object.freeze({
  'interview-scheduled': { actionLabel: 'Xác nhận tham gia' },
  'interview-updated': { actionLabel: 'Xem lịch phỏng vấn' },
  'interview-cancelled': { actionLabel: 'Xem đơn ứng tuyển' },
  'offer-sent': { actionLabel: 'Xem và phản hồi' },
  'offer-accepted': { actionLabel: 'Xem ứng viên' },
  'application-rejected': { actionLabel: 'Tìm việc khác' },
  generic: { actionLabel: 'Xem chi tiết' },
  digest: { actionLabel: 'Xem ứng viên' },
});

const cache = new Map();
const load = (name) => {
  if (!cache.has(name) || process.env.NODE_ENV !== 'production') {
    cache.set(name, readFileSync(path.join(DIR, `${name}.html`), 'utf8'));
  }
  return cache.get(name);
};

export const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const fill = (html, vars) =>
  html
    .replace(/\{\{\{\s*(\w+)\s*\}\}\}/g, (_, key) => String(vars[key] ?? ''))
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => escapeHtml(vars[key] ?? ''));

const clientUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/+$/, '');

/** Link về đúng trang, đi qua trang đăng nhập nếu cần */
export const actionLink = (linkUrl) => `${clientUrl()}/dang-nhap?next=${encodeURIComponent(linkUrl || '/')}`;

export const settingsLink = (role) => `${clientUrl()}${role === 'employer' ? '/ntd/cai-dat/thong-bao' : '/sinh-vien/tai-khoan/thong-bao'}`;

/**
 * @param {string} template tên mẫu (không có .html)
 * @param {object} vars     biến của mẫu + title, preheader, linkUrl, role
 * @returns {string} HTML hoàn chỉnh
 */
export const renderEmail = (template, vars = {}) => {
  const name = EMAIL_TEMPLATES[template] ? template : 'generic';
  const base = { appName: 'Việc Làm SV', ...vars };
  const content = fill(load(name), base);
  return fill(load('layout'), {
    ...base,
    content,
    preheader: vars.preheader ?? vars.title ?? '',
    actionLabel: vars.actionLabel ?? EMAIL_TEMPLATES[name].actionLabel,
    actionUrl: actionLink(vars.linkUrl),
    unsubscribeUrl: settingsLink(vars.role),
    safetyUrl: `${clientUrl()}/meo-an-toan`,
  });
};

/** Khối lý do (chỉ khi NTD chọn chia sẻ) — đã escape */
export const reasonBlock = (reason) =>
  reason
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;"><tr><td style="padding:12px 16px;font-family:Arial,sans-serif;font-size:14px;line-height:22px;color:#374151;"><strong>Chia sẻ từ nhà tuyển dụng:</strong> ${escapeHtml(reason)}</td></tr></table>`
    : '';

/** Dữ liệu giả để xem trước mẫu (trang /kitchen-sink/email của frontend, chỉ môi trường dev) */
export const SAMPLE_VARS = Object.freeze({
  'interview-scheduled': {
    title: 'Lời mời phỏng vấn',
    tenUngVien: 'Nguyễn Minh Anh',
    tenNTD: 'Chuỗi Cà Phê Mộc',
    tenViec: 'Phục vụ ca tối',
    vong: 1,
    thoiGian: 'Thứ Tư, 19/11 · 18:00–18:30',
    hinhThuc: 'Trực tiếp',
    nhanDiaDiem: 'Địa chỉ',
    diaDiem: '12 Lê Lợi, Phường Sài Gòn, TP. Hồ Chí Minh',
    ghiChu: 'Mang theo CCCD bản photo.',
    linkUrl: '/sinh-vien/lich-phong-van',
    role: 'student',
  },
  'interview-updated': {
    title: 'Lịch phỏng vấn đã thay đổi',
    tenUngVien: 'Nguyễn Minh Anh',
    tenNTD: 'Chuỗi Cà Phê Mộc',
    tenViec: 'Phục vụ ca tối',
    vong: 1,
    thoiGianCu: 'Thứ Tư, 19/11 · 18:00–18:30',
    thoiGian: 'Thứ Năm, 20/11 · 18:00–18:30',
    hinhThuc: 'Trực tuyến',
    nhanDiaDiem: 'Link họp',
    diaDiem: 'https://meet.google.com/abc-defg-hij',
    ghiChuThayDoi: 'Bạn vui lòng xác nhận lại lịch mới.',
    linkUrl: '/sinh-vien/lich-phong-van',
    role: 'student',
  },
  'interview-cancelled': {
    title: 'Lịch phỏng vấn đã huỷ',
    tenUngVien: 'Nguyễn Minh Anh',
    tenNTD: 'Chuỗi Cà Phê Mộc',
    tenViec: 'Phục vụ ca tối',
    thoiGian: 'Thứ Tư, 19/11 · 18:00–18:30',
    lyDo: 'Quản lý cửa hàng có việc đột xuất, chúng tôi sẽ hẹn lại sớm.',
    linkUrl: '/sinh-vien/don-ung-tuyen/15',
    role: 'student',
  },
  'offer-sent': {
    title: 'Bạn nhận được đề nghị nhận việc',
    tenUngVien: 'Nguyễn Minh Anh',
    tenNTD: 'Chuỗi Cà Phê Mộc',
    loiMo: 'gửi bạn đề nghị nhận việc',
    tenViec: 'Phục vụ ca tối',
    phienBan: 1,
    mucLuong: '27.000 đ/giờ',
    ngayBatDau: '01/12/2026',
    hanPhanHoi: '29/11/2026 23:59',
    linkUrl: '/sinh-vien/de-nghi/3',
    role: 'student',
  },
  'offer-accepted': {
    title: 'Ứng viên đã chấp nhận đề nghị',
    tenNTD: 'Chuỗi Cà Phê Mộc',
    tenUngVien: 'Nguyễn Minh Anh',
    tenViec: 'Phục vụ ca tối',
    phienBan: 2,
    ngayBatDau: '01/12/2026',
    thoiGian: '22/11/2026 20:15',
    linkUrl: '/ntd/ung-vien/15',
    role: 'employer',
  },
  'application-rejected': {
    title: 'Cập nhật về đơn ứng tuyển của bạn',
    tenUngVien: 'Nguyễn Minh Anh',
    tenNTD: 'Chuỗi Cà Phê Mộc',
    tenViec: 'Phục vụ ca tối',
    lyDoBlock: reasonBlock('Lịch rảnh của bạn chưa khớp với ca làm cuối tuần.'),
    linkUrl: '/viec-lam',
    role: 'student',
  },
  generic: {
    title: 'Tin tuyển dụng đã được duyệt',
    tenNguoiNhan: 'Chuỗi Cà Phê Mộc',
    noiDung: 'Tin "Phục vụ ca tối" đã được duyệt và hiển thị công khai.',
    linkUrl: '/ntd/tin',
    role: 'employer',
  },
  digest: {
    title: 'Đơn ứng tuyển mới hôm qua',
    tenNTD: 'Chuỗi Cà Phê Mộc',
    ngay: '21/11/2026',
    soDon: 2,
    danhSach:
      '<tr><td style="padding:10px 16px;border-bottom:1px solid #e5e7eb;font-family:Arial,sans-serif;font-size:14px;color:#374151;">Phục vụ ca tối: Nguyễn Minh Anh</td></tr><tr><td style="padding:10px 16px;font-family:Arial,sans-serif;font-size:14px;color:#374151;">Phục vụ ca tối: Trần Văn Bình</td></tr>',
    linkUrl: '/ntd/tin',
    role: 'employer',
  },
});
