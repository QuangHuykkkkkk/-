import { STATUS_LABELS } from '../../config/audit.js';
import prisma from '../../config/prisma.js';
import { REPORT_RESOLUTIONS, RESOLUTION_TO_API } from '../../config/reports.js';
import { getCatalogLookup } from '../../services/catalogLookup.js';
import { toCsv } from '../../utils/csv.js';
import { notFound, toBool } from '../../utils/http.js';
import { countByPeriod, inPeriod, inPrevious, mean, median, parsePeriod, presentPeriod, rate } from '../../utils/period.js';
import {
  APPLICATION_DEFINITIONS,
  cohortHireRate,
  countSteps,
  FUNNEL_NOTE,
  loadApplications,
  reachedAt,
  toFunnel,
} from './applicationStats.js';

/**
 * Thống kê hệ thống (Đợt 5 — Bước 4.3). Mỗi tab trả { period, cards, series, breakdowns, definitions }.
 *  - series.<khoá> / breakdowns.<khoá>: { title, xKey, xLabel, columns: [{ key, label }], data }
 *    → biểu đồ, bảng và CSV dùng chung một dữ liệu ("Tải CSV" đúng với dữ liệu đang hiện).
 */

const HOUR = 3_600_000;

const card = (key, label, value, previous, unit = 'number') => ({ key, label, value, ...(previous !== undefined && { previous }), unit });

/** Biểu đồ theo kỳ. columns: [{ key, label, dates, previous? }] */
const timeChart = (title, period, columns) => {
  const counts = columns.map((c) => countByPeriod(c.dates, period, { previous: c.previous }));
  return {
    title,
    xKey: 'period',
    xLabel: 'Kỳ',
    columns: columns.map(({ key, label, previous }) => ({ key, label, ...(previous && { previous: true }) })),
    data: period.periods.map((p) => ({ period: p, ...Object.fromEntries(columns.map((c, i) => [c.key, counts[i].get(p)])) })),
  };
};

const barChart = (title, xLabel, rows) => ({
  title,
  xKey: 'label',
  xLabel,
  columns: [{ key: 'count', label: 'Số lượng' }],
  data: rows.map(([label, count]) => ({ label, count })),
});

/** Đếm theo khoá → [[nhãn, số lượng]] giảm dần */
const topCounts = (values, labelOf, take = 10) => {
  const counts = new Map();
  values.forEach((v) => v !== null && v !== undefined && counts.set(v, (counts.get(v) ?? 0) + 1));
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, take)
    .map(([key, count]) => [labelOf(key), count]);
};

const rangeStart = (period, compare) => (compare ? period.previous.start : period.start);

// ---------------- Người dùng ----------------

