import { Link, useSearchParams } from 'react-router-dom';
import { exportAdminStats, getAdminStats } from '../../../api/statsApi';
import BarChart from '../../../components/charts/BarChart';
import ChartCard from '../../../components/charts/ChartCard';
import { PREVIOUS_COLOR } from '../../../components/charts/chartUtils';
import DateRangePicker from '../../../components/charts/DateRangePicker';
import FunnelBars from '../../../components/charts/FunnelBars';
import LineChart from '../../../components/charts/LineChart';
import StackedBar from '../../../components/charts/StackedBar';
import StatCard from '../../../components/charts/StatCard';
import useStatsRange from '../../../components/charts/useStatsRange';
import LoadError from '../../../components/common/LoadError';
import PageHeader from '../../../components/common/PageHeader';
import SkeletonBlocks from '../../../components/common/SkeletonBlocks';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import vi from '../../../i18n/vi';
import { formatHours, formatNumber, formatPercent, formatPeriod } from '../../../utils/format';
import { deltaOf } from '../../../utils/stats';

const t = vi.stats;
const FORMATTERS = { number: formatNumber, percent: formatPercent, hours: formatHours };
const GOOD_WHEN_UP = { newUsers: true, verifiedEmployers: true, verifiedRate: true, approved: true, created: true, applications: true, hired: true, hireRate: true };

/** Mỗi mục: slug trên URL (?tab=), khoá API và các biểu đồ theo thứ tự hiển thị */
const TABS = [
  {
    slug: '',
    api: 'users',
    charts: [
      { key: 'newAccounts', type: StackedBar, wide: true },
      { key: 'verifiedEmployers', type: BarChart, wide: true },
    ],
  },
  {
    slug: 'tin',
    api: 'jobs',
    charts: [
      { key: 'byStatus', type: BarChart, layout: 'horizontal' },
      { key: 'approved', type: BarChart },
      { key: 'topIndustries', type: BarChart, layout: 'horizontal' },
      { key: 'topLocations', type: BarChart, layout: 'horizontal', locationToggle: true },
    ],
  },
  {
    slug: 'ung-tuyen',
    api: 'applications',
    charts: [
      { key: 'applications', type: LineChart, wide: true },
      { key: 'hired', type: BarChart, wide: true },
      { key: 'funnel', type: FunnelBars, wide: true },
    ],
  },
  {
    slug: 'an-toan',
    api: 'safety',
    charts: [
      { key: 'byReason', type: StackedBar, wide: true },
      { key: 'resolutions', type: BarChart, layout: 'horizontal' },
      { key: 'locked', type: BarChart },
    ],
  },
];

