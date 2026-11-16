import vi from '../i18n/vi';
import { decodeCalendar, expandSlotChips, slotsOverlap } from '../utils/jobSearch';
import { summarizeSchedule } from '../utils/jobText';
import { toSlug } from '../utils/slug';
import { isoDatePlus } from '../utils/validators';
import { describeLocation, industryName, locationName } from './catalogMock';
import { publicSource } from './jobsMock';

/**
 * Giả lập API công khai (Đợt 1 — Bước 4). Dữ liệu dùng chung với jobsMock: tin NTD/Admin vừa duyệt hiện ngay ở đây.
 *
 *   GET /jobs?q=&province=&district=&industries=&salaryUnit=&salaryFrom=&salaryTo=&slots=&calendar=&skills=
 *            &minDaysLeft=&verified=&sort=newest|relevance&page=&pageSize=12      → { items, total }
 *   GET /jobs/count-without?filter=salary&...                                     → { total }
 *   GET /jobs/:id                                  → { job, employer } | 404 | 410 { reason: 'closed'|'expired'|'hidden', title }
 *   GET /jobs/:id/similar                          → [jobCard]
 *   GET /employers/:slug                           → { employer, verifiedInfo|null }
 *   GET /employers/:slug/jobs?page=&pageSize=      → { items, total }
 *   GET /home                                      → { featured, latest, verifiedEmployers, stats }
 *
 * Tình huống thử: tìm từ khoá "loi-may-chu" → 500; GET /home khi URL trang có ?mock-home-loi=1 → 500.
 */

const ok = (data, status = 200) => ({ status, data });
const fail = (status, code, message, extra = {}) => ({ status, data: { success: false, code, message, ...extra } });
const { ensureSeeded, jobs, employerInfo, resolveContent, employerIds } = publicSource;

const DAY = 24 * 3600 * 1000;
const today = () => isoDatePlus(0);
const daysLeft = (iso) => Math.round((new Date(`${iso}T00:00:00`) - new Date(`${today()}T00:00:00`)) / DAY);

const isPublic = (job) => job.status === 'open' && job.content.applicationDeadline && job.content.applicationDeadline >= today();

export const employerSlug = (employer) => `${toSlug(employer.name)}-${employer.id}`;

const employerBrief = (employerId) => {
  const e = employerInfo(employerId);
  return {
    id: e.id,
    slug: employerSlug(e),
    name: e.name,
    logoUrl: e.logoUrl ?? null,
    employerType: e.employerType ?? null,
    verifiedAt: e.verifiedAt ?? null,
  };
};

/** Thẻ tin (JobCard) */
const card = (job) => {
  const c = resolveContent(job.content, job.employerId);
  const e = employerInfo(job.employerId);
  return {
    id: job.id,
    slug: job.slug,
    title: c.title,
    salaryMin: c.salaryNegotiable ? null : c.salaryMin,
    salaryMax: c.salaryNegotiable ? null : c.salaryMax,
    salaryUnit: c.salaryUnit,
    district: locationName(c.location?.districtId),
    province: locationName(c.location?.provinceId),
    scheduleSummary: summarizeSchedule(c.schedules, vi.weekGrid.daysShort),
    employerName: e.name,
    employerVerifiedAt: e.verifiedAt ?? null,
    deadline: c.applicationDeadline,
    status: job.status,
    industryId: c.industryId,
    isFeatured: Boolean(job.isFeatured),
    publishedAt: job.publishedAt,
  };
};

const norm = (text) => toSlug(text ?? '').replace(/-/g, ' ');

/** Điểm khớp từ khoá: tiêu đề nặng hơn mô tả / tên NTD */
const relevance = (job, q) => {
  const words = norm(q).split(' ').filter(Boolean);
  const c = job.content;
  const title = norm(c.title);
  const body = `${norm(c.description)} ${norm(c.requirements)} ${norm(employerInfo(job.employerId).name)} ${norm(industryName(c.industryId))}`;
  let score = 0;
  for (const w of words) {
    if (title.includes(w)) score += 3;
    else if (body.includes(w)) score += 1;
    else return 0;
  }
  return score;
};

const csv = (value) =>
  String(value ?? '')
    .split(',')
    .filter(Boolean);

