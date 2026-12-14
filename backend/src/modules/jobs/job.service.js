import { PUBLIC_PAGE_SIZE, TIME_SLOT_ALIASES, TIME_SLOT_PRESETS } from '../../config/jobs.js';
import { chainFromId, chainNames, fullAddress, getCatalogLookup } from '../../services/catalogLookup.js';
import ApiError from '../../utils/ApiError.js';
import { dateOnlyToDb, dbToDateOnly, isoDatePlus, todayIso } from '../../utils/date.js';
import { dayToDb, EMPLOYER_TYPE_TO_API, SALARY_UNITS, salaryUnitToDb } from '../../utils/enums.js';
import { notFound, parsePaging, toBool, toId, toIdList } from '../../utils/http.js';
import { idFromSlug, maskMiddle, normalizeText } from '../../utils/text.js';
import {
  employerContext,
  employerSlug,
  isEmployerVerified,
  jobSlug,
  presentIndustries,
  resolveContent,
  rowToContent,
  toJobCard,
  VERIFIED_EMPLOYER_WHERE,
} from './job.presenter.js';
import * as repo from './job.repository.js';

/**
 * Trang công khai (Đợt 1 — Bước 4): Tìm việc, Chi tiết việc làm, Trang NTD, Trang chủ.
 * Chỉ hiển thị tin Đang tuyển và còn hạn, của NTD có tài khoản đang hoạt động.
 */

/** Điều kiện "tin hiển thị công khai" */
export const visibleWhere = () => ({
  status: 'PUBLISHED',
  applicationDeadline: { gte: dateOnlyToDb(todayIso()) },
  employerProfile: { user: { status: 'ACTIVE' } },
});

// ---------------- Bộ lọc Tìm việc ----------------

/** "toi,cuoi-tuan,1@18:00-22:00" → các khung lọc { days, start, end } */
const parseSlots = (value) =>
  String(value ?? '')
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean)
    .map((token) => {
      const preset = TIME_SLOT_PRESETS[TIME_SLOT_ALIASES[token] ?? token];
      if (preset) return preset;
      const match = token.match(/^([1-7])@(\d{2}:\d{2})-(\d{2}:\d{2})$/);
      return match && match[2] < match[3] ? { days: [Number(match[1])], start: match[2], end: match[3] } : null;
    })
    .filter(Boolean);

/** Ngành đã chọn + các ngành con của nó */
const expandIndustries = (ids, lookup) => {
  const result = new Set(ids);
  lookup.industries.forEach((industry) => {
    if (industry.parentId && result.has(industry.parentId)) result.add(industry.id);
  });
  return [...result];
};

/** Bộ lọc đọc từ query (đã kiểm tra) */
const parseFilters = (query, lookup) => {
  const salaryUnit = SALARY_UNITS.includes(query.salaryUnit) ? query.salaryUnit : null;
  const money = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : null);
  return {
    q: normalizeText(query.q ?? '').slice(0, 100),
    province: toId(query.province),
    ward: toId(query.ward),
    industries: expandIndustries(toIdList(query.industries), lookup),
    salaryUnit,
    salaryFrom: salaryUnit ? money(query.salaryFrom) : null,
    salaryTo: salaryUnit ? money(query.salaryTo) : null,
    slots: parseSlots(query.slots),
    skills: toIdList(query.skills),
    verified: toBool(query.verified),
    minDaysLeft: Math.min(Math.max(Number.parseInt(query.minDaysLeft, 10) || 0, 0), 90),
  };
};

/** Tên bộ lọc cho /jobs/count-without?filter= */
const FILTER_KEYS = {
  q: ['q'],
  area: ['province', 'ward'],
  province: ['province', 'ward'],
  ward: ['ward'],
  industries: ['industries'],
  salary: ['salaryUnit', 'salaryFrom', 'salaryTo'],
  slots: ['slots'],
  skills: ['skills'],
  verified: ['verified'],
  deadline: ['minDaysLeft'],
  minDaysLeft: ['minDaysLeft'],
};

const buildWhere = (f) => {
  const and = [visibleWhere()];
  // Mỗi từ phải xuất hiện (tiêu đề, ngành, tên NTD — không dấu)
  f.q?.split(' ').filter(Boolean).forEach((word) => and.push({ searchText: { contains: word } }));
  if (f.ward) and.push({ locationId: f.ward });
  else if (f.province) and.push({ provinceId: f.province });
  if (f.industries?.length) and.push({ industryId: { in: f.industries } });
  if (f.salaryUnit) {
    and.push({ salaryNegotiable: false, salaryUnit: salaryUnitToDb(f.salaryUnit) });
    // Khoảng lương giao nhau với khoảng lọc
    if (f.salaryFrom) and.push({ OR: [{ salaryMax: { gte: f.salaryFrom } }, { salaryMax: null, salaryMin: { gte: f.salaryFrom } }] });
    if (f.salaryTo) and.push({ salaryMin: { lte: f.salaryTo } });
  }
  if (f.slots?.length) {
    and.push({
      schedules: {
        some: {
          OR: f.slots.map((s) => ({ dayOfWeek: { in: s.days.map(dayToDb) }, startTime: { lt: s.end }, endTime: { gt: s.start } })),
        },
      },
    });
  }
  if (f.skills?.length) and.push({ skills: { some: { skillId: { in: f.skills } } } });
  if (f.verified) and.push({ employerProfile: VERIFIED_EMPLOYER_WHERE });
  if (f.minDaysLeft) and.push({ applicationDeadline: { gte: dateOnlyToDb(isoDatePlus(f.minDaysLeft)) } });
  return { AND: and };
};

