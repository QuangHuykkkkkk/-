import { useRef, useState } from 'react';
import { transitionApplication } from '../../../api/employerApplicationsApi';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { newIdempotencyKey } from '../../../utils/studentProfile';
import RejectDialog from './RejectDialog';

const t = vi.applicants;

/**
 * Chuyển trạng thái một đơn: "Chuyển sang xem xét" (ngay) và "Từ chối" (qua hộp thoại lý do).
 * Mỗi thao tác gửi kèm Idempotency-Key; đơn vừa đổi ở nơi khác (409) → báo và gọi onStale để tải lại.
 * @param {{ onChanged: (detail: object, action: string) => void, onStale: () => void }} handlers
 * @returns {{ review: (item) => Promise<void>, reject: (item) => void, busyId: number|null, dialog: JSX.Element }}
 */
export default function useApplicantTransitions({ onChanged, onStale }) {
  const toast = useToast();
  const [busyId, setBusyId] = useState(null);
  const [rejecting, setRejecting] = useState(null); // { item, name, key }
  const inFlight = useRef(new Set());

  const handleError = (err) => {
    if (err?.code === 'TRANSITION_NOT_ALLOWED' || err?.code === 'VERSION_CONFLICT') {
      toast.error(t.changed);
      onStale?.();
    } else {
      toast.error(err?.message || vi.student.saveFailed);
    }
  };

  const review = async (item, name) => {
    if (inFlight.current.has(item.id)) return; // chống bấm hai lần
    inFlight.current.add(item.id);
    setBusyId(item.id);
    try {
      const detail = await transitionApplication(item.id, { to: 'reviewing', version: item.version }, newIdempotencyKey());
      toast.success(t.reviewed(name));
      onChanged?.(detail, 'review');
    } catch (err) {
      handleError(err);
    } finally {
      inFlight.current.delete(item.id);
      setBusyId(null);
    }
  };

  const confirmReject = async (payload) => {
    const { item, name, key } = rejecting;
    try {
      const detail = await transitionApplication(item.id, { to: 'rejected', ...payload, version: item.version }, key);
      setRejecting(null);
      toast.success(t.rejected(name));
      onChanged?.(detail, 'reject');
    } catch (err) {
      setRejecting(null);
      handleError(err);
    }
  };

  const dialog = (
    <RejectDialog show={Boolean(rejecting)} name={rejecting?.name} onConfirm={confirmReject} onCancel={() => setRejecting(null)} />
  );

  return {
    review,
    reject: (item, name) => setRejecting({ item, name, key: newIdempotencyKey() }),
    busyId,
    dialog,
  };
}
