import { useEffect, useRef } from 'react';
import vi from '../../i18n/vi';
import { Popover } from '../../utils/bootstrap';

const t = vi.apply;
const PARTS = ['skill', 'schedule', 'location', 'industry', 'profile'];

/** Nội dung popover "Vì sao?": 5 tiêu chí, tiêu chí không áp dụng ghi rõ */
const breakdownHtml = (match) => {
  const rows = PARTS.map((key) => {
    const value = match[key];
    const text = value === null || value === undefined ? `<span class="text-body-secondary">${t.notApplicable}</span>` : `<strong>${Math.round(value)}%</strong>`;
    return `<li class="d-flex justify-content-between gap-3"><span>${t.matchParts[key]}</span>${text}</li>`;
  }).join('');
  return `<ul class="list-unstyled mb-0 small" style="min-width:200px">${rows}</ul>`;
};

/**
 * "Phù hợp 85%" + link "Vì sao?" mở popover chia 5 tiêu chí. match = null → không hiện gì.
 * @param {{ match: { total, skill, schedule, location, industry, profile } | null }} props
 */
export default function MatchScore({ match }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!match || !ref.current) return undefined;
    const popover = new Popover(ref.current, {
      title: t.matchTitle,
      content: breakdownHtml(match),
      html: true,
      trigger: 'focus',
      placement: 'top',
    });
    return () => popover.dispose();
  }, [match]);

  if (!match) return null;
  return (
    <span className="d-inline-flex align-items-center gap-2">
      <span className="badge rounded-pill badge-soft badge-soft-success badge-md">
        <i className="bi bi-stars" aria-hidden="true" />
        {t.match(Math.round(match.total))}
      </span>
      <button ref={ref} type="button" className="btn btn-link btn-sm p-0" aria-label={`${t.why} ${t.matchTitle}`}>
        {t.why}
      </button>
    </span>
  );
}
