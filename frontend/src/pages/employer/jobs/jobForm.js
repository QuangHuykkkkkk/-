import { JOB_CONFIG } from '../../../config';
import vi from '../../../i18n/vi';
import { validateJob } from '../../../utils/validators';

/** Các nhóm form (mỗi nhóm một card, id dùng cho mục lục / scrollspy) */
export const JOB_GROUPS = [
  { id: 'basic', fields: ['title', 'industryId', 'jobTypeId', 'headcount'] },
  { id: 'description', fields: ['description', 'requirements', 'benefits'] },
  { id: 'skills', fields: ['skills'] },
  { id: 'salary', fields: ['salaryMin', 'salaryMax', 'salaryUnit', 'salaryNote'] },
  { id: 'location', fields: ['location', 'workAddress'] },
  { id: 'schedule', fields: ['schedules', 'scheduleNote'] },
  { id: 'deadline', fields: ['applicationDeadline', 'contactName', 'contactPhone', 'contactEmail'] },
].map((group) => ({ ...group, label: vi.jobs.sections[group.id] }));

export const groupOfField = (field) => JOB_GROUPS.find((g) => g.fields.includes(field))?.id ?? 'basic';

/** Nhãn hiển thị của từng trường (dùng cho panel lỗi) */
export const FIELD_LABELS = {
  title: vi.jobs.fields.title,
  industryId: vi.jobs.fields.industry,
  jobTypeId: vi.jobs.fields.jobType,
  headcount: vi.jobs.fields.headcount,
  description: vi.jobs.fields.description,
  requirements: vi.jobs.fields.requirements,
  benefits: vi.jobs.fields.benefits,
  skills: vi.jobs.fields.skills,
  salaryMin: vi.jobs.fields.salaryMin,
  salaryMax: vi.jobs.fields.salaryMax,
  salaryUnit: vi.jobs.fields.salaryUnit,
  salaryNote: vi.jobs.fields.salaryNote,
  location: vi.jobs.sections.location,
  workAddress: vi.jobs.fields.workAddress,
  schedules: vi.jobs.fields.schedules,
  scheduleNote: vi.jobs.fields.scheduleNote,
  applicationDeadline: vi.jobs.fields.deadline,
  contactName: vi.jobs.fields.contactName,
  contactPhone: vi.jobs.fields.contactPhone,
  contactEmail: vi.jobs.fields.contactEmail,
};

export const CONTENT_KEYS = Object.keys(FIELD_LABELS).concat(['salaryNegotiable', 'useEmployerAddress']);

/** Trường đổi được mà không cần duyệt lại (tin đang tuyển / tạm dừng) */
export const QUICK_FIELDS = ['headcount', 'applicationDeadline'];

/** Trạng thái được phép sửa nội dung */
export const EDITABLE_STATUSES = ['draft', 'changes_requested', 'rejected', 'open', 'paused'];
export const PUBLISHED_STATUSES = ['open', 'paused'];

export const SALARY_UNITS = ['hour', 'shift', 'day', 'week', 'month', 'task'];

/** Giá trị form ban đầu cho tin mới (liên hệ điền sẵn từ hồ sơ đơn vị) */
export const emptyJob = (profile) => ({
  title: '',
  industryId: null,
  jobTypeId: null,
  headcount: 1,
  description: '',
  requirements: '',
  benefits: '',
  skills: [],
  salaryNegotiable: false,
  salaryMin: null,
  salaryMax: null,
  salaryUnit: 'hour',
  salaryNote: '',
  useEmployerAddress: true,
  location: { provinceId: null, districtId: null, wardId: null },
  workAddress: '',
  schedules: [],
  scheduleNote: '',
  applicationDeadline: '',
  contactName: profile?.representativeName || profile?.displayName || '',
  contactPhone: profile?.contactPhone || '',
  contactEmail: profile?.contactEmail || '',
});

/** Lấy giá trị form từ dữ liệu tin của server */
export const valuesFromJob = (job) => {
  const values = emptyJob();
  for (const key of CONTENT_KEYS) if (job[key] !== undefined && job[key] !== null) values[key] = job[key];
  values.applicationDeadline = job.applicationDeadline ?? '';
  values.location = job.location ?? values.location;
  return values;
};

/** Dữ liệu gửi lên server */
export const toPayload = (values) => ({
  ...Object.fromEntries(CONTENT_KEYS.map((key) => [key, values[key]])),
  title: values.title.trim(),
  headcount: Number(values.headcount) || 1,
  applicationDeadline: values.applicationDeadline || null,
});

/** Địa chỉ đơn vị đã đủ để dùng làm nơi làm việc chưa */
export const employerHasAddress = (profile) => Boolean(profile?.location?.wardId && profile?.addressLine);

export const validateJobValues = (values, profile) =>
  validateJob(values, {
    employerHasAddress: employerHasAddress(profile),
    maxSkills: JOB_CONFIG.maxSkills,
    headcountMax: JOB_CONFIG.headcountMax,
    deadlineMaxDays: JOB_CONFIG.deadlineMaxDays,
  });

/** Nội dung tin để xem trước (thay địa chỉ bằng địa chỉ đơn vị nếu bật công tắc) */
export const previewJob = (values, profile) =>
  values.useEmployerAddress
    ? { ...values, location: profile?.location ?? {}, workAddress: profile?.addressLine ?? '' }
    : values;
