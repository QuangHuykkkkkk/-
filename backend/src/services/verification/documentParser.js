import { checkTaxCode, findTaxCodesInText } from '../../utils/taxCode.js';

/**
 * Tách các trường thông tin từ văn bản OCR của CCCD và giấy phép kinh doanh.
 * OCR trên ảnh chụp không hoàn hảo → mọi trường đều là "gợi ý": người dùng xem và sửa lại trên form,
 * còn số CCCD / họ tên / ngày sinh được đối chiếu với mã QR (chính xác hơn).
 *
 * Hỗ trợ: CCCD gắn chip (2021), thẻ căn cước (2024), giấy chứng nhận đăng ký doanh nghiệp / hộ kinh doanh.
 */

/** Bỏ dấu từng ký tự, giữ nguyên độ dài để vị trí khớp với chuỗi gốc */
const fold = (text) =>
  [...text]
    .map((char) => char.normalize('NFD')[0].toLowerCase())
    .join('')
    .replace(/đ/g, 'd');

const DATE_REGEX = /(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4})/;

/** "23/03/1987" → "1987-03-23" */
const toIsoDate = (text) => {
  const match = DATE_REGEX.exec(text ?? '');
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (day < 1 || day > 31 || month < 1 || month > 12 || year < 1900 || year > 2100) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const cleanValue = (value) =>
  value
    .replace(/^[\s:;.,*|\-_]+/, '')
    .replace(/[\s|_]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

const prepareLines = (text) =>
  String(text ?? '')
    .normalize('NFC')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => ({ raw: line, folded: fold(line) }));

/**
 * Tìm dòng chứa một trong các nhãn và lấy giá trị phía sau nhãn (sau dấu ":" nếu có).
 * Giá trị trống → lấy dòng kế tiếp. continuation > 0 → nối thêm các dòng sau (địa chỉ dài xuống dòng).
 * Nhãn đứng trước trong `labels` được ưu tiên (đặt nhãn cụ thể nhất lên đầu).
 */
const SECTION_HEADER = /^(\d+|[ivx]+)\s*[.)]\s/i;

const findField = (lines, labels, { continuation = 0, stopLabels = [] } = {}) => {
  for (const label of labels) {
    const i = lines.findIndex((line) => line.folded.includes(label));
    if (i === -1) continue;

    const start = lines[i].folded.indexOf(label) + label.length;
    let rest = lines[i].raw.slice(start);
    const restFolded = lines[i].folded.slice(start);
    // Bỏ phần nhãn tiếng Anh "/ Place of origin" phía sau nhãn tiếng Việt
    const colon = restFolded.indexOf(':');
    if (colon !== -1 && colon < 40) rest = rest.slice(colon + 1);
    let value = cleanValue(rest);

    let next = i + 1;
    if (!value && next < lines.length && !SECTION_HEADER.test(lines[next].raw)) {
      value = cleanValue(lines[next].raw);
      next += 1;
    }
    for (let c = 0; c < continuation && next < lines.length; c += 1, next += 1) {
      const line = lines[next];
      if (line.raw.includes(':') || SECTION_HEADER.test(line.raw) || stopLabels.some((s) => line.folded.includes(s))) {
        break;
      }
      value = `${value}, ${cleanValue(line.raw)}`;
    }
    return value || null;
  }
  return null;
};

/** Cắt giá trị tại nhãn kế tiếp nằm cùng dòng ("NGUYỄN VĂN A Giới tính: Nam" → "NGUYỄN VĂN A") */
const cutAt = (value, stops) => {
  if (!value) return value;
  const f = fold(value);
  const positions = stops.map((s) => f.indexOf(s)).filter((p) => p > 0);
  return positions.length ? cleanValue(value.slice(0, Math.min(...positions))) : value;
};

const ID_LABELS = {
  name: ['ho, chu dem va ten', 'ho chu dem va ten', 'ho va ten', 'full name'],
  dob: ['ngay sinh', 'date of birth'],
  gender: ['gioi tinh', 'sex'],
  hometown: ['que quan', 'place of origin', 'noi dang ky khai sinh', 'place of birth'],
  residence: ['noi thuong tru', 'place of residence', 'noi cu tru'],
  expiry: ['co gia tri den', 'date of expiry', 'ngay het han', 'het han'],
  issued: ['ngay, thang, nam', 'ngay thang nam', 'date, month, year', 'ngay cap', 'date of issue'],
};
const ALL_ID_LABELS = Object.values(ID_LABELS).flat().concat(['quoc tich', 'nationality', 'dac diem']);

const genderOf = (text) => {
  if (!text) return null;
  const f = fold(text);
  if (/\bnu\b|female/.test(f)) return 'Nữ';
  if (/\bnam\b|male/.test(f)) return 'Nam';
  return null;
};

