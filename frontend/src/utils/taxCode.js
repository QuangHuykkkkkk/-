import vi from '../i18n/vi';

/**
 * Kiểm tra mã số thuế phía giao diện (khớp backend/src/utils/taxCode.js).
 * - Doanh nghiệp: 10 số (chi nhánh: 10 số-3 số), chữ số thứ 10 là chữ số kiểm tra.
 * - Cá nhân / hộ kinh doanh: 12 số (= số CCCD của chủ hộ).
 */

const WEIGHTS = [31, 29, 23, 19, 17, 13, 7, 5, 3];

export const normalizeTaxCode = (value) => String(value ?? '').replace(/[\s.]/g, '').trim();

const validChecksum = (ten) => {
  const digits = [...ten].map(Number);
  const sum = WEIGHTS.reduce((total, weight, i) => total + weight * digits[i], 0);
  const check = 10 - (sum % 11);
  return check < 10 && check === digits[9];
};

/**
 * @param {'company'|'store'} employerType
 * @param {string} value
 * @returns {string} thông báo lỗi, rỗng nếu hợp lệ
 */
export const validateTaxCode = (employerType, value) => {
  const t = vi.employerProfile.validation;
  const code = normalizeTaxCode(value);
  if (!code) return t.taxCodeRequired;
  if (/^\d{12}$/.test(code)) return employerType === 'company' ? t.taxCodeCompany : '';
  const match = code.match(/^(\d{10})(-\d{3})?$/);
  if (!match) return t.taxCodeFormat;
  if (!validChecksum(match[1])) return t.taxCodeChecksum;
  return '';
};

/**
 * Ngày hết hạn CCCD theo mốc tuổi 25 / 40 / 60 (cấp trong vòng 2 năm trước mốc → dùng đến mốc sau;
 * cấp từ 58 tuổi → không thời hạn). Khớp backend computeIdExpiry.
 * @param {string} dob       yyyy-mm-dd
 * @param {string} issuedAt  yyyy-mm-dd
 * @returns {string|null} yyyy-mm-dd, null nếu không thời hạn hoặc thiếu dữ liệu
 */
export const computeIdExpiry = (dob, issuedAt) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(issuedAt ?? '')) return null;
  const [by, bm, bd] = dob.split('-').map(Number);
  const [iy, im, id] = issuedAt.split('-').map(Number);
  const issueAge = iy - by - (im < bm || (im === bm && id < bd) ? 1 : 0);
  const milestone = [25, 40, 60].find((m) => issueAge < m - 2);
  return milestone ? `${by + milestone}-${String(bm).padStart(2, '0')}-${String(bd).padStart(2, '0')}` : null;
};

/** Số CCCD: 12 số, mã tỉnh 001–096 */
export const validateIdNumber = (value) => {
  const t = vi.verification.validation;
  const id = String(value ?? '').replace(/\s/g, '');
  if (!id) return t.idNumberRequired;
  if (!/^\d{12}$/.test(id)) return t.idNumberFormat;
  const province = Number(id.slice(0, 3));
  if (province < 1 || province > 96 || Number(id[3]) > 3) return t.idNumberInvalid;
  return '';
};
