import { DIFF_GROUPS } from '../../config/jobs.js';
import { chainFromId, chainNames, describeChain, fullAddress, normalizeChain } from '../../services/catalogLookup.js';
import { dateOnlyToDb, dbToDateOnly, todayIso } from '../../utils/date.js';
import { dayToApi, dayToDb, JOB_STATUS_TO_API, salaryUnitToApi, salaryUnitToDb } from '../../utils/enums.js';
import { normalizeText, toSlug } from '../../utils/text.js';
import { presentFile } from '../files/file.service.js';
import { blankContent } from './job.validation.js';

/**
 * Chuyển đổi giữa bản ghi CSDL và nội dung tin (định dạng API), dựng thẻ tin (JobCard) và thông tin NTD.
 * `lookup` = getCatalogLookup() (khu vực, ngành, loại hình trong bộ nhớ).
 */

const num = (value) => (value === null || value === undefined ? null : Number(value));

export const jobSlug = (title) => toSlug(title) || 'tin-tuyen-dung';

/** Tin đã đăng nhưng qua hạn nộp: CSDL vẫn là PUBLISHED, trang công khai không còn nhận hồ sơ */
export const isJobExpired = (job) => job.status === 'PUBLISHED' && Boolean(job.applicationDeadline) && dbToDateOnly(job.applicationDeadline) < todayIso();

/** Trạng thái tin hiển thị cho NTD (thêm 'expired' so với JOB_STATUS_TO_API) */
export const employerJobStatus = (job) => (isJobExpired(job) ? 'expired' : JOB_STATUS_TO_API[job.status]);

/** NTD được coi là "đã xác minh" (hiện huy hiệu): đã từng được duyệt và không bị từ chối ở lần gửi sau */
export const isEmployerVerified = (profile) => Boolean(profile?.verifiedAt) && profile.verificationStatus !== 'REJECTED';
export const VERIFIED_EMPLOYER_WHERE = Object.freeze({ verifiedAt: { not: null }, verificationStatus: { not: 'REJECTED' } });

export const employerSlug = (profile) => `${toSlug(profile.companyName) || 'nha-tuyen-dung'}-${profile.id}`;

/** Các ngành của đơn vị → [{ id, name }] */
export const presentIndustries = (profile, industries) =>
  profile.industries.map(({ industryId }) => ({ id: industryId, name: industries.get(industryId)?.name ?? null }));

/** Ngữ cảnh NTD để điền "Dùng địa chỉ đơn vị" và hiển thị */
export const employerContext = (profile, lookup) => ({
  id: profile.id,
  slug: employerSlug(profile),
  name: profile.companyName,
  verifiedAt: isEmployerVerified(profile) ? profile.verifiedAt : null,
  logoUrl: presentFile(profile.logoFile ?? null)?.url ?? null,
  chain: chainFromId(lookup.locations, profile.locationId),
  address: profile.address ?? '',
});

/** Bản ghi job_posts (kèm jobTypes, skills.skill, schedules) → nội dung tin */
export const rowToContent = (row) => ({
  ...blankContent(),
  title: row.title ?? '',
  industryId: row.industryId,
  jobTypeIds: (row.jobTypes ?? []).map((t) => t.jobTypeId).sort((a, b) => a - b),
  headcount: row.headcount,
  description: row.description ?? '',
  requirements: row.requirements ?? '',
  benefits: row.benefits ?? '',
  skills: (row.skills ?? []).map((s) => ({ id: s.skillId, name: s.skill?.name ?? '', isRequired: s.isRequired })),
  salaryNegotiable: row.salaryNegotiable,
  salaryMin: num(row.salaryMin),
  salaryMax: num(row.salaryMax),
  salaryUnit: salaryUnitToApi(row.salaryUnit),
  salaryNote: row.salaryNote ?? '',
  useEmployerAddress: row.useEmployerAddress,
  location: { provinceId: row.provinceId, wardId: row.locationId },
  workAddress: row.workAddress ?? '',
  schedules: (row.schedules ?? [])
    .map((s) => ({ dayOfWeek: dayToApi(s.dayOfWeek), start: s.startTime, end: s.endTime }))
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.start.localeCompare(b.start)),
  scheduleNote: row.scheduleNote ?? '',
  applicationDeadline: dbToDateOnly(row.applicationDeadline),
  contactName: row.contactName ?? '',
  contactPhone: row.contactPhone ?? '',
  contactEmail: row.contactEmail ?? '',
});

