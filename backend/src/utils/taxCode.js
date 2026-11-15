/**
 * Mã số thuế (MST) Việt Nam.
 * - Doanh nghiệp: 10 số; chi nhánh: 10 số + "-" + 3 số.
 * - Cá nhân / hộ kinh doanh (từ 01/07/2025): dùng số định danh cá nhân 12 số (số CCCD).
 */

const WEIGHTS = [31, 29, 23, 19, 17, 13, 7, 5, 3];

/** Bỏ khoảng trắng, dấu chấm; giữ dấu "-" của mã chi nhánh */
export const normalizeTaxCode = (value) => String(value ?? '').replace(/[\s.]/g, '').trim();

/** Kiểm tra chữ số thứ 10 theo công thức của Tổng cục Thuế */
export const isValidTaxChecksum = (tenDigits) => {
  if (!/^\d{10}$/.test(tenDigits)) return false;
  const digits = [...tenDigits].map(Number);
  const sum = WEIGHTS.reduce((total, weight, i) => total + weight * digits[i], 0);
  const check = 10 - (sum % 11);
  return check < 10 && check === digits[9];
};

/**
 * Phân loại và kiểm tra MST.
 * @returns {{ valid: boolean, kind: 'enterprise'|'branch'|'personal'|null, message?: string }}
 */
export const checkTaxCode = (value) => {
  const code = normalizeTaxCode(value);
  if (/^\d{12}$/.test(code)) return { valid: true, kind: 'personal' };
  const match = code.match(/^(\d{10})(-\d{3})?$/);
  if (!match) {
    return { valid: false, kind: null, message: 'Mã số thuế gồm 10 số (chi nhánh: 10 số-3 số) hoặc 12 số với cá nhân' };
  }
  if (!isValidTaxChecksum(match[1])) {
    return { valid: false, kind: null, message: 'Mã số thuế không hợp lệ (sai chữ số kiểm tra). Vui lòng kiểm tra lại.' };
  }
  return { valid: true, kind: match[2] ? 'branch' : 'enterprise' };
};

const CODE_PATTERN = /(?<!\d)(\d{10}(?:-\d{3})?|\d{12})(?!\d)/g;

/**
 * Tìm các chuỗi trông giống MST trong văn bản OCR.
 * Tìm cả trên văn bản gốc lẫn bản đã nối các nhóm số cách nhau bởi một dấu cách/chấm trên cùng dòng
 * ("0300 588 569"). Không nối qua xuống dòng để tránh dính với số thứ tự của dòng sau.
 */
export const findTaxCodesInText = (text) => {
  const raw = String(text ?? '');
  const compact = raw.replace(/(\d)[ .](?=\d)/g, '$1');
  const found = new Set();
  for (const source of [raw, compact]) {
    for (const match of source.matchAll(CODE_PATTERN)) found.add(match[1]);
  }
  return [...found];
};
