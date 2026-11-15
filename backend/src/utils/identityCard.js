/**
 * Số căn cước công dân (CCCD) / số định danh cá nhân: 12 chữ số.
 *   3 số đầu  : mã tỉnh nơi đăng ký khai sinh (001–096)
 *   số thứ 4  : thế kỷ + giới tính (0/1: thế kỷ 20, 2/3: thế kỷ 21 — chẵn nam, lẻ nữ)
 *   số 5–6    : hai số cuối năm sinh
 *   6 số cuối : số ngẫu nhiên
 */

export const normalizeIdNumber = (value) => String(value ?? '').replace(/\s/g, '');

/**
 * @param {string} value
 * @param {Date|null} [dob] Ngày sinh (nếu có) để đối chiếu năm sinh mã hoá trong số CCCD
 * @returns {{ valid: boolean, message?: string, birthYear?: number }}
 */
export const checkIdNumber = (value, dob = null) => {
  const id = normalizeIdNumber(value);
  if (!/^\d{12}$/.test(id)) return { valid: false, message: 'Số CCCD gồm đúng 12 chữ số' };

  const province = Number(id.slice(0, 3));
  if (province < 1 || province > 96) return { valid: false, message: 'Số CCCD không hợp lệ (sai mã tỉnh)' };

  const centuryDigit = Number(id[3]);
  if (centuryDigit > 3) return { valid: false, message: 'Số CCCD không hợp lệ (sai mã giới tính/thế kỷ)' };

  const birthYear = (centuryDigit < 2 ? 1900 : 2000) + Number(id.slice(4, 6));
  const thisYear = new Date().getFullYear();
  if (thisYear - birthYear < 18 || thisYear - birthYear > 100) {
    return { valid: false, message: 'Người đại diện phải đủ 18 tuổi' };
  }
  if (dob && dob.getFullYear() !== birthYear) {
    return { valid: false, message: 'Năm sinh không khớp với số CCCD' };
  }
  return { valid: true, birthYear };
};

/**
 * Ngày hết hạn CCCD theo Luật Căn cước: thẻ phải đổi khi đủ 25, 40, 60 tuổi;
 * nếu cấp trong vòng 2 năm trước mốc tuổi thì dùng đến mốc tiếp theo; cấp từ 58 tuổi → không thời hạn.
 * @param {Date} dob
 * @param {Date} issuedAt
 * @returns {Date|null} null = không thời hạn
 */
export const computeIdExpiry = (dob, issuedAt) => {
  if (!dob || !issuedAt) return null;
  const ageAt = (date) => {
    let age = date.getUTCFullYear() - dob.getUTCFullYear();
    const beforeBirthday =
      date.getUTCMonth() < dob.getUTCMonth() ||
      (date.getUTCMonth() === dob.getUTCMonth() && date.getUTCDate() < dob.getUTCDate());
    if (beforeBirthday) age -= 1;
    return age;
  };
  const issueAge = ageAt(issuedAt);
  for (const milestone of [25, 40, 60]) {
    if (issueAge < milestone - 2) {
      return new Date(Date.UTC(dob.getUTCFullYear() + milestone, dob.getUTCMonth(), dob.getUTCDate()));
    }
  }
  return null;
};

/** "2027-03-23" ↔ Date (UTC) */
export const toIsoDate = (date) => (date ? date.toISOString().slice(0, 10) : null);
export const fromIsoDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Nội dung mã QR trên CCCD gắn chip / thẻ căn cước:
 *   "<số CCCD>|<số CMND cũ>|<Họ tên>|<ddmmyyyy ngày sinh>|<Giới tính>|<Địa chỉ>|<ddmmyyyy ngày cấp>"
 * @returns {{ idNumber, oldIdNumber, fullName, dob: Date|null, gender, address, issuedAt: Date|null } | null}
 */
export const parseIdCardQr = (text) => {
  const parts = String(text ?? '').split('|');
  if (parts.length < 6 || !/^\d{12}$/.test(parts[0])) return null;
  const toDate = (s) => {
    const m = /^(\d{2})(\d{2})(\d{4})$/.exec(s ?? '');
    return m ? new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]))) : null;
  };
  return {
    idNumber: parts[0],
    oldIdNumber: parts[1] || null,
    fullName: parts[2]?.trim() || null,
    dob: toDate(parts[3]),
    gender: parts[4] || null,
    address: parts[5] || null,
    issuedAt: toDate(parts[6]),
  };
};