/**
 * Nội dung → dữ liệu ghi các cột job_posts (+ danh sách kỹ năng, khung giờ để thay thế).
 * Địa điểm: "Dùng địa chỉ đơn vị" → lấy theo hồ sơ NTD; không thì kiểm tra chuỗi tỉnh/phường trong CSDL.
 */
export const contentToColumns = (content, employer, lookup) => {
  const chain = content.useEmployerAddress ? employer.chain : normalizeChain(lookup.locations, content.location);
  const industry = lookup.industries.get(content.industryId);
  const workAddress = content.useEmployerAddress ? employer.address : content.workAddress;
  return {
    columns: {
      title: content.title,
      industryId: industry ? industry.id : null,
      headcount: content.headcount,
      description: content.description || null,
      requirements: content.requirements || null,
      benefits: content.benefits || null,
      salaryNegotiable: content.salaryNegotiable,
      salaryUnit: salaryUnitToDb(content.salaryUnit),
      salaryMin: content.salaryMin,
      salaryMax: content.salaryMax,
      salaryNote: content.salaryNote || null,
      useEmployerAddress: content.useEmployerAddress,
      provinceId: chain.provinceId,
      locationId: chain.wardId,
      workAddress: workAddress || null,
      scheduleNote: content.scheduleNote || null,
      applicationDeadline: dateOnlyToDb(content.applicationDeadline),
      contactName: content.contactName || null,
      contactPhone: content.contactPhone || null,
      contactEmail: content.contactEmail || null,
      searchText: normalizeText([content.title, industry?.name, employer.name].filter(Boolean).join(' ')).slice(0, 600),
    },
    jobTypes: (content.jobTypeIds ?? []).filter((id) => lookup.jobTypes.has(id)).map((jobTypeId) => ({ jobTypeId })),
    skills: content.skills.map((s) => ({ skillId: s.id, isRequired: s.isRequired })),
    schedules: content.schedules.map((s) => ({ dayOfWeek: dayToDb(s.dayOfWeek), startTime: s.start, endTime: s.end })),
  };
};

