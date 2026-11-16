import { useEffect, useId, useMemo, useState } from 'react';
import { useCatalog } from '../../components/catalog/catalogCache';
import SkillPicker from '../../components/catalog/SkillPicker';
import AppModal from '../../components/common/AppModal';
import MoneyInput from '../../components/common/MoneyInput';
import WeekGrid from '../../components/common/WeekGrid';
import vi from '../../i18n/vi';
import { SALARY_FILTER_UNITS, SLOT_KEYS } from '../../utils/jobSearch';

const t = vi.jobSearch;
const VISIBLE_INDUSTRIES = 8;

function Group({ title, id, children }) {
  return (
    <fieldset className="job-filter-group" aria-labelledby={id}>
      <legend id={id} className="h6 fw-bold mb-2 fs-6">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

/** Mức lương: chọn đơn vị trước rồi nhập khoảng; ghi vào bộ lọc khi rời ô hoặc nhấn Enter */
function SalaryFilter({ baseId, value, onChange }) {
  const [from, setFrom] = useState(value.salaryFrom);
  const [to, setTo] = useState(value.salaryTo);
  useEffect(() => {
    setFrom(value.salaryFrom);
    setTo(value.salaryTo);
  }, [value.salaryFrom, value.salaryTo]);

  const invalid = from && to && to < from;
  const commit = () => {
    if (invalid) return;
    if (from !== value.salaryFrom || to !== value.salaryTo) onChange({ ...value, salaryFrom: from, salaryTo: to });
  };
  const onKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
    }
  };

  return (
    <div className="d-grid gap-2">
      <div>
        <label htmlFor={`${baseId}-unit`} className="form-label small mb-1">
          {t.salaryUnit}
        </label>
        <select
          id={`${baseId}-unit`}
          className="form-select form-select-sm"
          value={value.salaryUnit ?? ''}
          onChange={(e) =>
            onChange({
              ...value,
              salaryUnit: e.target.value || null,
              ...(e.target.value ? {} : { salaryFrom: null, salaryTo: null }),
            })
          }
        >
          <option value="">{t.salaryUnitAny}</option>
          {SALARY_FILTER_UNITS.map((unit) => (
            <option key={unit} value={unit}>
              {vi.job.salaryUnits[unit]}
            </option>
          ))}
        </select>
      </div>
      {value.salaryUnit && (
        <div className="row g-2">
          <div className="col-6">
            <label htmlFor={`${baseId}-from`} className="form-label small mb-1">
              {t.salaryFrom}
            </label>
            <MoneyInput id={`${baseId}-from`} className="form-control-sm" value={from} onValueChange={setFrom} onBlur={commit} onKeyDown={onKeyDown} />
          </div>
          <div className="col-6">
            <label htmlFor={`${baseId}-to`} className="form-label small mb-1">
              {t.salaryTo}
            </label>
            <MoneyInput
              id={`${baseId}-to`}
              className={`form-control-sm ${invalid ? 'is-invalid' : ''}`}
              value={to}
              onValueChange={setTo}
              onBlur={commit}
              onKeyDown={onKeyDown}
              aria-invalid={invalid ? true : undefined}
              aria-describedby={invalid ? `${baseId}-to-error` : undefined}
            />
          </div>
          {invalid && (
            <div id={`${baseId}-to-error`} className="col-12 small text-danger" role="alert">
              {t.salaryRangeError}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Các bộ lọc của trang Tìm việc (dùng cho cột trái ≥ 992px và Offcanvas trên điện thoại).
 * @param {object} props
 * @param {object} props.value     Bộ lọc (xem utils/jobSearch.js)
 * @param {(next: object) => void} props.onChange
 */
export default function JobFilters({ value, onChange }) {
  const baseId = useId();
  const industries = useCatalog('industries');
  const skillsCatalog = useCatalog('skills');
  const [showAllIndustries, setShowAllIndustries] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarDraft, setCalendarDraft] = useState([]);

  // Chỉ hiện ngành lá (ngành con, hoặc ngành cấp 1 không có ngành con)
  const leafIndustries = useMemo(() => {
    const parentIds = new Set(industries.items.map((x) => x.parentId).filter(Boolean));
    return industries.items.filter((x) => !parentIds.has(x.id));
  }, [industries.items]);
  const selectedHidden = leafIndustries.slice(VISIBLE_INDUSTRIES).some((x) => value.industries.includes(x.id));
  const visibleIndustries = showAllIndustries || selectedHidden ? leafIndustries : leafIndustries.slice(0, VISIBLE_INDUSTRIES);

  const skillValue = value.skills.map((id) => ({
    id,
    name: skillsCatalog.items.find((s) => s.id === id)?.name ?? `#${id}`,
    isRequired: true,
  }));

  const toggle = (list, item) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  return (
    <div className="d-grid gap-4 job-filters">
      <Group title={t.industries} id={`${baseId}-ind`}>
        {visibleIndustries.map((industry) => (
          <div className="form-check" key={industry.id}>
            <input
              className="form-check-input"
              type="checkbox"
              id={`${baseId}-ind-${industry.id}`}
              checked={value.industries.includes(industry.id)}
              onChange={() => onChange({ ...value, industries: toggle(value.industries, industry.id) })}
            />
            <label className="form-check-label" htmlFor={`${baseId}-ind-${industry.id}`}>
              {industry.name}
            </label>
          </div>
        ))}
        {leafIndustries.length > VISIBLE_INDUSTRIES && !selectedHidden && (
          <button type="button" className="btn btn-link btn-sm px-0" aria-expanded={showAllIndustries} onClick={() => setShowAllIndustries((x) => !x)}>
            {showAllIndustries ? t.showLess : t.showMore(leafIndustries.length - VISIBLE_INDUSTRIES)}
          </button>
        )}
      </Group>

      <Group title={t.salary} id={`${baseId}-sal`}>
        <SalaryFilter baseId={`${baseId}-sal`} value={value} onChange={onChange} />
      </Group>

      <Group title={t.slots} id={`${baseId}-slots`}>
        <div className="d-flex flex-wrap gap-2 mb-2">
          {SLOT_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className={`btn btn-sm rounded-pill ${value.slots.includes(key) ? 'btn-primary' : 'btn-outline-secondary'}`}
              aria-pressed={value.slots.includes(key)}
              onClick={() => onChange({ ...value, slots: toggle(value.slots, key) })}
            >
              {t.slotChips[key]}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-sm btn-outline-primary"
          onClick={() => {
            setCalendarDraft(value.calendar);
            setCalendarOpen(true);
          }}
        >
          <i className="bi bi-calendar-week me-1" aria-hidden="true" />
          {t.pickOnCalendar}
        </button>
        {value.calendar.length > 0 && <div className="small text-body-secondary mt-1">{t.calendarCount(value.calendar.length)}</div>}
      </Group>

      <Group title={t.skills} id={`${baseId}-skills`}>
        <SkillPicker value={skillValue} onChange={(list) => onChange({ ...value, skills: list.map((s) => s.id) })} label={t.skills} />
      </Group>

      <Group title={t.deadline} id={`${baseId}-deadline`}>
        <div className="form-check">
          <input
            className="form-check-input"
            type="checkbox"
            id={`${baseId}-deadline-3`}
            checked={value.deadline}
            onChange={(e) => onChange({ ...value, deadline: e.target.checked })}
          />
          <label className="form-check-label" htmlFor={`${baseId}-deadline-3`}>
            {t.deadlineOption}
          </label>
        </div>
      </Group>

      <div className="form-check form-switch">
        <input
          className="form-check-input"
          type="checkbox"
          role="switch"
          id={`${baseId}-verified`}
          checked={value.verified}
          onChange={(e) => onChange({ ...value, verified: e.target.checked })}
        />
        <label className="form-check-label fw-medium" htmlFor={`${baseId}-verified`}>
          {t.verified}
        </label>
      </div>

      <AppModal
        show={calendarOpen}
        size="lg"
        title={t.calendarTitle}
        onHide={() => setCalendarOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-outline-secondary" onClick={() => setCalendarOpen(false)}>
              {vi.common.cancel}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onChange({ ...value, calendar: calendarDraft });
                setCalendarOpen(false);
              }}
            >
              {t.calendarApply}
            </button>
          </>
        }
      >
        <p className="small text-body-secondary">{t.calendarHint}</p>
        <WeekGrid mode="edit" value={calendarDraft} onChange={setCalendarDraft} label={t.calendarTitle} />
      </AppModal>
    </div>
  );
}