/** Lọc + sắp xếp tin công khai theo tham số GET /jobs */
const search = (query) => {
  ensureSeeded();
  const industries = csv(query.industries).map(Number);
  const skills = csv(query.skills).map(Number);
  const targetSlots = [...expandSlotChips(csv(query.slots)), ...decodeCalendar(query.calendar ?? '')];
  const salaryFrom = Number(query.salaryFrom) || null;
  const salaryTo = Number(query.salaryTo) || null;

  const scored = [];
  for (const job of jobs()) {
    if (!isPublic(job)) continue;
    const c = resolveContent(job.content, job.employerId);
    let score = 1;
    if (query.q) {
      score = relevance(job, query.q);
      if (!score) continue;
    }
    if (query.province && Number(c.location?.provinceId) !== Number(query.province)) continue;
    if (query.district && Number(c.location?.districtId) !== Number(query.district)) continue;
    if (industries.length && !industries.includes(Number(c.industryId))) continue;
    if (query.salaryUnit) {
      if (c.salaryNegotiable || c.salaryUnit !== query.salaryUnit) continue;
      const min = Number(c.salaryMin) || 0;
      const max = Number(c.salaryMax) || min;
      if (salaryFrom && max < salaryFrom) continue;
      if (salaryTo && min > salaryTo) continue;
    }
    if (targetSlots.length && !(c.schedules ?? []).some((s) => targetSlots.some((t) => slotsOverlap(s, t)))) continue;
    if (skills.length && !(c.skills ?? []).some((s) => skills.includes(Number(s.id)))) continue;
    if (query.minDaysLeft && daysLeft(c.applicationDeadline) < Number(query.minDaysLeft)) continue;
    if (String(query.verified) === '1' && !employerInfo(job.employerId).verified) continue;
    scored.push({ job, score });
  }

  scored.sort((a, b) =>
    query.sort === 'relevance' && query.q
      ? b.score - a.score || new Date(b.job.publishedAt) - new Date(a.job.publishedAt)
      : new Date(b.job.publishedAt) - new Date(a.job.publishedAt),
  );
  return scored.map((x) => x.job);
};

const paginate = (list, query, defaultSize = 12) => {
  const pageSize = Math.min(Number(query.pageSize) || defaultSize, 50);
  const page = Math.max(Number(query.page) || 1, 1);
  return { items: list.slice((page - 1) * pageSize, page * pageSize).map(card), total: list.length, page, pageSize };
};

const listJobs = ({ query }) => {
  if (String(query.q ?? '').includes('loi-may-chu')) return fail(500, 'SERVER_ERROR', 'Máy chủ gặp sự cố');
  return ok(paginate(search(query), query));
};

/** Tham số GET /jobs bị bỏ khi bỏ một nhóm lọc */
const GROUP_PARAMS = {
  q: ['q'],
  location: ['province', 'district'],
  industries: ['industries'],
  salary: ['salaryUnit', 'salaryFrom', 'salaryTo'],
  slots: ['slots', 'calendar'],
  skills: ['skills'],
  deadline: ['minDaysLeft'],
  verified: ['verified'],
};

const countWithout = ({ query }) => {
  const rest = { ...query };
  (GROUP_PARAMS[query.filter] ?? []).forEach((key) => delete rest[key]);
  delete rest.filter;
  return ok({ total: search(rest).length });
};

const findJob = (id) => {
  ensureSeeded();
  return jobs().find((j) => j.id === Number(id));
};

