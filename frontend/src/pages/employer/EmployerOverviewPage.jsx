import { useId } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getEmployerDashboard } from '../../api/dashboardApi';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import useAuth from '../../hooks/useAuth';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import vi from '../../i18n/vi';
import { formatDate, formatPercent, formatTime } from '../../utils/format';
import { resultTarget } from './interviews/interviewShapes';
import useInterviewManager from './interviews/useInterviewManager';
import './EmployerOverview.css';

const t = vi.employerDashboard;
const ov = vi.employerOverview;

/** Banner xác minh (giữ như Đợt 1): chỉ hiện khi chưa xác minh */
const BANNER = {
  not_submitted: { className: 'alert-primary', icon: 'bi-shield-exclamation', action: ov.startVerification },
  pending: { className: 'alert-info', icon: 'bi-hourglass-split' },
  needs_more_info: { className: 'alert-warning', icon: 'bi-exclamation-triangle-fill', action: ov.reviewAndFix },
  rejected: { className: 'alert-danger', icon: 'bi-x-octagon-fill', action: ov.reviewAndFix },
};

const TODO_ICONS = {
  new_applications: 'bi-person-plus',
  reschedule_requests: 'bi-calendar2-week',
  interviews_today: 'bi-calendar-event',
  missing_results: 'bi-clipboard-check',
  offers_expiring: 'bi-hourglass-bottom',
  jobs_need_changes: 'bi-pencil-square',
  jobs_expiring: 'bi-clock-history',
};

/**
 * Đường dẫn tới đúng danh sách đã lọc sẵn theo tham số URL của frontend
 * (linkUrl của API dùng tên tham số API nên dựng lại từ `filter`).
 */
const todoLink = (item) => {
  const f = item.filter ?? {};
  switch (item.kind) {
    case 'new_applications':
      return `/ntd/tin/${f.jobId}/ung-vien?nhom=applied&chua-xem=1`;
    case 'reschedule_requests':
    case 'missing_results':
      return '/ntd/lich-phong-van'; // khối "Cần xử lý" ở đầu trang lịch
    case 'interviews_today':
      return `/ntd/lich-phong-van?tu=${f.from}&den=${f.to}`;
    case 'offers_expiring':
      return '/ntd/de-nghi';
    case 'jobs_need_changes':
      return '/ntd/tin?trang_thai=changes_requested';
    case 'jobs_expiring':
      return '/ntd/tin?trang_thai=open&sap_xep=han_nop';
    default:
      return item.linkUrl;
  }
};

function TodoList({ data }) {
  if (!data.todo.length) {
    return (
      <div className="list-group-item d-flex align-items-center gap-2 text-body-secondary">
        <i className="bi bi-check2-circle text-success fs-5" aria-hidden="true" />
        {data.emptyTodoMessage ?? t.todoEmpty}
      </div>
    );
  }
  return data.todo.map((item) => (
    <div key={`${item.kind}-${item.filter?.jobId ?? ''}`} className="list-group-item d-flex align-items-center gap-3 todo-row">
      <span className="todo-icon badge-soft badge-soft-warning" aria-hidden="true">
        <i className={`bi ${TODO_ICONS[item.kind] ?? 'bi-bell'}`} />
      </span>
      <span className="todo-count fw-bold">{item.count}</span>
      <span className="flex-grow-1 min-w-0">{item.label}</span>
      <Link to={todoLink(item)} className="btn btn-sm btn-outline-primary text-nowrap" aria-label={t.goTo(item.label)}>
        {t.go} <i className="bi bi-arrow-right" aria-hidden="true" />
      </Link>
    </div>
  ));
}

