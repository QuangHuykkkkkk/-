import { useEffect, useId, useState } from 'react';
import AreaSelect from '../../../components/catalog/AreaSelect';
import { useCatalog } from '../../../components/catalog/catalogCache';
import SkillPicker from '../../../components/catalog/SkillPicker';
import AppModal from '../../../components/common/AppModal';
import WeekGrid from '../../../components/common/WeekGrid';
import vi from '../../../i18n/vi';
import { summaryText } from '../../../utils/availability';
import { GROUPS } from './applicantsQuery';

const t = vi.applicants;

function Group({ id, title, children }) {
  return (
    <fieldset className="applicant-filter-group" aria-labelledby={id}>
      <legend id={id} className="fs-6 fw-bold mb-2">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

/** Ô chữ ghi vào bộ lọc khi rời ô / nhấn Enter (tránh tạo mục lịch sử cho từng ký tự) */
function CommitInput({ id, value, onCommit, ...rest }) {
  const [text, setText] = useState(value ?? '');
  useEffect(() => setText(value ?? ''), [value]);
  const commit = () => text !== (value ?? '') && onCommit(text);
  return (
    <input
      id={id}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        }
      }}
      {...rest}
    />
  );
}

/**
 * Bộ lọc ứng viên (cột trái ≥ 992px, Offcanvas trên điện thoại).
 * @param {{ value: object, onChange: (next: object) => void }} props
 */
