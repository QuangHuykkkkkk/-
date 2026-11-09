import vi from '../../../i18n/vi';

/**
 * Cấu hình từng tab danh mục: slug trên URL (?tab=), loại API, các cột bảng và các trường của form.
 */

const c = vi.catalog.columns;

export const TABS = [
  { slug: 'nganh-nghe', type: 'industries' },
  { slug: 'ky-nang', type: 'skills' },
  { slug: 'khu-vuc', type: 'locations' },
  { slug: 'loai-hinh', type: 'job-types' },
  { slug: 'loai-giay-to', type: 'verification-document-types' },
  { slug: 'ly-do-bao-cao', type: 'report-reasons' },
];

const SEVERITY_TONE = { 1: 'info', 2: 'warning', 3: 'danger' };

const number = (value) => <span className="font-monospace">{Number(value ?? 0).toLocaleString('vi-VN')}</span>;
const code = (item) => <code className="text-body">{item.code}</code>;
const name = (item) => <span className="fw-medium">{item.name}</span>;

/** Tên ngành: ngành con thụt lề, có ký hiệu ↳ */
const industryName = (item) =>
  item.parentId ? (
    <span className="catalog-child">
      <i className="bi bi-arrow-return-right text-body-tertiary me-2" aria-hidden="true" />
      {item.name}
      <span className="visually-hidden">, {vi.catalog.childOf(item.parentName)}</span>
    </span>
  ) : (
    <span className="fw-semibold">{item.name}</span>
  );

const severity = (item) => (
  <span className={`badge rounded-pill badge-soft badge-soft-${SEVERITY_TONE[item.severity] ?? 'neutral'}`}>
    {vi.catalog.severity[item.severity]}
  </span>
);

/**
 * columns: { key, label, render(item), className? } — cột "Trạng thái" và "Thao tác" do bảng tự thêm.
 * fields: các trường trong form Thêm/Sửa.
 */
export const TABLE_CONFIG = {
  industries: {
    fields: ['name', 'parentId', 'sortOrder', 'isActive'],
    columns: [
      { key: 'name', label: c.name, render: industryName },
      { key: 'parent', label: c.parent, render: (item) => item.parentName ?? '—' },
      { key: 'sortOrder', label: c.sortOrder, render: (item) => number(item.sortOrder), className: 'text-end' },
      { key: 'jobs', label: c.jobsInUse, render: (item) => number(item.jobCount), className: 'text-end' },
    ],
  },
  skills: {
    fields: ['name', 'isActive'],
    columns: [
      { key: 'name', label: c.name, render: name },
      { key: 'jobs', label: c.jobsUsing, render: (item) => number(item.jobCount), className: 'text-end' },
      { key: 'students', label: c.students, render: (item) => number(item.studentCount), className: 'text-end' },
    ],
  },
  'job-types': {
    fields: ['code', 'name', 'isActive'],
    columns: [
      { key: 'code', label: c.code, render: code },
      { key: 'name', label: c.name, render: name },
      { key: 'jobs', label: c.jobsInUse, render: (item) => number(item.jobCount), className: 'text-end' },
    ],
  },
  'verification-document-types': {
    fields: ['code', 'name', 'isActive'],
    columns: [
      { key: 'code', label: c.code, render: code },
      { key: 'name', label: c.name, render: name },
    ],
  },
  'report-reasons': {
    fields: ['code', 'name', 'severity', 'isActive'],
    columns: [
      { key: 'code', label: c.code, render: code },
      { key: 'name', label: c.name, render: name },
      { key: 'severity', label: c.severity, render: severity },
    ],
  },
  locations: {
    fields: ['locationCode', 'name', 'lat', 'lng', 'isActive'],
    columns: [],
  },
};

/** Tổng số nơi đang tham chiếu tới mục (để quyết định có cần hộp xác nhận khi ngừng dùng) */
export const usageOf = (item) => (item.jobCount ?? 0) + (item.studentCount ?? 0) + (item.usageCount ?? 0);
