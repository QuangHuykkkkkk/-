/**
 * Kiểm tra số CCCD / số định danh cá nhân 12 chữ số (Thông tư 07/2016/TT-BCA, 59/2021/TT-BCA).
 *   - 3 số đầu: mã tỉnh/thành nơi đăng ký khai sinh
 *   - số thứ 4: giới tính + thế kỷ sinh (0/1: nam/nữ 1900–1999, 2/3: 2000–2099, 4/5: 2100–2199 …)
 *   - số thứ 5–6: hai số cuối năm sinh
 * Bản sao phía frontend: frontend/src/pages/employer/verification/ekyc/cccd.js — sửa cả hai nơi.
 */

export const PROVINCE_CODES = Object.freeze({
  '001': 'Hà Nội', '002': 'Hà Giang', '004': 'Cao Bằng', '006': 'Bắc Kạn', '008': 'Tuyên Quang', '010': 'Lào Cai',
  '011': 'Điện Biên', '012': 'Lai Châu', '014': 'Sơn La', '015': 'Yên Bái', '017': 'Hoà Bình', '019': 'Thái Nguyên',
  '020': 'Lạng Sơn', '022': 'Quảng Ninh', '024': 'Bắc Giang', '025': 'Phú Thọ', '026': 'Vĩnh Phúc', '027': 'Bắc Ninh',
  '030': 'Hải Dương', '031': 'Hải Phòng', '033': 'Hưng Yên', '034': 'Thái Bình', '035': 'Hà Nam', '036': 'Nam Định',
  '037': 'Ninh Bình', '038': 'Thanh Hoá', '040': 'Nghệ An', '042': 'Hà Tĩnh', '044': 'Quảng Bình', '045': 'Quảng Trị',
  '046': 'Thừa Thiên Huế', '048': 'Đà Nẵng', '049': 'Quảng Nam', '051': 'Quảng Ngãi', '052': 'Bình Định', '054': 'Phú Yên',
  '056': 'Khánh Hoà', '058': 'Ninh Thuận', '060': 'Bình Thuận', '062': 'Kon Tum', '064': 'Gia Lai', '066': 'Đắk Lắk',
  '067': 'Đắk Nông', '068': 'Lâm Đồng', '070': 'Bình Phước', '072': 'Tây Ninh', '074': 'Bình Dương', '075': 'Đồng Nai',
  '077': 'Bà Rịa – Vũng Tàu', '079': 'TP. Hồ Chí Minh', '080': 'Long An', '082': 'Tiền Giang', '083': 'Bến Tre',
  '084': 'Trà Vinh', '086': 'Vĩnh Long', '087': 'Đồng Tháp', '089': 'An Giang', '091': 'Kiên Giang', '092': 'Cần Thơ',
  '093': 'Hậu Giang', '094': 'Sóc Trăng', '095': 'Bạc Liêu', '096': 'Cà Mau',
});

export const NO_EXPIRY = 'Không thời hạn';

/** "dd/mm/yyyy" → Date (UTC) hoặc null nếu sai định dạng / ngày không tồn tại */
export const parseDmy = (value) => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(value ?? '').trim());
  if (!match) return null;
  const [, d, m, y] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
};

const todayUtc = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
};

/** Số tuổi tròn tại ngày `at` */
export const ageAt = (dob, at = todayUtc()) => {
  let age = at.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday =
    at.getUTCMonth() < dob.getUTCMonth() || (at.getUTCMonth() === dob.getUTCMonth() && at.getUTCDate() < dob.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
};

/** Họ tên so khớp: chuẩn hoá Unicode, in hoa, gộp khoảng trắng */
export const normalizeName = (name) =>
  String(name ?? '')
    .normalize('NFC')
    .toLocaleUpperCase('vi')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Đối chiếu số CCCD với ngày sinh + giới tính.
 * @returns {{ key: string, label: string, passed: boolean, detail?: string }[]}
 */
export const checkIdNumber = (idNumber, { dateOfBirth, gender } = {}) => {
  const id = String(idNumber ?? '');
  const checks = [];
  const format = /^\d{12}$/.test(id);
  checks.push({ key: 'format', label: 'Số CCCD gồm 12 chữ số', passed: format });
  if (!format) return checks;

  const province = PROVINCE_CODES[id.slice(0, 3)];
  checks.push({
    key: 'province',
    label: 'Mã tỉnh nơi đăng ký khai sinh hợp lệ',
    passed: Boolean(province),
    detail: province ? `${id.slice(0, 3)} – ${province}` : `Mã ${id.slice(0, 3)} không tồn tại`,
  });

  const dob = parseDmy(dateOfBirth);
  if (dob) {
    const year = dob.getUTCFullYear();
    const centuryDigit = Number(id[3]);
    const expectedCentury = Math.floor((year - 1900) / 100);
    const centuryOk = Math.floor(centuryDigit / 2) === expectedCentury;
    const yearOk = id.slice(4, 6) === String(year % 100).padStart(2, '0');
    checks.push({
      key: 'birthYear',
      label: 'Năm sinh khớp với số CCCD',
      passed: centuryOk && yearOk,
      detail: `Năm sinh ${year}`,
    });
    if (gender === 'Nam' || gender === 'Nữ') {
      const isFemale = centuryDigit % 2 === 1;
      checks.push({
        key: 'gender',
        label: 'Giới tính khớp với số CCCD',
        passed: isFemale === (gender === 'Nữ'),
        detail: gender,
      });
    }
  }
  return checks;
};

export const isExpired = (expiryDate) => {
  if (String(expiryDate ?? '').trim() === NO_EXPIRY) return false;
  const date = parseDmy(expiryDate);
  return !date || date < todayUtc();
};

export { todayUtc };
