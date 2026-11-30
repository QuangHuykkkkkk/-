import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addDaysKey, vnDateKey } from '../../utils/format';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Cách gom trên URL (?gom=) ↔ API */
export const GROUPS = { ngay: 'day', tuan: 'week', thang: 'month', quy: 'quarter' };
export const GROUP_SLUGS = Object.fromEntries(Object.entries(GROUPS).map(([slug, api]) => [api, slug]));

/** Khoảng ngày của lựa chọn nhanh (theo ngày Việt Nam), kết thúc hôm nay */
export const presetRange = (preset, today = vnDateKey(new Date())) => {
  const [year, month] = today.split('-');
  const starts = {
    7: addDaysKey(today, -6),
    30: addDaysKey(today, -29),
    month: `${year}-${month}-01`,
    quarter: `${year}-${String(Math.floor((Number(month) - 1) / 3) * 3 + 1).padStart(2, '0')}-01`,
    year: `${year}-01-01`,
  };
  return { from: starts[preset], to: today };
};

/** Lựa chọn nhanh đang khớp với khoảng ngày; không khớp → 'custom' */
export const presetOf = (from, to) =>
  ['30', '7', 'month', 'quarter', 'year'].find((key) => {
    const range = presetRange(key);
    return range.from === from && range.to === to;
  }) ?? 'custom';

/**
 * Khoảng thời gian thống kê lưu trên URL: ?tu=2026-11-01&den=2026-11-30&gom=ngay&so-sanh=1 (mặc định 30 ngày).
 * @returns {{ from, to, groupBy: string|undefined, compare: boolean, params: object, update: (changes: object) => void }}
 */
export default function useStatsRange() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tu = searchParams.get('tu');
  const den = searchParams.get('den');
  const valid = DATE.test(tu ?? '') && DATE.test(den ?? '') && tu <= den;
  const { from, to } = valid ? { from: tu, to: den } : presetRange('30');
  const groupBy = GROUPS[searchParams.get('gom')];
  const compare = searchParams.get('so-sanh') === '1';

  const params = useMemo(
    () => ({ from, to, ...(groupBy && { groupBy }), ...(compare && { compare: 1 }) }),
    [from, to, groupBy, compare],
  );

  /** changes: { tu, den, gom, 'so-sanh', ... }; giá trị rỗng → xoá tham số */
  const update = (changes) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(changes).forEach(([key, value]) => {
        if (value) next.set(key, value);
        else next.delete(key);
      });
      return next;
    });

  return { from, to, groupBy, compare, params, update };
}