const usersTab = async (period, compare) => {
  const where = { gte: rangeStart(period, compare), lt: period.end };
  const [users, approvals, requests] = await Promise.all([
    prisma.user.findMany({ where: { createdAt: where }, select: { createdAt: true, role: { select: { code: true } } } }),
    prisma.employerVerificationRequest.findMany({
      where: { status: 'APPROVED', reviewedAt: { not: null, lt: period.end } },
      select: { employerProfileId: true, reviewedAt: true },
      orderBy: { reviewedAt: 'asc' },
    }),
    prisma.employerVerificationRequest.findMany({
      where: { submittedAt: { lt: period.end } },
      select: { employerProfileId: true, submittedAt: true },
    }),
  ]);
  const dates = (role, check) => users.filter((u) => u.role.code === role && check(u.createdAt, period)).map((u) => u.createdAt);
  const students = dates('STUDENT', inPeriod);
  const employers = dates('EMPLOYER', inPeriod);

  // Lần duyệt đầu tiên của mỗi NTD
  const firstApproval = new Map();
  approvals.forEach((r) => !firstApproval.has(r.employerProfileId) && firstApproval.set(r.employerProfileId, r.reviewedAt));
  const verifiedDates = [...firstApproval.values()];
  const verifiedRateAt = (end) => {
    const submitted = new Set(requests.filter((r) => r.submittedAt < end).map((r) => r.employerProfileId));
    return rate([...submitted].filter((id) => firstApproval.get(id) < end).length, submitted.size);
  };
  const previous = (value) => (compare ? value() : undefined);

  return {
    cards: [
      card('newUsers', 'Tài khoản mới', students.length + employers.length, previous(() => dates('STUDENT', inPrevious).length + dates('EMPLOYER', inPrevious).length)),
      card('verifiedEmployers', 'NTD được xác minh', verifiedDates.filter((d) => inPeriod(d, period)).length, previous(() => verifiedDates.filter((d) => inPrevious(d, period)).length)),
      card('verifiedRate', 'Tỷ lệ NTD đã xác minh', verifiedRateAt(period.end), previous(() => verifiedRateAt(period.start)), 'percent'),
    ],
    series: {
      newAccounts: timeChart('Tài khoản mới theo vai trò', period, [
        { key: 'students', label: 'Sinh viên', dates: students },
        { key: 'employers', label: 'Nhà tuyển dụng', dates: employers },
      ]),
      verifiedEmployers: timeChart('NTD được xác minh', period, [
        { key: 'verified', label: 'NTD được xác minh', dates: verifiedDates.filter((d) => inPeriod(d, period)) },
      ]),
    },
    breakdowns: {},
    definitions: {
      newUsers: 'Số tài khoản sinh viên và nhà tuyển dụng đăng ký trong kỳ (không tính quản trị viên).',
      verifiedEmployers: 'Số NTD được duyệt xác minh lần đầu trong kỳ.',
      verifiedRate: 'Số NTD đã được xác minh / Số NTD đã gửi xác minh ít nhất một lần, tính tới cuối kỳ.',
      newAccounts: 'Số tài khoản đăng ký theo từng mốc thời gian, chia theo vai trò.',
    },
  };
};

// ---------------- Tin tuyển dụng ----------------

const jobsTab = async (period, compare, query) => {
  const where = { gte: rangeStart(period, compare), lt: period.end };
  const level = query.locationLevel === 'district' ? 'district' : 'province';
  const [approvals, created, byStatus, published, lookup] = await Promise.all([
    prisma.jobModerationLog.findMany({ where: { action: 'approve', createdAt: where }, select: { createdAt: true } }),
    prisma.jobPost.findMany({ where: { createdAt: where }, select: { createdAt: true } }),
    prisma.jobPost.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.jobPost.findMany({
      where: { publishedAt: { gte: period.start, lt: period.end } },
      select: { industryId: true, provinceId: true, locationId: true },
    }),
    getCatalogLookup(),
  ]);
  const count = (rows, check) => rows.filter((r) => check(r.createdAt, period)).length;
  const statusCounts = new Map(byStatus.map((r) => [r.status, r._count._all]));
  const locationName = (id) => {
    const node = lookup.locations.get(id);
    if (!node) return 'Không rõ';
    const parent = level === 'district' && node.parentId ? lookup.locations.get(node.parentId) : null;
    return parent ? `${node.name}, ${parent.name}` : node.name;
  };

  return {
    locationLevel: level,
    cards: [
      card('approved', 'Lượt duyệt tin', count(approvals, inPeriod), compare ? count(approvals, inPrevious) : undefined),
      card('created', 'Tin tạo mới', count(created, inPeriod), compare ? count(created, inPrevious) : undefined),
      card('open', 'Tin đang tuyển hiện tại', statusCounts.get('PUBLISHED') ?? 0),
    ],
    series: {
      approved: timeChart('Lượt duyệt tin', period, [
        { key: 'approved', label: 'Lượt duyệt', dates: approvals.filter((a) => inPeriod(a.createdAt, period)).map((a) => a.createdAt) },
      ]),
    },
    breakdowns: {
      byStatus: barChart(
        'Tin theo trạng thái (hiện tại)',
        'Trạng thái',
        Object.entries(STATUS_LABELS.job)
          .map(([status, label]) => [label, statusCounts.get(status) ?? 0])
          .filter(([, n]) => n > 0),
      ),
      topIndustries: barChart(
        'Top 10 ngành',
        'Ngành',
        topCounts(published.map((j) => j.industryId), (id) => lookup.industries.get(id)?.name ?? 'Không rõ'),
      ),
      topLocations: barChart(
        'Top 10 khu vực',
        level === 'district' ? 'Phường/xã' : 'Tỉnh/thành phố',
        topCounts(published.map((j) => (level === 'district' ? j.locationId : j.provinceId)), locationName),
      ),
    },
    definitions: {
      approved: 'Số lần Admin duyệt tin trong kỳ (gồm tin mới và bản sửa).',
      created: 'Số tin được tạo trong kỳ (gồm cả tin nháp).',
      open: 'Số tin ở trạng thái Đang tuyển tại thời điểm xem, không phụ thuộc kỳ.',
      byStatus: 'Số tin theo trạng thái tại thời điểm xem, không phụ thuộc kỳ.',
      topIndustries: 'Số tin được công khai trong kỳ theo ngành.',
      topLocations: 'Số tin được công khai trong kỳ theo nơi làm việc. Hệ thống dùng đơn vị hành chính 2 cấp (tỉnh, phường/xã).',
    },
  };
};

