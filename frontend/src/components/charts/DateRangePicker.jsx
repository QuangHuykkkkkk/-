import { useEffect, useId, useState } from 'react';
import vi from '../../i18n/vi';
import { formatDate } from '../../utils/format';
import { GROUP_SLUGS, GROUPS, presetOf, presetRange } from './useStatsRange';

const t = vi.dateRange;
const PRESETS = ['7', '30', 'month', 'quarter', 'year', 'custom'];

/**
 * Chọn khoảng thời gian, cách gom và so sánh kỳ trước (trạng thái nằm trên URL, xem useStatsRange).
 * @param {object} props
 * @param {ReturnType<import('./useStatsRange').default>} props.range
 * @param {{ from, to, groupBy, previous }} [props.period]  Kỳ server đã dùng (để hiện cách gom tự động, kỳ trước)
 * @param {boolean} [props.allowCompare=true]
 * @param {React.ReactNode} [props.children]  Bộ lọc khác cùng hàng
 */
export default function DateRangePicker({ range, period, allowCompare = true, children }) {
  const id = useId();
  const preset = presetOf(range.from, range.to);
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState({ from: range.from, to: range.to });
  const [error, setError] = useState('');
  const showCustom = custom || preset === 'custom';

  useEffect(() => {
    setDraft({ from: range.from, to: range.to });
    setError('');
  }, [range.from, range.to]);

  const choose = (key) => {
    if (key === 'custom') {
      setCustom(true);
      return;
    }
    setCustom(false);
    const next = presetRange(key);
    range.update({ tu: next.from, den: next.to });
  };

  const apply = (event) => {
    event.preventDefault();
    if (!draft.from || !draft.to) setError(t.required);
    else if (draft.from > draft.to) setError(t.invalid);
    else {
      setError('');
      range.update({ tu: draft.from, den: draft.to });
    }
  };

  return (
    <div className="card mb-3">
      <div className="card-body py-3 d-grid gap-3">
        <div className="d-flex flex-wrap align-items-end gap-3">
          <div className="d-flex flex-wrap gap-1" role="group" aria-label={t.label}>
            {PRESETS.map((key) => {
              const active = key === 'custom' ? showCustom : !showCustom && preset === key;
              return (
                <button
                  key={key}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-outline-secondary'}`}
                  aria-pressed={active}
                  onClick={() => choose(key)}
                >
                  {t.presets[key]}
                </button>
              );
            })}
          </div>
          <div className="d-flex align-items-center gap-2">
            <label htmlFor={`${id}-group`} className="small text-body-secondary text-nowrap">
              {t.groupBy}
            </label>
            <select
              id={`${id}-group`}
              className="form-select form-select-sm w-auto"
              value={range.groupBy ?? ''}
              onChange={(e) => range.update({ gom: GROUP_SLUGS[e.target.value] })}
            >
              <option value="">{t.auto(period && !range.groupBy ? t.groups[period.groupBy] : t.autoHint)}</option>
              {Object.values(GROUPS).map((g) => (
                <option key={g} value={g}>
                  {t.groups[g]}
                </option>
              ))}
            </select>
          </div>
          {allowCompare && (
            <div className="form-check mb-1">
              <input
                id={`${id}-compare`}
                className="form-check-input"
                type="checkbox"
                checked={range.compare}
                onChange={(e) => range.update({ 'so-sanh': e.target.checked ? '1' : '' })}
              />
              <label className="form-check-label" htmlFor={`${id}-compare`}>
                {t.compare}
              </label>
            </div>
          )}
          {children}
        </div>

        {showCustom && (
          <form className="d-flex flex-wrap align-items-end gap-2" onSubmit={apply} noValidate>
            {['from', 'to'].map((key) => (
              <div key={key}>
                <label htmlFor={`${id}-${key}`} className="form-label small mb-1">
                  {t[key]}
                </label>
                <input
                  id={`${id}-${key}`}
                  type="date"
                  className={`form-control form-control-sm ${error ? 'is-invalid' : ''}`}
                  value={draft[key]}
                  onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
                  aria-describedby={error ? `${id}-error` : undefined}
                />
              </div>
            ))}
            <button type="submit" className="btn btn-sm btn-primary">
              {t.apply}
            </button>
            {error && (
              <div id={`${id}-error`} className="small text-danger-emphasis w-100" role="alert">
                {error}
              </div>
            )}
          </form>
        )}

        <div className="small text-body-secondary" aria-live="polite">
          {t.showing(formatDate(range.from), formatDate(range.to))}
          {allowCompare && period?.previous && <> · {t.previous(formatDate(period.previous.from), formatDate(period.previous.to))}</>}
        </div>
      </div>
    </div>
  );
}
