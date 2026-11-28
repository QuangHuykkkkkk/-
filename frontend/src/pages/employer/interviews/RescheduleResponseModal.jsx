import { useEffect, useId, useRef, useState } from 'react';
import { respondReschedule } from '../../../api/interviewsApi';
import AppModal from '../../../components/common/AppModal';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatTimeRange } from '../../../utils/format';

const t = vi.rescheduleResponse;

/**
 * NTD xử lý yêu cầu đổi giờ của SV: chấp nhận một khung / giữ giờ cũ / đề xuất giờ khác.
 * @param {object} props
 * @param {{ interviewId, requestId, candidateName, current: { startsAt, endsAt }, proposedSlots: { startsAt, endsAt }[], message } | null} props.request
 * @param {() => void} props.onHide
 * @param {(result: object) => void} props.onDone
 * @param {() => void} props.onProposeOther   Mở form sửa lịch
 * @param {() => void} [props.onStale]
 */
export default function RescheduleResponseModal({ request, onHide, onDone, onProposeOther, onStale }) {
  const baseId = useId();
  const toast = useToast();
  const [slot, setSlot] = useState(null);
  const [busy, setBusy] = useState(null); // 'accept' | 'decline'
  const busyRef = useRef(false);

  useEffect(() => {
    if (!request) return;
    const now = Date.now();
    const first = request.proposedSlots.findIndex((s) => new Date(s.startsAt).getTime() > now);
    setSlot(first >= 0 ? first : null);
  }, [request]);

  const run = async (action) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(action);
    try {
      const result = await respondReschedule(request.interviewId, request.requestId, action === 'accept' ? { action, slotIndex: slot } : { action });
      toast.success(action === 'accept' ? t.accepted : t.declined);
      onDone?.(result);
    } catch (err) {
      if (err?.code === 'REQUEST_NOT_PENDING' || err?.code === 'SLOT_IN_PAST') {
        toast.error(err.code === 'SLOT_IN_PAST' ? err.message : t.handled);
        onStale?.();
      } else {
        toast.error(err?.message || vi.errors.generic);
      }
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };

  const now = Date.now();
  return (
    <AppModal
      show={Boolean(request)}
      title={request ? t.title(request.candidateName) : ''}
      onHide={onHide}
      busy={Boolean(busy)}
      footer={
        request && (
          <>
            <button type="button" className="btn btn-link me-auto px-0" onClick={onProposeOther} disabled={Boolean(busy)}>
              <i className="bi bi-calendar-plus me-1" aria-hidden="true" />
              {t.proposeOther}
            </button>
            <button type="button" className="btn btn-outline-secondary" onClick={() => run('decline')} disabled={Boolean(busy)}>
              {busy === 'decline' && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
              {t.decline}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => run('accept')} disabled={Boolean(busy) || slot === null}>
              {busy === 'accept' && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
              {t.accept}
            </button>
          </>
        )
      }
    >
      {request && (
        <div className="d-grid gap-3">
          <div>
            <div className="small text-body-secondary">{t.current}</div>
            <div className="fw-semibold">{formatTimeRange(request.current.startsAt, request.current.endsAt)}</div>
          </div>
          <div>
            <div className="small text-body-secondary">{t.message}</div>
            <blockquote className="border-start border-3 ps-3 mb-0 fst-italic">{request.message || '—'}</blockquote>
          </div>
          <fieldset>
            <legend className="fs-6 fw-semibold mb-2">{t.proposed}</legend>
            <div className="d-grid gap-2">
              {request.proposedSlots.map((s, i) => {
                const past = new Date(s.startsAt).getTime() <= now;
                const end = s.endsAt ?? new Date(new Date(s.startsAt).getTime() + 30 * 60_000);
                return (
                  <label key={`${s.startsAt}-${i}`} className={`border rounded-3 p-2 d-flex align-items-center gap-2 ${slot === i ? 'border-primary bg-primary-subtle' : ''} ${past ? 'opacity-50' : ''}`} htmlFor={`${baseId}-${i}`}>
                    <input
                      className="form-check-input mt-0"
                      type="radio"
                      name={`${baseId}-slot`}
                      id={`${baseId}-${i}`}
                      checked={slot === i}
                      disabled={past}
                      onChange={() => setSlot(i)}
                    />
                    <span className="fw-semibold">{formatTimeRange(s.startsAt, end)}</span>
                    {past && <span className="badge text-bg-secondary ms-auto">{t.slotPast}</span>}
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>
      )}
    </AppModal>
  );
}
