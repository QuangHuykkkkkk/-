import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { recordInterviewResult } from '../../../api/interviewsApi';
import AppModal from '../../../components/common/AppModal';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatTimeRange } from '../../../utils/format';

const t = vi.interviewResult;
const RESULTS = ['passed', 'failed', 'undecided'];

/**
 * Ghi kết quả sau phỏng vấn (chỉ hiện sau giờ kết thúc), rồi gợi ý bước tiếp theo.
 * @param {object} props
 * @param {{ id, applicationId, startsAt, endsAt, candidateName, result?, resultNote?, status? } | null} props.interview
 * @param {() => void} props.onHide
 * @param {(result: object) => void} props.onSaved
 * @param {() => void} [props.onReject]       "Từ chối ứng viên?" (mở hộp thoại từ chối)
 */
export default function InterviewResultModal({ interview, onHide, onSaved, onReject }) {
  const baseId = useId();
  const toast = useToast();
  const [result, setResult] = useState('');
  const [noShow, setNoShow] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [nextStep, setNextStep] = useState(null);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!interview) {
      setNextStep(null); // đóng modal → bỏ gợi ý cũ
      return;
    }
    setResult(interview.result ?? '');
    setNoShow(interview.status === 'no_show');
    setNote(interview.resultNote ?? '');
    setError('');
    setNextStep(null);
  }, [interview]);

  const save = async () => {
    if (busyRef.current) return;
    if (!noShow && !result) {
      setError(t.required);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const res = await recordInterviewResult(interview.id, { result: noShow ? undefined : result, noShow, resultNote: note.trim() });
      toast.success(t.saved);
      onSaved?.(res);
      if (res.nextStep?.action) setNextStep(res.nextStep);
      else onHide();
    } catch (err) {
      toast.error(err?.message || vi.errors.generic);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  let footer;
  if (nextStep && interview) {
    footer = (
      <>
        <button type="button" className="btn btn-outline-secondary" onClick={onHide}>
          {t.later}
        </button>
        {nextStep.action === 'send_offer' && (
          <Link to={`/ntd/ung-vien/${interview.applicationId}/de-nghi`} className="btn btn-primary" onClick={onHide}>
            {t.openApplicant}
          </Link>
        )}
        {nextStep.action === 'reject' && onReject && (
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              onHide();
              onReject();
            }}
          >
            {t.rejectAction}
          </button>
        )}
      </>
    );
  } else {
    footer = (
      <>
        <button type="button" className="btn btn-outline-secondary" onClick={onHide} disabled={busy}>
          {vi.common.cancel}
        </button>
        <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
          {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
          {t.save}
        </button>
      </>
    );
  }

  return (
    <AppModal show={Boolean(interview)} title={interview ? t.title(interview.candidateName) : ''} onHide={onHide} busy={busy} footer={footer}>
      {interview && !nextStep && (
        <div className="d-grid gap-3">
          <div className="small">
            <span className="text-body-secondary">{t.when}: </span>
            <span className="fw-semibold">{formatTimeRange(interview.startsAt, interview.endsAt)}</span>
          </div>
          <fieldset disabled={noShow || busy}>
            <legend className="fs-6 fw-semibold mb-2">{t.result}</legend>
            <div className="d-flex flex-wrap gap-2">
              {RESULTS.map((r) => (
                <div key={r}>
                  <input
                    type="radio"
                    className="btn-check"
                    name={`${baseId}-result`}
                    id={`${baseId}-${r}`}
                    checked={!noShow && result === r}
                    onChange={() => {
                      setResult(r);
                      setError('');
                    }}
                  />
                  <label
                    className={`btn ${r === 'passed' ? 'btn-outline-success' : r === 'failed' ? 'btn-outline-danger' : 'btn-outline-secondary'}`}
                    htmlFor={`${baseId}-${r}`}
                  >
                    {t.results[r]}
                  </label>
                </div>
              ))}
            </div>
          </fieldset>
          <div className="form-check">
            <input
              className="form-check-input"
              type="checkbox"
              id={`${baseId}-noshow`}
              checked={noShow}
              disabled={busy}
              onChange={(e) => {
                setNoShow(e.target.checked);
                setError('');
              }}
              aria-describedby={`${baseId}-noshow-hint`}
            />
            <label className="form-check-label" htmlFor={`${baseId}-noshow`}>
              {t.noShow}
            </label>
            <div id={`${baseId}-noshow-hint`} className="form-text mt-0">
              {t.noShowHint}
            </div>
          </div>
          {error && (
            <div className="text-danger small" role="alert">
              {error}
            </div>
          )}
          <div>
            <label htmlFor={`${baseId}-note`} className="form-label fw-semibold small mb-1">
              <i className="bi bi-lock me-1" aria-hidden="true" />
              {t.note}
            </label>
            <textarea id={`${baseId}-note`} className="form-control" rows={3} maxLength={1000} value={note} disabled={busy} onChange={(e) => setNote(e.target.value)} aria-describedby={`${baseId}-note-hint`} />
            <div id={`${baseId}-note-hint`} className="form-text">
              {t.noteHint}
            </div>
          </div>
        </div>
      )}
      {nextStep && interview && (
        <div className="text-center py-2">
          <i className={`bi ${nextStep.action === 'send_offer' ? 'bi-envelope-paper text-primary' : 'bi-person-x text-danger'} fs-1`} aria-hidden="true" />
          <h3 className="h5 mt-2">{nextStep.action === 'send_offer' ? t.sendOfferNow : t.rejectNow}</h3>
          {nextStep.action === 'send_offer' && <p className="text-body-secondary mb-0">{t.sendOfferHint}</p>}
        </div>
      )}
    </AppModal>
  );
}