const NEWEST = [{ publishedAt: 'desc' }, { id: 'desc' }];

/** Điểm "Phù hợp nhất": khớp tiêu đề > khớp ngành / tên NTD */
const relevance = (title, q) => {
  const t = normalizeText(title);
  if (t === q) return 4;
  if (t.startsWith(q)) return 3;
  if (t.includes(q)) return 2;
  return q.split(' ').filter((w) => t.includes(w)).length / 10;
};

/**
 * GET /jobs?q=&province=&ward=&industries=&salaryUnit=&salaryFrom=&salaryTo=&slots=&skills=&verified=&minDaysLeft=&sort=&page=&pageSize=
 * sort: newest (mặc định) | relevance (chỉ có tác dụng khi có q)
 */
export const search = async (query) => {
  const lookup = await getCatalogLookup();
  const filters = parseFilters(query, lookup);
  const where = buildWhere(filters);
  const { page, pageSize, skip, take } = parsePaging(query, { defaultSize: PUBLIC_PAGE_SIZE, maxSize: 50 });

  if (query.sort === 'relevance' && filters.q) {
    const candidates = await repo.relevanceCandidates(where);
    const ranked = candidates
      .map((c) => ({ ...c, score: relevance(c.title, filters.q) }))
      .sort((a, b) => b.score - a.score || b.publishedAt - a.publishedAt);
    const ids = ranked.slice(skip, skip + take).map((c) => c.id);
    const rows = new Map((await repo.findJobCardsByIds(ids)).map((r) => [r.id, r]));
    return {
      items: ids.map((id) => rows.get(id)).filter(Boolean).map((r) => toJobCard(r, lookup)),
      total: await repo.countJobs(where),
      page,
      pageSize,
    };
  }

  const [rows, total] = await repo.searchJobs(where, { orderBy: NEWEST, skip, take });
  return { items: rows.map((r) => toJobCard(r, lookup)), total, page, pageSize };
};

/** GET /jobs/count-without?filter=salary&... — số tin nếu bỏ một bộ lọc (gợi ý khi không có kết quả) */
export const countWithout = async (query) => {
  const lookup = await getCatalogLookup();
  const omit = FILTER_KEYS[query.filter];
  if (!omit) throw new ApiError(422, 'VALIDATION_ERROR', 'filter không hợp lệ', { fields: { filter: `Một trong: ${Object.keys(FILTER_KEYS).join(', ')}` } });
  const filters = parseFilters(query, lookup);
  omit.forEach((key) => {
    filters[key] = Array.isArray(filters[key]) ? [] : null;
  });
  return { filter: query.filter, total: await repo.countJobs(buildWhere(filters)) };
};

// ---------------- Chi tiết việc làm ----------------

const presentEmployer = (profile, lookup) => {
  const ctx = employerContext(profile, lookup);
  return {
    id: profile.id,
    slug: ctx.slug,
    name: profile.companyName,
    logoUrl: ctx.logoUrl,
    employerType: EMPLOYER_TYPE_TO_API[profile.employerType],
    verifiedAt: ctx.verifiedAt,
    area: chainNames(lookup.locations, ctx.chain),
  };
};

/** Lý do tin không còn nhận hồ sơ, null = đang hiển thị */
const goneReason = (job) => {
  if (job.status === 'HIDDEN') return 'hidden';
  if (['CLOSED', 'PAUSED'].includes(job.status)) return 'closed';
  if (job.status === 'PUBLISHED' && dbToDateOnly(job.applicationDeadline) < todayIso()) return 'expired';
  if (job.employerProfile?.user?.status !== 'ACTIVE') return 'hidden';
  return null;
};

/** GET /jobs/:id (nhận cả "phuc-vu-quan-ca-phe-1024") → { job, employer } | 404 | 410 { reason, title } */
export const detail = async (idParam) => {
  const id = idFromSlug(idParam);
  const job = id ? await repo.findPublicJob(id) : null;
  // Tin chưa từng công khai (nháp, chờ duyệt, bị từ chối) → như không tồn tại
  if (!job || !job.publishedAt) throw notFound('Không tìm thấy tin tuyển dụng');

  const reason = goneReason(job);
  if (reason) {
    throw new ApiError(410, 'JOB_GONE', 'Tin không còn nhận hồ sơ', { reason, title: job.title, id: job.id, slug: jobSlug(job.title) });
  }

  const lookup = await getCatalogLookup();
  const employer = employerContext(job.employerProfile, lookup);
  repo.incrementViews(job.id).catch(() => {});
  return {
    job: {
      ...resolveContent(rowToContent(job), employer, lookup),
      id: job.id,
      publicId: `T${job.id}`,
      slug: jobSlug(job.title),
      status: 'open',
      publishedAt: job.publishedAt,
      updatedAt: job.updatedAt,
      isFeatured: job.isFeatured,
    },
    employer: presentEmployer(job.employerProfile, lookup),
  };
};