// ---------------- Ứng tuyển và tuyển dụng ----------------

export const HIRE_RATE_WARNING = 'Đơn nộp gần đây có thể chưa kết thúc, nên tỷ lệ của kỳ gần nhất sẽ còn tăng.';

const applicationsTab = async (period, compare) => {
  const rows = await loadApplications({}, rangeStart(period, compare), period.end);
  const steps = countSteps(rows, period);
  const before = compare ? countSteps(rows, period.previous) : null;
  const applied = (check) => rows.map((a) => a.appliedAt).filter((d) => check(d, period));
  const hired = rows.map((a) => reachedAt(a, 'hired', period)).filter(Boolean);

  return {
    cards: [
      card('applications', 'Đơn ứng tuyển', steps.applied, before?.applied),
      card('hired', 'Đã tuyển', steps.hired, before?.hired),
      card('hireRate', 'Tỷ lệ tuyển', cohortHireRate(rows, period), compare ? cohortHireRate(rows, period.previous) : undefined, 'percent'),
    ],
    series: {
      applications: timeChart('Đơn ứng tuyển theo thời gian', period, [
        { key: 'applications', label: 'Kỳ này', dates: applied(inPeriod) },
        ...(compare ? [{ key: 'previousApplications', label: 'Kỳ trước', dates: applied(inPrevious), previous: true }] : []),
      ]),
      hired: timeChart('Số đơn đã tuyển', period, [{ key: 'hired', label: 'Đã tuyển', dates: hired }]),
    },
    breakdowns: {
      funnel: {
        ...barChart('Phễu toàn hệ thống', 'Bước', [
          ['Ứng tuyển', steps.applied],
          ['Xem xét', steps.reviewing],
          ['Phỏng vấn', steps.interviewing],
          ['Đề nghị', steps.offered],
          ['Đã tuyển', steps.hired],
          ['Rời khỏi: Từ chối', steps.rejected],
          ['Rời khỏi: Rút', steps.withdrawn],
          ['Rời khỏi: Từ chối đề nghị', steps.offerDeclined],
        ]),
        funnel: toFunnel(steps),
        note: FUNNEL_NOTE,
      },
    },
    hireRateWarning: HIRE_RATE_WARNING,
    definitions: {
      applications: APPLICATION_DEFINITIONS.total,
      hired: APPLICATION_DEFINITIONS.hired,
      hireRate: 'Số đơn nộp trong kỳ đã đạt Đã tuyển / Tổng số đơn nộp trong kỳ.',
      funnel: APPLICATION_DEFINITIONS.funnel,
    },
  };
};

// ---------------- An toàn ----------------

/** Biểu đồ chồng tối đa 5 màu: 4 lý do nhiều nhất + "Lý do khác" */
const MAX_REASONS = 4;