/** Mặt trước CCCD */
export const parseIdFront = (text) => {
  const lines = prepareLines(text);
  const all = lines.map((l) => l.raw).join('\n');
  const idMatch = /(?<!\d)(\d{12})(?!\d)/.exec(all.replace(/(\d) (?=\d)/g, '$1'));

  let fullName = findField(lines, ID_LABELS.name);
  fullName = cutAt(fullName, ['ngay sinh', 'date of']);
  if (fullName && !/[a-zA-ZÀ-ỹ]{2,}/.test(fullName)) fullName = null;

  const genderLine = findField(lines, ID_LABELS.gender);
  const expiryLine = findField(lines, ID_LABELS.expiry);

  return {
    idNumber: idMatch?.[1] ?? null,
    fullName: fullName ? fullName.toUpperCase() : null,
    dob: toIsoDate(findField(lines, ID_LABELS.dob)),
    gender: genderOf(cutAt(genderLine, ['quoc tich', 'nationality'])),
    hometown: findField(lines, ID_LABELS.hometown, { continuation: 1, stopLabels: ALL_ID_LABELS }),
    residence: findField(lines, ID_LABELS.residence, { continuation: 2, stopLabels: ALL_ID_LABELS }),
    expiresAt: toIsoDate(expiryLine),
    noExpiry: expiryLine ? /khong thoi han|unlimited/.test(fold(expiryLine)) : false,
  };
};

/** Mặt sau CCCD / thẻ căn cước */
export const parseIdBack = (text) => {
  const lines = prepareLines(text);
  const folded = lines.map((l) => l.folded).join('\n');

  let issuedBy = null;
  if (folded.includes('canh sat quan ly hanh chinh') || folded.includes('cuc truong')) {
    issuedBy = 'Cục Cảnh sát quản lý hành chính về trật tự xã hội';
  } else if (folded.includes('bo cong an') || folded.includes('ministry of public security')) {
    issuedBy = 'Bộ Công an';
  } else if (folded.includes('giam doc cong an')) {
    issuedBy = 'Công an tỉnh/thành phố';
  }

  let issuedAt = toIsoDate(findField(lines, ID_LABELS.issued));
  if (!issuedAt) {
    // Không thấy nhãn: lấy ngày đầu tiên trên mặt sau (mặt sau CCCD 2021 chỉ có một ngày)
    issuedAt = toIsoDate(lines.map((l) => l.raw).join(' '));
  }

  return {
    issuedAt,
    issuedBy,
    expiresAt: toIsoDate(findField(lines, ['ngay het han', 'date of expiry'])),
    // Thẻ căn cước 2024: nơi cư trú và nơi đăng ký khai sinh in ở mặt sau
    residence: findField(lines, ['noi cu tru', 'place of residence'], { continuation: 2, stopLabels: ALL_ID_LABELS }),
    hometown: findField(lines, ['noi dang ky khai sinh', 'place of birth'], { continuation: 1, stopLabels: ALL_ID_LABELS }),
  };
};

/** Giấy chứng nhận đăng ký doanh nghiệp / hộ kinh doanh */
export const parseBusinessLicense = (text) => {
  const lines = prepareLines(text);

  const companyName = findField(lines, [
    'ten cong ty viet bang tieng viet',
    'ten doanh nghiep viet bang tieng viet',
    'ten doanh nghiep',
    'ten ho kinh doanh',
    'ten cong ty',
  ]);
  const address = findField(lines, ['dia chi tru so chinh', 'dia diem kinh doanh', 'dia chi tru so'], {
    continuation: 1,
  });

  // Người đại diện: dòng "Họ và tên" nằm sau tiêu đề "Người đại diện theo pháp luật" / "Chủ hộ kinh doanh"
  let representative = null;
  const headerIndex = lines.findIndex((l) =>
    ['nguoi dai dien theo phap luat', 'dai dien theo phap luat', 'chu ho kinh doanh', 'chu doanh nghiep'].some((h) =>
      l.folded.includes(h),
    ),
  );
  const searchFrom = headerIndex === -1 ? lines : lines.slice(headerIndex, headerIndex + 6);
  representative = findField(searchFrom, ['ho va ten', 'ho ten']);
  representative = cutAt(representative, ['gioi tinh', 'sinh ngay', 'chuc danh', 'ngay sinh']);
  if (representative && !/[a-zA-ZÀ-ỹ]{2,}/.test(representative)) representative = null;

  return {
    taxCodes: findTaxCodesInText(text).filter((code) => checkTaxCode(code).valid),
    companyName: companyName ? cleanValue(companyName) : null,
    address,
    representative: representative ? representative.toUpperCase() : null,
  };
};
