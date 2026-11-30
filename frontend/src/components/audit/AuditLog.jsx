import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { exportAuditLogs, listAuditLogs } from '../../api/auditApi';
import useFetch from '../../hooks/useFetch';
import useToast from '../../hooks/useToast';
import useUrlFilters from '../../hooks/useUrlFilters';
import vi from '../../i18n/vi';
import { addDaysKey, formatDateTime, vnDateKey } from '../../utils/format';
import EmptyState from '../common/EmptyState';
import LoadError from '../common/LoadError';
import SkeletonBlocks from '../common/SkeletonBlocks';
import ActorPicker from './ActorPicker';
import AuditDetailPanel from './AuditDetailPanel';
import './Audit.css';

const t = vi.audit;
const TIMES = [
  ['hom-nay', 'today'],
  ['7', '7'],
  ['30', '30'],
  ['tuy-chon', 'custom'],
];
const FILTER_KEYS = ['thoi-gian', 'tu', 'den', 'nguoi', 'vai-tro', 'nhom', 'doi-tuong', 'ma'];

/** Khoảng ngày của bộ lọc thời gian ('' = mọi lúc) */
const rangeOf = (time, from, to) => {
  const today = vnDateKey(new Date());
  if (time === 'hom-nay') return { from: today, to: today };
  if (time === '7' || time === '30') return { from: addDaysKey(today, 1 - Number(time)), to: today };
  if (time === 'tuy-chon') return { ...(from && { from }), ...(to && { to }) };
  return {};
};

/**
 * Bảng nhật ký hoạt động (chỉ đọc), bộ lọc và con trỏ trang nằm trên URL.
 * @param {object} props
 * @param {number} [props.userId]  Cố định theo một người dùng (tab "Hoạt động"): ẩn bộ lọc người thực hiện, xem mọi thời gian
 */
