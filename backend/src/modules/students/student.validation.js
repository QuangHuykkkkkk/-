import { STUDENT_CONFIG } from '../../config/students.js';
import { isIsoDate, todayIso } from '../../utils/date.js';
import { EMAIL_REGEX, PHONE_REGEX } from '../employers/employer.validation.js';

/**
 * Kiểm tra dữ liệu hồ sơ sinh viên. Mỗi hàm trả về { field: message } (rỗng = hợp lệ).
 */

const URL_REGEX = /^https?:\/\/[^\s.]+\.[^\s]{2,}$/i;
const MONTH_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;

const text = (value) => (typeof value === 'string' ? value.trim() : '');

export const normalizePhone = (value) => text(value).replace(/[\s.-]/g, '');

const maxLength = (fields, key, value, max, label) => {
  if (text(value).length > max) fields[key] = `${label} tối đa ${max} ký tự`;
};

/** PATCH /student/profile/basic */
export const validateBasic = (body) => {
  const fields = {};
  const fullName = text(body.fullName);
  if (!fullName) fields.fullName = 'Vui lòng nhập họ tên';
  else if (fullName.length > 100) fields.fullName = 'Họ tên tối đa 100 ký tự';

  if (body.dateOfBirth) {
    if (!isIsoDate(body.dateOfBirth)) fields.dateOfBirth = 'Ngày sinh không hợp lệ';
    else if (body.dateOfBirth >= todayIso() || body.dateOfBirth < '1950-01-01') fields.dateOfBirth = 'Ngày sinh không hợp lệ';
  }

  const phone = normalizePhone(body.phone);
  if (phone && !PHONE_REGEX.test(phone)) fields.phone = 'Số điện thoại gồm 10 số, bắt đầu bằng 0';

  const email = text(body.contactEmail);
  if (email && !EMAIL_REGEX.test(email)) fields.contactEmail = 'Email chưa đúng định dạng';
  maxLength(fields, 'contactEmail', body.contactEmail, 191, 'Email');

  const url = text(body.onlineProfileUrl);
  if (url && !URL_REGEX.test(url)) fields.onlineProfileUrl = 'Link phải bắt đầu bằng http:// hoặc https://';
  maxLength(fields, 'onlineProfileUrl', body.onlineProfileUrl, 500, 'Link');
  return fields;
};

/** PATCH /student/profile/education */
export const validateEducation = (body) => {
  const fields = {};
  maxLength(fields, 'schoolName', body.schoolName, 150, 'Tên trường');
  maxLength(fields, 'major', body.major, 150, 'Chuyên ngành');
  return fields;
};

/** PATCH /student/profile/bio */
export const validateBio = (body) => {
  const fields = {};
  if (body.bio !== null && body.bio !== undefined && typeof body.bio !== 'string') fields.bio = 'Giới thiệu không hợp lệ';
  else maxLength(fields, 'bio', body.bio, STUDENT_CONFIG.bioMax, 'Giới thiệu');
  return fields;
};

/**
 * PUT /student/profile/skills { skills: [{ skillId, level }] }
 * @returns {{ fields, skills: Array<{ skillId, level }> }}
 */
export const parseSkills = (body) => {
  const fields = {};
  if (!Array.isArray(body.skills)) return { fields: { skills: 'Danh sách kỹ năng không hợp lệ' }, skills: [] };
  const seen = new Set();
  const skills = [];
  for (const item of body.skills) {
    const skillId = Number(item?.skillId ?? item?.id);
    if (!Number.isInteger(skillId) || skillId <= 0) {
      fields.skills = 'Kỹ năng không hợp lệ';
      continue;
    }
    if (seen.has(skillId)) continue;
    seen.add(skillId);
    const level = item?.level === null || item?.level === undefined || item?.level === '' ? null : Number(item.level);
    if (level !== null && (!Number.isInteger(level) || level < 1 || level > 5)) {
      fields.skills = 'Mức tự đánh giá từ 1 đến 5';
      continue;
    }
    skills.push({ skillId, level });
  }
  if (skills.length > STUDENT_CONFIG.maxSkills) fields.skills = `Tối đa ${STUDENT_CONFIG.maxSkills} kỹ năng`;
  return { fields, skills };
};

const currentMonth = () => todayIso().slice(0, 7);

/**
 * POST / PUT /student/experiences
 * @returns {{ fields, data }}
 */
export const parseExperience = (body) => {
  const fields = {};
  const role = text(body.role);
  const organization = text(body.organization);
  const startMonth = text(body.startMonth);
  const isCurrent = body.isCurrent === true;
  const endMonth = isCurrent ? null : text(body.endMonth) || null;
  const description = text(body.description) || null;

  if (!role) fields.role = 'Vui lòng nhập vai trò';
  else if (role.length > 100) fields.role = 'Vai trò tối đa 100 ký tự';
  if (!organization) fields.organization = 'Vui lòng nhập đơn vị';
  else if (organization.length > 150) fields.organization = 'Đơn vị tối đa 150 ký tự';

  if (!MONTH_REGEX.test(startMonth)) fields.startMonth = 'Chọn tháng bắt đầu';
  else if (startMonth > currentMonth()) fields.startMonth = 'Tháng bắt đầu không được ở tương lai';

  if (!isCurrent) {
    if (!endMonth || !MONTH_REGEX.test(endMonth)) fields.endMonth = 'Chọn tháng kết thúc hoặc đánh dấu "Đang làm"';
    else if (MONTH_REGEX.test(startMonth) && endMonth < startMonth) fields.endMonth = 'Tháng kết thúc phải sau tháng bắt đầu';
    else if (endMonth > currentMonth()) fields.endMonth = 'Tháng kết thúc không được ở tương lai';
  }
  if (description && description.length > 1000) fields.description = 'Mô tả tối đa 1.000 ký tự';

  return { fields, data: { role, organization, startMonth, endMonth, isCurrent, description } };
};

/** Tên CV hiển thị */
export const validateCvTitle = (title) => {
  const value = text(title);
  if (!value) return 'Vui lòng nhập tên CV';
  if (value.length > 150) return 'Tên CV tối đa 150 ký tự';
  return null;
};
