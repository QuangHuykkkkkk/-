/**
 * CCCD / thẻ Căn cước: kiểm tra số định danh, đọc nội dung mã QR, phân tích chữ OCR + vùng MRZ.
 * Phần kiểm tra số CCCD là bản sao của backend/src/utils/cccd.js — sửa cả hai nơi.
 *
 * Số định danh 12 chữ số: 3 số đầu = mã tỉnh nơi đăng ký khai sinh; số thứ 4 = giới tính + thế kỷ sinh
 * (0/1: nam/nữ 1900–1999, 2/3: 2000–2099); số thứ 5–6 = hai số cuối năm sinh.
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
export const MIN_AGE = 18;

// ---------------- Ngày tháng ----------------

/** "dd/mm/yyyy" → Date (UTC) hoặc null */
export const parseDmy = (value) => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(value ?? '').trim());
  if (!match) return null;
  const [, d, m, y] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
};

export const formatDmy = (date) =>
  `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}`;

export const todayUtc = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
};

export const ageAt = (dob, at = todayUtc()) => {
  let age = at.getUTCFullYear() - dob.getUTCFullYear();
  if (at.getUTCMonth() < dob.getUTCMonth() || (at.getUTCMonth() === dob.getUTCMonth() && at.getUTCDate() < dob.getUTCDate())) age -= 1;
  return age;
};

export const isExpired = (expiryDate) => {
  if (String(expiryDate ?? '').trim() === NO_EXPIRY) return false;
  const date = parseDmy(expiryDate);
  return !date || date < todayUtc();
};

/** "ddmmyyyy" (trong QR) → "dd/mm/yyyy" */
const compactToDmy = (value) => {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length !== 8) return '';
  const dmy = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  return parseDmy(dmy) ? dmy : '';
};

/** "yymmdd" (trong MRZ) → "dd/mm/yyyy"; `past` = ngày trong quá khứ (ngày sinh) */
const mrzToDmy = (value, { past }) => {
  const [yy, mm, dd] = [value.slice(0, 2), value.slice(2, 4), value.slice(4, 6)];
  const currentYy = new Date().getFullYear() % 100;
  const century = past ? (Number(yy) > currentYy ? 1900 : 2000) : 2000;
  const dmy = `${dd}/${mm}/${century + Number(yy)}`;
  return parseDmy(dmy) ? dmy : '';
};

/**
 * Hạn thẻ theo Luật Căn cước: đổi thẻ khi đủ 25, 40, 60 tuổi; thẻ cấp trong vòng 2 năm trước mốc tuổi
 * thì dùng đến mốc tiếp theo; cấp sau 58 tuổi → không thời hạn.
 */
export const computeExpiry = (dateOfBirth, issueDate) => {
  const birth = parseDmy(dateOfBirth);
  const issued = parseDmy(issueDate);
  if (!birth || !issued) return '';
  for (const age of [25, 40, 60]) {
    const at = (years) => new Date(Date.UTC(birth.getUTCFullYear() + years, birth.getUTCMonth(), birth.getUTCDate()));
    if (issued < at(age - 2)) return formatDmy(at(age));
  }
  return NO_EXPIRY;
};

/** Nơi cấp suy ra từ ngày cấp khi không đọc được (thẻ Căn cước từ 01/07/2024 do Bộ Công an cấp) */
export const inferIssuedBy = (issueDate) => {
  const issued = parseDmy(issueDate);
  if (!issued) return '';
  if (issued >= new Date(Date.UTC(2024, 6, 1))) return 'Bộ Công an';
  if (issued >= new Date(Date.UTC(2021, 0, 1))) return 'Cục Cảnh sát quản lý hành chính về trật tự xã hội';
  return 'Cục Cảnh sát ĐKQL cư trú và DLQG về dân cư';
};

// ---------------- Họ tên ----------------

export const normalizeName = (name) =>
  String(name ?? '')
    .normalize('NFC')
    .toLocaleUpperCase('vi')
    .replace(/\s+/g, ' ')
    .trim();