/** Nội dung kèm địa chỉ thực tế + tên danh mục (để hiển thị, kể cả mục đã ngừng dùng) */
export const resolveContent = (content, employer, lookup) => {
  const location = content.useEmployerAddress ? employer.chain : content.location ?? blankContent().location;
  const workAddress = content.useEmployerAddress ? employer.address : content.workAddress;
  const addressText = fullAddress(lookup.locations, workAddress, location);
  return {
    ...content,
    location,
    workAddress,
    locationId: location.wardId ?? null,
    addressText,
    area: chainNames(lookup.locations, location),
    industryName: lookup.industries.get(content.industryId)?.name ?? null,
    jobTypeNames: (content.jobTypeIds ?? []).map((id) => lookup.jobTypes.get(id)?.name).filter(Boolean),
    mapUrl: addressText ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressText)}` : null,
  };
};

/** Lần kiểm duyệt gần nhất: { action, reason, sections, at } */
export const presentModeration = (log) =>
  log ? { action: log.action, reason: log.reason, sections: Array.isArray(log.sections) ? log.sections : [], at: log.createdAt } : null;

export const presentRevision = (revision, employer, lookup) =>
  revision
    ? {
        id: revision.id,
        kind: revision.kind.toLowerCase(),
        submittedAt: revision.submittedAt,
        data: resolveContent(revision.data, employer, lookup),
      }
    : null;

/** JSON với khoá đã sắp xếp — cột JSON của MySQL tự đổi thứ tự khoá nên không so sánh chuỗi thô được */
const stableStringify = (value) => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
};

/** So sánh không phụ thuộc thứ tự khoá và thứ tự kỹ năng */
const canonical = (key, value) => {
  if (!Array.isArray(value)) return value;
  if (key === 'skills') return [...value].sort((a, b) => a.id - b.id).map((s) => ({ id: s.id, isRequired: s.isRequired }));
  if (key === 'jobTypeIds') return [...value].sort((a, b) => a - b);
  return value;
};
const sameJson = (key, a, b) => stableStringify(canonical(key, a)) === stableStringify(canonical(key, b));

/** Nhóm trường thay đổi giữa bản đang công khai và bản sửa */
export const changedFieldsOf = (before, after) =>
  Object.entries(DIFF_GROUPS)
    .filter(([, keys]) => keys.some((key) => !sameJson(key, before[key], after[key])))
    .map(([group]) => group);

/** Từng trường thay đổi (nhật ký hoạt động): [{ field, before, after }] */
export const changedValuesOf = (before, after) =>
  Object.values(DIFF_GROUPS)
    .flat()
    .filter((key) => !sameJson(key, before[key], after[key]))
    .map((field) => ({ field, before: before[field] ?? null, after: after[field] ?? null }));

// ---------------- Thẻ tin công khai ----------------

const DAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const partOfDay = (start) => {
  if (start < '12:00') return 'Sáng';
  if (start < '18:00') return 'Chiều';
  return 'Tối';
};

/** "Tối T2, T4, T7 · Sáng CN" */
export const scheduleSummary = (schedules = []) => {
  const groups = new Map();
  for (const s of [...schedules].sort((a, b) => a.dayOfWeek - b.dayOfWeek)) {
    const part = partOfDay(s.start);
    if (!groups.has(part)) groups.set(part, new Set());
    groups.get(part).add(DAY_SHORT[s.dayOfWeek - 1]);
  }
  return ['Sáng', 'Chiều', 'Tối']
    .filter((part) => groups.has(part))
    .map((part) => `${part} ${[...groups.get(part)].join(', ')}`)
    .join(' · ');
};

/** Bản ghi đang công khai (kèm employerProfile, schedules) → thẻ JobCard */
export const toJobCard = (row, lookup) => {
  const chain = { provinceId: row.provinceId, wardId: row.locationId };
  const names = chainNames(lookup.locations, chain);
  const profile = row.employerProfile;
  return {
    id: row.id,
    publicId: `T${row.id}`,
    slug: jobSlug(row.title),
    title: row.title,
    status: JOB_STATUS_TO_API[row.status],
    salaryNegotiable: row.salaryNegotiable,
    salaryMin: row.salaryNegotiable ? null : num(row.salaryMin),
    salaryMax: row.salaryNegotiable ? null : num(row.salaryMax),
    salaryUnit: salaryUnitToApi(row.salaryUnit),
    province: names.province,
    ward: names.ward,
    areaText: describeChain(lookup.locations, chain),
    scheduleSummary: scheduleSummary(rowToContent({ ...row, skills: [] }).schedules),
    industryId: row.industryId,
    industryName: lookup.industries.get(row.industryId)?.name ?? null,
    employerId: profile?.id ?? null,
    employerName: profile?.companyName ?? '',
    employerSlug: profile ? employerSlug(profile) : null,
    employerLogoUrl: presentFile(profile?.logoFile ?? null)?.url ?? null,
    employerVerifiedAt: isEmployerVerified(profile) ? profile.verifiedAt : null,
    deadline: dbToDateOnly(row.applicationDeadline),
    publishedAt: row.publishedAt,
    isFeatured: row.isFeatured,
  };
};

/** include Prisma cho thẻ tin */
export const JOB_CARD_INCLUDE = Object.freeze({
  schedules: true,
  employerProfile: {
    select: { id: true, companyName: true, verifiedAt: true, verificationStatus: true, logoFile: true },
  },
});