/** GET /jobs/:id/similar → tối đa 4 thẻ tin: cùng ngành + tỉnh, rồi cùng ngành, rồi cùng tỉnh */
export const similar = async (idParam, query = {}) => {
  const id = idFromSlug(idParam);
  const job = id ? await repo.findPublicJob(id) : null;
  if (!job) throw notFound('Không tìm thấy tin tuyển dụng');

  const lookup = await getCatalogLookup();
  const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 4, 1), 12);
  const picked = [];
  const tiers = [
    job.industryId && job.provinceId ? { industryId: job.industryId, provinceId: job.provinceId } : null,
    job.industryId ? { industryId: job.industryId } : null,
    job.provinceId ? { provinceId: job.provinceId } : null,
  ].filter(Boolean);

  for (const tier of tiers) {
    if (picked.length >= limit) break;
    const rows = await repo.findJobCards(
      { AND: [visibleWhere(), tier, { id: { notIn: [job.id, ...picked.map((r) => r.id)] } }] },
      { take: limit - picked.length },
    );
    picked.push(...rows);
  }
  return picked.map((r) => toJobCard(r, lookup));
};

// ---------------- Trang nhà tuyển dụng ----------------

const loadPublicEmployer = async (slug) => {
  const id = idFromSlug(slug);
  const profile = id ? await repo.findPublicEmployer(id) : null;
  if (!profile || !profile.companyName || profile.user?.status !== 'ACTIVE') throw notFound('Không tìm thấy nhà tuyển dụng');
  return profile;
};

/** GET /employers/:slug → { employer, verifiedInfo | null } */
export const employerPage = async (slug) => {
  const profile = await loadPublicEmployer(slug);
  const lookup = await getCatalogLookup();
  const chain = chainFromId(lookup.locations, profile.locationId);
  const verified = isEmployerVerified(profile);
  const openJobCount = await repo.countJobs({ AND: [visibleWhere(), { employerProfileId: profile.id }] });

  return {
    employer: {
      ...presentEmployer(profile, lookup),
      description: profile.description ?? '',
      website: profile.website ?? '',
      industries: presentIndustries(profile, lookup.industries),
      addressText: fullAddress(lookup.locations, profile.address, chain),
      verified,
      joinedAt: profile.createdAt,
      openJobCount,
    },
    // Mã số thuế che bớt các số giữa
    verifiedInfo: verified
      ? {
          legalName: profile.legalName,
          taxCode: profile.taxCode ? maskMiddle(profile.taxCode) : null,
          registeredAddress: profile.registeredAddress,
          verifiedAt: profile.verifiedAt,
        }
      : null,
  };
};

/** GET /employers/:slug/jobs?page=&pageSize= */
export const employerJobs = async (slug, query) => {
  const profile = await loadPublicEmployer(slug);
  const lookup = await getCatalogLookup();
  const { page, pageSize, skip, take } = parsePaging(query, { defaultSize: PUBLIC_PAGE_SIZE, maxSize: 50 });
  const [rows, total] = await repo.searchJobs(
    { AND: [visibleWhere(), { employerProfileId: profile.id }] },
    { orderBy: NEWEST, skip, take },
  );
  return { items: rows.map((r) => toJobCard(r, lookup)), total, page, pageSize };
};

// ---------------- Trang chủ ----------------

const verifiedEmployerWhere = () => ({ ...VERIFIED_EMPLOYER_WHERE, companyName: { not: '' }, user: { status: 'ACTIVE' } });

/** GET /home → { featured, latest, verifiedEmployers, stats } */
export const home = async () => {
  const lookup = await getCatalogLookup();
  const [featured, latest, employers, openJobs, verifiedEmployers] = await Promise.all([
    repo.findJobCards({ AND: [visibleWhere(), { isFeatured: true }] }, { take: 10 }),
    repo.findJobCards(visibleWhere(), { take: 8 }),
    repo.findVerifiedEmployers(verifiedEmployerWhere(), { take: 12, jobWhere: visibleWhere() }),
    repo.countJobs(visibleWhere()),
    repo.countEmployers(verifiedEmployerWhere()),
  ]);
  return {
    featured: featured.map((r) => toJobCard(r, lookup)),
    latest: latest.map((r) => toJobCard(r, lookup)),
    verifiedEmployers: employers.map((p) => {
      const ctx = employerContext(p, lookup);
      return {
        id: p.id,
        slug: employerSlug(p),
        name: p.companyName,
        logoUrl: ctx.logoUrl,
        verifiedAt: ctx.verifiedAt,
        jobCount: p._count.jobPosts,
      };
    }),
    stats: { openJobs, verifiedEmployers },
  };
};
