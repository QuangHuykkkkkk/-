import './Charts.css';

const WIDTH = 120;
const HEIGHT = 28;

/**
 * Đường xu hướng nhỏ, không có trục. Số liệu chính luôn hiện bằng chữ bên cạnh.
 * @param {{ data: number[], ariaLabel: string, colorVar?: string }} props
 */
export default function Sparkline({ data, ariaLabel, colorVar = '--bs-primary' }) {
  if (!data?.length) return null;
  const max = Math.max(...data, 1);
  const step = data.length > 1 ? WIDTH / (data.length - 1) : 0;
  const points = data.map((v, i) => `${(i * step).toFixed(1)},${(HEIGHT - 3 - (v / max) * (HEIGHT - 6)).toFixed(1)}`);
  return (
    <svg className="sparkline" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={ariaLabel}>
      <polyline className="chart-line" points={points.join(' ')} stroke={`var(${colorVar})`} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
