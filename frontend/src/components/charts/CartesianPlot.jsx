import { useState } from 'react';
import vi from '../../i18n/vi';
import { formatCompact, formatNumber } from '../../utils/format';
import { colorOf, labelIndexes, niceTicks, PADDING, useViewWidth } from './chartUtils';

/** Chú giải tại mốc đang chọn: giá trị của mọi chuỗi */
function Tooltip({ row, xKey, series, formatX, formatValue, leftPct, total }) {
  const toLeft = leftPct > 50;
  return (
    <div
      className="chart-tooltip"
      style={{ top: 0, left: `${leftPct}%`, transform: toLeft ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)' }}
      aria-hidden="true"
    >
      <div className="text-body-secondary mb-1">{formatX(row[xKey])}</div>
      {series.map((s, i) => (
        <div className="chart-tooltip-row" key={s.key}>
          <span className={`chart-key ${s.dashed ? 'is-dashed' : ''}`} style={{ background: colorOf(s, i), borderTopColor: colorOf(s, i) }} />
          <span className="text-body-secondary">{s.label}</span>
          <strong>{formatValue(row[s.key])}</strong>
        </div>
      ))}
      {total && (
        <div className="chart-tooltip-row border-top mt-1 pt-1">
          <span />
          <span className="text-body-secondary">{vi.charts.total}</span>
          <strong>{formatValue(series.reduce((sum, s) => sum + Number(row[s.key] ?? 0), 0))}</strong>
        </div>
      )}
    </div>
  );
}

/**
 * Khung vẽ có trục (dùng chung cho LineChart, BarChart, StackedBar): lưới, nhãn trục, chú giải khi rê / chạm / phím mũi tên.
 * @param {object} props
 * @param {number} props.maxValue
 * @param {boolean} [props.band]   true = mốc nằm giữa cột (biểu đồ cột)
 * @param {boolean} [props.total]  Chú giải có dòng Tổng
 * @param {(ctx: { x: (i) => number, y: (v) => number, bandWidth: number, baseline: number, active: number|null }) => React.ReactNode} props.children
 */
export default function CartesianPlot({
  data,
  xKey,
  series,
  height = 240,
  maxValue,
  band = false,
  total = false,
  ariaLabel,
  formatValue = formatNumber,
  formatX = String,
  children,
}) {
  const [ref, width] = useViewWidth();
  const [active, setActive] = useState(null);
  const plotWidth = width - PADDING.left - PADDING.right;
  const plotHeight = height - PADDING.top - PADDING.bottom;
  const ticks = niceTicks(maxValue);
  const bandWidth = plotWidth / data.length;
  const pointStep = data.length > 1 ? plotWidth / (data.length - 1) : 0;

  const x = (i) => {
    if (band) return PADDING.left + bandWidth * (i + 0.5);
    return PADDING.left + (data.length > 1 ? pointStep * i : plotWidth / 2);
  };
  const baseline = PADDING.top + plotHeight;
  const y = (value) => baseline - (Number(value ?? 0) / ticks.at(-1)) * plotHeight;

  const pick = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * width - PADDING.left;
    const i = band ? Math.floor(px / bandWidth) : Math.round(px / (pointStep || 1));
    setActive(Math.min(Math.max(i, 0), data.length - 1));
  };

  const onKeyDown = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (step) {
      event.preventDefault();
      const start = step > 0 ? 0 : data.length - 1;
      setActive((i) => (i === null ? start : Math.min(Math.max(i + step, 0), data.length - 1)));
    } else if (event.key === 'Escape') {
      setActive(null);
    }
  };

  // Dữ liệu vừa đổi (ít mốc hơn) → bỏ mốc đang chọn không còn tồn tại
  const index = active !== null && active < data.length ? active : null;

  return (
    <div
      ref={ref}
      className="chart-plot"
      role="group"
      aria-label={`${ariaLabel}. ${vi.charts.keyboardHint}`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onBlur={() => setActive(null)}
      onPointerMove={pick}
      onPointerDown={pick}
      onPointerLeave={(event) => event.pointerType === 'mouse' && setActive(null)}
    >
      <svg className="chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line className="chart-grid" x1={PADDING.left} x2={width - PADDING.right} y1={y(tick)} y2={y(tick)} />
            <text x={PADDING.left - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle">
              {formatCompact(tick)}
            </text>
          </g>
        ))}
        {labelIndexes(data.length, plotWidth).map((i) => (
          <text key={i} x={x(i)} y={height - 8} textAnchor="middle">
            {formatX(data[i][xKey])}
          </text>
        ))}
        {!band && index !== null && <line className="chart-crosshair" x1={x(index)} x2={x(index)} y1={PADDING.top} y2={baseline} />}
        {children({ x, y, bandWidth, baseline, active: index })}
      </svg>
      {index !== null && (
        <Tooltip
          row={data[index]}
          xKey={xKey}
          series={series}
          formatX={formatX}
          formatValue={formatValue}
          leftPct={(x(index) / width) * 100}
          total={total}
        />
      )}
      <span className="visually-hidden" aria-live="polite">
        {index !== null && `${formatX(data[index][xKey])}: ${series.map((s) => `${s.label} ${formatValue(data[index][s.key])}`).join(', ')}`}
      </span>
    </div>
  );
}
