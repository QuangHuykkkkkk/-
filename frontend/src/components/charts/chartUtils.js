import { useEffect, useRef, useState } from 'react';

/** Màu chuỗi theo thứ tự cố định (tối đa 5 màu, xem Charts.css) */
export const SERIES_COLORS = ['--bs-primary', '--bs-warning', '--bs-success', '--status-progress', '--bs-danger'];
/** Kỳ trước: xám + nét đứt */
export const PREVIOUS_COLOR = '--bs-secondary';

export const colorOf = (series, index = 0) => `var(${series.colorVar ?? SERIES_COLORS[index % SERIES_COLORS.length]})`;

export const PADDING = { top: 14, right: 18, bottom: 28, left: 46 };

/** Các mốc trục Y tròn số, tối đa 5 mốc (kể cả 0); dữ liệu đếm nên mốc luôn là số nguyên */
export const niceTicks = (max) => {
  if (!(max > 0)) return [0, 1];
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = [1, 2, 2.5, 5, 10].find((u) => u * power >= raw - 1e-9) ?? 10;
  const step = Math.max(1, Math.ceil(unit * power - 1e-9));
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
};

/** Chỉ số các nhãn trục X cách đều, không chồng nhau */
export const labelIndexes = (count, width, labelWidth = 72) => {
  const step = Math.ceil(count / Math.max(Math.floor(width / labelWidth), 1));
  return Array.from({ length: Math.ceil(count / step) }, (_, i) => i * step);
};

export const hasData = (data, series) => (data ?? []).some((row) => series.some((s) => Number(row[s.key]) > 0));

/**
 * Bề rộng viewBox theo khung chứa: vài cỡ cố định (không co giãn liên tục) để chữ luôn đọc được trên điện thoại.
 * @returns {[React.RefObject, number]}
 */
export const useViewWidth = () => {
  const ref = useRef(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width;
      if (!w) return;
      if (w < 420) setWidth(340);
      else if (w < 620) setWidth(520);
      else if (w < 900) setWidth(760);
      else setWidth(1080);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
};

/** Cột có đầu trên bo tròn 4px, chân vuông */
export const topRoundedBar = (x, y, width, height, radius = 4) => {
  const r = Math.min(radius, width / 2, height);
  return `M${x},${y + height} V${y + r} Q${x},${y} ${x + r},${y} H${x + width - r} Q${x + width},${y} ${x + width},${y + r} V${y + height} Z`;
};