function Schedule({ items, manager }) {
  if (!items.length) return <p className="text-body-secondary small mb-0 p-3">{t.noSchedule}</p>;
  return ['today', 'tomorrow'].map((day) => {
    const list = items.filter((i) => i.day === day);
    if (!list.length) return null;
    return (
      <div key={day}>
        <div className="px-3 pt-2 pb-1 small fw-bold text-uppercase text-body-secondary">{t[day]}</div>
        <ul className="list-group list-group-flush">
          {list.map((iv) => (
            <li key={iv.id} className="list-group-item d-flex flex-wrap align-items-center gap-2">
              <span className="fw-bold schedule-time">
                {formatTime(iv.startsAt)}–{formatTime(iv.endsAt)}
              </span>
              <span className="min-w-0 flex-grow-1">
                <Link to={`/ntd/ung-vien/${iv.applicationId}`} className="fw-semibold text-decoration-none">
                  {iv.candidate.name}
                </Link>
                <span className="small text-body-secondary d-block text-truncate">
                  <i className={`bi ${iv.mode === 'online' ? 'bi-camera-video' : 'bi-geo-alt'} me-1`} aria-hidden="true" />
                  {iv.job.title} · {t.round(iv.roundNo)}
                </span>
              </span>
              <StatusBadge domain="interview" status={iv.status} audience="employer" />
              <span className="d-flex gap-1">
                {iv.needsResult ? (
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => manager.recordResult(resultTarget({ ...iv, allowedActions: ['record_result'] }, iv.candidate.name))}>
                    {t.recordResult}
                  </button>
                ) : (
                  iv.mode === 'online' &&
                  iv.meetingUrl && (
                    <a href={iv.meetingUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline-success">
                      <i className="bi bi-camera-video me-1" aria-hidden="true" />
                      {t.join}
                    </a>
                  )
                )}
                <Link to={`/ntd/ung-vien/${iv.applicationId}`} className="btn btn-sm btn-outline-secondary">
                  {t.profile}
                </Link>
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  });
}

/** Phễu tuyển dụng: 5 thanh ngang vẽ bằng CSS (width theo % so với số đơn ứng tuyển) */
function Funnel({ funnel }) {
  const applied = funnel.steps[0]?.count ?? 0;
  if (!applied) return <p className="text-body-secondary small mb-0">{t.funnelEmpty}</p>;
  return (
    <>
      <ol className="funnel list-unstyled mb-3">
        {funnel.steps.map((s, i) => {
          const width = applied ? Math.max((s.count / applied) * 100, s.count ? 4 : 0) : 0;
          return (
            <li key={s.key} className="funnel-step" aria-label={t.funnelLabel(t.steps[s.key], s.count, s.conversionToNext === null ? null : formatPercent(s.conversionToNext))}>
              <div className="d-flex align-items-baseline gap-2 small mb-1" aria-hidden="true">
                <span className="fw-semibold">{t.steps[s.key]}</span>
                <span className="ms-auto fw-bold">{s.count}</span>
              </div>
              <div className="funnel-track" aria-hidden="true">
                <div className={`funnel-bar funnel-bar-${i}`} style={{ width: `${width}%` }} />
              </div>
              {i < funnel.steps.length - 1 && (
                <div className="funnel-conv small text-body-secondary" aria-hidden="true">
                  <i className="bi bi-arrow-down-short" />
                  {s.conversionToNext === null ? t.conversionNone : t.conversion(formatPercent(s.conversionToNext))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div className="d-flex gap-3 small mb-2">
        <span>
          <span className="badge rounded-pill badge-soft badge-soft-danger">{funnel.rejected}</span> {t.rejected}
        </span>
        <span>
          <span className="badge rounded-pill badge-soft badge-soft-neutral">{funnel.withdrawn}</span> {t.withdrawn}
        </span>
      </div>
      <p className="small text-body-secondary mb-0">
        <i className="bi bi-info-circle me-1" aria-hidden="true" />
        {funnel.note ?? t.funnelNote}
      </p>
    </>
  );
}

function OpenJobs({ jobs }) {
  if (!jobs.length) {
    return (
      <div className="card-body d-flex flex-wrap align-items-center gap-2">
        <span className="text-body-secondary me-auto">{t.jobsEmpty}</span>
        <Link to="/ntd/tin/moi" className="btn btn-sm btn-primary">
          {t.postJob}
        </Link>
      </div>
    );
  }
  return (
    <div className="table-responsive">
      <table className="table align-middle mb-0">
        <thead>
          <tr>
            <th scope="col">{t.columns.title}</th>
            <th scope="col" className="text-center">
              {t.columns.applications}
            </th>
            <th scope="col" className="text-center">
              {t.columns.hired}
            </th>
            <th scope="col">{t.columns.deadline}</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => (
            <tr key={j.id}>
              <td>
                <Link to={`/ntd/tin/${j.id}/ung-vien`} className="fw-semibold text-decoration-none">
                  {j.title}
                </Link>
              </td>
              <td className="text-center text-nowrap">
                {j.newCount > 0 ? (
                  <Link to={`/ntd/tin/${j.id}/ung-vien?nhom=applied&chua-xem=1`} className="fw-bold text-decoration-none" aria-label={t.newApplications(j.newCount)}>
                    {j.newCount}
                  </Link>
                ) : (
                  <span className="text-body-secondary">0</span>
                )}{' '}
                / {j.totalCount}
              </td>
              <td className="text-center text-nowrap">
                {j.hiredCount} / {j.headcount ?? '—'}
              </td>
              <td className="text-nowrap">
                {j.deadline ? (
                  <>
                    {formatDate(j.deadline)}
                    <span className={`d-block small ${j.daysLeft !== null && j.daysLeft <= 3 ? 'text-danger fw-semibold' : 'text-body-secondary'}`}>{t.daysLeft(j.daysLeft)}</span>
                  </>
                ) : (
                  <span className="text-body-secondary">{t.noDeadline}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Tổng quan NTD: /ntd (?tin=<id> chọn tin cho phễu) */
export default function EmployerOverviewPage() {
  const { user } = useAuth();
  const baseId = useId();
  const [params, setParams] = useSearchParams();
  const jobId = params.get('tin') ?? '';
  useDocumentTitle(t.title);
  const { data, error, loading, reload } = useFetch(() => getEmployerDashboard(jobId || undefined), [jobId]);
  const manager = useInterviewManager({ onChanged: reload });
  const name = user?.displayName || user?.email;
  const header = <PageHeader title={t.hello(name)} />;

  if (error && !data) {
    return (
      <>
        {header}
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <span className="me-auto">{t.loadError}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
            {vi.common.retry}
          </button>
        </div>
      </>
    );
  }
  if (!data) {
    return (
      <>
        {header}
        <div className="row g-4 placeholder-glow" aria-busy="true">
          <span className="visually-hidden">{vi.common.loading}</span>
          <div className="col-lg-7">
            <span className="placeholder w-100 rounded d-block mb-3" style={{ height: 220 }} />
            <span className="placeholder w-100 rounded d-block" style={{ height: 160 }} />
          </div>
          <div className="col-lg-5">
            <span className="placeholder w-100 rounded d-block" style={{ height: 400 }} />
          </div>
        </div>
      </>
    );
  }

  const banner = data.showVerificationBanner ? BANNER[data.verificationStatus] : null;

  return (
    <>
      {header}

      {banner && (
        <div className={`alert ${banner.className} d-flex flex-wrap align-items-center gap-3`} role="status">
          <i className={`bi ${banner.icon} fs-4`} aria-hidden="true" />
          <span className="flex-grow-1">{ov.banner[data.verificationStatus]}</span>
          {banner.action && (
            <Link to="/ntd/xac-minh" className="btn btn-sm btn-light border">
              {banner.action}
            </Link>
          )}
        </div>
      )}

      <div className="row g-4">
        <div className="col-lg-7 d-grid gap-4 align-content-start">
          <section className="card" aria-labelledby={`${baseId}-todo`}>
            <div className="card-header bg-body d-flex align-items-center gap-2">
              <h2 id={`${baseId}-todo`} className="h6 fw-bold mb-0 me-auto">
                {t.todoTitle}
              </h2>
              {data.todo.length > 0 && <span className="badge rounded-pill text-bg-warning">{data.todo.reduce((n, x) => n + x.count, 0)}</span>}
            </div>
            <div className="list-group list-group-flush">
              <TodoList data={data} />
            </div>
          </section>

          <section className="card" aria-labelledby={`${baseId}-schedule`}>
            <div className="card-header bg-body d-flex align-items-center gap-2">
              <h2 id={`${baseId}-schedule`} className="h6 fw-bold mb-0 me-auto">
                {t.scheduleTitle}
              </h2>
              <Link to="/ntd/lich-phong-van" className="small">
                {vi.interviewsPage.title}
              </Link>
            </div>
            <Schedule items={data.todayInterviews ?? []} manager={manager} />
          </section>
        </div>

        <div className="col-lg-5">
          <section className={`card ${loading ? 'opacity-75' : ''}`} aria-labelledby={`${baseId}-funnel`}>
            <div className="card-header bg-body">
              <h2 id={`${baseId}-funnel`} className="h6 fw-bold mb-2">
                {t.funnelTitle}
              </h2>
              <label htmlFor={`${baseId}-job`} className="visually-hidden">
                {t.funnelJob}
              </label>
              <select
                id={`${baseId}-job`}
                className="form-select form-select-sm"
                value={jobId}
                onChange={(e) =>
                  setParams((prev) => {
                    const next = new URLSearchParams(prev);
                    if (e.target.value) next.set('tin', e.target.value);
                    else next.delete('tin');
                    return next;
                  })
                }
              >
                <option value="">{t.funnelAll}</option>
                {(data.funnelJobOptions ?? []).map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="card-body" aria-live="polite">
              <Funnel funnel={data.funnel} />
            </div>
          </section>
        </div>

        <div className="col-12">
          <section className="card" aria-labelledby={`${baseId}-jobs`}>
            <div className="card-header bg-body d-flex align-items-center gap-2">
              <h2 id={`${baseId}-jobs`} className="h6 fw-bold mb-0 me-auto">
                {t.jobsTitle}
              </h2>
              <Link to="/ntd/tin?trang_thai=open" className="small">
                {t.allJobs}
              </Link>
            </div>
            <OpenJobs jobs={data.openJobs ?? []} />
          </section>
        </div>
      </div>

      {manager.elements}
    </>
  );
}
