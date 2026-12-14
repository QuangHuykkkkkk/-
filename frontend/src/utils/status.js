import vi from '../i18n/vi';

/**
 * Bảng trạng thái dùng chung cho StatusBadge.
 * tone: neutral | info | progress | warning | success | danger
 * Nhãn lấy từ i18n/vi.js (vi.status.<domain>.<status>), có thể khác nhau theo audience.
 */
export const STATUS_TABLE = {
  application: {
    applied: { tone: 'info', icon: 'bi-send' },
    reviewing: { tone: 'info', icon: 'bi-hourglass-split' },
    interviewing: { tone: 'progress', icon: 'bi-calendar-event' },
    offered: { tone: 'warning', icon: 'bi-envelope-paper' },
    hired: { tone: 'success', icon: 'bi-check-circle-fill' },
    rejected: { tone: 'danger', icon: 'bi-x-circle' },
    withdrawn: { tone: 'neutral', icon: 'bi-arrow-counterclockwise' },
    offer_declined: { tone: 'neutral', icon: 'bi-hand-thumbs-down' },
  },
  job: {
    draft: { tone: 'neutral', icon: 'bi-pencil' },
    pending_review: { tone: 'info', icon: 'bi-hourglass-split' },
    changes_requested: { tone: 'warning', icon: 'bi-exclamation-triangle' },
    open: { tone: 'success', icon: 'bi-broadcast' },
    expired: { tone: 'warning', icon: 'bi-calendar-x' },
    paused: { tone: 'neutral', icon: 'bi-pause-circle' },
    closed: { tone: 'neutral', icon: 'bi-lock' },
    rejected: { tone: 'danger', icon: 'bi-x-circle' },
    hidden: { tone: 'danger', icon: 'bi-eye-slash' },
  },
  verification: {
    not_submitted: { tone: 'neutral', icon: 'bi-dash-circle' },
    pending: { tone: 'info', icon: 'bi-hourglass-split' },
    verified: { tone: 'success', icon: 'bi-patch-check-fill' },
    rejected: { tone: 'danger', icon: 'bi-x-circle' },
    needs_more_info: { tone: 'warning', icon: 'bi-exclamation-triangle' },
  },
  interview: {
    scheduled: { tone: 'info', icon: 'bi-hourglass-split' },
    confirmed: { tone: 'success', icon: 'bi-calendar-check' },
    reschedule_requested: { tone: 'warning', icon: 'bi-calendar2-week' },
    cancelled: { tone: 'neutral', icon: 'bi-calendar-x' },
    completed: { tone: 'progress', icon: 'bi-check2-all' },
    no_show: { tone: 'danger', icon: 'bi-person-x' },
  },
  offer: {
    pending: { tone: 'warning', icon: 'bi-envelope-paper' },
    accepted: { tone: 'success', icon: 'bi-check-circle-fill' },
    declined: { tone: 'neutral', icon: 'bi-x-circle' },
    expired: { tone: 'neutral', icon: 'bi-clock-history' },
    withdrawn: { tone: 'neutral', icon: 'bi-arrow-counterclockwise' },
    // Tên trạng thái theo API Đợt 3
    sent: { tone: 'warning', icon: 'bi-envelope-paper' },
    superseded: { tone: 'neutral', icon: 'bi-files' },
    revoked: { tone: 'danger', icon: 'bi-arrow-counterclockwise' },
  },
  report: {
    pending: { tone: 'info', icon: 'bi-flag' },
    reviewing: { tone: 'info', icon: 'bi-hourglass-split' },
    resolved: { tone: 'success', icon: 'bi-check-circle-fill' },
    dismissed: { tone: 'neutral', icon: 'bi-dash-circle' },
  },
  account: {
    unverified: { tone: 'warning', icon: 'bi-envelope-exclamation' },
    active: { tone: 'success', icon: 'bi-check-circle-fill' },
    locked: { tone: 'danger', icon: 'bi-lock-fill' },
  },
};

const FALLBACK = { tone: 'neutral', icon: 'bi-question-circle' };

/**
 * Lấy nhãn, tone, icon của một trạng thái.
 * @param {string} domain
 * @param {string} status
 * @param {'student'|'employer'|'admin'} [audience='student']
 */
export const getStatusMeta = (domain, status, audience = 'student') => {
  const meta = STATUS_TABLE[domain]?.[status] ?? FALLBACK;
  const raw = vi.status[domain]?.[status];
  let label = raw;
  if (raw && typeof raw === 'object') {
    // Admin xem góc nhìn giống NTD (bên quản lý)
    label = raw[audience] ?? raw[audience === 'admin' ? 'employer' : 'student'];
  }
  return { ...meta, label: label ?? status };
};

/** Danh sách mọi trạng thái của một domain (dùng cho kitchen sink, bộ lọc…). */
export const getStatuses = (domain) => Object.keys(STATUS_TABLE[domain] ?? {});
