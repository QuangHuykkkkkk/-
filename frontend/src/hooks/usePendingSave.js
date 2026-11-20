import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import vi from '../i18n/vi';
import useStudent from './useStudent';
import useToast from './useToast';

/** URL hiện tại kèm ?luu=<jobId> để lưu tin sau khi đăng nhập */
export const withPendingSave = (location, jobId) => {
  const params = new URLSearchParams(location.search);
  params.set('luu', String(jobId));
  return `${location.pathname}?${params.toString()}`;
};

/**
 * Khách bấm "Lưu" → đăng nhập → quay lại trang với ?luu=<jobId>: tự lưu tin đó rồi xoá tham số khỏi URL.
 * Dùng ở các trang có nút lưu (Chi tiết việc làm, Tìm việc, Trang chủ, Trang NTD).
 */
export default function usePendingSave() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { isStudent, isSaved, toggleSave } = useStudent();
  const toast = useToast();
  const handled = useRef(null);
  const jobId = Number(searchParams.get('luu'));

  useEffect(() => {
    if (!jobId || !isStudent || handled.current === jobId) return;
    handled.current = jobId;
    const done = () => toast.success(vi.saveJob.savedAfterLogin);
    if (isSaved(jobId)) done();
    else toggleSave(jobId, { silent: true }).then((saved) => saved && done());
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('luu');
        return next;
      },
      { replace: true },
    );
  }, [jobId, isStudent, isSaved, toggleSave, toast, setSearchParams]);
}
