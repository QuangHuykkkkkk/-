import vi from '../../../i18n/vi';

const f = vi.verification.fields;

/** Tab hàng đợi (slug trên URL ?trang_thai=) */
export const STATUS_TABS = [
  { slug: 'cho-duyet', status: 'pending' },
  { slug: 'can-bo-sung', status: 'needs_more_info' },
  { slug: 'da-xac-minh', status: 'verified' },
  { slug: 'bi-tu-choi', status: 'rejected' },
];

/** Các trường hiển thị / có thể đánh dấu cần sửa (giá trị lấy từ request.data) */
export const DETAIL_FIELDS = [
  { key: 'employerType', label: f.employerType, value: (d) => vi.employerTypes[d.employerType]?.label },
  { key: 'legalName', label: f.legalName, value: (d) => d.legalName },
  { key: 'taxCode', label: f.taxCode, value: (d) => d.taxCode || '—' },
  { key: 'registeredAddress', label: f.registeredAddress, value: (d) => d.registeredAddress },
  { key: 'representativeName', label: f.representativeName, value: (d) => d.representativeName },
  { key: 'representativeTitle', label: f.representativeTitle, value: (d) => d.representativeTitle || '—' },
  { key: 'idNumber', label: f.idNumber, value: (d) => (d.idNumberLast4 ? `••••••••${d.idNumberLast4}` : '—') },
];

/** Thông tin đọc từ CCCD (request.ekyc) hiển thị cho Admin */
export const EKYC_FIELDS = [
  ['idNumberLast4', (v) => (v ? `••••••••${v}` : '—'), 'idNumber'],
  ['fullName'],
  ['dateOfBirth'],
  ['gender'],
  ['placeOfResidence'],
  ['placeOfOrigin'],
  ['expiryDate'],
  ['issueDate'],
  ['issuedBy'],
];

/** Danh sách lựa chọn "Trường / giấy tờ cần sửa" cho một hồ sơ */
export const flagOptions = (detail) => [
  ...DETAIL_FIELDS.map((field) => ({ key: field.key, label: field.label })),
  { key: 'ekyc', label: f.ekyc },
  ...detail.documents.map((doc) => ({ key: `documents.${doc.key}`, label: doc.label })),
];

const HOUR = 3600 * 1000;

/** "Chờ 3 ngày" / "Chờ 5 giờ" — tone cam khi chờ > 2 ngày */
export const waitBadge = (submittedAt) => {
  const hours = Math.max(0, (Date.now() - new Date(submittedAt).getTime()) / HOUR);
  const text = hours >= 24 ? `${Math.floor(hours / 24)} ngày` : `${Math.max(1, Math.floor(hours))} giờ`;
  return { text: vi.adminVerification.waiting(text), tone: hours > 48 ? 'warning' : 'neutral' };
};
