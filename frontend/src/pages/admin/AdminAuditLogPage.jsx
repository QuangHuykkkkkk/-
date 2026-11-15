import { useCallback, useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as adminApi from '../../api/adminApi';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import Pagination from '../../components/common/Pagination';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import { formatDateTime } from '../../utils/format';
import ApiErrorAlert from '../auth/ApiErrorAlert';

const t = vi.admin.audit;
const PAGE_SIZE = 20;
const GROUPS = Object.keys(t.groups);
/** Đường dẫn tới đối tượng của nhật ký */
const TARGET_LINK = {
  user: (id) => `/admin/nguoi-dung/${id}`,
  job: (id) => `/admin/kiem-duyet-tin/${id}`,
  verification: (id) => `/admin/duyet-xac-minh/${id}`,
  report: (id) => `/admin/bao-cao-vi-pham/${id}`,
};
const PARAMS = { nhom: 'action', 'nguoi-thuc-hien': 'actorId', q: 'q', 'tu-ngay': 'from', 'den-ngay': 'to', trang: 'page' };

/** Admin: nhật ký thao tác quản trị. */
export default function AdminAuditLogPage() {
  useDocumentTitle(t.title);
  const ids = { group: useId(), actor: useId(), from: useId(), to: useId(), q: useId() };
  const [searchParams, setSearchParams] = useSearchParams();
  const get = (key) => searchParams.get(key) ?? '';
  const [keyword, setKeyword] = useState(get('q'));
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const query = searchParams.toString();

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const params = Object.fromEntries(
        [...new URLSearchParams(query).entries()].filter(([k, v]) => PARAMS[k] && v).map(([k, v]) => [PARAMS[k], v]),
      );
      const data = await adminApi.listAuditLogs({ ...params, pageSize: PAGE_SIZE });
      setState({ loading: false, error: null, data });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('trang');
    setSearchParams(next);
  };
  const filtered = ['nhom', 'nguoi-thuc-hien', 'q', 'tu-ngay', 'den-ngay'].some((k) => get(k));

  const data = state.data;
  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <section className="card mb-3">
        <div className="card-body py-3">
          <div className="row g-2 align-items-end">
            <div className="col-6 col-lg-2">
              <label htmlFor={ids.group} className="form-label small fw-medium mb-1">
                {t.group}
              </label>
              <select id={ids.group} className="form-select form-select-sm" value={get('nhom')} onChange={(e) => setParam('nhom', e.target.value)}>
                <option value="">{vi.admin.common.all}</option>
                {GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {t.groups[g]}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6 col-lg-3">
              <label htmlFor={ids.actor} className="form-label small fw-medium mb-1">
                {t.actor}
              </label>
              <select id={ids.actor} className="form-select form-select-sm" value={get('nguoi-thuc-hien')} onChange={(e) => setParam('nguoi-thuc-hien', e.target.value)}>
                <option value="">{vi.admin.common.all}</option>
                {data?.actors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6 col-lg-2">
              <label htmlFor={ids.from} className="form-label small fw-medium mb-1">
                {t.from}
              </label>
              <input id={ids.from} type="date" className="form-control form-control-sm" value={get('tu-ngay')} onChange={(e) => setParam('tu-ngay', e.target.value)} />
            </div>
            <div className="col-6 col-lg-2">
              <label htmlFor={ids.to} className="form-label small fw-medium mb-1">
                {t.to}
              </label>
              <input id={ids.to} type="date" className="form-control form-control-sm" value={get('den-ngay')} onChange={(e) => setParam('den-ngay', e.target.value)} />
            </div>
            <form
              className="col-lg-3"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                setParam('q', keyword.trim());
              }}
            >
              <label htmlFor={ids.q} className="visually-hidden">
                {t.searchPlaceholder}
              </label>
              <div className="input-group input-group-sm">
                <input id={ids.q} className="form-control" placeholder={t.searchPlaceholder} value={keyword} onChange={(e) => setKeyword(e.target.value)} />
                <button type="submit" className="btn btn-outline-primary" aria-label={vi.admin.common.search}>
                  <i className="bi bi-search" aria-hidden="true" />
                </button>
              </div>
            </form>
          </div>
          {filtered && (
            <button
              type="button"
              className="btn btn-link btn-sm px-0 mt-2"
              onClick={() => {
                setKeyword('');
                setSearchParams({});
              }}
            >
              {t.clear}
            </button>
          )}
        </div>
      </section>

      {state.error && <ApiErrorAlert error={state.error} onRetry={load} />}
      {state.loading && !data && (
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      )}
      {data && data.items.length === 0 && <EmptyState icon="bi-journal-text" title={t.emptyTitle} description={t.emptyText} />}

      {data && data.items.length > 0 && (
        <div className={`card ${state.loading ? 'opacity-50' : ''}`}>
          <div className="table-responsive">
            <table className="table align-middle mb-0 small">
              <thead>
                <tr>
                  <th scope="col">{t.columns.time}</th>
                  <th scope="col">{t.columns.actor}</th>
                  <th scope="col">{t.columns.action}</th>
                  <th scope="col">{t.columns.detail}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((log) => {
                  const link = log.targetId && TARGET_LINK[log.targetType]?.(log.targetId);
                  const reason = log.metadata?.reason ?? log.metadata?.note;
                  return (
                    <tr key={log.id}>
                      <td className="text-nowrap">{formatDateTime(log.createdAt)}</td>
                      <td>{log.actor?.name ?? <span className="text-body-secondary">{vi.admin.common.system}</span>}</td>
                      <td>
                        <span className="badge rounded-pill badge-soft badge-soft-neutral text-nowrap">{t.actions[log.action] ?? log.action}</span>
                      </td>
                      <td>
                        {link ? <Link to={link}>{log.summary}</Link> : log.summary}
                        {reason && <div className="text-body-secondary">“{reason}”</div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data && data.total > PAGE_SIZE && (
        <div className="mt-3">
          <Pagination totalPages={Math.ceil(data.total / PAGE_SIZE)} />
        </div>
      )}
    </>
  );
}
