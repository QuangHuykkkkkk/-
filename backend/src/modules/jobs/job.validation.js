import { JOB_LIMITS, MAX_WAGE, MIN_WAGE } from '../../config/jobs.js';

/**
 * Chuẩn hoá + kiểm tra dữ liệu tin tuyển dụng.
 *   mode 'draft'   — chỉ bắt buộc tiêu đề; trường nào có nhập thì phải đúng định dạng.
 *   mode 'publish' — đầy đủ thông tin để sinh viên quyết định ứng tuyển.
 *
 * API (chữ thường) ↔ CSDL (chữ hoa):
 *   workArrangement: onsite | remote | hybrid
 *   salaryType: hourly | daily | monthly | negotiable
 *   schedules: [{ dayOfWeek: 1..7 (1 = Thứ Hai), start: 'HH:mm', end: 'HH:mm' }]
 */

export const WORK_ARRANGEMENTS = ['onsite', 'remote', 'hybrid'];
export const SALARY_TYPES = ['hourly', 'daily', 'monthly', 'negotiable'];

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const str = (value) => (typeof value === 'string' ? value.trim() : '');
const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const intOrNull = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) ? n : NaN;
};
const money = (n) => n.toLocaleString('vi-VN');

/** Ngày hôm nay theo giờ Việt Nam (yyyy-mm-dd) */
export const todayVn = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
const addDays = (iso, days) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + days * 86400000).toISOString().slice(0, 10);

/**
 * @param {object} body
 * @param {'draft'|'publish'} mode
 * @returns {{ data: object, errors: Record<string, string> }}
 */