export default function ApplicantFilters({ value, onChange }) {
  const baseId = useId();
  const skillsCatalog = useCatalog('skills');
  const provinces = useCatalog('locations');
  const [area, setArea] = useState({ province: null, ward: null });
  const wards = useCatalog('locations', { parentId: area.province ?? '' }, Boolean(area.province));
  const [areaNames, setAreaNames] = useState({});
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [draftSlots, setDraftSlots] = useState([]);
  const set = (patch) => onChange({ ...value, ...patch, page: 1 });
  const toggle = (list, x) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

  const skillValue = value.skills.map((id) => ({ id, name: skillsCatalog.items.find((s) => s.id === id)?.name ?? `#${id}`, isRequired: true }));

  const addArea = () => {
    const id = area.ward ?? area.province;
    if (!id || value.areas.includes(id)) return;
    const ward = wards.items.find((w) => w.id === area.ward);
    const province = provinces.items.find((p) => p.id === area.province);
    setAreaNames((m) => ({ ...m, [id]: [ward?.name, province?.name].filter(Boolean).join(', ') }));
    set({ areas: [...value.areas, id] });
    setArea({ province: area.province, ward: null });
  };
  const areaLabel = (id) => areaNames[id] ?? provinces.items.find((p) => p.id === id)?.name ?? `#${id}`;

  return (
    <div className="d-grid gap-4">
      <Group id={`${baseId}-status`} title={t.filterStatus}>
        {GROUPS.map((g) => (
          <div className="form-check" key={g}>
            <input
              className="form-check-input"
              type="checkbox"
              id={`${baseId}-g-${g}`}
              checked={value.groups.includes(g)}
              onChange={() => set({ groups: toggle(value.groups, g) })}
            />
            <label className="form-check-label" htmlFor={`${baseId}-g-${g}`}>
              {t.groups[g]}
            </label>
          </div>
        ))}
        <div className="form-check form-switch mt-2">
          <input className="form-check-input" type="checkbox" role="switch" id={`${baseId}-unseen`} checked={Boolean(value.unseen)} onChange={(e) => set({ unseen: e.target.checked })} />
          <label className="form-check-label" htmlFor={`${baseId}-unseen`}>
            <span className="unseen-dot me-1" aria-hidden="true" />
            {t.filterUnseen}
          </label>
        </div>
      </Group>

      <Group id={`${baseId}-skills`} title={t.filterSkills}>
        <SkillPicker value={skillValue} onChange={(list) => set({ skills: list.map((s) => s.id) })} label={t.filterSkills} />
      </Group>

      <Group id={`${baseId}-school`} title={t.filterSchool}>
        <label htmlFor={`${baseId}-school-input`} className="visually-hidden">
          {t.filterSchool}
        </label>
        <CommitInput
          id={`${baseId}-school-input`}
          className="form-control form-control-sm"
          value={value.school}
          placeholder={t.filterSchoolPlaceholder}
          maxLength={100}
          onCommit={(school) => set({ school: school.trim() })}
        />
      </Group>

      <Group id={`${baseId}-area`} title={t.filterArea}>
        <AreaSelect province={area.province} ward={area.ward} onChange={setArea} />
        <button type="button" className="btn btn-sm btn-outline-primary mt-2" onClick={addArea} disabled={!area.province}>
          {vi.student.add}
        </button>
        {value.areas.length > 0 && (
          <ul className="list-unstyled d-flex flex-wrap gap-1 mt-2 mb-0">
            {value.areas.map((id) => (
              <li key={id} className="badge rounded-pill badge-soft badge-soft-info">
                {areaLabel(id)}
                <button
                  type="button"
                  className="btn btn-sm btn-link p-0 ms-1 text-reset"
                  aria-label={vi.student.remove(areaLabel(id))}
                  onClick={() => set({ areas: value.areas.filter((x) => x !== id) })}
                >
                  <i className="bi bi-x-lg" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Group>

      <Group id={`${baseId}-slots`} title={t.filterSlots}>
        <p className="small text-body-secondary mb-2">{t.filterSlotsHint}</p>
        <button
          type="button"
          className="btn btn-sm btn-outline-primary"
          onClick={() => {
            setDraftSlots(value.slots);
            setCalendarOpen(true);
          }}
        >
          <i className="bi bi-calendar-week me-1" aria-hidden="true" />
          {vi.jobSearch.pickOnCalendar}
        </button>
        {value.slots.length > 0 && (
          <div className="small mt-2 d-flex align-items-center gap-2">
            <span>{t.filterSlotsCount(value.slots.length)}</span>
            <button type="button" className="btn btn-link btn-sm p-0" onClick={() => set({ slots: [] })}>
              {t.clear}
            </button>
          </div>
        )}
      </Group>

      <Group id={`${baseId}-dates`} title={t.filterDates}>
        <div className="row g-2">
          <div className="col-6">
            <label htmlFor={`${baseId}-from`} className="form-label small mb-1">
              {t.from}
            </label>
            <input id={`${baseId}-from`} type="date" className="form-control form-control-sm" value={value.from} max={value.to || undefined} onChange={(e) => set({ from: e.target.value })} />
          </div>
          <div className="col-6">
            <label htmlFor={`${baseId}-to`} className="form-label small mb-1">
              {t.to}
            </label>
            <input id={`${baseId}-to`} type="date" className="form-control form-control-sm" value={value.to} min={value.from || undefined} onChange={(e) => set({ to: e.target.value })} />
          </div>
        </div>
      </Group>

      <Group id={`${baseId}-score`} title={t.filterScore}>
        <div className="d-flex align-items-center gap-2">
          <input
            id={`${baseId}-score-range`}
            type="range"
            className="form-range"
            min={0}
            max={100}
            step={10}
            value={value.minScore ?? 0}
            aria-label={t.filterScore}
            onChange={(e) => set({ minScore: Number(e.target.value) || null })}
          />
          <span className="fw-semibold" style={{ minWidth: '2.5rem' }}>
            {value.minScore ?? 0}
          </span>
        </div>
      </Group>

      <AppModal
        show={calendarOpen}
        size="lg"
        title={t.filterSlots}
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
                set({ slots: draftSlots });
                setCalendarOpen(false);
              }}
            >
              {t.apply}
            </button>
          </>
        }
      >
        <p className="small text-body-secondary">{t.filterSlotsHint}</p>
        <WeekGrid mode="edit" value={draftSlots} onChange={setDraftSlots} maxHour={24} label={t.filterSlots} />
        <p className="small fw-semibold mt-2 mb-0">{summaryText(draftSlots)}</p>
      </AppModal>
    </div>
  );
}
