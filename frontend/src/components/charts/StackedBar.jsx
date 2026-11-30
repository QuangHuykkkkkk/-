import CartesianPlot from './CartesianPlot';
import ChartFrame from './ChartFrame';
import { colorOf, topRoundedBar } from './chartUtils';

/** Khe hở giữa các đoạn của cột chồng */
const GAP = 2;

/**
 * Biểu đồ cột chồng (tối đa 5 chuỗi).
 * @param {object} props  data, xKey, series, height, formatValue, formatX, ariaLabel, tableView?
 */
export default function StackedBar(props) {
  const { data, series, xKey } = props;
  const totalOf = (row) => series.reduce((sum, s) => sum + Number(row[s.key] ?? 0), 0);
  return (
    <ChartFrame {...props} keyShape="box">
      <CartesianPlot {...props} maxValue={Math.max(0, ...data.map(totalOf))} band total>
        {({ x, y, bandWidth, active }) => {
          const barWidth = Math.max(1, Math.min(24, bandWidth - 2));
          return data.map((row, i) => {
            const left = x(i) - barWidth / 2;
            const parts = series.map((s, k) => ({ s, k, value: Number(row[s.key] ?? 0) })).filter((p) => p.value > 0);
            let sum = 0;
            return (
              <g key={row[xKey]} className={`chart-bar ${active !== null && active !== i ? 'is-dim' : ''}`}>
                {parts.map(({ s, k, value }, n) => {
                  const bottom = y(sum) - (n > 0 ? GAP : 0);
                  sum += value;
                  const top = y(sum);
                  const height = Math.max(1, bottom - top);
                  return n === parts.length - 1 ? (
                    <path key={s.key} d={topRoundedBar(left, top, barWidth, height)} fill={colorOf(s, k)} />
                  ) : (
                    <rect key={s.key} x={left} y={top} width={barWidth} height={height} fill={colorOf(s, k)} />
                  );
                })}
              </g>
            );
          });
        }}
      </CartesianPlot>
    </ChartFrame>
  );
}
