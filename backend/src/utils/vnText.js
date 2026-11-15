/**
 * So khớp tên tiếng Việt: bỏ dấu, chữ thường, bỏ các từ loại hình doanh nghiệp.
 */

const COMPANY_WORDS = [
  'cong ty',
  'trach nhiem huu han',
  'tnhh',
  'co phan',
  'cp',
  'mot thanh vien',
  'mtv',
  'hai thanh vien tro len',
  'doanh nghiep tu nhan',
  'dntn',
  'chi nhanh',
  'ho kinh doanh',
  'hkd',
  'cua hang',
  'viet nam',
];

/** "Công ty TNHH Cà Phê Sáng" → "cong ty tnhh ca phe sang" */
export const removeDiacritics = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Tên đơn vị đã chuẩn hoá, bỏ loại hình: "Công ty TNHH Cà Phê Sáng" → "ca phe sang" */
export const coreCompanyName = (value) => {
  let text = ` ${removeDiacritics(value)} `;
  for (const word of COMPANY_WORDS) text = text.replaceAll(` ${word} `, ' ');
  return text.replace(/\s+/g, ' ').trim();
};

/** Độ giống nhau 0..1 theo tập từ (Dice coefficient) */
const tokenSimilarity = (a, b) => {
  const left = new Set(a.split(' ').filter(Boolean));
  const right = new Set(b.split(' ').filter(Boolean));
  if (left.size === 0 || right.size === 0) return 0;
  let common = 0;
  for (const token of left) if (right.has(token)) common += 1;
  return (2 * common) / (left.size + right.size);
};

/** So khớp tên đơn vị (0..1) */
export const companyNameSimilarity = (a, b) => tokenSimilarity(coreCompanyName(a), coreCompanyName(b));

/** So khớp họ tên người (0..1) — "NGUYỄN VĂN A" và "Nguyen Van A" → 1 */
export const personNameSimilarity = (a, b) => tokenSimilarity(removeDiacritics(a), removeDiacritics(b));