/** Bỏ dấu, chữ thường — so khớp nhãn OCR và tên MRZ (không dấu) */
export const fold = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

const normalizeGender = (value) => {
  const v = fold(value).trim();
  if (/^(nam|m|male)\b/.test(v)) return 'Nam';
  if (/^(nu|f|female)\b/.test(v)) return 'Nữ';
  return '';
};

// ---------------- Kiểm tra số CCCD ----------------

/** @returns {{ key: string, label: string, passed: boolean, detail?: string }[]} */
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
    const centuryOk = Math.floor(centuryDigit / 2) === Math.floor((year - 1900) / 100);
    const yearOk = id.slice(4, 6) === String(year % 100).padStart(2, '0');
    checks.push({ key: 'birthYear', label: 'Năm sinh khớp với số CCCD', passed: centuryOk && yearOk, detail: `Năm sinh ${year}` });
    if (gender === 'Nam' || gender === 'Nữ') {
      checks.push({ key: 'gender', label: 'Giới tính khớp với số CCCD', passed: (centuryDigit % 2 === 1) === (gender === 'Nữ'), detail: gender });
    }
  }
  return checks;
};

// ---------------- QR ----------------

/**
 * Nội dung QR trên CCCD gắn chip / thẻ Căn cước:
 * "số CCCD|số CMND cũ|Họ tên|ddmmyyyy sinh|Giới tính|Nơi thường trú|ddmmyyyy cấp"
 */
export const parseQrPayload = (text) => {
  const parts = String(text ?? '').split('|').map((p) => p.trim());
  if (parts.length < 6 || !/^\d{12}$/.test(parts[0])) return null;
  const [idNumber, , fullName, dob, gender, address, issue] = parts;
  return {
    idNumber,
    fullName: normalizeName(fullName),
    dateOfBirth: compactToDmy(dob),
    gender: normalizeGender(gender),
    placeOfResidence: address,
    issueDate: compactToDmy(issue),
  };
};

// ---------------- MRZ (mặt sau thẻ gắn chip) ----------------

/**
 * Vùng MRZ 3 dòng chuẩn ICAO TD1:
 *   IDVNM<9 số thẻ><kiểm tra><12 số CCCD><<…
 *   <yymmdd sinh><kt><M|F><yymmdd hết hạn><kt>VNM…
 *   HO<<TEN<DEM<<<
 */
export const parseMrz = (text) => {
  const compact = String(text ?? '')
    .toUpperCase()
    .replace(/[«‹＜]/g, '<')
    .replace(/[^A-Z0-9<\n]/g, '');
  const line1 = /IDVNM\d{9,10}(\d{12})/.exec(compact);
  const line2 = /(\d{6})\d([MF])(\d{6})\dVNM/.exec(compact);
  const line3 = /\n([A-Z]+(?:<[A-Z]+)*)<<([A-Z]+(?:<[A-Z]+)*)/.exec(compact);
  if (!line1 && !line2) return null;
  return {
    idNumber: line1?.[1] ?? '',
    dateOfBirth: line2 ? mrzToDmy(line2[1], { past: true }) : '',
    gender: line2 ? (line2[2] === 'M' ? 'Nam' : 'Nữ') : '',
    expiryDate: line2 ? mrzToDmy(line2[3], { past: false }) : '',
    nameAscii: line3 ? `${line3[1]} ${line3[2]}`.replace(/</g, ' ').trim() : '',
  };
};

// ---------------- OCR ----------------

const DATE_RE = /(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4})/;

const findDate = (line) => {
  const m = DATE_RE.exec(line ?? '');
  if (!m) return '';
  const dmy = `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`;
  return parseDmy(dmy) ? dmy : '';
};

