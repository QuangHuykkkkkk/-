import { useEffect, useState } from 'react';
import { searchSchools } from '../../api/studentApi';
import useDebounce from '../../hooks/useDebounce';
import vi from '../../i18n/vi';

/**
 * Ô "Trường": gõ tự do, có gợi ý danh sách trường phổ biến (GET /catalog/schools?q=) qua <datalist>.
 * @param {object} props
 * @param {string} props.id
 * @param {string} props.label
 * @param {string} props.value
 * @param {(value: string) => void} props.onChange
 * @param {() => void} [props.onBlur]
 * @param {string} [props.error]
 */
export default function SchoolInput({ id, label, value, onChange, onBlur, error }) {
  const [options, setOptions] = useState([]);
  const query = useDebounce(value.trim(), 300);

  useEffect(() => {
    let active = true;
    searchSchools(query)
      .then((list) => active && setOptions((list ?? []).map((x) => x.name)))
      .catch(() => active && setOptions([]));
    return () => {
      active = false;
    };
  }, [query]);

  return (
    <div>
      <label htmlFor={id} className="form-label fw-medium">
        {label}
      </label>
      <input
        id={id}
        className={`form-control ${error ? 'is-invalid' : ''}`}
        list={`${id}-list`}
        value={value}
        maxLength={150}
        autoComplete="off"
        placeholder={vi.studentProfile.fields.schoolPlaceholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <datalist id={`${id}-list`}>
        {options.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {error && (
        <div id={`${id}-error`} className="invalid-feedback">
          {error}
        </div>
      )}
    </div>
  );
}
