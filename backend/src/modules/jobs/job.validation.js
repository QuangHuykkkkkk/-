import { JOB_CONFIG, SCANNED_FIELDS, SENSITIVE_KEYWORDS } from '../../config/jobs.js';
import { isIsoDate, isoDatePlus } from '../../utils/date.js';
import { SALARY_UNITS } from '../../utils/enums.js';
import { toId, toIdList } from '../../utils/http.js';
import { PHONE_REGEX, EMAIL_REGEX } from '../employers/employer.validation.js';

/**
 * Nội dung tin tuyển dụng (định dạng API, khớp frontend):
 * { title, industryId, jobTypeIds: number[], headcount, description, requirements, benefits, skills: [{ id, name, isRequired }],
 *   salaryNegotiable, salaryMin, salaryMax, salaryUnit, salaryNote, useEmployerAddress,
 *   location: { provinceId, wardId }, workAddress, schedules: [{ dayOfWeek, start, end }], scheduleNote,
 *   applicationDeadline: 'YYYY-MM-DD', contactName, contactPhone, contactEmail }
 */

export const blankContent = () => ({
  title: '',
  industryId: null,
  jobTypeIds: [],
  headcount: 1,
  description: '',
  requirements: '',
  benefits: '',
  skills: [],
  salaryNegotiable: false,
  salaryMin: null,
  salaryMax: null,
  salaryUnit: 'hour',
  salaryNote: '',
  useEmployerAddress: true,
  location: { provinceId: null, wardId: null },
  workAddress: '',
  schedules: [],
  scheduleNote: '',
  applicationDeadline: null,
  contactName: '',
  contactPhone: '',
  contactEmail: '',
});

const TEXT_LIMITS = {
  title: [200, 'Tiêu đề'],
  description: [5000, 'Mô tả công việc'],
  requirements: [3000, 'Yêu cầu ứng viên'],
  benefits: [3000, 'Quyền lợi'],
  salaryNote: [200, 'Hình thức trả lương'],
  workAddress: [255, 'Địa chỉ'],
  scheduleNote: [300, 'Ghi chú thời gian'],
  contactName: [100, 'Tên người liên hệ'],
  contactPhone: [20, 'Số điện thoại'],
  contactEmail: [191, 'Email'],
};

const TIME_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/;
const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const toHHmm = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Gộp khung giờ chồng / nối tiếp trong cùng ngày (giống weekGridUtils.normalizeSlots). null = có khung sai. */
export const normalizeSchedules = (slots) => {
  if (!Array.isArray(slots) || slots.length > 7 * 48) return null;
  const parsed = [];
  for (const slot of slots) {
    const day = Number(slot?.dayOfWeek);
    if (!Number.isInteger(day) || day < 1 || day > 7) return null;
    if (!TIME_REGEX.test(slot?.start ?? '') || !TIME_REGEX.test(slot?.end ?? '')) return null;
    const start = toMinutes(slot.start);
    const end = toMinutes(slot.end);
    if (end <= start) return null;
    parsed.push({ day, start, end });
  }
  const result = [];
  for (let day = 1; day <= 7; day += 1) {
    const merged = [];
    parsed
      .filter((s) => s.day === day)
      .sort((a, b) => a.start - b.start)
      .forEach(({ start, end }) => {
        const last = merged.at(-1);
        if (last && start <= last[1]) last[1] = Math.max(last[1], end);
        else merged.push([start, end]);
      });
    merged.forEach(([start, end]) => result.push({ dayOfWeek: day, start: toHHmm(start), end: toHHmm(end) }));
  }
  return result;
};

const money = (value) => {
  if (value === null || value === undefined || value === '') return { value: null };
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= JOB_CONFIG.maxMoney ? { value: n } : { error: true };
};

/**
 * Chuẩn hoá dữ liệu NTD gửi lên (khi lưu nháp): ép kiểu, giới hạn độ dài.
 * Chỉ báo lỗi "cứng" (sai kiểu, quá dài); thiếu trường bắt buộc chỉ kiểm tra khi gửi duyệt.
 * Tên kỹ năng được điền lại ở service từ CSDL.
 * @returns {{ content: object, fields: object }}
 */
export const sanitizeContent = (input = {}, base = blankContent()) => {
  const fields = {};
  const c = { ...blankContent(), ...base };
  const has = (key) => input[key] !== undefined;

  for (const [key, [max, label]] of Object.entries(TEXT_LIMITS)) {
    if (!has(key)) continue;
    const value = input[key] === null ? '' : String(input[key]).trim();
    if (value.length > max) fields[key] = `${label} tối đa ${max} ký tự`;
    else c[key] = value;
  }
  if (has('contactPhone')) c.contactPhone = c.contactPhone.replace(/\s/g, '');

  if (has('industryId')) c.industryId = toId(input.industryId);
  if (has('jobTypeIds')) c.jobTypeIds = input.jobTypeIds === null ? [] : toIdList(input.jobTypeIds).slice(0, 20);

  if (has('headcount')) {
    const n = Number(input.headcount);
    if (!Number.isInteger(n) || n < 1 || n > JOB_CONFIG.headcountMax) {
      fields.headcount = `Số lượng cần tuyển từ 1 đến ${JOB_CONFIG.headcountMax}`;
    } else c.headcount = n;
  }

  for (const key of ['salaryNegotiable', 'useEmployerAddress']) if (has(key)) c[key] = Boolean(input[key]);

  for (const key of ['salaryMin', 'salaryMax']) {
    if (!has(key)) continue;
    const parsed = money(input[key]);
    if (parsed.error) fields[key] = 'Số tiền không hợp lệ';
    else c[key] = parsed.value;
  }
  if (has('salaryUnit')) {
    if (SALARY_UNITS.includes(input.salaryUnit)) c.salaryUnit = input.salaryUnit;
    else fields.salaryUnit = 'Đơn vị lương không hợp lệ';
  }

  if (has('location')) {
    const l = input.location ?? {};
    c.location = { provinceId: toId(l.provinceId), wardId: toId(l.wardId) };
  }

  if (has('schedules')) {
    const normalized = normalizeSchedules(input.schedules ?? []);
    if (normalized) c.schedules = normalized;
    else fields.schedules = 'Khung giờ không hợp lệ';
  }

  if (has('skills')) {
    const list = Array.isArray(input.skills) ? input.skills : [];
    const seen = new Set();
    const skills = [];
    for (const s of list) {
      const id = toId(s?.id);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      skills.push({ id, name: typeof s.name === 'string' ? s.name : '', isRequired: s.isRequired !== false });
    }
    if (skills.length > JOB_CONFIG.maxSkills) fields.skills = `Tối đa ${JOB_CONFIG.maxSkills} kỹ năng`;
    else c.skills = skills;
  }

  if (has('applicationDeadline')) {
    const d = input.applicationDeadline;
    if (d === null || d === '') c.applicationDeadline = null;
    else if (isIsoDate(d)) c.applicationDeadline = d;
    else fields.applicationDeadline = 'Hạn nộp không hợp lệ (YYYY-MM-DD)';
  }

  return { content: c, fields };
};