const getJob = ({ params }) => {
  const job = findJob(params.id);
  // Tin chưa từng công khai (nháp, chờ duyệt…) coi như không tồn tại
  if (!job || !job.publishedAt) return fail(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
  const title = job.content.title;
  if (job.status === 'hidden') return fail(410, 'JOB_GONE', 'Tin đã bị ẩn', { reason: 'hidden', title });
  if (job.status !== 'open') return fail(410, 'JOB_GONE', 'Tin đã đóng', { reason: 'closed', title });
  if (!isPublic(job)) return fail(410, 'JOB_GONE', 'Tin đã hết hạn', { reason: 'expired', title });

  const c = resolveContent(job.content, job.employerId);
  // Trang công khai không trả thông tin liên hệ (sinh viên liên hệ qua ứng tuyển)
  const publicContent = { ...c };
  ['contactName', 'contactPhone', 'contactEmail'].forEach((key) => delete publicContent[key]);
  return ok({
    job: {
      ...publicContent,
      id: job.id,
      slug: job.slug,
      status: job.status,
      publishedAt: job.publishedAt,
      provinceName: locationName(c.location?.provinceId),
      districtName: locationName(c.location?.districtId),
      addressText: c.addressText,
    },
    employer: employerBrief(job.employerId),
  });
};

/** Việc tương tự: cùng ngành + cùng tỉnh, thiếu thì bổ sung cùng ngành, rồi cùng tỉnh, rồi mới nhất */
const similar = ({ params, query }) => {
  ensureSeeded();
  const limit = Math.min(Number(query.limit) || 4, 12);
  const base = findJob(params.id);
  const pool = jobs()
    .filter((j) => isPublic(j) && j.id !== Number(params.id))
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  if (!base) return ok(pool.slice(0, limit).map(card));

  const c = resolveContent(base.content, base.employerId);
  const province = c.location?.provinceId;
  const info = (j) => resolveContent(j.content, j.employerId);
  const tiers = [
    (j) => info(j).industryId === c.industryId && info(j).location?.provinceId === province,
    (j) => info(j).industryId === c.industryId,
    (j) => info(j).location?.provinceId === province,
    () => true,
  ];
  const picked = [];
  for (const test of tiers) {
    for (const j of pool) {
      if (picked.length >= limit) break;
      if (!picked.includes(j) && test(j)) picked.push(j);
    }
  }
  return ok(picked.map(card));
};

const findEmployer = (slug) => {
  ensureSeeded();
  const id = Number(String(slug).split('-').pop());
  return employerIds().includes(id) ? employerInfo(id) : null;
};

const maskTaxCode = (code = '') => (code.length > 5 ? `${code.slice(0, 3)}${'•'.repeat(code.length - 5)}${code.slice(-2)}` : code);

const getEmployer = ({ params }) => {
  const e = findEmployer(params.slug);
  if (!e) return fail(404, 'NOT_FOUND', 'Không tìm thấy nhà tuyển dụng');
  return ok({
    employer: {
      ...employerBrief(e.id),
      industryName: industryName(e.industryId),
      description: e.description ?? '',
      website: e.website ?? '',
      addressText: [e.addressLine, describeLocation(e.location ?? {})].filter(Boolean).join(', '),
      provinceName: locationName(e.location?.provinceId),
      districtName: locationName(e.location?.districtId),
      joinedAt: e.joinedAt,
    },
    verifiedInfo:
      e.verifiedAt && e.verifiedInfo
        ? {
            legalName: e.verifiedInfo.legalName,
            taxCode: maskTaxCode(e.verifiedInfo.taxCode),
            registeredAddress: e.verifiedInfo.registeredAddress,
            verifiedAt: e.verifiedAt,
          }
        : null,
  });
};

const employerJobs = ({ params, query }) => {
  const e = findEmployer(params.slug);
  if (!e) return fail(404, 'NOT_FOUND', 'Không tìm thấy nhà tuyển dụng');
  const list = jobs()
    .filter((j) => j.employerId === e.id && isPublic(j))
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  return ok(paginate(list, query, 9));
};

const home = () => {
  ensureSeeded();
  if (typeof window !== 'undefined' && window.location.search.includes('mock-home-loi=1')) {
    return fail(500, 'SERVER_ERROR', 'Máy chủ gặp sự cố');
  }
  const list = jobs()
    .filter(isPublic)
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  const verified = employerIds()
    .map((id) => employerInfo(id))
    .filter((e) => e.verified);
  return ok({
    featured: list.filter((j) => j.isFeatured).slice(0, 8).map(card),
    latest: list.slice(0, 8).map(card),
    verifiedEmployers: verified
      .map((e) => ({ ...employerBrief(e.id), jobCount: list.filter((j) => j.employerId === e.id).length }))
      .filter((e) => e.jobCount > 0)
      .sort((a, b) => b.jobCount - a.jobCount),
    stats: { openJobs: list.length, verifiedEmployers: verified.length },
  });
};

export const publicRoutes = [
  { method: 'GET', path: '/jobs/count-without', handler: countWithout },
  { method: 'GET', path: '/jobs', handler: listJobs },
  { method: 'GET', path: '/jobs/:id/similar', handler: similar },
  { method: 'GET', path: '/jobs/:id', handler: getJob },
  { method: 'GET', path: '/employers/:slug/jobs', handler: employerJobs },
  { method: 'GET', path: '/employers/:slug', handler: getEmployer },
  { method: 'GET', path: '/home', handler: home },
];