/** Nhãn trên thẻ (so trên chuỗi đã bỏ dấu) — thứ tự quan trọng: "hết hạn" trước "ngày, tháng, năm" */
const LABELS = [
  ['fullName', /ho va ten|full name|ho, chu dem va ten|ho chu dem va ten/],
  ['dateOfBirth', /ngay sinh|date of birth/],
  ['gender', /gioi tinh|\bsex\b/],
  ['nationality', /quoc tich|nationality/],
  ['placeOfOrigin', /que quan|place of origin|noi dang ky khai sinh|place of birth/],
  ['placeOfResidence', /noi thuong tru|place of residence|noi cu tru/],
  ['expiryDate', /co gia tri den|date of expiry|het han|expiry/],
  ['issueDate', /ngay, thang, nam|ngay thang nam|date, month, year|ngay cap|date of issue/],
];

const labelOf = (line) => LABELS.find(([, re]) => re.test(fold(line)))?.[0] ?? null;

/** Phần sau dấu ":" trên cùng dòng (không có → giá trị nằm ở dòng kế tiếp) */
const afterLabel = (line) => {
  const idx = line.lastIndexOf(':');
  return idx >= 0 ? line.slice(idx + 1).trim() : '';
};

const cleanName = (value) => {
  const name = normalizeName(String(value ?? '').replace(/[^\p{L}\s]/gu, ' '));
  return name.split(' ').length >= 2 && name.length <= 60 ? name : '';
};

