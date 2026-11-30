import vi from '../../i18n/vi';
import { formatNumber, formatPercent } from '../../utils/format';
import './Charts.css';

const t = vi.funnel;
const STEPS = Object.keys(t.steps);

/**
 * Phễu tuyển dụng: số đơn từng bước, tỷ lệ so với bước trước và cột "Rời khỏi".
 * @param {object} props
 * @param {{ applied, reviewing, interviewing, offered, hired, exits: { rejected, withdrawn, offerDeclined } }} props.funnel
 * @param {string} [props.note]
 * @param {string} props.ariaLabel
 */
export default function FunnelBars({ funnel, note, ariaLabel }) {
  const max = Math.max(...STEPS.map((key) => funnel[key]));
  const exits = Object.entries(funnel.exits);
  if (max === 0 && exits.every(([, count]) => count === 0)) {
    return <div className="chart chart-empty">{vi.charts.empty}</div>;
  }
  return (
    <div className="funnel">
      <div className="row g-4">
        <div className="col-lg-8">
          <div role="table" aria-label={ariaLabel}>
            <div className="funnel-row funnel-head" role="row">
              <span role="columnheader">{t.step}</span>
              <span role="presentation" />
              <span className="text-end" role="columnheader">
                {t.count}
              </span>
              <span className="text-end" role="columnheader">
                {t.fromPrevious}
              </span>
            </div>
            {STEPS.map((key, i) => {
              const count = funnel[key];
              const before = i > 0 ? funnel[STEPS[i - 1]] : 0;
              return (
                <div className="funnel-row" role="row" key={key}>
                  <span role="rowheader">{t.steps[key]}</span>
                  <span className="funnel-track" role="presentation">
                    {count > 0 && <span className="funnel-fill d-block" style={{ width: `${(count / max) * 100}%` }} />}
                  </span>
                  <strong className="text-end num" role="cell">
                    {formatNumber(count)}
                  </strong>
                  <span className="text-end text-body-secondary num" role="cell">
                    {before ? formatPercent((count / before) * 100) : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="col-lg-4">
          <h3 className="h6">{t.exits}</h3>
          <dl className="mb-0">
            {exits.map(([key, count]) => (
              <div className="d-flex justify-content-between border-bottom py-2" key={key}>
                <dt className="fw-normal">{t.exitLabels[key]}</dt>
                <dd className="mb-0 fw-semibold num">{formatNumber(count)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {note && (
        <p className="small text-body-secondary mt-3 mb-0">
          <i className="bi bi-info-circle me-1" aria-hidden="true" />
          {note}
        </p>
      )}
    </div>
  );
}
