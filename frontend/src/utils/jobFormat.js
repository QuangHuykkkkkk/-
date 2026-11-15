import vi from '../i18n/vi';
import { formatSalary } from './format';

/** Hình thức trả lương (API) → đơn vị hiển thị của formatSalary */
const SALARY_UNIT = { hourly: 'hour', daily: 'day', monthly: 'month' };

/** "25.000–30.000 đ/giờ" | "Thoả thuận" */
export const jobSalaryText = (job) =>
  job.salaryType === 'negotiable' || !SALARY_UNIT[job.salaryType]
    ? vi.job.negotiable
    : formatSalary(job.salaryMin, job.salaryMax, SALARY_UNIT[job.salaryType]);

/** Dữ liệu tin (API) → props cho JobCard */
export const toJobCard = (job) => ({
  ...job,
  salaryUnit: SALARY_UNIT[job.salaryType] ?? 'hour',
  ...(job.salaryType === 'negotiable' && { salaryMin: null, salaryMax: null }),
  district: job.workArrangement === 'remote' ? vi.jobBoard.workArrangements.remote : null,
});

/** Đường dẫn công khai của tin */
export const jobPath = (job) => `/viec-lam/${job.slug}-${job.id}`;

/** Tổng số giờ làm / tuần từ danh sách ca */
export const weeklyHours = (schedules = []) =>
  schedules.reduce((sum, s) => {
    const [sh, sm] = s.start.split(':').map(Number);
    const [eh, em] = s.end.split(':').map(Number);
    return sum + (eh * 60 + em - (sh * 60 + sm)) / 60;
  }, 0);

/** "Cà Phê Đường Phố" → "ca-phe-duong-pho" (bỏ dấu tiếng Việt) */
export const slugify = (text = '') =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

/** Đường dẫn trang doanh nghiệp công khai: /nha-tuyen-dung/ten-don-vi-12 */
export const companyPath = (company) => `/nha-tuyen-dung/${slugify(company.name) || 'don-vi'}-${company.id}`;
