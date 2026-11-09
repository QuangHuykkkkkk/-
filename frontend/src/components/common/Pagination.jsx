import { Link, useLocation, useSearchParams } from 'react-router-dom';
import vi from '../../i18n/vi';

/** Danh sách số trang có dấu "…" khi nhiều trang: [1, '…', 4, 5, 6, '…', 20] */
const buildPages = (current, total) => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('…');
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < total - 1) pages.push('…');
  pages.push(total);
  return pages;
};

/**
 * Phân trang, đọc/ghi tham số ?trang= trên URL.
 * - ≥ 768px: dãy số trang (.pagination).
 * - < 768px: nút "Xem thêm".
 *
 * @param {object} props
 * @param {number} props.totalPages
 * @param {string} [props.param='trang']   Tên tham số trên URL
 * @param {(page: number) => void} [props.onLoadMore]  Gọi khi bấm "Xem thêm" (để nối thêm dữ liệu)
 * @param {boolean} [props.loading=false]   Đang tải trang tiếp (nút "Xem thêm" hiện spinner)
 */
export default function Pagination({ totalPages, param = 'trang', onLoadMore, loading = false }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const current = Math.min(Math.max(Number(searchParams.get(param)) || 1, 1), Math.max(totalPages, 1));

  if (!totalPages || totalPages <= 1) return null;

  const hrefFor = (page) => {
    const next = new URLSearchParams(searchParams);
    if (page === 1) next.delete(param);
    else next.set(param, String(page));
    const query = next.toString();
    return `${location.pathname}${query ? `?${query}` : ''}`;
  };

  const loadMore = () => {
    const page = current + 1;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set(param, String(page));
      return next;
    });
    onLoadMore?.(page);
  };

  return (
    <>
      <nav aria-label={vi.pagination.label} className="d-none d-md-block">
        <ul className="pagination justify-content-center mb-0">
          <li className={`page-item ${current === 1 ? 'disabled' : ''}`}>
            {current === 1 ? (
              <span className="page-link" aria-hidden="true">
                <i className="bi bi-chevron-left" />
              </span>
            ) : (
              <Link className="page-link" to={hrefFor(current - 1)} aria-label={vi.pagination.previous}>
                <i className="bi bi-chevron-left" aria-hidden="true" />
              </Link>
            )}
          </li>
          {buildPages(current, totalPages).map((page, index) =>
            page === '…' ? (
              <li key={`gap-${index}`} className="page-item disabled">
                <span className="page-link">…</span>
              </li>
            ) : (
              <li key={page} className={`page-item ${page === current ? 'active' : ''}`}>
                <Link
                  className="page-link"
                  to={hrefFor(page)}
                  aria-label={vi.pagination.page(page)}
                  aria-current={page === current ? 'page' : undefined}
                >
                  {page}
                </Link>
              </li>
            ),
          )}
          <li className={`page-item ${current === totalPages ? 'disabled' : ''}`}>
            {current === totalPages ? (
              <span className="page-link" aria-hidden="true">
                <i className="bi bi-chevron-right" />
              </span>
            ) : (
              <Link className="page-link" to={hrefFor(current + 1)} aria-label={vi.pagination.next}>
                <i className="bi bi-chevron-right" aria-hidden="true" />
              </Link>
            )}
          </li>
        </ul>
      </nav>

      {current < totalPages && (
        <div className="d-md-none text-center">
          <button type="button" className="btn btn-outline-primary w-100" onClick={loadMore} disabled={loading}>
            {loading && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {vi.pagination.loadMore}
          </button>
        </div>
      )}
    </>
  );
}
