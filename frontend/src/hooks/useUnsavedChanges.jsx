import { useEffect } from 'react';
import { useBlocker } from 'react-router-dom';
import ConfirmDialog from '../components/common/ConfirmDialog';
import vi from '../i18n/vi';

/**
 * Hỏi lại trước khi rời trang khi còn thay đổi chưa lưu.
 * - Chuyển trang trong ứng dụng: useBlocker của React Router → ConfirmDialog.
 * - Đóng tab / tải lại: sự kiện beforeunload (trình duyệt hiện hộp thoại mặc định).
 *
 * @param {boolean} when  true khi có thay đổi chưa lưu
 * @returns {JSX.Element} hộp thoại — render ở bất kỳ đâu trong trang
 */
export default function useUnsavedChanges(when) {
  // Bỏ qua điều hướng có state.skipUnsavedCheck (ví dụ chuyển trang ngay sau khi đã lưu)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      when && currentLocation.pathname !== nextLocation.pathname && !nextLocation.state?.skipUnsavedCheck,
  );

  useEffect(() => {
    if (!when) return undefined;
    const handler = (event) => {
      event.preventDefault();
      event.returnValue = ''; // bắt buộc với một số trình duyệt
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [when]);

  return (
    <ConfirmDialog
      show={blocker.state === 'blocked'}
      tone="danger"
      title={vi.unsaved.title}
      description={vi.unsaved.text}
      confirmLabel={vi.unsaved.leave}
      onConfirm={() => blocker.proceed?.()}
      onCancel={() => blocker.reset?.()}
    />
  );
}
