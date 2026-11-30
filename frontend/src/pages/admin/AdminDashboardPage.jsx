import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getAdminDashboard } from '../../api/statsApi';
import BarChart from '../../components/charts/BarChart';
import LineChart from '../../components/charts/LineChart';
import StatCard from '../../components/charts/StatCard';
import LoadError from '../../components/common/LoadError';
import PageHeader from '../../components/common/PageHeader';
import SkeletonBlocks from '../../components/common/SkeletonBlocks';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import usePolling from '../../hooks/usePolling';
import vi from '../../i18n/vi';
import { formatDateTime, formatNumber, formatPeriod, formatTime, formatWaiting } from '../../utils/format';
import { setQueueCounts } from '../../utils/queueCounts';
import './AdminDashboard.css';

const t = vi.adminDashboard;
const REFRESH_MS = 60_000;
const OLD_HOURS = 48;
const RANGES = ['7', '30', '90'];
const QUEUES = [
  { key: 'verificationsPending', icon: 'bi-patch-check', to: () => '/admin/xac-minh' },
  // Chỉ còn bản sửa chờ duyệt → mở thẳng tab bản sửa
  { key: 'jobsPending', icon: 'bi-shield-check', to: (q) => `/admin/kiem-duyet-tin${!q.newJobs && q.revisions ? '?muc=ban-sua' : ''}` },
  // Mọi báo cáo đang mở đã có người nhận → mở tab Đang xem xét (tất cả)
  { key: 'reportsOpen', icon: 'bi-flag', to: (q) => `/admin/bao-cao${!q.pending && q.count ? '?muc=dang-xem-xet&pham-vi=tat-ca' : ''}` },
  { key: 'verificationsResubmitted', icon: 'bi-arrow-repeat', to: () => '/admin/xac-minh' },
];

function QueueCard({ queue, icon, label, to }) {
  let tone = '';
  if (queue.severe > 0) tone = 'danger';
  else if (queue.count > 0 && queue.oldestHours >= OLD_HOURS) tone = 'warning';
  return (
    <div className={`card h-100 queue-card ${tone ? `border-${tone}` : ''}`} data-tone={tone || 'none'}>
      <div className="card-body d-flex flex-column gap-1">
        <h3 className="h6 mb-0">
          <i className={`bi ${icon} me-1`} aria-hidden="true" />
          {label}
        </h3>
        <div className="queue-count">{formatNumber(queue.count)}</div>
        {queue.revisions !== undefined && queue.count > 0 && <div className="small text-body-secondary">{t.jobsDetail(queue.newJobs, queue.revisions)}</div>}
        {queue.severe > 0 && (
          <div className="small fw-semibold text-danger-emphasis">
            <i className="bi bi-exclamation-triangle-fill me-1" aria-hidden="true" />
            {t.severe(queue.severe)}
          </div>
        )}
        <div className={`small ${tone === 'warning' ? 'fw-semibold text-warning-emphasis' : 'text-body-secondary'}`}>
          {queue.count > 0 ? t.oldest(formatWaiting(queue.oldestHours)) : t.none}
        </div>
        <Link
          to={to}
          className={`btn btn-sm mt-auto align-self-start ${queue.count > 0 ? 'btn-primary' : 'btn-outline-secondary'}`}
          aria-label={t.handleOf(label)}
        >
          {t.handle}
        </Link>
      </div>
    </div>
  );
}