const cleanPlace = (value) =>
  String(value ?? '')
    .replace(/[|_~`*"“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
    .trim();

const findIdNumber = (text) => {
  const candidates = [...String(text).matchAll(/\d[\d ]{10,16}\d/g)]
    .map((m) => m[0].replace(/\s/g, ''))
    .filter((d) => d.length === 12);
  return candidates.find((d) => PROVINCE_CODES[d.slice(0, 3)]) ?? candidates[0] ?? '';
};

const ISSUERS = [
  [/bo cong an/, 'Bộ Công an'],
  [/canh sat quan ly hanh chinh|qlhc|trat tu xa hoi/, 'Cục Cảnh sát quản lý hành chính về trật tự xã hội'],
  [/dkql cu tru|dang ky quan ly cu tru|du lieu quoc gia/, 'Cục Cảnh sát ĐKQL cư trú và DLQG về dân cư'],
];

/**
 * Phân tích chữ OCR của một mặt thẻ. Trả về các trường đọc được (bỏ trống nếu không chắc).
 * Thẻ CCCD 2021: mặt trước có đủ thông tin, mặt sau có ngày cấp + nơi cấp + MRZ.
 * Thẻ Căn cước 2024: nơi cư trú, nơi đăng ký khai sinh, ngày cấp, ngày hết hạn nằm ở mặt sau.
 */
export const parseCardText = (text) => {
  const lines = String(text ?? '')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const result = { idNumber: findIdNumber(text) };

  lines.forEach((line, i) => {
    const label = labelOf(line);
    if (!label || result[label]) return;
    const same = afterLabel(line);
    const next = lines[i + 1] && !labelOf(lines[i + 1]) ? lines[i + 1] : '';
    switch (label) {
      case 'fullName':
        result.fullName = cleanName(same) || cleanName(next);
        break;
      case 'dateOfBirth':
      case 'issueDate':
        result[label] = findDate(line) || findDate(next);
        break;
      case 'expiryDate':
        result.expiryDate = /khong thoi han/.test(fold(line + next)) ? NO_EXPIRY : findDate(line) || findDate(next);
        break;
      case 'gender': {
        const g = fold(`${same} ${next}`);
        if (/\bnu\b/.test(g)) result.gender = 'Nữ';
        else if (/\bnam\b/.test(g)) result.gender = 'Nam';
        break;
      }
      case 'nationality':
        result.nationality = /viet ?nam/.test(fold(line + next)) ? 'Việt Nam' : '';
        break;
      default: {
        // Địa chỉ: phần cùng dòng + dòng kế tiếp nếu không phải nhãn / ngày
        const parts = [same];
        if (next && !findDate(next) && !/^\d{12}$/.test(next)) parts.push(next);
        result[label] = cleanPlace(parts.filter(Boolean).join(', ')).slice(0, 255);
      }
    }
  });

  const folded = fold(text);
  result.issuedBy = ISSUERS.find(([re]) => re.test(folded))?.[1] ?? '';
  // Từ khoá chứng tỏ đây là thẻ CCCD (dùng để báo "ảnh không phải CCCD")
  result.looksLikeCard = /can cuoc|identity card|cong hoa xa hoi|socialist republic|dac diem nhan dang|ngon tro|idvnm|noi cu tru|bo cong an/.test(folded);
  return Object.fromEntries(Object.entries(result).filter(([, v]) => v !== '' && v !== undefined));
};

// ---------------- Gộp kết quả 2 mặt ----------------

export const FIELD_KEYS = Object.freeze({
  front: ['idNumber', 'fullName', 'dateOfBirth', 'gender', 'nationality', 'placeOfResidence', 'placeOfOrigin', 'expiryDate'],
  back: ['issuedBy', 'issueDate'],
});

const firstOf = (...candidates) => candidates.find(([value]) => value) ?? ['', ''];

/**
 * Gộp kết quả quét mặt trước + mặt sau. Ưu tiên: QR > MRZ/OCR > tự tính.
 * @param {{ front?: object, back?: object }} scans  mỗi mặt: { qr, ocr, mrz }
 * @returns {{ values: object, sources: object, idReadings: { side: string, value: string }[] }}
 */
export const mergeScans = ({ front = {}, back = {} }) => {
  const fq = front.qr ?? {};
  const bq = back.qr ?? {};
  const fo = front.ocr ?? {};
  const bo = back.ocr ?? {};
  const bm = back.mrz ?? {};

  const pick = {
    idNumber: firstOf([fq.idNumber, 'qr'], [bq.idNumber, 'qr'], [fo.idNumber, 'ocr'], [bm.idNumber, 'mrz'], [bo.idNumber, 'ocr']),
    fullName: firstOf([fq.fullName, 'qr'], [bq.fullName, 'qr'], [fo.fullName, 'ocr'], [bo.fullName, 'ocr']),
    dateOfBirth: firstOf([fq.dateOfBirth, 'qr'], [bq.dateOfBirth, 'qr'], [fo.dateOfBirth, 'ocr'], [bm.dateOfBirth, 'mrz']),
    gender: firstOf([fq.gender, 'qr'], [bq.gender, 'qr'], [fo.gender, 'ocr'], [bm.gender, 'mrz']),
    nationality: firstOf([fo.nationality, 'ocr'], ['Việt Nam', 'computed']),
    placeOfResidence: firstOf([fq.placeOfResidence, 'qr'], [bq.placeOfResidence, 'qr'], [fo.placeOfResidence, 'ocr'], [bo.placeOfResidence, 'ocr']),
    placeOfOrigin: firstOf([fo.placeOfOrigin, 'ocr'], [bo.placeOfOrigin, 'ocr']),
    issueDate: firstOf([fq.issueDate, 'qr'], [bq.issueDate, 'qr'], [bo.issueDate, 'ocr'], [fo.issueDate, 'ocr']),
    expiryDate: firstOf([fo.expiryDate, 'ocr'], [bo.expiryDate, 'ocr'], [bm.expiryDate, 'mrz']),
    issuedBy: firstOf([bo.issuedBy, 'ocr'], [fo.issuedBy, 'ocr']),
  };
  if (!pick.expiryDate[0]) pick.expiryDate = [computeExpiry(pick.dateOfBirth[0], pick.issueDate[0]), 'computed'];
  if (!pick.issuedBy[0]) pick.issuedBy = [inferIssuedBy(pick.issueDate[0]), 'computed'];

  const idReadings = [
    { side: 'front', value: fq.idNumber || fo.idNumber },
    { side: 'back', value: bq.idNumber || bm.idNumber || bo.idNumber },
  ].filter((r) => r.value);

  return {
    values: Object.fromEntries(Object.entries(pick).map(([k, [v]]) => [k, v])),
    sources: Object.fromEntries(Object.entries(pick).filter(([, [v]]) => v).map(([k, [, s]]) => [k, s])),
    idReadings,
  };
};
