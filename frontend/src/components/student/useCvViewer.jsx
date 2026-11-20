import { useState } from 'react';
import { getFileViewUrl } from '../../api/filesApi';
import useMediaQuery from '../../hooks/useMediaQuery';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import AppModal from '../common/AppModal';

const t = vi.studentProfile.cv;

/**
 * Xem CV (PDF riêng tư) qua link có hạn GET /files/:id/view-url.
 * Máy tính: Modal toàn màn hình có <iframe>. Điện thoại: mở tab mới (trình xem PDF của máy).
 * @returns {{ open: (cv: { fileId: number, title: string }) => void, viewer: JSX.Element }}
 */
export default function useCvViewer() {
  const toast = useToast();
  const isPhone = useMediaQuery('(max-width: 767.98px)');
  const [view, setView] = useState(null); // { title, url }

  const open = async (cv) => {
    // Điện thoại: mở tab ngay trong sự kiện bấm (tránh bị chặn popup), rồi gán link khi có
    const tab = isPhone ? window.open('', '_blank') : null;
    try {
      const { url } = await getFileViewUrl(cv.fileId);
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        setView({ title: cv.title, url });
      }
    } catch {
      tab?.close();
      toast.error(t.viewFailed);
    }
  };

  const viewer = (
    <AppModal
      show={Boolean(view)}
      size="fullscreen"
      title={view ? t.previewTitle(view.title) : ''}
      onHide={() => setView(null)}
      footer={
        view && (
          <a className="btn btn-outline-secondary" href={view.url} target="_blank" rel="noopener noreferrer">
            <i className="bi bi-box-arrow-up-right me-1" aria-hidden="true" />
            {t.openNewTab}
          </a>
        )
      }
    >
      {view && <iframe src={view.url} title={t.previewTitle(view.title)} className="w-100 h-100 border-0" style={{ minHeight: '75vh' }} />}
    </AppModal>
  );

  return { open, viewer };
}
