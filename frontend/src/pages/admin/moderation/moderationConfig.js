import vi from '../../../i18n/vi';
import { FIELD_LABELS } from '../../employer/jobs/jobForm';

const t = vi.moderation;

/** Tab hàng đợi kiểm duyệt: slug trên URL (?muc=) ↔ giá trị gửi API */
export const MODERATION_TABS = [
  { slug: 'tin-moi', tab: 'new' },
  { slug: 'ban-sua', tab: 'revisions' },
  { slug: 'can-chinh-sua', tab: 'changes_requested' },
  { slug: 'dang-cong-khai', tab: 'published' },
  { slug: 'bi-an', tab: 'hidden' },
];

/** Nhãn các nhóm thay đổi (changedFields của bản sửa) */
export const DIFF_LABELS = {
  ...FIELD_LABELS,
  salary: vi.jobs.sections.salary,
  location: vi.jobs.sections.location,
  schedules: vi.jobs.fields.schedules,
  contact: t.contact,
};

/** Quyết định khả dụng theo tình trạng của tin */
export const availableActions = (detail) => {
  if (detail.revision) {
    const actions = ['approve', 'request_changes', 'reject'];
    if (['open', 'paused'].includes(detail.status)) actions.push('hide');
    return actions;
  }
  if (detail.status === 'hidden') return ['unhide'];
  if (['open', 'paused'].includes(detail.status)) return ['hide'];
  return [];
};

export const REASON_ACTIONS = ['request_changes', 'reject', 'hide'];

/** Nội dung một cảnh báo tự động */
export const flagText = (flag, formatSalary) => {
  switch (flag.code) {
    case 'sensitive_keywords':
      return t.flags.sensitive_keywords(flag.keywords.join(', '));
    case 'abnormal_salary':
      return t.flags.abnormal_salary(formatSalary(flag.salaryMin, flag.salaryMax, flag.salaryUnit));
    case 'employer_has_reports':
      return t.flags.employer_has_reports(flag.count);
    case 'duplicate_job':
      return t.flags.duplicate_job(flag.title);
    default:
      return typeof t.flags[flag.code] === 'string' ? t.flags[flag.code] : flag.code;
  }
};
