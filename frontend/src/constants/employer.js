import vi from '../i18n/vi';

/** Loại hình đơn vị — giá trị gửi lên API */
export const EMPLOYER_TYPES = ['company', 'household', 'individual'];

const TYPE_ICONS = { company: 'bi-building', household: 'bi-shop', individual: 'bi-person' };

/** Tuỳ chọn cho RadioCardGroup */
export const EMPLOYER_TYPE_OPTIONS = EMPLOYER_TYPES.map((value) => ({
  value,
  label: vi.employerTypes[value].label,
  description: vi.employerTypes[value].description,
  icon: TYPE_ICONS[value],
}));

/** Trạng thái xác minh hiện "Trang trạng thái" thay vì wizard */
export const VERIFICATION_LOCKED_STATUSES = ['pending', 'verified'];
