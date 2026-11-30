import { useId, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { exportEmployerStats, getEmployerStats } from '../../../api/statsApi';
import ChartCard from '../../../components/charts/ChartCard';
import { PREVIOUS_COLOR } from '../../../components/charts/chartUtils';
import DateRangePicker from '../../../components/charts/DateRangePicker';
import FunnelBars from '../../../components/charts/FunnelBars';
import InfoPopover from '../../../components/charts/InfoPopover';
import LineChart from '../../../components/charts/LineChart';
import StatCard from '../../../components/charts/StatCard';
import useStatsRange from '../../../components/charts/useStatsRange';
import EmptyState from '../../../components/common/EmptyState';
import LoadError from '../../../components/common/LoadError';
import PageHeader from '../../../components/common/PageHeader';
import SkeletonBlocks from '../../../components/common/SkeletonBlocks';
import StatusBadge from '../../../components/common/StatusBadge';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import vi from '../../../i18n/vi';
import { formatHours, formatNumber, formatPercent, formatPeriod } from '../../../utils/format';
import { deltaOf } from '../../../utils/stats';

const t = vi.stats;
const FORMATTERS = { avgFirstResponseHours: formatHours, offerAcceptRate: formatPercent };
/** Thẻ mà tăng là tốt / xấu; các thẻ còn lại không tô màu */
const GOOD_WHEN_UP = { total: true, hired: true, offerAcceptRate: true, avgFirstResponseHours: false };
const NUMERIC = ['total', 'interviewing', 'offered', 'hired', 'hireRate'];

/** Bảng theo tin: sắp xếp tại chỗ, bấm tên tin để lọc cả trang */
function JobTable({ rows, jobId, onPick, definitions }) {
  const [sort, setSort] = useState({ key: 'total', desc: true });
  const sorted = useMemo(() => {
    const dir = sort.desc ? -1 : 1;
    return [...rows].sort((a, b) => {
      const x = a[sort.key];
      const y = b[sort.key];
      if (NUMERIC.includes(sort.key)) return ((x ?? -1) - (y ?? -1)) * dir || b.jobId - a.jobId;
      const label = (row, value) => (sort.key === 'status' ? vi.status.job[row.status] : value);
      return label(a, x).localeCompare(label(b, y), 'vi') * dir;
    });
  }, [rows, sort]);
  const info = { hired: definitions.byJobHired, hireRate: definitions.hireRate };

  return (
    <div className="table-responsive" tabIndex={0} role="region" aria-label={t.byJob}>
      <table className="table table-hover align-middle mb-0">
        <thead>
          <tr>
            {Object.entries(t.columns).map(([key, label]) => {
              const active = sort.key === key;
              let ariaSort = 'none';
              if (active) ariaSort = sort.desc ? 'descending' : 'ascending';
              return (
                <th key={key} scope="col" aria-sort={ariaSort} className={`text-nowrap ${NUMERIC.includes(key) ? 'text-end' : ''}`}>
                  <button
                    type="button"
                    className="btn btn-link p-0 fw-bold text-body text-decoration-none"
                    onClick={() => setSort({ key, desc: active ? !sort.desc : NUMERIC.includes(key) })}
                  >
                    {label}
                    <i
                      className={`bi ms-1 ${active ? (sort.desc ? 'bi-arrow-down' : 'bi-arrow-up') : 'bi-arrow-down-up text-body-secondary'}`}
                      aria-hidden="true"
                    />
                  </button>
                  <InfoPopover title={label} text={info[key]} />
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((job) => (
            <tr key={job.jobId} className={job.jobId === jobId ? 'table-active' : undefined}>
              <td style={{ minWidth: 180 }}>
                <button
                  type="button"
                  className="btn btn-link p-0 text-start"
                  aria-pressed={job.jobId === jobId}
                  aria-label={t.filterJob(job.title)}
                  onClick={() => onPick(job.jobId === jobId ? '' : String(job.jobId))}
                >
                  {job.title}
                </button>
              </td>
              <td>
                <StatusBadge domain="job" status={job.status} audience="employer" />
              </td>
              <td className="text-end num">{formatNumber(job.total)}</td>
              <td className="text-end num">{formatNumber(job.interviewing)}</td>
              <td className="text-end num">{formatNumber(job.offered)}</td>
              <td className="text-end num">
                {formatNumber(job.hired)}/{formatNumber(job.headcount)}
              </td>
              <td className="text-end num">{formatPercent(job.hireRate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** /ntd/thong-ke — chỉ thống kê tuyển dụng, kết thúc ở "Đã tuyển" */
export default function EmployerStatsPage() {
  useDocumentTitle(t.employerTitle);
  const id = useId();
  const [searchParams] = useSearchParams();
  const range = useStatsRange();
  const job = /^\d+$/.test(searchParams.get('tin') ?? '') ? searchParams.get('tin') : '';
  const params = { ...range.params, ...(job && { jobId: job }) };
  const { data, loading, error, reload } = useFetch(() => getEmployerStats(params), [JSON.stringify(params)]);
  const pickJob = (value) => range.update({ tin: value });

  let body;
  if (error) {
    body = <LoadError message={error.status === 0 ? t.loadError : error.message || t.loadError} onRetry={reload} />;
  } else if (!data) {
    body = <SkeletonBlocks heights={[200, 260, 260]} />;
  } else if (!data.jobOptions.length) {
    body = (
      <div className="card">
        <EmptyState icon="bi-bar-chart" title={t.noJobs} description={t.noJobsText} />
      </div>
    );
  } else {
    const { cards, previous, definitions, period } = data;
    const formatX = (v) => formatPeriod(v, period.groupBy);
    body = (
      <div className={`d-grid gap-3 ${loading ? 'opacity-75' : ''}`}>
        <section aria-labelledby={`${id}-cards`}>
          <h2 id={`${id}-cards`} className="visually-hidden">
            {t.cardsTitle}
          </h2>
          <div className="row row-cols-2 row-cols-md-3 g-3">
            {Object.entries(t.cards).map(([key, label]) => (
              <div className="col" key={key}>
                <StatCard
                  label={label}
                  value={(FORMATTERS[key] ?? formatNumber)(cards[key])}
                  delta={previous ? deltaOf(cards[key], previous[key]) : undefined}
                  note={previous ? vi.charts.noPrevious : undefined}
                  goodWhenUp={GOOD_WHEN_UP[key]}
                  info={definitions[key]}
                />
              </div>
            ))}
          </div>
        </section>

        <ChartCard title={t.funnel} info={definitions.funnel} allowTable={false}>
          {() => <FunnelBars funnel={data.funnel} note={data.funnelNote} ariaLabel={t.funnel} />}
        </ChartCard>

        <ChartCard title={t.applicationsChart} info={definitions.total}>
          {(tableView) => (
            <LineChart
              data={data.series}
              xKey="period"
              series={[
                { key: 'applications', label: previous ? t.current : t.cards.total },
                ...(previous ? [{ key: 'previousApplications', label: t.previous, colorVar: PREVIOUS_COLOR, dashed: true }] : []),
              ]}
              formatX={formatX}
              ariaLabel={t.applicationsChart}
              tableView={tableView}
            />
          )}
        </ChartCard>

        <ChartCard title={t.byJob} info={definitions.byJob} allowTable={false} onExport={() => exportEmployerStats(params)}>
          {() => (
            <>
              <p className="small text-body-secondary">{t.byJobHint}</p>
              <JobTable rows={data.byJob} jobId={data.jobId} onPick={pickJob} definitions={definitions} />
            </>
          )}
        </ChartCard>
      </div>
    );
  }

  return (
    <>
      <PageHeader title={t.employerTitle} subtitle={t.employerSubtitle} />
      <DateRangePicker range={range} period={data?.period}>
        <div className="d-flex align-items-center gap-2 mw-100">
          <label htmlFor={`${id}-job`} className="small text-body-secondary text-nowrap">
            {t.scope}
          </label>
          <select id={`${id}-job`} className="form-select form-select-sm" style={{ maxWidth: 260 }} value={job} onChange={(e) => pickJob(e.target.value)}>
            <option value="">{t.allJobs}</option>
            {(data?.jobOptions ?? []).map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </select>
        </div>
      </DateRangePicker>
      {body}
    </>
  );
}
