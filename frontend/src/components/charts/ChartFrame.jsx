import { useState } from 'react';
import vi from '../../i18n/vi';
import { formatNumber } from '../../utils/format';
import { colorOf, hasData } from './chartUtils';
import './Charts.css';

const t = vi.charts;

/** Bảng dữ liệu của biểu đồ */
function ChartTable({ data, xKey, xLabel, series, formatX, formatValue, ariaLabel }) {
  return (
    <div className="chart-table" tabIndex={0} role="region" aria-label={ariaLabel}>
      <table className="table table-sm mb-0">
        <thead>
          <tr>
            <th scope="col">{xLabel}</th>
            {series.map((s) => (
              <th key={s.key} scope="col" className="text-end">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row[xKey]}>
              <th scope="row" className="fw-normal">
                {formatX(row[xKey])}
              </th>
              {series.map((s) => (
                <td key={s.key} className="text-end">
                  {formatValue(row[s.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Khung chung của biểu đồ: chú thích (từ 2 chuỗi), trạng thái rỗng, nút "Xem dạng bảng".
 * @param {object} props
 * @param {object[]} props.data
 * @param {string} props.xKey
 * @param {string} [props.xLabel]     Tên cột đầu của bảng
 * @param {{ key: string, label: string, colorVar?: string, dashed?: boolean }[]} props.series
 * @param {string} props.ariaLabel
 * @param {(v: any) => string} [props.formatValue]
 * @param {(v: any) => string} [props.formatX]
 * @param {'line'|'box'} [props.keyShape]
 * @param {boolean} [props.tableView]  Điều khiển từ ngoài (menu ⋯ của thẻ); bỏ trống → biểu đồ tự có nút chuyển
 */
export default function ChartFrame({
  data,
  xKey,
  xLabel = vi.charts.point,
  series,
  ariaLabel,
  formatValue = formatNumber,
  formatX = String,
  keyShape = 'line',
  tableView,
  children,
}) {
  const [ownTable, setOwnTable] = useState(false);
  const controlled = tableView !== undefined;
  const showTable = controlled ? tableView : ownTable;

  if (!hasData(data, series)) {
    return (
      <div className="chart chart-empty">
        <div>
          <i className="bi bi-bar-chart fs-3 d-block mb-1" aria-hidden="true" />
          {t.empty}
        </div>
      </div>
    );
  }

  return (
    <div className="chart">
      {!showTable && series.length > 1 && (
        <ul className="chart-legend" aria-label={t.legend}>
          {series.map((s, i) => (
            <li key={s.key}>
              <span
                className={`chart-key ${keyShape === 'box' ? 'is-box' : ''} ${s.dashed ? 'is-dashed' : ''}`}
                style={{ background: colorOf(s, i), borderTopColor: colorOf(s, i) }}
                aria-hidden="true"
              />
              {s.label}
            </li>
          ))}
        </ul>
      )}
      {showTable ? (
        <ChartTable data={data} xKey={xKey} xLabel={xLabel} series={series} formatX={formatX} formatValue={formatValue} ariaLabel={ariaLabel} />
      ) : (
        children
      )}
      {!controlled && (
        <div className="text-end mt-1">
          <button type="button" className="btn btn-sm btn-link px-0" onClick={() => setOwnTable((v) => !v)}>
            <i className={`bi ${showTable ? 'bi-bar-chart' : 'bi-table'} me-1`} aria-hidden="true" />
            {showTable ? t.showChart : t.showTable}
          </button>
        </div>
      )}
    </div>
  );
}
