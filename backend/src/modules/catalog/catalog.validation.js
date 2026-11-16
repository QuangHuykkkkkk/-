/**
 * Kiểm tra dữ liệu danh mục. Trả về { field: message } (rỗng = hợp lệ). Khớp utils/validators.js của frontend.
 */

export const CATALOG_TYPES = Object.freeze({
  industries: { model: 'industry', hasCode: false, hasSlug: true },
  skills: { model: 'skill', hasCode: false, hasSlug: true },
  'job-types': { model: 'jobType', hasCode: true },
  'verification-document-types': { model: 'verificationDocumentType', hasCode: true },
  'report-reasons': { model: 'reportReasonType', hasCode: true },
  locations: { model: 'location', hasCode: true },
});

export const CODE_REGEX = /^[a-z0-9_]+$/;
export const LOCATION_CODE_REGEX = /^\d{1,10}$/;

const isEmpty = (v) => v === undefined || v === null || v === '';

/**
 * @param {string} type
 * @param {object} body
 * @param {{ isCreate: boolean }} options
 */
export const validateCatalogBody = (type, body, { isCreate }) => {
  const fields = {};

  if (isCreate || body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) fields.name = 'Vui lòng nhập tên';
    else if (name.length > 100) fields.name = 'Tên tối đa 100 ký tự';
  }

  if (CATALOG_TYPES[type].hasCode && isCreate) {
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const regex = type === 'locations' ? LOCATION_CODE_REGEX : CODE_REGEX;
    if (!code) fields.code = 'Vui lòng nhập mã';
    else if (code.length > 50) fields.code = 'Mã tối đa 50 ký tự';
    else if (!regex.test(code)) {
      fields.code = type === 'locations' ? 'Mã đơn vị hành chính chỉ gồm chữ số' : 'Mã chỉ gồm chữ thường, số và dấu _';
    }
  }

  if (body.isActive !== undefined && typeof body.isActive !== 'boolean') fields.isActive = 'isActive phải là true/false';

  if (type === 'industries' && !isEmpty(body.sortOrder)) {
    const n = Number(body.sortOrder);
    if (!Number.isInteger(n) || n < 0 || n > 9999) fields.sortOrder = 'Thứ tự hiển thị là số nguyên từ 0 đến 9999';
  }

  if (type === 'report-reasons' && (isCreate || body.severity !== undefined)) {
    if (![1, 2, 3].includes(Number(body.severity ?? 1))) fields.severity = 'Mức nghiêm trọng từ 1 đến 3';
  }

  if (type === 'locations') {
    for (const [key, max, message] of [
      ['lat', 90, 'Vĩ độ từ -90 đến 90'],
      ['lng', 180, 'Kinh độ từ -180 đến 180'],
    ]) {
      if (!isEmpty(body[key])) {
        const n = Number(body[key]);
        if (!Number.isFinite(n) || n < -max || n > max) fields[key] = message;
      }
    }
  }

  return fields;
};