const safetyTab = async (period) => {
  const range = { gte: period.start, lt: period.end };
  const [reports, resolved, locks] = await Promise.all([
    prisma.report.findMany({ where: { createdAt: range }, select: { createdAt: true, reasonType: { select: { id: true, name: true } } } }),
    prisma.report.findMany({
      where: { status: { in: ['RESOLVED', 'REJECTED'] }, handledAt: range },
      select: { createdAt: true, handledAt: true, resolution: true },
    }),
    prisma.accountStatusHistory.findMany({ where: { toStatus: 'LOCKED', createdAt: range }, select: { createdAt: true } }),
  ]);
  const nameOf = (r) => r.reasonType?.name ?? 'Khác';
  const ranked = topCounts(reports.map(nameOf), (name) => name, Infinity).map(([name]) => name);
  // Đúng 5 lý do thì hiện đủ cả 5
  const shown = ranked.length <= MAX_REASONS + 1 ? ranked : ranked.slice(0, MAX_REASONS);
  const columns = shown.map((name, i) => ({ key: `reason${i + 1}`, label: name, dates: reports.filter((r) => nameOf(r) === name).map((r) => r.createdAt) }));
  if (ranked.length > shown.length) {
    columns.push({ key: 'others', label: 'Lý do khác', dates: reports.filter((r) => !shown.includes(nameOf(r))).map((r) => r.createdAt) });
  }
  const hours = resolved.map((r) => (r.handledAt - r.createdAt) / HOUR);

  return {
    cards: [
      card('reports', 'Báo cáo mới', reports.length),
      card('meanHours', 'Thời gian xử lý trung bình', mean(hours), undefined, 'hours'),
      card('medianHours', 'Thời gian xử lý trung vị', median(hours), undefined, 'hours'),
      card('locked', 'Tài khoản bị khoá', locks.length),
    ],
    series: {
      byReason: timeChart('Báo cáo theo lý do', period, columns),
      locked: timeChart('Tài khoản bị khoá', period, [{ key: 'locked', label: 'Tài khoản bị khoá', dates: locks.map((l) => l.createdAt) }]),
    },
    breakdowns: {
      resolutions: barChart(
        'Kết luận báo cáo',
        'Kết luận',
        topCounts(
          resolved.map((r) => RESOLUTION_TO_API[r.resolution] ?? 'other'),
          (key) => REPORT_RESOLUTIONS[key]?.label ?? 'Khác',
        ),
      ),
    },
    definitions: {
      reports: 'Số báo cáo vi phạm được gửi trong kỳ.',
      meanHours: 'Tổng thời gian từ lúc gửi tới lúc kết luận / Số báo cáo được kết luận trong kỳ.',
      medianHours: 'Một nửa số báo cáo được kết luận trong kỳ có thời gian xử lý ngắn hơn mức này. Ít bị ảnh hưởng bởi vài báo cáo kéo dài.',
      locked: 'Số lượt khoá tài khoản trong kỳ.',
      byReason: 'Số báo cáo gửi trong kỳ theo lý do. Khi có nhiều hơn 5 lý do, các lý do ít gặp gộp vào "Lý do khác".',
      resolutions: 'Số báo cáo được kết luận trong kỳ theo từng kết luận.',
    },
  };
};

// ---------------- API ----------------

const TABS = { users: usersTab, jobs: jobsTab, applications: applicationsTab, safety: safetyTab };

/** GET /admin/stats/:tab?from=&to=&groupBy=&compare=&locationLevel= */
export const stats = async (tab, query = {}) => {
  if (!Object.hasOwn(TABS, tab)) throw notFound('Không có mục thống kê này');
  const period = parsePeriod(query);
  const compare = toBool(query.compare) && tab !== 'safety';
  return { period: presentPeriod(period, compare), ...(await TABS[tab](period, compare, query)) };
};

/** GET /admin/stats/:tab/export.csv?chart=&... — đúng dữ liệu biểu đồ đang hiện */
export const exportCsv = async (tab, query = {}) => {
  const data = await stats(tab, query);
  const charts = { ...data.series, ...data.breakdowns };
  const chart = Object.hasOwn(charts, query.chart ?? '') ? charts[query.chart] : null;
  if (!chart) throw notFound('Không có biểu đồ này');
  return toCsv(
    [chart.xLabel, ...chart.columns.map((c) => c.label)],
    chart.data.map((row) => [row[chart.xKey], ...chart.columns.map((c) => row[c.key])]),
  );
};
