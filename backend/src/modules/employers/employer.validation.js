import { checkIdNumber } from '../../utils/identityCard.js';
import { checkTaxCode, normalizeTaxCode } from '../../utils/taxCode.js';

/**
 * Validator nhận req.body, trả về { field: message } (rỗng = hợp lệ).
 * Thông báo nói rõ cách sửa, khớp với kiểm tra phía frontend.
 */

/** Chỉ đơn vị có giấy phép kinh doanh (doanh nghiệp hoặc hộ kinh doanh) mới được tuyển dụng */
export const EMPLOYER_TYPES = ['company', 'store'];
export const IMAGE_KINDS = ['businessLicense', 'idFront', 'idBack', 'workplacePhoto'];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const URL_REGEX = /^https?:\/\/[^\s.]+\.[^\s]{2,}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const GENDERS = ['Nam', 'Nữ'];

const str = (value) => (typeof value === 'string' ? value.trim() : '');
const capitalize = (text) => `${text[0].toUpperCase()}${text.slice(1)}`;

const checkLength = (errors, field, value, { min = 0, max, required = false, label }) => {
  if (!value) {
    if (required) errors[field] = `Vui lòng nhập ${label}`;
    return;
  }
  if (value.length < min) errors[field] = `${capitalize(label)} cần ít nhất ${min} ký tự`;
  else if (value.length > max) errors[field] = `${capitalize(label)} tối đa ${max} ký tự`;
};

/** Ngày dạng yyyy-mm-dd. past: không được ở tương lai; future: phải sau hôm nay (hạn CCCD) */
const checkDate = (errors, field, value, { required = false, label, past = false, future = false }) => {
  if (!value) {
    if (required) errors[field] = `Vui lòng nhập ${label}`;
    return null;
  }
  const date = DATE_REGEX.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  if (!date || Number.isNaN(date.getTime())) {
    errors[field] = `${capitalize(label)} chưa đúng định dạng`;
    return null;
  }
  if (past && date > new Date()) errors[field] = `${capitalize(label)} không được ở tương lai`;
  if (future && date < new Date()) errors[field] = 'CCCD đã hết hạn. Vui lòng làm lại CCCD trước khi xác minh.';
  return date;
};

export const profileValidation = (body) => {
  const errors = {};
  const type = body.employerType;
  if (!EMPLOYER_TYPES.includes(type)) errors.employerType = 'Vui lòng chọn loại nhà tuyển dụng';

  checkLength(errors, 'companyName', str(body.companyName), { min: 2, max: 200, required: true, label: 'tên đơn vị' });

  const taxCode = normalizeTaxCode(body.taxCode);
  if (!taxCode) {
    errors.taxCode = 'Vui lòng nhập mã số thuế (in trên giấy phép kinh doanh)';
  } else {
    const result = checkTaxCode(taxCode);
    if (!result.valid) errors.taxCode = result.message;
    else if (type === 'company' && result.kind === 'personal') {
      errors.taxCode = 'Doanh nghiệp dùng mã số thuế 10 số (chi nhánh: 10 số-3 số)';
    }
  }

  checkLength(errors, 'contactName', str(body.contactName), { min: 2, max: 100, required: true, label: 'tên người liên hệ' });

  const phone = str(body.contactPhone).replace(/[\s.]/g, '');
  if (!phone) errors.contactPhone = 'Vui lòng nhập số điện thoại liên hệ';
  else if (!PHONE_REGEX.test(phone)) errors.contactPhone = 'Số điện thoại chưa đúng, ví dụ: 0912345678';

  const email = str(body.contactEmail);
  if (email && (!EMAIL_REGEX.test(email) || email.length > 191)) {
    errors.contactEmail = 'Email chưa đúng định dạng, ví dụ: tuyendung@congty.vn';
  }

  const website = str(body.website);
  if (website && (!URL_REGEX.test(website) || website.length > 255)) {
    errors.website = 'Website cần bắt đầu bằng http:// hoặc https://';
  }

  checkLength(errors, 'address', str(body.address), { min: 5, max: 255, required: true, label: 'địa chỉ' });
  checkLength(errors, 'description', str(body.description), { max: 2000, label: 'giới thiệu' });
  checkLength(errors, 'companySize', str(body.companySize), { max: 50, label: 'quy mô' });
  return errors;
};

export const checkImageValidation = (body) => {
  const errors = {};
  if (!IMAGE_KINDS.includes(body.kind)) errors.kind = 'Loại ảnh không hợp lệ';
  return errors;
};

export const faceCheckValidation = (body) => {
  const errors = {};
  if (!str(body.livenessToken)) errors.livenessToken = 'Thiếu phiên quét khuôn mặt';
  return errors;
};

/**
 * Thông tin CCCD đầy đủ như in trên thẻ. Form được điền sẵn từ mã QR + OCR, người dùng kiểm tra lại.
 * Số CCCD / họ tên / ngày sinh còn được đối chiếu với mã QR ở bước kiểm tra tự động.
 */
export const submitValidation = (body) => {
  const errors = {};
  checkLength(errors, 'representativeName', str(body.representativeName), {
    min: 2,
    max: 100,
    required: true,
    label: 'họ tên người đại diện',
  });

  const dob = checkDate(errors, 'dob', str(body.dob), { required: true, label: 'ngày sinh', past: true });
  const id = checkIdNumber(body.idNumber, errors.dob ? null : dob);
  if (!id.valid) errors.idNumber = id.message;

  if (!GENDERS.includes(str(body.gender))) errors.gender = 'Vui lòng chọn giới tính';
  checkLength(errors, 'hometown', str(body.hometown), { min: 3, max: 255, required: true, label: 'quê quán' });
  checkLength(errors, 'residence', str(body.residence), { min: 5, max: 255, required: true, label: 'nơi thường trú' });
  checkLength(errors, 'issuedBy', str(body.issuedBy), { max: 150, label: 'nơi cấp' });

  const issued = checkDate(errors, 'issuedAt', str(body.issuedAt), { required: true, label: 'ngày cấp', past: true });
  if (issued && dob && issued < dob) errors.issuedAt = 'Ngày cấp phải sau ngày sinh';
  checkDate(errors, 'expiresAt', str(body.expiresAt), { label: 'ngày hết hạn', future: true });

  if (body.consent !== 'true' && body.consent !== true) {
    errors.consent = 'Bạn cần đồng ý cho phép xử lý dữ liệu cá nhân để xác minh';
  }
  if (!str(body.livenessToken)) errors.livenessToken = 'Vui lòng quét khuôn mặt trước khi gửi';
  checkLength(errors, 'note', str(body.note), { max: 500, label: 'ghi chú' });
  return errors;
};