export const normalizeJob = (body = {}, mode = 'publish') => {
  const publish = mode === 'publish';
  const errors = {};
  const L = JOB_LIMITS;

  // ----- Thông tin cơ bản -----
  const title = str(body.title).replace(/\s+/g, ' ');
  if (!title) errors.title = 'Vui lòng nhập tiêu đề tin';
  else if (title.length < (publish ? L.titleMin : 3)) errors.title = `Tiêu đề cần ít nhất ${publish ? L.titleMin : 3} ký tự`;
  else if (title.length > L.titleMax) errors.title = `Tiêu đề tối đa ${L.titleMax} ký tự`;
  else if (publish && title === title.toUpperCase() && /[A-ZÀ-Ỹ]{4}/.test(title)) {
    errors.title = 'Không viết hoa toàn bộ tiêu đề';
  }

  const industryId = intOrNull(body.industryId);
  if (Number.isNaN(industryId)) errors.industryId = 'Ngành nghề không hợp lệ';
  else if (publish && !industryId) errors.industryId = 'Vui lòng chọn ngành nghề';

  let vacancies = intOrNull(body.vacancies);
  if (vacancies === null) vacancies = 1;
  if (Number.isNaN(vacancies) || vacancies < 1 || vacancies > L.vacanciesMax) {
    errors.vacancies = `Số lượng tuyển từ 1 đến ${L.vacanciesMax}`;
  }

  const workArrangement = body.workArrangement || 'onsite';
  if (!WORK_ARRANGEMENTS.includes(workArrangement)) errors.workArrangement = 'Hình thức làm việc không hợp lệ';

  // ----- Địa điểm -----
  const locationId = intOrNull(body.locationId);
  if (Number.isNaN(locationId)) errors.locationId = 'Tỉnh/thành không hợp lệ';
  else if (publish && !locationId) errors.locationId = 'Vui lòng chọn tỉnh/thành';

  const address = str(body.address);
  if (address.length > 255) errors.address = 'Địa chỉ tối đa 255 ký tự';
  else if (publish && workArrangement !== 'remote' && address.length < 5) {
    errors.address = 'Vui lòng nhập địa chỉ nơi làm việc (số nhà, đường, phường/xã)';
  }

  // ----- Lương -----
  const salaryType = body.salaryType || 'hourly';
  let salaryMin = null;
  let salaryMax = null;
  if (!SALARY_TYPES.includes(salaryType)) {
    errors.salaryType = 'Hình thức trả lương không hợp lệ';
  } else if (salaryType !== 'negotiable') {
    const key = salaryType.toUpperCase();
    salaryMin = intOrNull(body.salaryMin);
    salaryMax = intOrNull(body.salaryMax);
    if (Number.isNaN(salaryMin)) errors.salaryMin = 'Mức lương phải là số nguyên';
    else if (salaryMin === null) {
      if (publish) errors.salaryMin = 'Vui lòng nhập mức lương';
    } else if (salaryMin < MIN_WAGE[key]) {
      errors.salaryMin = `Thấp hơn lương tối thiểu (${money(MIN_WAGE[key])} đ)`;
    } else if (salaryMin > MAX_WAGE[key]) {
      errors.salaryMin = `Mức lương tối đa ${money(MAX_WAGE[key])} đ`;
    }
    if (Number.isNaN(salaryMax)) errors.salaryMax = 'Mức lương phải là số nguyên';
    else if (salaryMax !== null) {
      if (salaryMin !== null && !Number.isNaN(salaryMin) && salaryMax < salaryMin) {
        errors.salaryMax = 'Lương tối đa phải lớn hơn hoặc bằng lương tối thiểu';
      } else if (salaryMax > MAX_WAGE[key]) {
        errors.salaryMax = `Mức lương tối đa ${money(MAX_WAGE[key])} đ`;
      } else if (salaryMax < MIN_WAGE[key]) {
        errors.salaryMax = `Thấp hơn lương tối thiểu (${money(MIN_WAGE[key])} đ)`;
      }
    }
  }

  // ----- Lịch làm việc -----
  const isScheduleFlexible = body.isScheduleFlexible === true || body.isScheduleFlexible === 'true';
  const schedules = [];
  if (!isScheduleFlexible) {
    const list = Array.isArray(body.schedules) ? body.schedules : [];
    for (const item of list) {
      const day = Number(item?.dayOfWeek);
      const start = str(item?.start);
      const end = str(item?.end);
      if (!Number.isInteger(day) || day < 1 || day > 7 || !HHMM.test(start) || !HHMM.test(end)) {
        errors.schedules = 'Ca làm không hợp lệ (ngày 1–7, giờ dạng HH:mm)';
        break;
      }
      const duration = toMinutes(end) - toMinutes(start);
      if (duration <= 0) {
        errors.schedules = `Ca ${start}–${end}: giờ kết thúc phải sau giờ bắt đầu (ca qua đêm hãy tách thành 2 ca)`;
        break;
      }
      if (duration < L.shiftMinMinutes || duration > L.shiftMaxMinutes) {
        errors.schedules = `Ca ${start}–${end}: mỗi ca dài từ 1 đến 12 giờ`;
        break;
      }
      schedules.push({ dayOfWeek: day, start, end });
    }
    if (!errors.schedules) {
      schedules.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.start.localeCompare(b.start));
      for (let i = 1; i < schedules.length; i += 1) {
        const prev = schedules[i - 1];
        const cur = schedules[i];
        if (prev.dayOfWeek === cur.dayOfWeek && toMinutes(cur.start) < toMinutes(prev.end)) {
          errors.schedules = 'Có ca làm bị trùng giờ trong cùng một ngày';
          break;
        }
      }
      if (schedules.length > 42) errors.schedules = 'Tối đa 42 ca mỗi tuần';
    }
    if (publish && !errors.schedules && schedules.length === 0) {
      errors.schedules = 'Vui lòng chọn ít nhất một ca làm, hoặc đánh dấu "Giờ làm linh hoạt"';
    }
  }

  // ----- Mô tả -----
  const description = str(body.description);
  if (publish && description.length < L.descriptionMin) {
    errors.description = `Mô tả công việc cần ít nhất ${L.descriptionMin} ký tự`;
  } else if (description.length > L.descriptionMax) {
    errors.description = `Mô tả tối đa ${L.descriptionMax} ký tự`;
  }
  const requirements = str(body.requirements);
  if (requirements.length > L.textMax) errors.requirements = `Yêu cầu tối đa ${L.textMax} ký tự`;
  const benefits = str(body.benefits);
  if (benefits.length > L.textMax) errors.benefits = `Quyền lợi tối đa ${L.textMax} ký tự`;

  // ----- Kỹ năng -----
  const skills = [];
  if (body.skills !== undefined && !Array.isArray(body.skills)) errors.skills = 'Kỹ năng không hợp lệ';
  for (const item of Array.isArray(body.skills) ? body.skills : []) {
    const skillId = Number(item?.skillId);
    if (!Number.isInteger(skillId) || skillId < 1) {
      errors.skills = 'Kỹ năng không hợp lệ';
      break;
    }
    if (!skills.some((s) => s.skillId === skillId)) skills.push({ skillId, isRequired: item.isRequired !== false });
  }
  if (skills.length > L.skillsMax) errors.skills = `Tối đa ${L.skillsMax} kỹ năng`;

  // ----- Hạn nộp -----
  const deadline = str(body.deadline);
  if (deadline) {
    const today = todayVn();
    if (!DATE.test(deadline) || Number.isNaN(new Date(`${deadline}T00:00:00Z`).getTime())) {
      errors.deadline = 'Hạn nộp hồ sơ chưa đúng định dạng';
    } else if (deadline <= today) {
      errors.deadline = 'Hạn nộp hồ sơ phải từ ngày mai trở đi';
    } else if (deadline > addDays(today, L.deadlineMaxDays)) {
      errors.deadline = `Hạn nộp hồ sơ tối đa ${L.deadlineMaxDays} ngày kể từ hôm nay`;
    }
  } else if (publish) {
    errors.deadline = 'Vui lòng chọn hạn nộp hồ sơ';
  }

  return {
    errors,
    data: {
      title,
      industryId: Number.isInteger(industryId) ? industryId : null,
      vacancies: Number.isInteger(vacancies) ? vacancies : 1,
      workArrangement,
      locationId: Number.isInteger(locationId) ? locationId : null,
      address: address || null,
      salaryType,
      salaryMin: Number.isInteger(salaryMin) ? salaryMin : null,
      salaryMax: Number.isInteger(salaryMax) ? salaryMax : null,
      isScheduleFlexible,
      schedules,
      description: description || null,
      requirements: requirements || null,
      benefits: benefits || null,
      skills,
      deadline: deadline && !errors.deadline ? deadline : null,
    },
  };
};

/** Middleware validate: tin nháp (body.submit !== true) dùng mức draft, gửi đăng dùng mức publish */
export const jobBodyValidation = (body) => normalizeJob(body, body.submit === true ? 'publish' : 'draft').errors;

export const reasonValidation = ({ reason }) => {
  const text = str(reason);
  if (text.length < 5) return { reason: 'Vui lòng nhập lý do (ít nhất 5 ký tự)' };
  if (text.length > 500) return { reason: 'Lý do tối đa 500 ký tự' };
  return {};
};
