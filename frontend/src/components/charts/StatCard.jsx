import { Link } from 'react-router-dom';
import vi from '../../i18n/vi';
import { formatPercent } from '../../utils/format';
import InfoPopover from './InfoPopover';
import Sparkline from './Sparkline';
import './Charts.css';

const t = vi.charts;

/** "▲ 12,5%" + chữ cho trình đọc màn hình. Chỉ tô màu khi biết tăng là tốt hay xấu */
function Delta({ value, goodWhenUp, suffix }) {
  if (value === 0) return <span className="small text-body-secondary">{t.flat}</span>;
  const up = value > 0;
  let tone = 'text-body-secondary';
  if (goodWhenUp !== undefined) tone = up === goodWhenUp ? 'text-success-emphasis' : 'text-danger-emphasis';
  return (
    <span className="small">
      <span className={`fw-semibold ${tone}`}>
        <span aria-hidden="true">{up ? '▲' : '▼'} </span>
        <span className="visually-hidden">{up ? t.up : t.down} </span>
        {formatPercent(Math.abs(value))}
      </span>{' '}
      <span className="text-body-secondary">{suffix}</span>
    </span>
  );
}

/**
 * Thẻ số liệu.
 * @param {object} props
 * @param {string} props.label
 * @param {string} props.value        Đã định dạng
 * @param {number|null} [props.delta] % thay đổi; trống → hiện note
 * @param {string} [props.deltaText]  Chữ sau % (mặc định "so với kỳ trước")
 * @param {string} [props.note]       Dòng phụ khi không có delta
 * @param {boolean} [props.goodWhenUp]
 * @param {number[]} [props.spark]
 * @param {string} [props.to]         Link tới danh sách đã lọc (phủ cả thẻ)
 * @param {string} [props.info]       Định nghĩa + công thức (nút ⓘ)
 * @param {React.ReactNode} [props.footer]
 */
export default function StatCard({ label, value, delta, deltaText = t.vsPrevious, note, goodWhenUp, spark, to, info, footer }) {
  const hasDelta = delta !== undefined && delta !== null;
  return (
    <div className="card stat-card">
      <div className="card-body p-3 d-flex flex-column gap-1">
        <div className="small d-flex align-items-start justify-content-between gap-1">
          {to ? (
            <Link to={to} className="stat-card-link text-decoration-none text-body-secondary">
              {label}
            </Link>
          ) : (
            <span className="text-body-secondary">{label}</span>
          )}
          <InfoPopover title={label} text={info} />
        </div>
        <div className="stat-value">{value}</div>
        {hasDelta && <Delta value={delta} goodWhenUp={goodWhenUp} suffix={deltaText} />}
        {!hasDelta && note && <span className="small text-body-secondary">{note}</span>}
        {spark && (
          <div className="mt-auto pt-1">
            <Sparkline data={spark} ariaLabel={t.trend(label)} />
          </div>
        )}
        {footer}
      </div>
    </div>
  );
}