/** Hạn nộp: bắt buộc, sau hôm nay, không quá N ngày */
export const validateDeadline = (value) => {
  if (!value) return 'Vui lòng chọn hạn nộp hồ sơ';
  if (!isIsoDate(value)) return 'Hạn nộp không hợp lệ';
  if (value <= isoDatePlus(0)) return 'Hạn nộp phải sau hôm nay';
  if (value > isoDatePlus(JOB_CONFIG.deadlineMaxDays)) return `Hạn nộp không quá ${JOB_CONFIG.deadlineMaxDays} ngày kể từ hôm nay`;
  return '';
};

/**
 * Kiểm tra đầy đủ trước khi gửi duyệt (port utils/validators.js#validateJob của frontend).
 * @param {object} c nội dung đã chuẩn hoá
 * @param {{ employerHasAddress: boolean }} ctx
 */
export const validateForSubmit = (c, { employerHasAddress }) => {
  const e = {};
  if (!c.title) e.title = 'Vui lòng nhập tiêu đề tin';
  if (!c.industryId) e.industryId = 'Vui lòng chọn ngành';
  if (!Number.isInteger(c.headcount) || c.headcount < 1 || c.headcount > JOB_CONFIG.headcountMax) {
    e.headcount = `Số lượng cần tuyển từ 1 đến ${JOB_CONFIG.headcountMax}`;
  }
  if (!c.description) e.description = 'Vui lòng nhập mô tả công việc';
  if ((c.skills ?? []).length > JOB_CONFIG.maxSkills) e.skills = `Tối đa ${JOB_CONFIG.maxSkills} kỹ năng`;

  if (!c.salaryNegotiable) {
    if (!c.salaryMin) e.salaryMin = 'Vui lòng nhập mức lương từ';
    if (c.salaryMax && c.salaryMin && c.salaryMax < c.salaryMin) e.salaryMax = 'Lương đến phải lớn hơn hoặc bằng lương từ';
    if (!c.salaryUnit) e.salaryUnit = 'Vui lòng chọn đơn vị lương';
  }

  if (c.useEmployerAddress) {
    if (!employerHasAddress) e.location = 'Hồ sơ đơn vị chưa có địa chỉ — hãy cập nhật hồ sơ hoặc nhập địa chỉ khác';
  } else {
    if (!c.location?.wardId) e.location = 'Vui lòng chọn đủ tỉnh/thành phố và phường/xã';
    if (!c.workAddress) e.workAddress = 'Vui lòng nhập số nhà, tên đường';
  }

  if (!(c.schedules ?? []).length) e.schedules = 'Vui lòng chọn ít nhất 1 khung giờ làm việc';

  const deadline = validateDeadline(c.applicationDeadline);
  if (deadline) e.applicationDeadline = deadline;
  if (!c.contactName) e.contactName = 'Vui lòng nhập tên người liên hệ';
  if (!c.contactPhone) e.contactPhone = 'Vui lòng nhập số điện thoại';
  else if (!PHONE_REGEX.test(c.contactPhone)) e.contactPhone = 'Số điện thoại gồm 10 số, bắt đầu bằng 0';
  if (c.contactEmail && !EMAIL_REGEX.test(c.contactEmail)) e.contactEmail = 'Email chưa đúng định dạng';
  return e;
};

/** Từ khoá nhạy cảm xuất hiện trong tin */
export const findSensitiveKeywords = (content) => {
  const text = SCANNED_FIELDS.map((key) => content?.[key] ?? '').join('\n').toLowerCase();
  return SENSITIVE_KEYWORDS.filter((keyword) => text.includes(keyword));
};

/** Lương bất thường (quá thấp / quá cao / khoảng quá rộng) */
export const isAbnormalSalary = (c) => {
  if (c.salaryNegotiable) return false;
  const min = Number(c.salaryMin) || 0;
  const max = Number(c.salaryMax) || 0;
  return (
    (c.salaryUnit === 'hour' && (min < JOB_CONFIG.lowHourlyWage || max > JOB_CONFIG.highHourlyWage)) ||
    (c.salaryUnit === 'month' && max > JOB_CONFIG.highMonthlyWage) ||
    Boolean(max && min && max > min * 3)
  );
};
