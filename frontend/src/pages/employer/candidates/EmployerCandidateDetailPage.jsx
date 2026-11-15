import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import * as recruitmentApi from '../../../api/recruitmentApi';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import PageHeader from '../../../components/common/PageHeader';
import StatusBadge from '../../../components/common/StatusBadge';
import WeekGrid from '../../../components/common/WeekGrid';
import { InterviewSummary, OfferSummary } from '../../../components/recruitment/InterviewSummary';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatDate, formatDateTime } from '../../../utils/format';
import ApiErrorAlert from '../../auth/ApiErrorAlert';
import InterviewDialog from '../recruitment/InterviewDialog';
import OfferDialog from '../recruitment/OfferDialog';

const t = vi.recruit.candidates;
const ACTIVE_INTERVIEW = ['scheduled', 'confirmed', 'reschedule_requested'];
const DAY_SHORT = vi.weekGrid.daysShort;

/** Nhà tuyển dụng: hồ sơ một ứng viên + xử lý. */
export default function EmployerCandidateDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [state, setState] = useState({ loading: true, error: null, app: null });
  const [dialog, setDialog] = useState(null); // 'interview' | 'offer' | 'reject'
  const [busy, setBusy] = useState(false);
  useDocumentTitle(state.app?.candidate.name ?? t.title);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      setState({ loading: false, error: null, app: await recruitmentApi.getCandidate(id) });
    } catch (error) {
      setState({ loading: false, error, app: null });
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (status, note) => {
    setBusy(true);
    try {
      const app = await recruitmentApi.setCandidateStatus(id, status, note);
      setState((prev) => ({ ...prev, app }));
      toast.success(t.done[status]);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
      setDialog(null);
    }
  };

  const breadcrumbs = [{ label: t.back, to: '/ntd/ung-vien' }, { label: state.app?.candidate.name ?? '…' }];
  if (state.loading && !state.app) {
    return (
      <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
        <span className="spinner-border spinner-border-sm" aria-hidden="true" />
        {vi.common.loading}
      </div>
    );
  }
  if (state.error) {
    return (
      <>
        <PageHeader title={t.title} breadcrumbs={breadcrumbs} />
        <ApiErrorAlert error={state.error} onRetry={state.error.status === 404 ? undefined : load} />
      </>
    );
  }

  const a = state.app;
  const c = a.candidate;
  const s = a.status;
  const hasActiveInterview = a.interviews.some((i) => ACTIVE_INTERVIEW.includes(i.status));
  const hasPendingOffer = a.offers.some((o) => o.status === 'pending');
  const can = {
    shortlist: ['applied', 'reviewing', 'interviewing'].includes(s),
    unshortlist: s === 'shortlisted',
    interview: ['applied', 'reviewing', 'shortlisted', 'interviewing'].includes(s) && !hasActiveInterview,
    offer: ['reviewing', 'shortlisted', 'interviewing'].includes(s) && !hasPendingOffer,
    reject: ['applied', 'reviewing', 'shortlisted', 'interviewing', 'offered'].includes(s),
  };
  const scheduleSummary = a.job.schedules.map((x) => `${DAY_SHORT[x.dayOfWeek - 1]} ${x.start}–${x.end}`).join(', ');

  return (
    <>
      <PageHeader
        title={c.name}
        subtitle={`${a.job.title} · ${t.appliedAt(formatDateTime(a.appliedAt))}`}
        breadcrumbs={breadcrumbs}
        actions={<StatusBadge domain="application" status={s} audience="employer" size="md" />}
      />

      {(can.shortlist || can.unshortlist || can.interview || can.offer || can.reject) && (
        <div className="d-flex flex-wrap gap-2 mb-4">
          {can.interview && (
            <button type="button" className="btn btn-primary" onClick={() => setDialog('interview')}>
              <i className="bi bi-calendar-plus me-1" aria-hidden="true" />
              {t.actions.interview}
            </button>
          )}
          {can.offer && (
            <button type="button" className="btn btn-success" onClick={() => setDialog('offer')}>
              <i className="bi bi-envelope-paper me-1" aria-hidden="true" />
              {t.actions.offer}
            </button>
          )}
          {can.shortlist && (
            <button type="button" className="btn btn-outline-primary" disabled={busy} onClick={() => setStatus('shortlisted')}>
              <i className="bi bi-star me-1" aria-hidden="true" />
              {t.actions.shortlist}
            </button>
          )}
          {can.unshortlist && (
            <button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={() => setStatus('reviewing')}>
              {t.actions.unshortlist}
            </button>
          )}
          {can.reject && (
            <button type="button" className="btn btn-outline-danger" onClick={() => setDialog('reject')}>
              <i className="bi bi-x-circle me-1" aria-hidden="true" />
              {t.actions.reject}
            </button>
          )}
        </div>
      )}
      {s === 'hired' && <div className="alert alert-success">{t.hiredNote}</div>}

      <div className="row g-4">
        <div className="col-lg-7">
          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.coverLetter}</h2>
              {a.coverLetter ? (
                <p className="mb-0" style={{ whiteSpace: 'pre-line' }}>
                  {a.coverLetter}
                </p>
              ) : (
                <p className="text-body-secondary small mb-0">{t.noCoverLetter}</p>
              )}
            </div>
          </section>

          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.schedule}</h2>
              {a.job.isScheduleFlexible ? (
                <p className="small text-body-secondary mb-0">{t.scheduleFlexible}</p>
              ) : (
                <>
                  <p className="small text-body-secondary">
                    {vi.jobBoard.detail.schedule}: {scheduleSummary}
                  </p>
                  {c.availability.length === 0 ? (
                    <p className="small text-warning-emphasis mb-0">{t.noAvailability}</p>
                  ) : (
                    <WeekGrid mode="compare" value={c.availability} compareWith={a.job.schedules} />
                  )}
                </>
              )}
            </div>
          </section>

          {(a.interviews.length > 0 || a.offers.length > 0) && (
            <section className="card mb-4">
              <div className="card-body d-flex flex-column gap-3">
                {a.interviews.length > 0 && (
                  <div>
                    <h2 className="h6 fw-semibold mb-2">{t.interviews}</h2>
                    <div className="d-flex flex-column gap-2">
                      {a.interviews.map((i) => (
                        <InterviewSummary key={i.id} interview={i} audience="employer" />
                      ))}
                    </div>
                  </div>
                )}
                {a.offers.length > 0 && (
                  <div>
                    <h2 className="h6 fw-semibold mb-2">{t.offers}</h2>
                    <div className="d-flex flex-column gap-2">
                      {a.offers.map((o) => (
                        <OfferSummary key={o.id} offer={o} audience="employer" />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        <div className="col-lg-5">
          <section className="card mb-4">
            <div className="card-body small">
              <h2 className="h6 fw-semibold mb-2">{t.contact}</h2>
              <div className="mb-1">
                <i className="bi bi-envelope me-2" aria-hidden="true" />
                <a href={`mailto:${c.email}`}>{c.email}</a>
              </div>
              {c.phone && (
                <div className="mb-3">
                  <i className="bi bi-telephone me-2" aria-hidden="true" />
                  <a href={`tel:${c.phone}`}>{c.phone}</a>
                </div>
              )}
              <h2 className="h6 fw-semibold mb-2">{t.study}</h2>
              <div>
                {t.school}: {c.school ?? '—'}
              </div>
              <div>
                {t.major}: {c.major ?? '—'}
              </div>
              {c.yearOfStudy && <div>{t.year(c.yearOfStudy)}</div>}
              {c.dateOfBirth && <div>{formatDate(c.dateOfBirth)}</div>}
            </div>
          </section>

          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.skills}</h2>
              {c.skills.length === 0 ? (
                <p className="small text-body-secondary mb-0">{t.noSkills}</p>
              ) : (
                <div className="d-flex flex-wrap gap-2">
                  {c.skills.map((skill) => (
                    <span key={skill.skillId} className={`badge rounded-pill badge-soft ${skill.matchesJob ? 'badge-soft-success' : 'badge-soft-neutral'}`}>
                      {skill.matchesJob && <i className="bi bi-check2" aria-hidden="true" />}
                      {skill.name} · {vi.recruit.levels[skill.level]}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="card">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.history}</h2>
              <ol className="list-unstyled small mb-0">
                {a.history.map((h) => (
                  <li key={h.id} className="border-start border-2 ps-3 pb-2 position-relative">
                    <StatusBadge domain="application" status={h.to} audience="employer" />
                    <div className="text-body-tertiary">
                      {formatDateTime(h.at)}
                      {h.by && ` · ${h.by.role === 'student' ? t.byStudent : h.by.name}`}
                    </div>
                    {h.note && <div>{h.note}</div>}
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </div>
      </div>

      <InterviewDialog
        show={dialog === 'interview'}
        applicationId={a.id}
        onClose={() => setDialog(null)}
        onSaved={() => {
          setDialog(null);
          toast.success(t.done.interview);
          load();
        }}
      />
      <OfferDialog
        show={dialog === 'offer'}
        applicationId={a.id}
        job={{ salaryType: a.job.salaryType, salaryMin: a.job.salaryMin, scheduleSummary }}
        onClose={() => setDialog(null)}
        onSaved={() => {
          setDialog(null);
          toast.success(t.done.offer);
          load();
        }}
      />
      <ConfirmDialog
        show={dialog === 'reject'}
        title={t.rejectTitle}
        description={t.rejectText}
        confirmLabel={t.actions.reject}
        tone="danger"
        requireReason
        reasonPresets={t.rejectPresets}
        onConfirm={(reason) => setStatus('rejected', reason)}
        onCancel={() => setDialog(null)}
      />
    </>
  );
}
