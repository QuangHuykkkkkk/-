import { useId, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { listEmployerJobs } from '../../../api/employerJobsApi';
import { listEmployerInterviews } from '../../../api/interviewsApi';
import AppModal from '../../../components/common/AppModal';
import EmptyState from '../../../components/common/EmptyState';
import PageHeader from '../../../components/common/PageHeader';
import StatusBadge from '../../../components/common/StatusBadge';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import useMediaQuery from '../../../hooks/useMediaQuery';
import vi from '../../../i18n/vi';
import { addDaysKey, formatDate, formatTime, formatTimeRange, formatWeekdayDate, startOfWeekKey, vnDateKey, vnMinutes } from '../../../utils/format';
import { getStatuses } from '../../../utils/status';
import InterviewActions from './InterviewActions';
import { requestFromNeedsAction, resultTarget } from './interviewShapes';
import useInterviewManager from './useInterviewManager';
import './Interviews.css';

const t = vi.interviewsPage;
const GROUP_ORDER = ['today', 'tomorrow', 'this_week', 'later', 'past'];
const DAY_START = 7;
const DAY_END = 22;
const HOUR_PX = 48;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function ModeIcon({ mode }) {
  const online = mode === 'online';
  return (
    <span className="text-body-secondary" title={t.modeIcon[mode]}>
      <i className={`bi ${online ? 'bi-camera-video' : 'bi-geo-alt'}`} aria-hidden="true" />
      <span className="visually-hidden">{t.modeIcon[mode]}</span>
    </span>
  );
}

function ResultBadge({ result }) {
  if (!result) return null;
  const tone = result === 'passed' ? 'success' : result === 'failed' ? 'danger' : 'neutral';
  return <span className={`badge rounded-pill badge-soft badge-soft-${tone}`}>{t.resultLabels[result]}</span>;
}

/** Khối "Cần xử lý": yêu cầu đổi giờ + lịch đã qua giờ chưa ghi kết quả */
function NeedsAction({ data, manager }) {
  const { rescheduleRequests = [], missingResults = [] } = data ?? {};
  if (!rescheduleRequests.length && !missingResults.length) return null;
  return (
    <section className="card border-warning mb-4" aria-labelledby="needs-action-title">
      <div className="card-body">
        <h2 id="needs-action-title" className="h6 fw-bold mb-3">
          <i className="bi bi-exclamation-circle text-warning me-2" aria-hidden="true" />
          {t.needsAction} <span className="badge rounded-pill text-bg-warning ms-1">{rescheduleRequests.length + missingResults.length}</span>
        </h2>
        <ul className="list-unstyled d-grid gap-2 mb-0">
          {rescheduleRequests.map((r) => (
            <li key={`r-${r.id}`} className="d-flex flex-wrap align-items-center gap-2 border rounded-3 p-2">
              <i className="bi bi-calendar2-week text-warning" aria-hidden="true" />
              <div className="me-auto min-w-0">
                <div className="fw-semibold">{t.rescheduleRequest(r.candidate.name)}</div>
                <div className="small text-body-secondary text-truncate">
                  {r.job.title} · {formatTimeRange(r.current.startsAt, r.current.endsAt)}
                </div>
              </div>
              <button type="button" className="btn btn-sm btn-warning" onClick={() => manager.respond(requestFromNeedsAction(r))}>
                {t.handle}
              </button>
            </li>
          ))}
          {missingResults.map((iv) => (
            <li key={`m-${iv.id}`} className="d-flex flex-wrap align-items-center gap-2 border rounded-3 p-2">
              <i className="bi bi-clipboard-check text-primary" aria-hidden="true" />
              <div className="me-auto min-w-0">
                <div className="fw-semibold">{t.missingResult(iv.candidate.name)}</div>
                <div className="small text-body-secondary text-truncate">
                  {iv.job.title} · {formatTimeRange(iv.startsAt, iv.endsAt)}
                </div>
              </div>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => manager.recordResult(resultTarget(iv))}>
                {t.recordResult}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Một dòng lịch trong chế độ Danh sách */
function InterviewRow({ iv, manager, showDate }) {
  return (
    <li className="list-group-item interview-row">
      <div className="d-flex flex-wrap align-items-center gap-3">
        <div className="interview-row-time">
          {showDate && <div className="small text-body-secondary">{formatWeekdayDate(iv.startsAt, true)}</div>}
          <div className="fw-bold">{formatTime(iv.startsAt)}</div>
          <div className="small text-body-secondary">{formatTime(iv.endsAt)}</div>
        </div>
        <div className="flex-grow-1 min-w-0">
          <div className="d-flex flex-wrap align-items-center gap-2">
            <Link to={`/ntd/ung-vien/${iv.applicationId}`} className="fw-semibold text-decoration-none">
              {iv.candidate.name}
            </Link>
            <ModeIcon mode={iv.mode} />
            <span className="badge rounded-pill badge-soft badge-soft-neutral">{t.round(iv.roundNo)}</span>
          </div>
          <div className="small text-body-secondary text-truncate">{iv.job.title}</div>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-1">
          <StatusBadge domain="interview" status={iv.status} audience="employer" />
          <ResultBadge result={iv.result} />
        </div>
        <div className="interview-row-actions">
          <InterviewActions interview={iv} candidateName={iv.candidate.name} manager={manager} />
        </div>
      </div>
    </li>
  );
}

function ListView({ items, manager }) {
  const groups = GROUP_ORDER.map((g) => [g, items.filter((i) => i.dayGroup === g)]).filter(([, list]) => list.length);
  return (
    <div className="d-grid gap-4">
      {groups.map(([g, list]) => (
        <section key={g} aria-labelledby={`group-${g}`}>
          <h2 id={`group-${g}`} className="h6 fw-bold text-uppercase text-body-secondary mb-2">
            {t.groups[g]} <span className="badge rounded-pill text-bg-secondary ms-1">{list.length}</span>
          </h2>
          <ul className="list-group">
            {list.map((iv) => (
              <InterviewRow key={iv.id} iv={iv} manager={manager} showDate={g !== 'today' && g !== 'tomorrow'} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Xếp các lịch chồng giờ trong cùng ngày thành nhiều làn */
const layoutDay = (list) => {
  const sorted = [...list].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
  const laneEnds = [];
  const placed = sorted.map((iv) => {
    const start = new Date(iv.startsAt).getTime();
    let lane = laneEnds.findIndex((end) => end <= start);
    if (lane < 0) {
      lane = laneEnds.length;
      laneEnds.push(0);
    }
    laneEnds[lane] = new Date(iv.endsAt).getTime();
    return { iv, lane };
  });
  return placed.map((p) => ({ ...p, lanes: Math.max(laneEnds.length, 1) }));
};

/** Chế độ Tuần: lưới 7 cột tự dựng bằng CSS Grid, mỗi lịch là một khối đặt theo giờ */
function WeekView({ weekStart, items, onOpen }) {
  const today = vnDateKey(new Date());
  const days = Array.from({ length: 7 }, (_, i) => addDaysKey(weekStart, i));
  const hours = Array.from({ length: DAY_END - DAY_START }, (_, i) => DAY_START + i);
  const height = (DAY_END - DAY_START) * HOUR_PX;
  return (
    <div className="interview-week card" role="grid" aria-label={t.weekGridLabel}>
      <div className="interview-week-head" role="row">
        <span role="columnheader" />
        {days.map((d) => (
          <span key={d} role="columnheader" className={`interview-week-day ${d === today ? 'is-today' : ''}`} aria-current={d === today ? 'date' : undefined}>
            {formatWeekdayDate(d, true)}
          </span>
        ))}
      </div>
      <div className="interview-week-body" style={{ height }} role="row">
        <div className="interview-week-hours" aria-hidden="true">
          {hours.map((h) => (
            <span key={h} style={{ top: (h - DAY_START) * HOUR_PX }}>
              {String(h).padStart(2, '0')}:00
            </span>
          ))}
        </div>
        {days.map((d) => {
          const list = layoutDay(items.filter((iv) => iv.day === d));
          return (
            <div key={d} role="gridcell" aria-label={formatWeekdayDate(d)} className={`interview-week-col ${d === today ? 'is-today' : ''}`}>
              {list.map(({ iv, lane, lanes }) => {
                const startMin = Math.max(vnMinutes(iv.startsAt), DAY_START * 60);
                const endMin = Math.min(startMin + iv.durationMinutes, DAY_END * 60);
                const top = ((startMin - DAY_START * 60) / 60) * HOUR_PX;
                const blockHeight = Math.max(((endMin - startMin) / 60) * HOUR_PX, 22);
                return (
                  <button
                    key={iv.id}
                    type="button"
                    className={`interview-block status-${iv.status}`}
                    style={{ top: Math.min(top, height - 22), height: blockHeight, left: `${(lane / lanes) * 100}%`, width: `${100 / lanes}%` }}
                    onClick={() => onOpen(iv)}
                    aria-label={`${formatTime(iv.startsAt)}–${formatTime(iv.endsAt)} ${iv.candidate.name}, ${iv.job.title}`}
                  >
                    <span className="fw-semibold">{formatTime(iv.startsAt)}</span> <span>{iv.candidate.name}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Lịch phỏng vấn của NTD: /ntd/lich-phong-van */
export default function EmployerInterviewsPage() {
  useDocumentTitle(t.title);
  const baseId = useId();
  const isWide = useMediaQuery('(min-width: 768px)');
  const [params, setParams] = useSearchParams();
  const [opened, setOpened] = useState(null);

  const view = isWide && params.get('xem') === 'tuan' ? 'week' : 'list';
  const jobId = params.get('tin') ?? '';
  const statusParam = getStatuses('interview').includes(params.get('trang-thai')) ? params.get('trang-thai') : '';
  const from = DATE_RE.test(params.get('tu') ?? '') ? params.get('tu') : '';
  const to = DATE_RE.test(params.get('den') ?? '') ? params.get('den') : '';
  const todayKey = vnDateKey(new Date());
  const weekStart = startOfWeekKey(DATE_RE.test(params.get('tuan') ?? '') ? params.get('tuan') : todayKey);

  const setParam = (patch) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
      return next;
    });

  const query = view === 'week' ? { view, from: weekStart, to: addDaysKey(weekStart, 6) } : { view, from: from || undefined, to: to || undefined };
  const { data, loading, error, reload } = useFetch(
    () => listEmployerInterviews({ ...query, jobId: jobId || undefined, status: statusParam || undefined }),
    [view, weekStart, from, to, jobId, statusParam],
  );
  const jobs = useFetch(() => listEmployerJobs({ status: 'all', pageSize: 50, sort: 'updated' }), []);
  const manager = useInterviewManager({ onChanged: reload });

  const items = useMemo(() => data?.items ?? [], [data]);
  const filtered = Boolean(jobId || statusParam || from || to);
  const openedFresh = opened && (items.find((i) => i.id === opened.id) ?? opened);

  let body;
  if (error && !data) {
    body = (
      <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
        <span className="me-auto">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  } else if (!data) {
    body = (
      <div className="placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        {[0, 1, 2].map((i) => (
          <span key={i} className="placeholder w-100 rounded d-block mb-2" style={{ height: 64 }} />
        ))}
      </div>
    );
  } else if (view === 'week') {
    body = <WeekView weekStart={weekStart} items={items} onOpen={setOpened} />;
  } else if (!items.length) {
    body = filtered ? (
      <EmptyState
        icon="bi-search"
        title={t.emptyFiltered}
        action={
          <button type="button" className="btn btn-outline-secondary" onClick={() => setParam({ tin: '', 'trang-thai': '', tu: '', den: '' })}>
            {t.clear}
          </button>
        }
      />
    ) : (
      <EmptyState
        icon="bi-calendar-event"
        title={t.empty}
        description={t.emptyText}
        action={
          <Link to="/ntd/tin" className="btn btn-primary">
            {vi.applicants.backToJobs}
          </Link>
        }
      />
    );
  } else {
    body = <ListView items={items} manager={manager} />;
  }

  return (
    <div className={loading && data ? 'opacity-75' : undefined}>
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <NeedsAction data={data?.needsAction} manager={manager} />

      <div className="d-flex flex-wrap align-items-end gap-2 mb-3">
        {isWide && (
          <div className="btn-group" role="group" aria-label={t.viewLabel}>
            {[
              ['list', t.viewList, 'bi-list-ul'],
              ['week', t.viewWeek, 'bi-calendar-week'],
            ].map(([key, label, icon]) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${view === key ? 'btn-primary' : 'btn-outline-primary'}`}
                aria-pressed={view === key}
                onClick={() => setParam({ xem: key === 'week' ? 'tuan' : '' })}
              >
                <i className={`bi ${icon} me-1`} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        )}
        <div>
          <label htmlFor={`${baseId}-job`} className="form-label small mb-1">
            {t.filterJob}
          </label>
          <select id={`${baseId}-job`} className="form-select form-select-sm" value={jobId} onChange={(e) => setParam({ tin: e.target.value })}>
            <option value="">{t.allJobs}</option>
            {(jobs.data?.items ?? []).map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${baseId}-status`} className="form-label small mb-1">
            {t.filterStatus}
          </label>
          <select id={`${baseId}-status`} className="form-select form-select-sm" value={statusParam} onChange={(e) => setParam({ 'trang-thai': e.target.value })}>
            <option value="">{t.allStatuses}</option>
            {getStatuses('interview').map((s) => (
              <option key={s} value={s}>
                {vi.status.interview[s]?.employer ?? vi.status.interview[s]}
              </option>
            ))}
          </select>
        </div>
        {view === 'list' && (
          <>
            <div>
              <label htmlFor={`${baseId}-from`} className="form-label small mb-1">
                {t.from}
              </label>
              <input id={`${baseId}-from`} type="date" className="form-control form-control-sm" value={from} max={to || undefined} onChange={(e) => setParam({ tu: e.target.value })} />
            </div>
            <div>
              <label htmlFor={`${baseId}-to`} className="form-label small mb-1">
                {t.to}
              </label>
              <input id={`${baseId}-to`} type="date" className="form-control form-control-sm" value={to} min={from || undefined} onChange={(e) => setParam({ den: e.target.value })} />
            </div>
          </>
        )}
        {filtered && (
          <button type="button" className="btn btn-sm btn-link" onClick={() => setParam({ tin: '', 'trang-thai': '', tu: '', den: '' })}>
            {t.clear}
          </button>
        )}
        {view === 'week' && (
          <div className="ms-auto d-flex align-items-center gap-2">
            <span className="fw-semibold small">{t.weekRange(formatDate(weekStart), formatDate(addDaysKey(weekStart, 6)))}</span>
            <div className="btn-group btn-group-sm" role="group">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setParam({ tuan: addDaysKey(weekStart, -7) })} aria-label={t.prevWeek}>
                <i className="bi bi-chevron-left" aria-hidden="true" />
              </button>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setParam({ tuan: '' })}>
                {t.thisWeek}
              </button>
              <button type="button" className="btn btn-outline-secondary" onClick={() => setParam({ tuan: addDaysKey(weekStart, 7) })} aria-label={t.nextWeek}>
                <i className="bi bi-chevron-right" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {error && data && (
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <span className="me-auto">{t.loadError}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
            {vi.common.retry}
          </button>
        </div>
      )}

      {body}

      <AppModal show={Boolean(opened)} title={openedFresh ? openedFresh.candidate.name : ''} onHide={() => setOpened(null)}>
        {openedFresh && (
          <div className="d-grid gap-3">
            <div className="d-flex flex-wrap align-items-center gap-2">
              <StatusBadge domain="interview" status={openedFresh.status} audience="employer" size="md" />
              <ResultBadge result={openedFresh.result} />
              <span className="badge rounded-pill badge-soft badge-soft-neutral">{t.round(openedFresh.roundNo)}</span>
            </div>
            <dl className="row small mb-0">
              <dt className="col-4 fw-normal text-body-secondary">{vi.interviewResult.when}</dt>
              <dd className="col-8 fw-semibold">{formatTimeRange(openedFresh.startsAt, openedFresh.endsAt)}</dd>
              <dt className="col-4 fw-normal text-body-secondary">{vi.interviewForm.job}</dt>
              <dd className="col-8">{openedFresh.job.title}</dd>
              <dt className="col-4 fw-normal text-body-secondary">{vi.interviewForm.mode}</dt>
              <dd className="col-8 text-break">
                {t.modeIcon[openedFresh.mode]}
                {openedFresh.mode === 'online' ? ` · ${openedFresh.meetingUrl}` : openedFresh.locationAddress ? ` · ${openedFresh.locationAddress}` : ''}
              </dd>
            </dl>
            <div className="d-flex flex-wrap gap-2" onClickCapture={() => setOpened(null)}>
              <InterviewActions interview={openedFresh} candidateName={openedFresh.candidate.name} manager={manager} />
              <Link to={`/ntd/ung-vien/${openedFresh.applicationId}`} className="btn btn-sm btn-outline-secondary">
                {t.viewApplicant}
              </Link>
            </div>
          </div>
        )}
      </AppModal>

      {manager.elements}
    </div>
  );
}
