import CartesianPlot from './CartesianPlot';
import ChartFrame from './ChartFrame';
import { colorOf } from './chartUtils';

/**
 * Biểu đồ đường (SVG thuần). Một chuỗi → tô nhẹ dưới đường; chuỗi `dashed` = nét đứt (kỳ trước).
 * @param {object} props  data, xKey, series [{ key, label, colorVar?, dashed? }], height, formatValue, formatX, ariaLabel, tableView?
 */
export default function LineChart(props) {
  const { data, series } = props;
  const maxValue = Math.max(0, ...data.flatMap((row) => series.map((s) => Number(row[s.key] ?? 0))));
  // Vẽ chuỗi phụ trước để chuỗi chính nằm trên
  const layers = series.map((s, i) => ({ s, color: colorOf(s, i) })).reverse();
  return (
    <ChartFrame {...props}>
      <CartesianPlot {...props} maxValue={maxValue}>
        {({ x, y, baseline, active }) =>
          layers.map(({ s, color }) => {
            const points = data.map((row, i) => `${x(i)},${y(row[s.key])}`);
            const marker = active ?? (data.length === 1 ? 0 : null);
            return (
              <g key={s.key}>
                {series.length === 1 && data.length > 1 && (
                  <path d={`M${x(0)},${baseline} L${points.join(' L')} L${x(data.length - 1)},${baseline} Z`} fill={color} opacity="0.1" />
                )}
                <polyline className={`chart-line ${s.dashed ? 'is-dashed' : ''}`} points={points.join(' ')} stroke={color} />
                {marker !== null && <circle className="chart-dot" cx={x(marker)} cy={y(data[marker][s.key])} r="5" fill={color} />}
              </g>
            );
          })
        }
      </CartesianPlot>
    </ChartFrame>
  );
}
