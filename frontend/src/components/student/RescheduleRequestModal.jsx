import { useEffect, useId, useRef, useState } from 'react';
import { getStudentRescheduleSuggestions, requestInterviewReschedule } from '../../api/interviewsApi';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { formatTime, formatTimeRange, vnDateKey, vnIso } from '../../utils/format';
import AppModal from '../common/AppModal';

const t = vi.rescheduleRequest;
const MAX_SLOTS = 3;
const emptySlot = () => ({ date: '', start: '' });

/**
 * SV xin đổi giờ phỏng vấn: 1–3 khung giờ đề xuất (gợi ý từ lịch rảnh) + lời nhắn bắt buộc.
 * @param {{ interview: object|null, onHide: () => void, onSent: () => void }} props
 */
export default function RescheduleRequestModal({ interview, onHide, onSent }) {
  const baseId = useId();
  const toast = useToast();
  const [slots, setSlots] = useState([emptySlot()]);
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState({});
  const [suggestions, setSuggestions] = useState(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!interview) return undefined;
    setSlots([emptySlot()]);
    setMessage('');
    setErrors({});
    setSuggestions(null);
    let active = true;
    getStudentRescheduleSuggestions(interview.id)
      .then((list) => active && setSuggestions(list))
      .catch(() => active && setSuggestions([]));
    return () => {
      active = false;
    };
  }, [interview]);

  const duration = interview?.durationMinutes ?? 30;
  const keyOf = (s) => `${s.date}T${s.start}`;

  const setSlot = (index, patch) => {
    setSlots((list) => list.map((s, i) => (i === index ? { ...s, ...patch } : s)));
    setErrors((e) => ({ ...e, [`slot${index}`]: undefined, slots: undefined }));
  };

  /** Bấm gợi ý: điền vào khung trống đầu tiên, hoặc thêm khung mới */
  const pickSuggestion = (sug) => {
    const value = { date: vnDateKey(sug.startsAt), start: formatTime(sug.startsAt) };
    if (slots.some((s) => keyOf(s) === keyOf(value))) return;
    const empty = slots.findIndex((s) => !s.date && !s.start);
    if (empty >= 0) setSlot(empty, value);
    else if (slots.length < MAX_SLOTS) setSlots((list) => [...list, value]);
  };

  const validate = () => {
    const found = {};
    const filled = slots.filter((s) => s.date || s.start);
    if (!filled.length) found.slots = t.errors.none;
    const seen = new Set();
    slots.forEach((s, i) => {
      if (!s.date && !s.start) return;
      if (!s.date || !s.start) found[`slot${i}`] = t.errors.slot;
      else if (new Date(vnIso(s.date, s.start)) <= new Date()) found[`slot${i}`] = t.errors.past;
      else if (seen.has(keyOf(s))) found[`slot${i}`] = t.errors.duplicate;
      seen.add(keyOf(s));
    });
    if (!message.trim()) found.message = t.errors.message;
    return found;
  };

  const submit = async () => {
    if (busyRef.current) return;
    const found = validate();
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    const proposedSlots = slots
      .filter((s) => s.date && s.start)
      .map((s) => {
        const startsAt = vnIso(s.date, s.start);
        return { startsAt, endsAt: new Date(new Date(startsAt).getTime() + duration * 60_000).toISOString() };
      });
    busyRef.current = true;
    setBusy(true);
    try {
      await requestInterviewReschedule(interview.id, { proposedSlots, message: message.trim() });
      toast.success(t.sent);
      onSent?.();
    } catch (err) {
      const fields = err?.data?.fields;
      if (err?.code === 'PENDING_EXISTS' || err?.code === 'INTERVIEW_NOT_EDITABLE') {
        toast.error(err.code === 'PENDING_EXISTS' ? t.pendingExists : vi.studentInterviews.changedReload);
        onSent?.();
      } else if (err?.status === 422 && fields) {
        setErrors(
          Object.fromEntries(
            Object.entries(fields).map(([k, v]) => {
              const m = k.match(/^proposedSlots\.(\d+)$/);
              return [m ? `slot${m[1]}` : k === 'proposedSlots' ? 'slots' : k, v];
            }),
          ),
        );
      } else {
        toast.error(err?.message || vi.errors.generic);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <AppModal
      show={Boolean(interview)}
      title={t.title}
      onHide={onHide}
      busy={busy}
      footer={
        <>
          <button type="button" className="btn btn-outline-secondary" onClick={onHide} disabled={busy}>
            {vi.common.cancel}
          </button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
            {t.submit}
          </button>
        </>
      }
    >
      {interview && (
        <fieldset disabled={busy} className="d-grid gap-3 min-w-0">
          <div>
            <div className="small text-body-secondary">{t.current}</div>
            <div className="fw-semibold">{formatTimeRange(interview.startsAt, interview.endsAt)}</div>
          </div>
          <p className="small mb-0">{t.intro}</p>

          <div>
            <div className="small fw-semibold mb-1">{t.suggestions}</div>
            {suggestions === null && <span className="placeholder-glow"><span className="placeholder col-8 rounded" /></span>}
            {suggestions?.length === 0 && <p className="small text-body-secondary mb-0">{t.noSuggestions}</p>}
            {suggestions?.length > 0 && (
              <div className="d-flex flex-wrap gap-2">
                {suggestions.map((s) => {
                  const picked = slots.some((x) => keyOf(x) === `${vnDateKey(s.startsAt)}T${formatTime(s.startsAt)}`);
                  return (
                    <button
                      key={s.startsAt}
                      type="button"
                      className={`btn btn-sm rounded-pill interview-suggestion ${picked ? 'btn-primary' : 'btn-outline-primary'}`}
                      aria-pressed={picked}
                      disabled={!picked && slots.filter((x) => x.date || x.start).length >= MAX_SLOTS}
                      onClick={() => pickSuggestion(s)}
                    >
                      {s.label ?? formatTimeRange(s.startsAt, s.endsAt)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="d-grid gap-2">
            {slots.map((s, i) => (
              <fieldset key={i} className="border rounded-3 p-2">
                <legend className="float-none w-auto fs-6 fw-semibold px-1 mb-0">{t.slot(i + 1)}</legend>
                <div className="row g-2 align-items-end">
                  <div className="col">
                    <label htmlFor={`${baseId}-d${i}`} className="form-label small mb-1">
                      {t.date}
                    </label>
                    <input
                      id={`${baseId}-d${i}`}
                      type="date"
                      className={`form-control form-control-sm ${errors[`slot${i}`] ? 'is-invalid' : ''}`}
                      min={vnDateKey(new Date())}
                      value={s.date}
                      onChange={(e) => setSlot(i, { date: e.target.value })}
                    />
                  </div>
                  <div className="col">
                    <label htmlFor={`${baseId}-s${i}`} className="form-label small mb-1">
                      {t.start}
                    </label>
                    <input
                      id={`${baseId}-s${i}`}
                      type="time"
                      step={300}
                      className={`form-control form-control-sm ${errors[`slot${i}`] ? 'is-invalid' : ''}`}
                      value={s.start}
                      onChange={(e) => setSlot(i, { start: e.target.value })}
                    />
                  </div>
                  {slots.length > 1 && (
                    <div className="col-auto">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        aria-label={t.removeSlot(i + 1)}
                        onClick={() => {
                          setSlots((list) => list.filter((_, j) => j !== i));
                          setErrors({});
                        }}
                      >
                        <i className="bi bi-trash" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
                {errors[`slot${i}`] && <div className="invalid-feedback d-block">{errors[`slot${i}`]}</div>}
              </fieldset>
            ))}
            {errors.slots && <div className="text-danger small">{errors.slots}</div>}
            <div className="d-flex align-items-center gap-2">
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setSlots((list) => [...list, emptySlot()])} disabled={slots.length >= MAX_SLOTS}>
                <i className="bi bi-plus-lg me-1" aria-hidden="true" />
                {t.addSlot}
              </button>
              <span className="small text-body-secondary">{slots.length >= MAX_SLOTS ? t.max : t.durationNote(duration)}</span>
            </div>
          </div>

          <div>
            <label htmlFor={`${baseId}-msg`} className="form-label fw-semibold small mb-1">
              {t.message} <span className="text-danger">*</span>
            </label>
            <textarea
              id={`${baseId}-msg`}
              className={`form-control ${errors.message ? 'is-invalid' : ''}`}
              rows={3}
              maxLength={500}
              placeholder={t.messagePlaceholder}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setErrors((x) => ({ ...x, message: undefined }));
              }}
            />
            {errors.message && <div className="invalid-feedback d-block">{errors.message}</div>}
          </div>
        </fieldset>
      )}
    </AppModal>
  );
}
