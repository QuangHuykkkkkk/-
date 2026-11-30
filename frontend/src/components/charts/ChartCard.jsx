import { useId, useState } from 'react';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import InfoPopover from './InfoPopover';

const t = vi.charts;

/**
 * Thẻ biểu đồ: tiêu đề, nút ⓘ (định nghĩa) và menu ⋯ ("Tải CSV", "Xem dạng bảng").
 * @param {object} props
 * @param {string} props.title
 * @param {string} [props.info]
 * @param {() => Promise<void>} [props.onExport]
 * @param {boolean} [props.allowTable=true]
 * @param {React.ReactNode} [props.controls]   Nút phụ cạnh tiêu đề
 * @param {(tableView: boolean) => React.ReactNode} props.children
 */
export default function ChartCard({ title, info, onExport, allowTable = true, controls, children }) {
  const titleId = useId();
  const toast = useToast();
  const [table, setTable] = useState(false);
  const [busy, setBusy] = useState(false);

  const download = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onExport();
    } catch (err) {
      toast.error(err?.message || vi.errors.generic);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card h-100" aria-labelledby={titleId}>
      <div className="card-body">
        <div className="d-flex align-items-center gap-1 mb-3">
          <h2 id={titleId} className="h6 fw-bold mb-0">
            {title}
          </h2>
          <InfoPopover title={title} text={info} />
          <div className="ms-auto d-flex align-items-center gap-2">
            {controls}
            {(onExport || allowTable) && (
              <div className="dropdown">
                <button
                  type="button"
                  className="btn btn-sm btn-link text-body p-1"
                  data-bs-toggle="dropdown"
                  aria-expanded="false"
                  aria-label={t.menu(title)}
                >
                  <i className="bi bi-three-dots" aria-hidden="true" />
                </button>
                <ul className="dropdown-menu dropdown-menu-end">
                  {onExport && (
                    <li>
                      <button type="button" className="dropdown-item" onClick={download} disabled={busy}>
                        <i className="bi bi-download me-2" aria-hidden="true" />
                        {t.downloadCsv}
                      </button>
                    </li>
                  )}
                  {allowTable && (
                    <li>
                      <button type="button" className="dropdown-item" onClick={() => setTable((v) => !v)}>
                        <i className={`bi ${table ? 'bi-bar-chart' : 'bi-table'} me-2`} aria-hidden="true" />
                        {table ? t.showChart : t.showTable}
                      </button>
                    </li>
                  )}
                </ul>
              </div>
            )}
          </div>
        </div>
        {children(table)}
      </div>
    </section>
  );
}
