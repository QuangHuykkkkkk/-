import { useEffect, useId, useState } from 'react';
import { getUser, listUsers } from '../../api/adminUsersApi';
import useDebounce from '../../hooks/useDebounce';
import useFetch from '../../hooks/useFetch';
import vi from '../../i18n/vi';

const t = vi.audit;

/**
 * Chọn người thực hiện: tìm theo tên / email, hoặc "Hệ thống".
 * @param {{ value: string, onChange: (value: string) => void }} props  value: '' | 'system' | '<id người dùng>'
 */
export default function ActorPicker({ value, onChange }) {
  const id = useId();
  const [query, setQuery] = useState('');
  const keyword = useDebounce(query.trim(), 300);
  const results = useFetch(() => (keyword ? listUsers({ q: keyword, pageSize: 6, sort: 'email' }) : Promise.resolve(null)), [keyword]);
  const selected = useFetch(() => (/^\d+$/.test(value) ? getUser(value) : Promise.resolve(null)), [value]);

  useEffect(() => setQuery(''), [value]);

  if (value) {
    const name = value === 'system' ? t.system : (selected.data?.user.name ?? t.actorId(value));
    return (
      <div>
        <div className="form-label small mb-1">{t.actor}</div>
        <span className="d-flex align-items-center border rounded ps-2 bg-body-tertiary">
          <span className="small text-truncate me-auto">{name}</span>
          <button type="button" className="btn btn-sm btn-link text-body" onClick={() => onChange('')} aria-label={t.clearActor}>
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </span>
      </div>
    );
  }

  const items = keyword && query.trim() === keyword ? results.data?.items : null;
  return (
    <div className="position-relative">
      <label htmlFor={id} className="form-label small mb-1">
        {t.actor}
      </label>
      <div className="input-group input-group-sm">
        <input
          id={id}
          type="search"
          className="form-control"
          placeholder={t.actorPlaceholder}
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="btn btn-outline-secondary" onClick={() => onChange('system')}>
          {t.system}
        </button>
      </div>
      {items && (
        <div className="list-group position-absolute start-0 end-0 shadow z-3 mt-1">
          {items.length === 0 && <div className="list-group-item small text-body-secondary">{t.actorNone}</div>}
          {items.map((user) => (
            <button key={user.id} type="button" className="list-group-item list-group-item-action small" onClick={() => onChange(String(user.id))}>
              <span className="fw-semibold d-block text-truncate">{user.name}</span>
              <span className="text-body-secondary d-block text-truncate">{user.email}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
