import { formatNumber } from '../../utils/format';
import CartesianPlot from './CartesianPlot';
import ChartFrame from './ChartFrame';
import { colorOf, topRoundedBar } from './chartUtils';

/** Thanh ngang: hợp với danh mục tên dài (ngành, khu vực…), giá trị ghi ngay cuối thanh */
function HorizontalBars({ data, xKey, series, formatX = String, formatValue = formatNumber, ariaLabel }) {
  const [s] = series;
  const max = Math.max(...data.map((row) => Number(row[s.key] ?? 0)));
  return (
    <div role="list" aria-label={ariaLabel}>
      {data.map((row) => (
        <div className="hbar-row" role="listitem" key={row[xKey]}>
          <span>{formatX(row[xKey])}</span>
          <span className="hbar-track" aria-hidden="true">
            <span className="hbar-fill d-block" style={{ width: `${(Number(row[s.key] ?? 0) / max) * 100}%`, background: colorOf(s) }} />
          </span>
          <span className="fw-semibold num">{formatValue(row[s.key])}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * Biểu đồ cột một chuỗi.
 * @param {object} props  data, xKey, series, height, formatValue, formatX, ariaLabel, tableView?
 * @param {'vertical'|'horizontal'} [props.layout='vertical']
 */
export default function BarChart({ layout = 'vertical', ...props }) {
  const { data, series } = props;
  const [s] = series;
  const maxValue = Math.max(0, ...data.map((row) => Number(row[s.key] ?? 0)));
  return (
    <ChartFrame {...props} keyShape="box">
      {layout === 'horizontal' ? (
        <HorizontalBars {...props} />
      ) : (
        <CartesianPlot {...props} maxValue={maxValue} band>
          {({ x, y, bandWidth, baseline, active }) => {
            const barWidth = Math.max(1, Math.min(24, bandWidth - 2));
            return data.map((row, i) => {
              const top = y(row[s.key]);
              if (baseline - top <= 0) return null;
              return (
                <path
                  key={row[props.xKey]}
                  className={`chart-bar ${active !== null && active !== i ? 'is-dim' : ''}`}
                  d={topRoundedBar(x(i) - barWidth / 2, top, barWidth, baseline - top)}
                  fill={colorOf(s)}
                />
              );
            });
          }}
        </CartesianPlot>
      )}
    </ChartFrame>
  );
}