export default function AuditLog({ userId }) {
  const id = useId();
  const toast = useToast();
  const { get, set } = useUrlFilters(['con-tro']);
  const [selected, setSelected] = useState(null);
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const entityId = /^\d+$/.test(get('ma')) ? get('ma') : '';
  // Xem lịch sử của một đối tượng / người dùng → mặc định mọi thời gian; còn lại mặc định 7 ngày
  const time = get('thoi-gian') || (userId || entityId ? '' : '7');
  const actor = userId ? '' : get('nguoi');
  const params = {
    ...rangeOf(time, get('tu'), get('den')),
    ...(userId && { userId }),
    ...(actor === 'system' && { actor: 'system' }),
    ...(/^\d+$/.test(actor) && { actorId: actor }),
    ...(get('vai-tro') && { role: get('vai-tro') }),
    ...(get('nhom') && { group: get('nhom') }),
    ...(get('doi-tuong') && { entityType: get('doi-tuong') }),
    ...(entityId && { entityId }),
  };
  const cursor = get('con-tro');
  const key = JSON.stringify({ ...params, cursor });
  const { data, loading, error, reload } = useFetch(() => listAuditLogs({ ...params, ...(cursor && { cursor }) }), [key]);
  const hasFilters = FILTER_KEYS.some((k) => get(k));
  const options = data?.filters ?? { groups: [], entityTypes: [], roles: [] };

  const download = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportAuditLogs(params);
      toast.success(t.exported);
    } catch (err) {
      toast.error(err?.message || vi.errors.generic);
    } finally {
      setExporting(false);
    }
  };

  const select = (param, label, all, items) => (
    <div className="col-6 col-md-4 col-xl-2">
      <label htmlFor={`${id}-${param}`} className="form-label small mb-1">
        {label}
      </label>
      <select id={`${id}-${param}`} className="form-select form-select-sm" value={get(param)} onChange={(e) => set({ [param]: e.target.value })}>
        <option value="">{all}</option>
        {items.map((item) => (
          <option key={item.key} value={item.key}>
            {item.label}
          </option>
        ))}
      </select>
    </div>
  );

  const openDetail = (entry) => {
    setSelected(entry);
    setOpen(true);
  };

  let body;
  if (error) {
    body = <LoadError message={t.loadError} onRetry={reload} />;
  } else if (!data) {
    body = <SkeletonBlocks heights={[48, 48, 48, 48, 48]} />;
  } else if (!data.items.length) {
    body = (
      <div className="card">
        <EmptyState icon="bi-journal-text" title={t.empty} description={t.emptyText} />
      </div>
    );
  } else {
    body = (
      <div className={`card ${loading ? 'opacity-75' : ''}`}>
        <div className="table-responsive" tabIndex={0} role="region" aria-label={t.title}>
          <table className="table table-hover mb-0 audit-table">
            <thead>
              <tr>
                {Object.entries(t.columns).map(([column, label]) => (
                  <th key={column} scope="col" className="text-nowrap">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.items.map((entry) => (
                <tr key={entry.id}>
                  <td className="text-nowrap small">{formatDateTime(entry.occurredAt)}</td>
                  <td className="audit-cell">
                    {entry.actor?.id ? <Link to={`/admin/nguoi-dung/${entry.actor.id}`}>{entry.actor.name}</Link> : (entry.actor?.name ?? t.system)}
                    {entry.actor && <span className="d-block small text-body-secondary">{vi.roles[entry.actor.role]}</span>}
                  </td>
                  <td className="audit-cell">
                    <button
                      type="button"
                      className="btn btn-link p-0 text-start"
                      onClick={() => openDetail(entry)}
                      aria-label={t.viewDetail(`${entry.actionLabel}, ${formatDateTime(entry.occurredAt)}`)}
                    >
                      {entry.actionLabel}
                    </button>
                  </td>
                  <td className="audit-cell">
                    {entry.entity.url ? (
                      <Link to={entry.entity.url}>{entry.entity.label || `#${entry.entity.id}`}</Link>
                    ) : (
                      <Link
                        to={`/admin/nhat-ky?doi-tuong=${entry.entity.type}&ma=${entry.entity.id}`}
                        title={t.filterEntity(entry.entity.label || `#${entry.entity.id}`)}
                      >
                        {entry.entity.label || `#${entry.entity.id}`}
                      </Link>
                    )}
                    <span className="d-block small text-body-secondary">{entry.entity.typeLabel}</span>
                  </td>
                  <td className="audit-cell small">{entry.summary || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(data.prevCursor || data.nextCursor) && (
          <nav className="card-footer bg-body d-flex justify-content-between" aria-label={t.paging}>
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={!data.prevCursor || loading} onClick={() => set({ 'con-tro': data.prevCursor })}>
              <i className="bi bi-chevron-left me-1" aria-hidden="true" />
              {t.newer}
            </button>
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={!data.nextCursor || loading} onClick={() => set({ 'con-tro': data.nextCursor })}>
              {t.older}
              <i className="bi bi-chevron-right ms-1" aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="card mb-3">
        <div className="card-body py-3">
          <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
            <div className="d-flex flex-wrap gap-1" role="group" aria-label={t.time}>
              {userId && (
                <button type="button" className={`btn btn-sm ${time === '' ? 'btn-primary' : 'btn-outline-secondary'}`} aria-pressed={time === ''} onClick={() => set({ 'thoi-gian': '' })}>
                  {t.allTime}
                </button>
              )}
              {TIMES.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`btn btn-sm ${time === value ? 'btn-primary' : 'btn-outline-secondary'}`}
                  aria-pressed={time === value}
                  onClick={() => set({ 'thoi-gian': value })}
                >
                  {t.times[label]}
                </button>
              ))}
            </div>
            {time === 'tuy-chon' &&
              [
                ['tu', t.from],
                ['den', t.to],
              ].map(([param, label]) => (
                <div key={param} className="d-flex align-items-center gap-1">
                  <label htmlFor={`${id}-${param}`} className="small text-nowrap">
                    {label}
                  </label>
                  <input id={`${id}-${param}`} type="date" className="form-control form-control-sm" value={get(param)} onChange={(e) => set({ [param]: e.target.value })} />
                </div>
              ))}
            <div className="ms-auto d-flex gap-2">
              {hasFilters && (
                <button type="button" className="btn btn-sm btn-link" onClick={() => set(Object.fromEntries(FILTER_KEYS.map((k) => [k, ''])))}>
                  {t.clear}
                </button>
              )}
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={download} disabled={exporting}>
                {exporting ? (
                  <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
                ) : (
                  <i className="bi bi-download me-1" aria-hidden="true" />
                )}
                {t.export}
              </button>
            </div>
          </div>
          <div className="row g-2">
            {!userId && (
              <div className="col-12 col-md-8 col-xl-4">
                <ActorPicker value={actor} onChange={(value) => set({ nguoi: value })} />
              </div>
            )}
            {!userId && select('vai-tro', t.role, t.allRoles, options.roles)}
            {select('nhom', t.group, t.allGroups, options.groups)}
            {select('doi-tuong', t.entityType, t.allEntities, options.entityTypes)}
            <div className="col-6 col-md-4 col-xl-2">
              <label htmlFor={`${id}-ma`} className="form-label small mb-1">
                {t.entityId}
              </label>
              <input
                id={`${id}-ma`}
                type="text"
                inputMode="numeric"
                className="form-control form-control-sm"
                value={get('ma')}
                onChange={(e) => set({ ma: e.target.value.replace(/\D/g, '').slice(0, 9) })}
              />
            </div>
          </div>
        </div>
      </div>
      {body}
      <AuditDetailPanel entry={selected} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
