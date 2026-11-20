import { useId, useState } from 'react';
import vi from '../../../i18n/vi';
import { completenessTone } from '../../../utils/studentProfile';

const t = vi.studentProfile;
const R = 40;
const C = 2 * Math.PI * R;

/** Vòng tròn phần trăm (SVG thuần) */
export function CompletenessRing({ pct }) {
  const tone = completenessTone(pct);
  return (
    <svg className={`completeness-ring tone-${tone}`} viewBox="0 0 100 100" role="img" aria-label={t.completenessPct(pct)}>
      <circle className="ring-track" cx="50" cy="50" r={R} />
      <circle className="ring-value" cx="50" cy="50" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} />
      <text x="50" y="50" textAnchor="middle" dominantBaseline="central">
        {pct}%
      </text>
    </svg>
  );
}

/**
 * Thẻ "Mức hoàn thiện": vòng tròn + danh sách mục còn thiếu (bấm → cuộn tới thẻ và mở chế độ sửa).
 * Trên điện thoại (collapsible): thu gọn, bấm để mở danh sách.
 * @param {object} props
 * @param {{ pct: number, missing: { key, section, label, benefit }[] }} props.completeness
 * @param {(section: string) => void} props.onPick
 * @param {boolean} [props.collapsible=false]
 */
export default function CompletenessCard({ completeness, onPick, collapsible = false }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const { pct, missing } = completeness;
  const showList = !collapsible || open;

  return (
    <section className="card mb-3" aria-labelledby={`${listId}-title`}>
      <div className="card-body">
        <div className="d-flex align-items-center gap-3">
          <CompletenessRing pct={pct} />
          <div className="min-w-0">
            <h2 id={`${listId}-title`} className="h6 fw-bold mb-1">
              {t.completenessTitle}
            </h2>
            {missing.length === 0 ? (
              <p className="small text-success-emphasis mb-0">{t.completenessDone}</p>
            ) : (
              collapsible && (
                <button type="button" className="btn btn-link btn-sm px-0" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((o) => !o)}>
                  {open ? t.hideMissing : t.showMissing(missing.length)}
                </button>
              )
            )}
          </div>
        </div>

        {missing.length > 0 && showList && (
          <div id={listId} className="mt-3">
            <div className="small fw-semibold text-body-secondary mb-1">{t.missingTitle}</div>
            <ul className="list-unstyled mb-0 d-grid gap-1">
              {missing.map((item) => (
                <li key={item.key}>
                  <button type="button" className="btn btn-link text-start p-0 small" onClick={() => onPick(item.section)}>
                    <i className="bi bi-plus-circle me-1" aria-hidden="true" />
                    <span className="fw-medium">{item.label}</span>
                    <span className="text-body-secondary">: {item.benefit}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
