/**
 * Cấu hình báo cáo vi phạm và khoá tài khoản (Đợt 4). Các thông số có thể chỉnh qua biến môi trường.
 */

const num = (value, fallback) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

export const REPORT_CONFIG = Object.freeze({
  /** Số báo cáo tối đa mỗi người gửi trong một ngày (giờ Việt Nam) */
  dailyLimit: num(process.env.REPORT_DAILY_LIMIT, 10),
  descriptionMin: 20,
  descriptionMax: 2000,
  maxEvidence: 5,
  maxEvidenceMb: 10,
  noteMax: 1000,
  messageMax: 1000,
  /** Số báo cáo tối đa nạp khi lọc / gom nhóm hàng đợi */
  maxQueue: 2000,
});

/** Cảnh báo hiện khi chọn lý do mức nghiêm trọng 3 */
export const URGENT_NOTICE =
  process.env.REPORT_URGENT_NOTICE || 'Nếu bạn đã bị mất tiền hoặc giấy tờ, hãy báo cơ quan công an gần nhất.';

export const REPORT_RESOLUTIONS = Object.freeze({
  no_violation: {
    db: 'NO_VIOLATION',
    label: 'Không vi phạm',
    consequence: 'Đóng báo cáo. Người báo cáo nhận kết quả "chưa phát hiện vi phạm", nhà tuyển dụng không nhận thông báo nào.',
  },
  warning: {
    db: 'WARNING',
    label: 'Cảnh báo',
    consequence: 'Nhà tuyển dụng nhận nội dung cảnh báo bên dưới. Tin vẫn hiển thị bình thường.',
    needsMessage: true,
  },
  request_changes: {
    db: 'REQUEST_CHANGES',
    label: 'Yêu cầu chỉnh sửa',
    consequence: 'Tin chuyển sang "Cần chỉnh sửa" và không còn công khai. Nhà tuyển dụng thấy lý do bên dưới, sửa xong phải gửi duyệt lại.',
    needsMessage: true,
    jobOnly: true,
  },
  job_hidden: {
    db: 'JOB_HIDDEN',
    label: 'Ẩn tin',
    consequence: 'Tin bị gỡ khỏi trang công khai, nhà tuyển dụng thấy lý do bên dưới. Sinh viên đã lưu tin sẽ nhận thông báo.',
    needsMessage: true,
    jobOnly: true,
  },
  account_locked: {
    db: 'ACCOUNT_LOCKED',
    label: 'Khoá tài khoản nhà tuyển dụng',
    consequence: 'Nhà tuyển dụng bị đăng xuất và không đăng nhập được. Xem ảnh hưởng trước khi xác nhận. Thao tác này không hoàn tác được.',
  },
});

export const RESOLUTION_TO_API = Object.freeze(Object.fromEntries(Object.entries(REPORT_RESOLUTIONS).map(([api, r]) => [r.db, api])));

/**
 * Kết quả chung cho người báo cáo (không nêu chi tiết xử lý nội bộ).
 * "Yêu cầu chỉnh sửa" hiển thị như nhắc nhở.
 */
export const publicOutcomeOf = (report) => {
  if (!['RESOLVED', 'REJECTED'].includes(report.status)) return null;
  switch (report.resolution) {
    case 'NO_VIOLATION':
      return 'Đã xem xét: chưa phát hiện vi phạm';
    case 'WARNING':
    case 'REQUEST_CHANGES':
      return 'Đã xử lý: đã nhắc nhở nhà tuyển dụng';
    case 'JOB_HIDDEN':
      return 'Đã xử lý: tin đã bị gỡ';
    case 'ACCOUNT_LOCKED':
      return report.targetType === 'JOB_POST' ? 'Đã xử lý: tin đã bị gỡ' : 'Đã xử lý: đã áp dụng biện pháp phù hợp';
    default:
      return 'Đã xử lý';
  }
};

/** Mẫu ghi chú nội bộ chọn nhanh khi kết luận */
export const NOTE_TEMPLATES = Object.freeze([
  'Đã kiểm tra nội dung tin và thông tin đơn vị',
  'Bằng chứng rõ ràng, đã đối chiếu',
  'Chưa đủ bằng chứng để kết luận vi phạm',
  'Nhà tuyển dụng đã từng bị nhắc nhở',
]);

/** Mẫu lý do khoá tài khoản */
export const LOCK_REASONS = Object.freeze(['Lừa đảo', 'Vi phạm nhiều lần', 'Thông tin giả mạo']);

export const LOCK_CONFIG = Object.freeze({
  reasonMax: 1000,
  /** Cột users.locked_reason */
  publicMessageMax: 255,
});

/** Lý do gửi sinh viên khi NTD bị khoá (không nêu nguyên nhân khoá) */
export const EMPLOYER_INACTIVE_REASON = 'Nhà tuyển dụng không còn hoạt động trên hệ thống';
