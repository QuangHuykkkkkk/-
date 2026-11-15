import { useId, useState } from 'react';
import vi from '../../i18n/vi';
import { formatDate } from '../../utils/format';
import './ColumnChart.css';

const t = vi.admin.common;
const HEIGHT = 140;

/** Mốc trục y "đẹp": 0, nửa, max làm tròn lên */
const niceMax = (max) => {
  if (max <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  return Math.ceil(max / magnitude) * magnitude;
};

/**
 * Biểu đồ cột theo ngày — MỘT chuỗi số liệu, một màu (màu chính của giao diện).
 * Rê chuột / Tab vào cột → tooltip ngày + giá trị. Có nút chuyển sang bảng số liệu.
 *
 * @param {object} props
 * @param {string} props.title           Tên chuỗi (cũng là tiêu đề biểu đồ — một chuỗi nên không cần chú giải)
 * @param {{ date: string, value: number }[]} props.data
 * @param {React.ReactNode} [props.summary]  Dòng tổng bên cạnh tiêu đề
 */
export default function ColumnChart({ title, data, summary }) {
  const [active, setActive] = useState(null);
  const [asTable, setAsTable] = useState(false);
  const titleId = useId();
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const n = data.length;
  // Khoảng trống 2px giữa các cột (theo % của độ rộng mỗi ô)
  const gap = n > 60 ? 1 : 2;

  return (
    <figure className="column-chart mb-0" aria-labelledby={titleId}>
      <div className="d-flex flex-wrap align-items-baseline justify-content-between gap-2 mb-2">
        <figcaption id={titleId} className="fw-semibold">
          {title}
          {summary && <span className="ms-2 small fw-normal text-body-secondary">{summary}</span>}
        </figcaption>
        <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable}>
          <i className={`bi ${asTable ? 'bi-bar-chart' : 'bi-table'} me-1`} aria-hidden="true" />
          {asTable ? t.chartView : t.tableView}
        </button>
      </div>

      {asTable ? (
        <div className="table-responsive" style={{ maxHeight: 260 }}>
          <table className="table table-sm small mb-0">
            <thead>
              <tr>
                <th scope="col">{t.date}</th>
                <th scope="col" className="text-end">
                  {title}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.date}>
                  <td>{formatDate(d.date)}</td>
                  <td className="text-end">{d.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="column-chart-plot">
          {/* Trục y: 3 mốc, đường lưới mờ */}
          <div className="column-chart-axis small text-body-tertiary" aria-hidden="true">
            <span>{max}</span>
            <span>{max / 2}</span>
            <span>0</span>
          </div>
          <div className="column-chart-area" style={{ height: HEIGHT }} onMouseLeave={() => setActive(null)}>
            <div className="column-chart-grid" aria-hidden="true" />
            <div className="column-chart-bars" role="list">
              {data.map((d, i) => {
                const pct = max ? (d.value / max) * 100 : 0;
                return (
                  <div
                    key={d.date}
                    role="listitem"
                    tabIndex={0}
                    className={`column-chart-slot ${active === i ? 'is-active' : ''}`}
                    style={{ padding: `0 ${gap / 2}px` }}
                    aria-label={`${formatDate(d.date)}: ${d.value}`}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                  >
                    <span className="column-chart-bar" style={{ height: `${pct}%`, minHeight: d.value > 0 ? 2 : 0 }} />
                    {active === i && (
                      <span className={`column-chart-tooltip ${i > n * 0.7 ? 'is-right' : ''}`} role="tooltip">
                        <span className="text-body-secondary">{formatDate(d.date)}</span>
                        <strong className="d-block">{d.value}</strong>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="column-chart-xlabels small text-body-tertiary" aria-hidden="true">
            <span>{data[0] && formatDate(data[0].date)}</span>
            <span>{data[n - 1] && formatDate(data[n - 1].date)}</span>
          </div>
        </div>
      )}
    </figure>
  );
}
