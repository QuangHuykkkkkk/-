import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as adminApi from '../../api/adminApi';
import ColumnChart from '../../components/admin/ColumnChart';
import RankedBars from '../../components/admin/RankedBars';
import StatTile from '../../components/admin/StatTile';
import PageHeader from '../../components/common/PageHeader';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import ApiErrorAlert from '../auth/ApiErrorAlert';

const t = vi.admin.stats;
const RANGES = [7, 30, 90];
const SERIES = ['users', 'jobs', 'verifications', 'reports'];

/** Admin: thống kê xu hướng và chất lượng kiểm duyệt. */
export default function AdminStatsPage() {
  useDocumentTitle(t.title);
  const rangeId = useId();
  const [searchParams, setSearchParams] = useSearchParams();
  const days = RANGES.includes(Number(searchParams.get('ngay'))) ? Number(searchParams.get('ngay')) : 30;
  const [trend, setTrend] = useState(null);
  const [breakdown, setBreakdown] = useState(null);
  const [error, setError] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    adminApi
      .getTimeseries(days)
      .then((data) => active && setTrend(data))
      .catch((e) => active && setError(e));
    return () => {
      active = false;
    };
  }, [days, reload]);

  useEffect(() => {
    adminApi.getBreakdown().then(setBreakdown).catch(setError);
  }, [reload]);

  const series = (key) => trend.series.map((d) => ({ date: d.date, value: d[key] }));
  const total = (key) => trend.series.reduce((sum, d) => sum + d[key], 0);

  return (
    <>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        actions={
          <div className="d-flex align-items-center gap-2">
            <label htmlFor={rangeId} className="small text-body-secondary text-nowrap">
              {t.range}
            </label>
            <select
              id={rangeId}
              className="form-select form-select-sm"
              value={days}
              onChange={(e) => setSearchParams(Number(e.target.value) === 30 ? {} : { ngay: e.target.value })}
            >
              {RANGES.map((d) => (
                <option key={d} value={d}>
                  {t.ranges[d]}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {error && <ApiErrorAlert error={error} onRetry={() => setReload((n) => n + 1)} />}

      <section className="card mb-4">
        <div className="card-body">
          {!trend ? (
            <div className="d-flex align-items-center gap-2 text-body-secondary py-4">
              <span className="spinner-border spinner-border-sm" aria-hidden="true" />
              {vi.common.loading}
            </div>
          ) : (
            <div className="row g-4">
              {SERIES.map((key) => (
                <div className="col-md-6" key={key}>
                  <ColumnChart title={t.series[key]} data={series(key)} summary={t.total(total(key))} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {breakdown && (
        <>
          <div className="row row-cols-1 row-cols-md-2 g-3 mb-4">
            <div className="col">
              <StatTile
                label={t.approvalRate}
                value={breakdown.verification.approvalRate === null ? '—' : `${breakdown.verification.approvalRate}%`}
                icon="bi-patch-check"
                hint={t.approvalDetail(breakdown.verification.approved, breakdown.verification.rejected)}
              />
            </div>
            <div className="col">
              <StatTile
                label={t.autoRate}
                value={breakdown.moderation.autoRate === null ? '—' : `${breakdown.moderation.autoRate}%`}
                icon="bi-lightning-charge"
                hint={t.autoDetail(breakdown.moderation.auto, breakdown.moderation.manual)}
              />
            </div>
          </div>

          <div className="row g-4">
            <div className="col-lg-4">
              <section className="card h-100">
                <div className="card-body">
                  <h2 className="h6 fw-semibold mb-3">{t.byIndustry}</h2>
                  <RankedBars items={breakdown.openJobsByIndustry.map((i) => ({ key: i.id, label: i.name, value: i.count }))} />
                </div>
              </section>
            </div>
            <div className="col-lg-4">
              <section className="card h-100">
                <div className="card-body">
                  <h2 className="h6 fw-semibold mb-3">{t.byProvince}</h2>
                  <RankedBars items={breakdown.openJobsByProvince.map((i) => ({ key: i.id, label: i.name, value: i.count }))} limit={10} />
                </div>
              </section>
            </div>
            <div className="col-lg-4">
              <section className="card h-100">
                <div className="card-body">
                  <h2 className="h6 fw-semibold mb-3">{t.reasons}</h2>
                  <RankedBars
                    items={Object.entries(breakdown.reportsByReason)
                      .map(([key, value]) => ({ key, label: vi.admin.reports.reasons[key] ?? key, value }))
                      .sort((a, b) => b.value - a.value)}
                  />
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </>
  );
}
