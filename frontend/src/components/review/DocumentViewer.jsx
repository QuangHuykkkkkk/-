import { useEffect, useState } from 'react';
import { getFileViewUrl } from '../../api/filesApi';
import useFetch from '../../hooks/useFetch';
import vi from '../../i18n/vi';
import { formatTime } from '../../utils/format';
import AppModal from '../common/AppModal';
import './ReviewQueue.css';

const t = vi.adminVerification.viewer;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

/**
 * Xem giấy tờ toàn màn hình: phóng to/thu nhỏ, xoay 90°, chuyển giấy tờ trước/sau; PDF hiện trong <iframe>.
 * Mỗi lần mở một giấy tờ sẽ xin link xem có hạn (GET /files/:id/view-url — server ghi nhật ký).
 * Phím tắt trong trình xem: ←/→ chuyển giấy tờ, +/- phóng to/thu nhỏ, R xoay.
 *
 * @param {object} props
 * @param {{ key: string, label: string, file: { id: number, originalName: string, mimeType: string }|null }[]} props.documents
 * @param {number|null} props.index   null = đóng
 * @param {(index: number|null) => void} props.onIndexChange
 */
export default function DocumentViewer({ documents, index, onIndexChange }) {
  const viewable = documents.filter((d) => d.file);
  const current = index !== null ? viewable[index] : null;
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  const view = useFetch(() => (current ? getFileViewUrl(current.file.id) : Promise.resolve(null)), [current?.file.id]);

  // Đổi giấy tờ → về kích thước mặc định
  useEffect(() => {
    setZoom(1);
    setRotation(0);
  }, [index]);

  const go = (delta) => onIndexChange((index + delta + viewable.length) % viewable.length);
  const zoomBy = (delta) => setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((z + delta) * 100) / 100)));

  useEffect(() => {
    if (index === null) return undefined;
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === '+' || e.key === '=') zoomBy(0.25);
      else if (e.key === '-') zoomBy(-0.25);
      else if (e.key.toLowerCase() === 'r') setRotation((r) => (r + 90) % 360);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const isPdf = current?.file.mimeType === 'application/pdf';

  return (
    <AppModal show={index !== null} size="fullscreen" title={current ? `${current.label} — ${current.file.originalName}` : ''} onHide={() => onIndexChange(null)}>
      {current && (
        <>
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2" role="toolbar" aria-label={current.label}>
            <div className="btn-group" role="group">
              <button type="button" className="btn btn-outline-secondary" onClick={() => go(-1)} disabled={viewable.length < 2} aria-label={t.previous}>
                <i className="bi bi-chevron-left" aria-hidden="true" />
              </button>
              <span className="btn btn-outline-secondary disabled" aria-live="polite">
                {t.counter(index + 1, viewable.length)}
              </span>
              <button type="button" className="btn btn-outline-secondary" onClick={() => go(1)} disabled={viewable.length < 2} aria-label={t.next}>
                <i className="bi bi-chevron-right" aria-hidden="true" />
              </button>
            </div>
            {!isPdf && (
              <div className="btn-group" role="group">
                <button type="button" className="btn btn-outline-secondary" onClick={() => zoomBy(-0.25)} disabled={zoom <= MIN_ZOOM} aria-label={t.zoomOut}>
                  <i className="bi bi-zoom-out" aria-hidden="true" />
                </button>
                <span className="btn btn-outline-secondary disabled">{Math.round(zoom * 100)}%</span>
                <button type="button" className="btn btn-outline-secondary" onClick={() => zoomBy(0.25)} disabled={zoom >= MAX_ZOOM} aria-label={t.zoomIn}>
                  <i className="bi bi-zoom-in" aria-hidden="true" />
                </button>
                <button type="button" className="btn btn-outline-secondary" onClick={() => setRotation((r) => (r + 90) % 360)} aria-label={t.rotate}>
                  <i className="bi bi-arrow-clockwise" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => {
                    setZoom(1);
                    setRotation(0);
                  }}
                  aria-label={t.reset}
                >
                  <i className="bi bi-aspect-ratio" aria-hidden="true" />
                </button>
              </div>
            )}
            <span className="small text-body-secondary ms-auto">
              <i className="bi bi-journal-check me-1" aria-hidden="true" />
              {vi.adminVerification.viewLogged}
              {view.data?.expiresAt && ` · ${t.expires(formatTime(view.data.expiresAt))}`}
            </span>
          </div>

          <div className="doc-viewer-stage">
            {view.loading && !view.data && (
              <div className="text-white-50" role="status">
                <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                {t.loading}
              </div>
            )}
            {view.error && (
              <div className="alert alert-danger m-3" role="alert">
                {t.error}{' '}
                <button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={view.reload}>
                  {vi.common.retry}
                </button>
              </div>
            )}
            {view.data?.url &&
              (isPdf ? (
                <iframe src={view.data.url} title={current.label} />
              ) : (
                <img src={view.data.url} alt={current.label} style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }} />
              ))}
          </div>
        </>
      )}
    </AppModal>
  );
}
