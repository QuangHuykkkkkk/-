/** Icon theo loại thông báo, màu theo nhóm (Đợt 3 — Bước 4.3) */

const TYPE_ICONS = {
  'application.submitted': 'bi-send',
  'application.reviewing': 'bi-hourglass-split',
  'application.rejected': 'bi-x-circle',
  'application.withdrawn': 'bi-arrow-counterclockwise',
  'interview.scheduled': 'bi-calendar-event',
  'interview.updated': 'bi-calendar2-week',
  'interview.cancelled': 'bi-calendar-x',
  'interview.confirmed': 'bi-calendar-check',
  'interview.reschedule_requested': 'bi-calendar2-week',
  'interview.reminder': 'bi-alarm',
  'offer.sent': 'bi-envelope-paper',
  'offer.revised': 'bi-envelope-paper',
  'offer.revoked': 'bi-arrow-counterclockwise',
  'offer.expiring': 'bi-hourglass-bottom',
  'offer.accepted': 'bi-check-circle',
  'offer.declined': 'bi-x-circle',
  'offer.expired': 'bi-clock-history',
  'job.approved': 'bi-check2-circle',
  'job.changes_requested': 'bi-pencil-square',
  'job.rejected': 'bi-x-octagon',
  'job.hidden': 'bi-eye-slash',
  'saved_job.closing': 'bi-heart',
  'saved_job.closed': 'bi-heartbreak',
  'verification.approved': 'bi-patch-check',
  'verification.needs_more_info': 'bi-patch-exclamation',
  'verification.rejected': 'bi-patch-minus',
  'report.resolved': 'bi-flag',
  'account.warning': 'bi-exclamation-triangle',
  'account.unlocked': 'bi-unlock',
};

const GROUP_FALLBACK_ICONS = {
  applications: 'bi-file-earmark-text',
  interviews: 'bi-calendar-event',
  offers: 'bi-envelope-paper',
  jobs: 'bi-megaphone',
  account: 'bi-person-badge',
};

/** Màu nhóm (badge-soft-*) */
const GROUP_TONES = { applications: 'info', interviews: 'progress', offers: 'warning', jobs: 'success', account: 'neutral' };

export const GROUPS = ['applications', 'interviews', 'offers', 'jobs', 'account'];

export const iconOf = (n) => TYPE_ICONS[n.type] ?? GROUP_FALLBACK_ICONS[n.group] ?? 'bi-bell';
export const toneOf = (n) => GROUP_TONES[n.group] ?? 'neutral';
