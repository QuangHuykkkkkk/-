import vi from '../i18n/vi';

/**
 * Cấu hình menu theo vai trò.
 * Mỗi mục: { to, label, icon (Bootstrap Icons), end?, badge? }
 * badgeKey: khoá số đếm lấy từ API (sinh viên: GET /student/overview; Admin: GET /admin/queue-counts).
 */

export const STUDENT_ACCOUNT_MENU = [
  { to: '/sinh-vien', label: vi.studentMenu.home, icon: 'bi-house', end: true },
  // badgeKey: lấy số đếm từ GET /student/overview (StudentContext)
  { to: '/sinh-vien/don-ung-tuyen', label: vi.studentMenu.applications, icon: 'bi-file-earmark-text', badgeKey: 'unseenApplications' },
  { to: '/sinh-vien/viec-da-luu', label: vi.studentMenu.savedJobs, icon: 'bi-heart' },
  { to: '/sinh-vien/ho-so', label: vi.studentMenu.profile, icon: 'bi-person-vcard' },
  { to: '/sinh-vien/lich-phong-van', label: vi.studentMenu.interviews, icon: 'bi-calendar-event' },
  { to: '/sinh-vien/lich-ranh', label: vi.studentMenu.availability, icon: 'bi-calendar-week' },
  { to: '/sinh-vien/tai-khoan/thong-bao', label: vi.notificationSettings.title, icon: 'bi-bell' },
  { to: '/sinh-vien/tai-khoan', label: vi.studentMenu.account, icon: 'bi-gear', end: true },
];

export const EMPLOYER_MENU = [
  { to: '/ntd', label: vi.employerMenu.overview, icon: 'bi-speedometer2', end: true },
  { to: '/ntd/ho-so', label: vi.employerMenu.organization, icon: 'bi-building' },
  { to: '/ntd/xac-minh', label: vi.employerMenu.verification, icon: 'bi-patch-check' },
  { to: '/ntd/tin', label: vi.employerMenu.jobPosts, icon: 'bi-megaphone' },
  { to: '/ntd/ung-vien', label: vi.employerMenu.candidates, icon: 'bi-people' },
  { to: '/ntd/lich-phong-van', label: vi.employerMenu.interviews, icon: 'bi-calendar-event' },
  { to: '/ntd/de-nghi', label: vi.employerMenu.offers, icon: 'bi-envelope-paper' },
  { to: '/ntd/thong-ke', label: vi.employerMenu.statistics, icon: 'bi-bar-chart' },
  { to: '/ntd/cai-dat', label: vi.employerMenu.settings, icon: 'bi-gear' },
];

export const ADMIN_MENU = [
  { to: '/admin', label: vi.adminMenu.dashboard, icon: 'bi-speedometer2', end: true },
  { to: '/admin/nguoi-dung', label: vi.adminMenu.users, icon: 'bi-people' },
  { to: '/admin/xac-minh', label: vi.adminMenu.verifications, icon: 'bi-patch-check', badgeKey: 'verifications' },
  { to: '/admin/kiem-duyet-tin', label: vi.adminMenu.jobModeration, icon: 'bi-shield-check', badgeKey: 'jobs' },
  { to: '/admin/bao-cao', label: vi.adminMenu.reports, icon: 'bi-flag', badgeKey: 'reports' },
  { to: '/admin/danh-muc', label: vi.adminMenu.categories, icon: 'bi-tags' },
  { to: '/admin/thong-ke', label: vi.adminMenu.statistics, icon: 'bi-bar-chart' },
  { to: '/admin/nhat-ky', label: vi.adminMenu.auditLog, icon: 'bi-journal-text' },
];
