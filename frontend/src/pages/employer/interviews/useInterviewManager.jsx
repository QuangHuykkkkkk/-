import { useRef, useState } from 'react';
import { getEmployerApplication } from '../../../api/employerApplicationsApi';
import { cancelInterview, getEmployerInterview } from '../../../api/interviewsApi';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatTimeRange } from '../../../utils/format';
import { newIdempotencyKey } from '../../../utils/studentProfile';
import useApplicantTransitions from '../applicants/useApplicantTransitions';
import InterviewFormSheet from './InterviewFormSheet';
import InterviewResultModal from './InterviewResultModal';
import RescheduleResponseModal from './RescheduleResponseModal';

const t = vi.interviewForm;

/**
 * Điều phối mọi thao tác lịch phỏng vấn của NTD (dùng ở chi tiết ứng viên, danh sách ứng viên, trang lịch):
 * hẹn mới, sửa, huỷ (bắt buộc lý do), xử lý yêu cầu đổi giờ, ghi kết quả → gợi ý từ chối / gửi đề nghị.
 * @param {{ onChanged: () => void }} options
 * @returns {{ schedule, edit, cancel, respond, recordResult, elements }}
 */
export default function useInterviewManager({ onChanged }) {
  const toast = useToast();
  const [form, setForm] = useState(null); // { applicationId, interview|null }
  const [formOpen, setFormOpen] = useState(false);
  const [cancelling, setCancelling] = useState(null); // { id, startsAt, endsAt, candidateName, key }
  const [request, setRequest] = useState(null);
  const [resultFor, setResultFor] = useState(null);
  const loadingEdit = useRef(false);
  const changedRef = useRef(onChanged);
  changedRef.current = onChanged;
  const changed = () => changedRef.current?.();

  const transitions = useApplicantTransitions({ onChanged: changed, onStale: changed });

  /** Hẹn phỏng vấn mới cho một đơn */
  const schedule = (applicationId) => {
    setForm({ applicationId, interview: null });
    setFormOpen(true);
  };

  /** Sửa lịch: luôn lấy bản mới nhất (version) trước khi mở form */
  const edit = async (interviewId) => {
    if (loadingEdit.current) return;
    loadingEdit.current = true;
    try {
      const interview = await getEmployerInterview(interviewId);
      setForm({ applicationId: interview.applicationId, interview });
      setFormOpen(true);
    } catch (err) {
      toast.error(err?.message || vi.errors.generic);
    } finally {
      loadingEdit.current = false;
    }
  };

  const cancel = (target) => setCancelling({ ...target, key: newIdempotencyKey() });

  const confirmCancel = async (reason) => {
    const target = cancelling;
    try {
      await cancelInterview(target.id, reason, target.key);
      toast.success(t.cancelled);
      setCancelling(null);
      setFormOpen(false);
      changed();
    } catch (err) {
      setCancelling(null);
      toast.error(err?.code === 'INTERVIEW_NOT_EDITABLE' ? vi.applicants.changed : err?.message || vi.errors.generic);
      changed();
    }
  };

  /** "Từ chối ứng viên?" sau kết quả Không đạt / vắng mặt — cần version mới nhất của đơn */
  const rejectApplicant = async (applicationId, name) => {
    try {
      const detail = await getEmployerApplication(applicationId);
      transitions.reject({ id: applicationId, version: detail.application.version }, name);
    } catch (err) {
      toast.error(err?.message || vi.errors.generic);
    }
  };

  const elements = (
    <>
      <InterviewFormSheet
        open={formOpen}
        applicationId={form?.applicationId}
        interview={form?.interview ?? null}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          changed();
        }}
        onStale={() => {
          setFormOpen(false);
          changed();
        }}
        onCancelInterview={(iv) => cancel({ id: iv.id, startsAt: iv.startsAt, endsAt: iv.endsAt, candidateName: iv.candidate?.name })}
      />
      <ConfirmDialog
        show={Boolean(cancelling)}
        title={t.cancelTitle}
        description={cancelling ? t.cancelText(cancelling.candidateName, formatTimeRange(cancelling.startsAt, cancelling.endsAt)) : ''}
        confirmLabel={t.cancelConfirm}
        tone="danger"
        requireReason
        reasonPresets={t.cancelPresets}
        onConfirm={confirmCancel}
        onCancel={() => setCancelling(null)}
      />
      <RescheduleResponseModal
        request={request}
        onHide={() => setRequest(null)}
        onDone={() => {
          setRequest(null);
          changed();
        }}
        onStale={() => {
          setRequest(null);
          changed();
        }}
        onProposeOther={() => {
          const id = request.interviewId;
          setRequest(null);
          edit(id);
        }}
      />
      <InterviewResultModal
        interview={resultFor}
        onHide={() => setResultFor(null)}
        onSaved={changed}
        onReject={resultFor ? () => rejectApplicant(resultFor.applicationId, resultFor.candidateName) : undefined}
      />
      {transitions.dialog}
    </>
  );

  /** Đóng mọi form / hộp thoại (ví dụ khi chuyển sang ứng viên khác) */
  const closeAll = () => {
    setFormOpen(false);
    setCancelling(null);
    setRequest(null);
    setResultFor(null);
  };

  return { schedule, edit, cancel, respond: setRequest, recordResult: setResultFor, closeAll, elements };
}
