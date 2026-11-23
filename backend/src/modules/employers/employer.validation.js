import { VERIFICATION_REQUIREMENTS } from '../../config/verification.js';
import { EMPLOYER_TYPE_TO_DB } from '../../utils/enums.js';

/**
 * Kiểm tra hồ sơ đơn vị và dữ liệu gửi xác minh. Trả về { field: message }. Khớp utils/validators.js của frontend.
 */

export const PHONE_REGEX = /^0\d{9}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const WEBSITE_REGEX = /^https?:\/\/[^\s.]+\.[^\s]{2,}$/i;

const text = (value) => (typeof value === 'string' ? value.trim() : '');

const maxLength = (fields, key, value, max, label = 'Nội dung') => {
  if (text(value).length > max) fields[key] = `${label} tối đa ${max} ký tự`;
};

/** PUT /employer/profile */
export const validateProfile = (body) => {
  const fields = {};
  const name = text(body.displayName);
  if (!name) fields.displayName = 'Vui lòng nhập tên đơn vị';
  else if (name.length > 200) fields.displayName = 'Tên đơn vị tối đa 200 ký tự';

  if (body.employerType !== undefined && !EMPLOYER_TYPE_TO_DB[body.employerType]) {
    fields.employerType = 'Loại hình không hợp lệ';
  }
  const phone = text(body.contactPhone).replace(/\s/g, '');
  if (phone && !PHONE_REGEX.test(phone)) fields.contactPhone = 'Số điện thoại gồm 10 số, bắt đầu bằng 0';
  if (text(body.contactEmail) && !EMAIL_REGEX.test(text(body.contactEmail))) fields.contactEmail = 'Email chưa đúng định dạng';
  if (text(body.website) && !WEBSITE_REGEX.test(text(body.website))) {
    fields.website = 'Website phải bắt đầu bằng http:// hoặc https://';
  }
  maxLength(fields, 'website', body.website, 255, 'Website');
  maxLength(fields, 'description', body.description, 2000, 'Mô tả');
  maxLength(fields, 'addressLine', body.addressLine, 255, 'Địa chỉ');
  maxLength(fields, 'contactEmail', body.contactEmail, 191, 'Email');
  maxLength(fields, 'representativeName', body.representativeName, 100, 'Họ tên');
  maxLength(fields, 'representativeTitle', body.representativeTitle, 100, 'Chức vụ');
  return fields;
};

/**
 * POST /employer/verification/submit
 * @returns {{ fields: object, missingDocuments: string[] }}
 */
export const validateSubmission = (data = {}) => {
  const fields = {};
  const type = data.employerType;
  if (!VERIFICATION_REQUIREMENTS[type]) fields.employerType = 'Vui lòng chọn loại hình';

  const legalName = text(data.legalName);
  if (!legalName) fields.legalName = 'Vui lòng nhập tên pháp lý';
  else if (legalName.length > 200) fields.legalName = 'Tên pháp lý tối đa 200 ký tự';

  const taxCode = text(data.taxCode);
  if (type !== 'individual' && !taxCode) fields.taxCode = 'Vui lòng nhập mã số thuế';
  else if (taxCode && !/^(\d{10}|\d{13})$/.test(taxCode)) fields.taxCode = 'Mã số thuế gồm 10 hoặc 13 chữ số';

  if (!data.registeredLocation?.wardId) fields.registeredLocation = 'Vui lòng chọn đủ tỉnh/thành phố và phường/xã';
  if (!text(data.addressLine)) fields.addressLine = 'Vui lòng nhập số nhà, tên đường';
  else if (text(data.addressLine).length > 255) fields.addressLine = 'Địa chỉ tối đa 255 ký tự';

  if (!text(data.representativeName)) fields.representativeName = 'Vui lòng nhập họ tên người đại diện';
  else if (text(data.representativeName).length > 100) fields.representativeName = 'Họ tên tối đa 100 ký tự';
  if (text(data.representativeTitle).length > 100) fields.representativeTitle = 'Chức vụ tối đa 100 ký tự';

  // CCCD: 12 số khi nhập mới; lần gửi lại có thể chỉ còn 4 số cuối từ lần trước
  const idNumber = text(data.idNumber);
  const hasLast4 = /^\d{4}$/.test(text(data.idNumberLast4));
  if (idNumber ? !/^\d{12}$/.test(idNumber) : !hasLast4) fields.idNumber = 'Số CCCD gồm 12 chữ số';

  const missingDocuments = (VERIFICATION_REQUIREMENTS[type] ?? [])
    .map((r) => r.key)
    .filter((key) => !Number.isInteger(Number(data.documents?.[key]?.id)));

  return { fields, missingDocuments };
};
