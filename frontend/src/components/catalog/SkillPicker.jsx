import { useEffect, useId, useState } from 'react';
import useDebounce from '../../hooks/useDebounce';
import vi from '../../i18n/vi';
import { loadCatalog } from './catalogCache';
import './SkillPicker.css';

const t = vi.pickers;

/**
 * Chọn nhiều kỹ năng từ danh mục (không cho nhập tự do).
 * Ô gõ có gợi ý (gọi /catalog/skills?q=, debounce 300ms); ↑/↓ để di chuyển, Enter để chọn, Esc để đóng.
 *
 * @param {object} props
 * @param {{ id: number, name: string, isRequired: boolean }[]} props.value
 * @param {(skills: { id: number, name: string, isRequired: boolean }[]) => void} props.onChange
 * @param {number} [props.max=15]
 * @param {boolean} [props.withRequiredToggle=false]  Cho bấm vào badge để đổi Bắt buộc / Ưu tiên
 * @param {string} [props.label='Kỹ năng']
 * @param {boolean} [props.disabled]
 * @param {string} [props.error]
 */
export default function SkillPicker({
  value = [],
  onChange,
  max = 15,
  withRequiredToggle = false,
  label = t.skills,
  disabled,
  error,
}) {
  const id = useId();
  const listboxId = `${id}-listbox`;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState({ q: null, items: [] });
  const [activeIndex, setActiveIndex] = useState(0);
  const debouncedQuery = useDebounce(query.trim(), 300);

  const full = value.length >= max;
  const selectedIds = new Set(value.map((s) => s.id));

  useEffect(() => {
    if (!open || !debouncedQuery) return undefined;
    let active = true;
    loadCatalog('skills', { q: debouncedQuery })
      .then((items) => active && setResults({ q: debouncedQuery, items }))
      .catch(() => active && setResults({ q: debouncedQuery, items: [] }));
    return () => {
      active = false;
    };
  }, [debouncedQuery, open]);

  const searching = Boolean(query.trim()) && results.q !== query.trim();
  const options = results.q === query.trim() ? results.items.filter((s) => !selectedIds.has(s.id)) : [];
  const showMenu = open && Boolean(query.trim()) && !full;
  const activeOption = options[Math.min(activeIndex, options.length - 1)];

  const add = (skill) => {
    if (!skill || full || selectedIds.has(skill.id)) return;
    onChange([...value, { id: skill.id, name: skill.name, isRequired: true }]);
    setQuery('');
    setActiveIndex(0);
  };

  const remove = (skillId) => onChange(value.filter((s) => s.id !== skillId));
  const toggleRequired = (skillId) =>
    onChange(value.map((s) => (s.id === skillId ? { ...s, isRequired: !s.isRequired } : s)));

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((i) => Math.min(i + 1, Math.max(options.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter') {
      if (showMenu) {
        event.preventDefault(); // không gửi form
        add(activeOption);
      }
    } else if (event.key === 'Escape') {
      setOpen(false);
    } else if (event.key === 'Backspace' && !query && value.length) {
      remove(value.at(-1).id);
    }
  };

  const describedBy = [error ? `${id}-error` : null, `${id}-count`].filter(Boolean).join(' ');

  return (
    <div>
      <label htmlFor={id} className="form-label fw-medium">
        {label}
      </label>

      <div className="skill-picker">
        <input
          id={id}
          type="text"
          className={`form-control ${error ? 'is-invalid' : ''}`}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showMenu}
          aria-controls={listboxId}
          aria-activedescendant={showMenu && activeOption ? `${id}-opt-${activeOption.id}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          placeholder={full ? t.skillMaxReached(max) : t.skillsPlaceholder}
          value={query}
          disabled={disabled || full}
          autoComplete="off"
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
        />

        {showMenu && (
          <ul id={listboxId} role="listbox" className="skill-picker-menu" aria-label={label}>
            {searching && <li className="skill-picker-hint">{t.skillsSearching}</li>}
            {!searching && options.length === 0 && (
              <li className="skill-picker-hint" role="status">
                {t.skillNotFound}
              </li>
            )}
            {!searching &&
              options.map((skill, index) => (
                <li
                  key={skill.id}
                  id={`${id}-opt-${skill.id}`}
                  role="option"
                  aria-selected={activeOption?.id === skill.id}
                  className={`skill-picker-option ${activeOption?.id === skill.id ? 'is-active' : ''}`}
                  // mousedown để chọn trước khi ô nhập mất focus (onBlur đóng menu)
                  onMouseDown={(e) => {
                    e.preventDefault();
                    add(skill);
                  }}
                  onMouseEnter={() => setActiveIndex(index)}
                >
                  {skill.name}
                </li>
              ))}
          </ul>
        )}
      </div>

      {error && (
        <div id={`${id}-error`} className="invalid-feedback d-block" role="alert">
          {error}
        </div>
      )}

      <div className="d-flex justify-content-between small text-body-secondary mt-1">
        <span>{withRequiredToggle && value.length > 0 ? t.skillToggleHint : ''}</span>
        <span id={`${id}-count`}>{t.skillCount(value.length, max)}</span>
      </div>

      {value.length > 0 && (
        <ul className="list-unstyled d-flex flex-wrap gap-2 mt-2 mb-0" aria-label={t.skillsSelected}>
          {value.map((skill) => (
            <li key={skill.id} className={`skill-chip ${skill.isRequired ? '' : 'is-preferred'}`}>
              {withRequiredToggle ? (
                <button
                  type="button"
                  className="skill-chip-label"
                  aria-pressed={skill.isRequired}
                  aria-label={t.skillToggle(skill.name, skill.isRequired)}
                  onClick={() => toggleRequired(skill.id)}
                  disabled={disabled}
                >
                  {skill.name}
                  <span className="skill-chip-tag">· {skill.isRequired ? t.skillRequired : t.skillPreferred}</span>
                </button>
              ) : (
                <span className="skill-chip-label">{skill.name}</span>
              )}
              <button
                type="button"
                className="skill-chip-remove"
                aria-label={t.skillRemove(skill.name)}
                onClick={() => remove(skill.id)}
                disabled={disabled}
              >
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