/** /admin — Tổng quan: việc cần xử lý, số liệu, biểu đồ, kiểm duyệt gần đây */
export default function AdminDashboardPage() {
  useDocumentTitle(t.title);
  const [searchParams, setSearchParams] = useSearchParams();
  const range = RANGES.includes(searchParams.get('ngay')) ? searchParams.get('ngay') : '30';
  const { data, loading, error, reload } = useFetch(() => getAdminDashboard(range), [range]);
  usePolling(reload, REFRESH_MS);

  // Badge thanh bên dùng đúng số vừa tải
  useEffect(() => {
    if (data) setQueueCounts(data.queueCounts);
  }, [data]);

  const refreshButton = (
    <div className="d-flex align-items-center gap-2">
      <span className="small text-body-secondary" role="status">
        {error && data ? t.refreshError : data && t.updatedAt(formatTime(data.updatedAt))}
      </span>
      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={reload} disabled={loading}>
        {loading ? (
          <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
        ) : (
          <i className="bi bi-arrow-clockwise me-1" aria-hidden="true" />
        )}
        {t.refresh}
      </button>
    </div>
  );

  if (!data) {
    return (
      <>
        <PageHeader title={t.title} />
        {error ? <LoadError message={t.loadError} onRetry={reload} /> : <SkeletonBlocks heights={[170, 260, 280]} />}
      </>
    );
  }

  const { queues, stats, series } = data;
  return (
    <>
      <PageHeader title={t.title} actions={refreshButton} />

      <section className="mb-4" aria-labelledby="dash-todo">
        <h2 id="dash-todo" className="h5 fw-bold">
          {t.todo}
        </h2>
        <div className="row row-cols-1 row-cols-sm-2 row-cols-xl-4 g-3">
          {QUEUES.map(({ key, icon, to }) => (
            <div className="col" key={key}>
              <QueueCard queue={queues[key]} icon={icon} label={t.queues[key]} to={to(queues[key])} />
            </div>
          ))}
        </div>
      </section>

      <section className="mb-4" aria-labelledby="dash-stats">
        <h2 id="dash-stats" className="h5 fw-bold">
          {t.stats}
        </h2>
        <div className="row row-cols-2 row-cols-xl-4 g-3">
          {stats.map((s) => (
            <div className="col" key={s.key}>
              <StatCard
                label={s.label}
                value={formatNumber(s.value)}
                delta={s.deltaPct}
                deltaText={t.deltaText}
                note={t.noDelta(formatNumber(s.recent))}
                spark={s.spark}
                to={s.url}
              />
            </div>
          ))}
        </div>
        <p className="small text-body-secondary mt-2 mb-0">{data.statsNote}</p>
      </section>

      <section className="mb-4" aria-labelledby="dash-charts">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
          <h2 id="dash-charts" className="h5 fw-bold mb-0 me-auto">
            {t.charts}
          </h2>
          <div className="btn-group btn-group-sm" role="group" aria-label={t.range}>
            {RANGES.map((n) => (
              <button
                key={n}
                type="button"
                className={`btn ${range === n ? 'btn-primary' : 'btn-outline-primary'}`}
                aria-pressed={range === n}
                onClick={() => setSearchParams(n === '30' ? {} : { ngay: n }, { replace: true })}
              >
                {t.ranges(n)}
              </button>
            ))}
          </div>
        </div>
        <div className={`row g-3 ${loading ? 'opacity-75' : ''}`}>
          <div className="col-xl-6">
            <div className="card h-100">
              <div className="card-body">
                <h3 className="h6 fw-bold">{t.applicationsChart}</h3>
                <LineChart
                  data={series.applicationsDaily}
                  xKey="date"
                  series={[
                    { key: 'applications', label: t.applications },
                    { key: 'hired', label: t.hired, colorVar: '--bs-success' },
                  ]}
                  formatX={(v) => formatPeriod(v)}
                  ariaLabel={t.applicationsChart}
                />
              </div>
            </div>
          </div>
          <div className="col-xl-6">
            <div className="card h-100">
              <div className="card-body">
                <h3 className="h6 fw-bold">{t.jobsChart}</h3>
                <BarChart
                  data={series.jobsApprovedDaily}
                  xKey="date"
                  series={[{ key: 'count', label: t.approved }]}
                  formatX={(v) => formatPeriod(v)}
                  ariaLabel={t.jobsChart}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="row g-3">
        <div className="col-xl-8">
          <section className="card h-100" aria-labelledby="dash-recent">
            <div className="card-body pb-0 d-flex align-items-center">
              <h2 id="dash-recent" className="h6 fw-bold mb-3 me-auto">
                {t.recent}
              </h2>
              <Link to="/admin/nhat-ky?vai-tro=admin" className="small mb-3">
                {t.viewAudit}
              </Link>
            </div>
            {data.recentModeration.length ? (
              <div className="table-responsive" tabIndex={0} role="region" aria-labelledby="dash-recent">
                <table className="table table-sm mb-0">
                  <thead>
                    <tr>
                      <th scope="col">{vi.audit.columns.time}</th>
                      <th scope="col">{vi.audit.columns.action}</th>
                      <th scope="col">{vi.audit.columns.entity}</th>
                      <th scope="col">{vi.audit.columns.actor}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentModeration.map((entry) => (
                      <tr key={entry.id}>
                        <td className="small text-nowrap">{formatDateTime(entry.occurredAt)}</td>
                        <td>{entry.actionLabel}</td>
                        <td className="text-break">{entry.entity.url ? <Link to={entry.entity.url}>{entry.entity.label}</Link> : entry.entity.label}</td>
                        <td>{entry.actor?.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-body-secondary px-3">{t.recentEmpty}</p>
            )}
          </section>
        </div>
        <div className="col-xl-4">
          <section className="card h-100" aria-labelledby="dash-workload">
            <div className="card-body">
              <h2 id="dash-workload" className="h6 fw-bold">
                {t.workload}
              </h2>
              {data.adminWorkload.length ? (
                <table className="table table-sm mb-0">
                  <thead>
                    <tr>
                      <th scope="col">{t.admin}</th>
                      <th scope="col" className="text-end">
                        {t.openReports}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.adminWorkload.map((row) => (
                      <tr key={row.admin?.id ?? 'none'}>
                        <th scope="row" className="fw-normal">
                          {row.admin?.name ?? t.unassigned}
                        </th>
                        <td className="text-end fw-semibold">{formatNumber(row.openReports)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-body-secondary mb-0">{t.workloadEmpty}</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
