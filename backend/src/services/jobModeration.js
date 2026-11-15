import { MAX_WEEKLY_HOURS, NIGHT_SHIFT, SUSPICIOUS_WAGE } from '../config/jobs.js';
import { removeDiacritics } from '../utils/vnText.js';

/**
 * Kiểm tra nội dung tin tuyển dụng tự động — phát hiện dấu hiệu lừa đảo / không phù hợp sinh viên.
 *
 * Mỗi dấu hiệu: { key, severity: 'high'|'medium', message }
 *   high   — dấu hiệu lừa đảo rõ (thu phí, đặt cọc, đa cấp…)
 *   medium — cần xem lại (lương bất thường, liên hệ ngoài nền tảng, giờ làm…)
 * Tin không có dấu hiệu nào → đăng ngay. Có dấu hiệu → chờ admin kiểm duyệt.
 */

/** [cụm từ (không dấu), severity, thông báo] */
const PHRASES = [
  // Thu tiền của người lao động — hành vi bị cấm (Bộ luật Lao động, Điều 17)
  [['dat coc', 'tien coc', 'coc truoc'], 'high', 'Yêu cầu đặt cọc — người sử dụng lao động không được thu tiền của người lao động'],
  [
    ['phi ho so', 'phi dang ky', 'phi dong phuc', 'phi dao tao', 'phi tham gia', 'phi giu cho', 'le phi', 'nop phi', 'dong phi'],
    'high',
    'Yêu cầu nộp phí — người sử dụng lao động không được thu phí của người lao động',
  ],
  [['chuyen khoan truoc', 'nap tien', 'nop tien', 'ung tien', 'chuyen tien truoc'], 'high', 'Yêu cầu chuyển / nạp tiền trước'],
  [['giu cccd', 'giu can cuoc', 'giu giay to', 'the chap giay to', 'nop ban goc'], 'high', 'Yêu cầu giữ giấy tờ tuỳ thân bản gốc — bị cấm'],
  [
    ['kinh doanh theo mang', 'da cap', 'tuyen tuyen duoi', 'xay dung he thong', 'thu nhap thu dong'],
    'high',
    'Có dấu hiệu kinh doanh đa cấp',
  ],
  [
    ['lam nhiem vu', 'nhan nhiem vu', 'tang tuong tac', 'danh gia san pham', 'chot don ao', 'like share', 'tha tim', 'xem video kiem tien'],
    'high',
    'Có dấu hiệu lừa đảo "làm nhiệm vụ online"',
  ],
  [['tien ao', 'crypto', 'forex', 'san giao dich', 'dau tu sinh loi', 'ca do', 'casino'], 'high', 'Nội dung liên quan đầu tư / cờ bạc'],
  [['viec nhe luong cao', 'khong can lam van co tien', 'thu nhap khung', 'lam giau nhanh'], 'medium', 'Quảng cáo "việc nhẹ lương cao"'],
  [['massage', 'karaoke tay vin', 'tiep vien', 'nhay nhot', 'bar dem', 'chan dai'], 'medium', 'Ngành nghề nhạy cảm với sinh viên — cần xem kỹ'],
];

const PHONE = /(?:\+?84|0)(?:[\s.-]?\d){9,10}\b/;
const LINK = /\b(zalo\.me|t\.me|telegram|facebook\.com|fb\.com|m\.me|bit\.ly|tinyurl)\b/i;
const CONTACT_WORDS = ['ib zalo', 'inbox zalo', 'lien he zalo', 'add zalo', 'ket ban zalo', 'nhan tin zalo', 'sdt zalo', 'qua zalo', 'telegram'];
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/**
 * @param {object} job  Dữ liệu tin đã chuẩn hoá: { title, description, requirements, benefits,
 *   salaryType, salaryMin, salaryMax, isScheduleFlexible, schedules: [{ dayOfWeek, start, end }] }
 * @returns {{ flags: object[], riskLevel: 'LOW'|'MEDIUM'|'HIGH' }}
 */
export const moderateJob = (job) => {
  const flags = [];
  const add = (key, severity, message) => {
    if (!flags.some((f) => f.key === key)) flags.push({ key, severity, message });
  };

  const raw = [job.title, job.description, job.requirements, job.benefits].filter(Boolean).join('\n');
  const text = ` ${removeDiacritics(raw)} `;

  PHRASES.forEach(([phrases, severity, message], index) => {
    const hit = phrases.find((p) => text.includes(` ${p} `) || text.includes(` ${p}`));
    if (hit) add(`content_${index}`, severity, `${message} (cụm từ: "${hit}")`);
  });

  if (PHONE.test(raw) || LINK.test(raw) || EMAIL.test(raw) || CONTACT_WORDS.some((w) => text.includes(w))) {
    add(
      'external_contact',
      'medium',
      'Nội dung có số điện thoại / Zalo / Telegram / email — sinh viên cần ứng tuyển qua nền tảng để được bảo vệ',
    );
  }

  const max = job.salaryMax ?? job.salaryMin;
  const limit = SUSPICIOUS_WAGE[job.salaryType];
  if (limit && max && max > limit) {
    add('high_salary', 'medium', `Mức lương cao bất thường so với việc bán thời gian (${max.toLocaleString('vi-VN')} đ)`);
  }

  if (!job.isScheduleFlexible && job.schedules?.length) {
    const minutes = job.schedules.reduce((sum, s) => sum + toMinutes(s.end) - toMinutes(s.start), 0);
    if (minutes > MAX_WEEKLY_HOURS * 60) {
      add('weekly_hours', 'medium', `Tổng ${Math.round(minutes / 60)} giờ/tuần — vượt ${MAX_WEEKLY_HOURS} giờ, có thể ảnh hưởng việc học`);
    }
    const night = job.schedules.some(
      (s) => toMinutes(s.end) > toMinutes(NIGHT_SHIFT.start) || toMinutes(s.start) < toMinutes(NIGHT_SHIFT.end),
    );
    if (night) add('night_shift', 'medium', `Có ca làm sau ${NIGHT_SHIFT.start} hoặc trước ${NIGHT_SHIFT.end}`);
  }

  let riskLevel = 'LOW';
  if (flags.some((f) => f.severity === 'high')) riskLevel = 'HIGH';
  else if (flags.length) riskLevel = 'MEDIUM';
  return { flags, riskLevel };
};