function LocationToggle({ level, onChange }) {
  return (
    <div className="btn-group btn-group-sm" role="group" aria-label={t.locationLevel}>
      {Object.entries(t.locationLevels).map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={`btn ${level === key ? 'btn-primary' : 'btn-outline-primary'}`}
          aria-pressed={level === key}
          onClick={() => onChange(key === 'district' ? 'phuong-xa' : '')}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Một biểu đồ của tab: dữ liệu biểu đồ, bảng và CSV cùng một nguồn */
function StatsChart({ config, chart, title, period, tableView }) {
  const { type: Chart, key, layout } = config;
  if (key === 'funnel' && !tableView) return <FunnelBars funnel={chart.funnel} note={chart.note} ariaLabel={title} />;
  const Plot = key === 'funnel' ? BarChart : Chart;
  return (
    <Plot
      data={chart.data}
      xKey={chart.xKey}
      xLabel={chart.xLabel}
      series={chart.columns.map((c) => ({ key: c.key, label: c.label, ...(c.previous && { dashed: true, colorVar: PREVIOUS_COLOR }) }))}
      formatX={chart.xKey === 'period' ? (v) => formatPeriod(v, period.groupBy) : undefined}
      ariaLabel={title}
      tableView={tableView}
      {...(layout && { layout })}
    />
  );
}

/** /admin/thong-ke — 4 mục dùng chung khoảng thời gian */
export default function AdminStatsPage() {
  useDocumentTitle(t.adminTitle);
  const [searchParams] = useSearchParams();
  const range = useStatsRange();
  const tab = TABS.find((x) => x.slug === (searchParams.get('tab') ?? '')) ?? TABS[0];
  const level = searchParams.get('khu-vuc') === 'phuong-xa' ? 'district' : 'province';
  const params = { ...range.params, ...(tab.api === 'jobs' && { locationLevel: level }) };
  const { data: raw, loading, error, reload } = useFetch(
    () => getAdminStats(tab.api, params).then((data) => ({ ...data, forTab: tab.api })),
    [tab.api, JSON.stringify(params)],
  );
  const data = raw?.forTab === tab.api ? raw : null;
  const allowCompare = tab.api !== 'safety';

  // Đổi mục giữ nguyên khoảng thời gian
  const tabLink = (slug) => {
    const next = new URLSearchParams(searchParams);
    next.delete('tab');
    if (slug) next.set('tab', slug);
    return `/admin/thong-ke${next.size ? `?${next}` : ''}`;
  };

  let body;
  if (error) {
    body = <LoadError message={t.loadError} onRetry={reload} />;
  } else if (!data) {
    body = <SkeletonBlocks heights={[110, 300, 300]} />;
  } else {
    const charts = { ...data.series, ...data.breakdowns };
    body = (
      <div className={`d-grid gap-3 ${loading ? 'opacity-75' : ''}`}>
        <div className="row row-cols-2 row-cols-lg-3 row-cols-xxl-4 g-3">
          {data.cards.map((c) => (
            <div className="col" key={c.key}>
              <StatCard
                label={c.label}
                value={FORMATTERS[c.unit](c.value)}
                delta={c.previous === undefined ? undefined : deltaOf(c.value, c.previous)}
                note={c.previous === undefined ? undefined : vi.charts.noPrevious}
                goodWhenUp={GOOD_WHEN_UP[c.key]}
                info={data.definitions[c.key]}
                footer={
                  c.key === 'hireRate' && (
                    <>
                      <span className="small text-body-secondary">
                        {t.formula}: {data.definitions.hireRate}
                      </span>
                      <span className="small text-warning-emphasis">
                        <i className="bi bi-exclamation-triangle me-1" aria-hidden="true" />
                        {data.hireRateWarning}
                      </span>
                    </>
                  )
                }
              />
            </div>
          ))}
        </div>
        <div className="row g-3">
          {tab.charts.map((config) => {
            const chart = charts[config.key];
            return (
              <div className={config.wide ? 'col-12' : 'col-xl-6'} key={config.key}>
                <ChartCard
                  title={chart.title}
                  info={data.definitions[config.key]}
                  onExport={() => exportAdminStats(tab.api, config.key, params)}
                  controls={config.locationToggle && <LocationToggle level={level} onChange={(value) => range.update({ 'khu-vuc': value })} />}
                >
                  {(tableView) => <StatsChart config={config} chart={chart} title={chart.title} period={data.period} tableView={tableView} />}
                </ChartCard>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <>
      <PageHeader title={t.adminTitle} />
      <ul className="nav nav-tabs flex-nowrap overflow-auto mb-3">
        {TABS.map((x) => (
          <li className="nav-item" key={x.api}>
            <Link to={tabLink(x.slug)} className={`nav-link text-nowrap ${x === tab ? 'active' : ''}`} aria-current={x === tab ? 'page' : undefined}>
              {t.tabs[x.api]}
            </Link>
          </li>
        ))}
      </ul>
      <DateRangePicker range={range} period={data?.period} allowCompare={allowCompare}>
        {!allowCompare && <span className="small text-body-secondary mb-1">{t.noCompare}</span>}
      </DateRangePicker>
      {body}
    </>
  );
}
