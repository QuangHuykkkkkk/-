import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { acceptOffer, declineOffer, getStudentOffer } from '../../api/offersApi';
import AppModal from '../../components/common/AppModal';
import EmptyState from '../../components/common/EmptyState';
import MoreMenu from '../../components/common/MoreMenu';
import OfferLetter from '../../components/offers/OfferLetter';
import ReportButton from '../../components/reports/ReportButton';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useNow from '../../hooks/useNow';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { formatDateTime, formatRemaining } from '../../utils/format';
import { newIdempotencyKey } from '../../utils/studentProfile';
import './Student.css';

const t = vi.studentOffer;
const DAY_MS = 86_400_000;
const DECLINE_REASONS = ['other_job', 'schedule', 'salary', 'other'];
const NOTICE_TONE = { superseded: 'info', revoked: 'danger', expired: 'secondary', accepted: 'success', declined: 'secondary' };

/** Đề nghị nhận việc phía sinh viên: /sinh-vien/de-nghi/:offerId */
export default function OfferPage() {
  const { offerId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const baseId = useId();
  const { data, error, reload } = useFetch(() => getStudentOffer(offerId), [offerId]);
  const letter = data?.offer?.id === Number(offerId) ? data : null;
  useDocumentTitle(letter ? `${vi.offerLetter.title} · ${letter.employer.name}` : vi.offerLetter.title);

  // Đếm ngược theo giờ server (lệch đồng hồ máy người dùng không ảnh hưởng)
  const clientNow = useNow(30_000);
  const offset = useMemo(() => (letter?.countdown?.serverNow ? new Date(letter.countdown.serverNow) - Date.now() : 0), [letter]);
  const now = new Date(clientNow.getTime() + offset);

  const [accepting, setAccepting] = useState(null); // { key }
  const [ack, setAck] = useState(false);
  const [declining, setDeclining] = useState(null); // { key }
  const [reasonCode, setReasonCode] = useState('');
  const [reasonText, setReasonText] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const open = letter?.allowedActions?.includes('accept');
  const expiresAt = letter?.offer.expiresAt;
  const remaining = open ? formatRemaining(expiresAt, now) : null;
  const soon = open && expiresAt && new Date(expiresAt) - now < DAY_MS;

  // Hết hạn khi đang mở trang → tải lại để hiện "Đề nghị đã hết hạn phản hồi"
  useEffect(() => {
    if (open && expiresAt && remaining === null) reload();
  }, [open, expiresAt, remaining, reload]);

  const handleConflict = (err) => {
    if (err?.code === 'OFFER_NOT_OPEN' || err?.status === 409) {
      toast.error(t.changed);
      reload();
      return true;
    }
    return false;
  };

  const run = async (fn) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await fn();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const confirmAccept = () =>
    run(async () => {
      if (!ack) return;
      try {
        const res = await acceptOffer(letter.offer.id, letter.offer.versionNo, accepting.key);
        setAccepting(null);
        navigate(`/sinh-vien/don-ung-tuyen/${res.applicationId}?tuyen=1`);
      } catch (err) {
        setAccepting(null);
        if (!handleConflict(err)) toast.error(err?.message || vi.errors.generic);
      }
    });

  const confirmDecline = () =>
    run(async () => {
      try {
        await declineOffer(letter.offer.id, { ...(reasonCode && { reasonCode }), reason: reasonText.trim() }, declining.key);
        setDeclining(null);
        toast.success(t.declined);
        reload();
      } catch (err) {
        setDeclining(null);
        if (!handleConflict(err)) toast.error(err?.message || vi.errors.generic);
      }
    });

  if (error && !letter) {
    return error.status === 404 ? (
      <EmptyState icon="bi-envelope-x" title={t.notFound} action={<Link to="/sinh-vien/don-ung-tuyen" className="btn btn-primary">{vi.studentMenu.applications}</Link>} />
    ) : (
      <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
        <span className="me-auto">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  }
  if (!letter) {
    return (
      <div className="student-page-narrow placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        <span className="placeholder w-100 rounded d-block mb-3" style={{ height: 56 }} />
        <span className="placeholder w-100 rounded d-block" style={{ height: 420 }} />
      </div>
    );
  }

  const notice = letter.notice;
  const buttons = (
    <div className="row g-2" role="group" aria-label={t.actionsLabel}>
      <div className="col-6">
        <button
          type="button"
          className="btn btn-success btn-lg w-100"
          disabled={busy}
          onClick={() => {
            setAck(false);
            setAccepting({ key: newIdempotencyKey() });
          }}
        >
          <i className="bi bi-check2-circle me-1" aria-hidden="true" />
          {t.accept}
        </button>
      </div>
      <div className="col-6">
        <button
          type="button"
          className="btn btn-outline-secondary btn-lg w-100"
          disabled={busy}
          onClick={() => {
            setReasonCode('');
            setReasonText('');
            setDeclining({ key: newIdempotencyKey() });
          }}
        >
          <i className="bi bi-x-circle me-1" aria-hidden="true" />
          {t.decline}
        </button>
      </div>
    </div>
  );

  return (
    <div className={`student-page-narrow offer-page ${open ? 'student-sticky-bar-page' : ''}`}>
      <div className="d-flex align-items-center mb-3">
        <nav aria-label={vi.common.breadcrumb} className="me-auto">
          <Link to={`/sinh-vien/don-ung-tuyen/${letter.applicationId}`} className="small">
            <i className="bi bi-arrow-left me-1" aria-hidden="true" />
            {t.backToApplication}
          </Link>
        </nav>
        <MoreMenu label={vi.reports.moreActions(letter.job.title)}>
          <ReportButton
            target={{ type: 'job_post', id: letter.job.id, title: letter.job.title, employerName: letter.employer.name }}
            employerId={letter.employer.id}
            label={vi.reports.report}
            className="dropdown-item"
          />
        </MoreMenu>
      </div>

      {open && (
        <div className={`alert ${soon ? 'alert-warning' : 'alert-primary'} d-flex flex-wrap align-items-center gap-2 offer-countdown`} role="status" aria-live="polite">
          <i className={`bi ${soon ? 'bi-alarm' : 'bi-hourglass-split'} fs-5`} aria-hidden="true" />
          <span className="fw-bold me-auto">{remaining ? t.countdown(remaining) : t.changed}</span>
          <span className="small">{t.expiresAt(formatDateTime(expiresAt))}</span>
        </div>
      )}

      {notice && (
        <div className={`alert alert-${NOTICE_TONE[notice.kind] ?? 'secondary'} d-flex flex-wrap align-items-center gap-2`} role="status">
          <span className="me-auto">
            {notice.kind === 'superseded' ? t.superseded : notice.message}
            {notice.at && <span className="d-block small">{t.respondedAt(formatDateTime(notice.at))}</span>}
          </span>
          {notice.kind === 'superseded' && letter.latestOfferId !== letter.offer.id && (
            <Link to={`/sinh-vien/de-nghi/${letter.latestOfferId}`} className="btn btn-sm btn-primary">
              {t.viewLatest}
            </Link>
          )}
        </div>
      )}

      <OfferLetter letter={letter} audience="student" showStatus={!open} />

      {open && (
        <>
          <div className="d-none d-md-block mt-3">{buttons}</div>
          <div className="student-sticky-bar d-md-none">
            <div className="app-container">{buttons}</div>
          </div>
        </>
      )}

      <AppModal
        show={Boolean(accepting)}
        title={t.acceptTitle(letter.employer.name)}
        onHide={() => setAccepting(null)}
        busy={busy}
        footer={
          <>
            <button type="button" className="btn btn-outline-secondary" onClick={() => setAccepting(null)} disabled={busy}>
              {vi.common.cancel}
            </button>
            <button type="button" className="btn btn-success" onClick={confirmAccept} disabled={busy || !ack}>
              {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
              {t.acceptConfirm}
            </button>
          </>
        }
      >
        <p>{t.acceptText}</p>
        <div className="form-check">
          <input className="form-check-input" type="checkbox" id={`${baseId}-ack`} checked={ack} onChange={(e) => setAck(e.target.checked)} disabled={busy} aria-describedby={`${baseId}-ack-hint`} />
          <label className="form-check-label fw-semibold" htmlFor={`${baseId}-ack`}>
            {t.acknowledge(letter.offer.versionNo)}
          </label>
          {!ack && (
            <div id={`${baseId}-ack-hint`} className="form-text">
              {t.acknowledgeRequired}
            </div>
          )}
        </div>
      </AppModal>

      <AppModal
        show={Boolean(declining)}
        title={t.declineTitle}
        onHide={() => setDeclining(null)}
        busy={busy}
        footer={
          <>
            <button type="button" className="btn btn-outline-secondary" onClick={() => setDeclining(null)} disabled={busy}>
              {vi.common.cancel}
            </button>
            <button type="button" className="btn btn-danger" onClick={confirmDecline} disabled={busy}>
              {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
              {t.declineConfirm}
            </button>
          </>
        }
      >
        <p className="text-body-secondary">{t.declineText}</p>
        <fieldset disabled={busy}>
          <legend className="fs-6 fw-semibold mb-2">{t.declineReasonLegend}</legend>
          {DECLINE_REASONS.map((code) => (
            <div className="form-check" key={code}>
              <input className="form-check-input" type="radio" name={`${baseId}-reason`} id={`${baseId}-r-${code}`} checked={reasonCode === code} onChange={() => setReasonCode(code)} />
              <label className="form-check-label" htmlFor={`${baseId}-r-${code}`}>
                {t.declineReasons[code]}
              </label>
            </div>
          ))}
          <label htmlFor={`${baseId}-note`} className="form-label small mt-2 mb-1">
            {t.declineNote}
          </label>
          <textarea id={`${baseId}-note`} className="form-control" rows={2} maxLength={500} value={reasonText} onChange={(e) => setReasonText(e.target.value)} />
        </fieldset>
      </AppModal>
    </div>
  );
}
