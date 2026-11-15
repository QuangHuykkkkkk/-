import { useCallback, useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as adminApi from '../../../api/adminApi';
import EmptyState from '../../../components/common/EmptyState';
import PageHeader from '../../../components/common/PageHeader';
import Pagination from '../../../components/common/Pagination';
import StatusBadge from '../../../components/common/StatusBadge';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import vi from '../../../i18n/vi';
import { formatDateTime } from '../../../utils/format';
import ApiErrorAlert from '../../auth/ApiErrorAlert';

const t = vi.admin.reports;
const TABS = ['pending', 'reviewing', 'resolved', 'dismissed', 'all'];
const PAGE_SIZE = 15;

/** Admin: danh sách báo cáo vi phạm. */
export default function AdminReportListPage() {
  useDocumentTitle(t.title);
  const ids = { type: useId(), reason: useId() };
  const [searchParams, setSearchParams] = useSearchParams();
  const status = TABS.includes(searchParams.get('trang-thai')) ? searchParams.get('trang-thai') : 'pending';
  const targetType = searchParams.get('doi-tuong') ?? '';
  const reason = searchParams.get('ly-do') ?? '';
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await adminApi.listReports({
        status,
        targetType: targetType || undefined,
        reason: reason || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setState({ loading: false, error: null, data });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, [status, targetType, reason, page]);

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

  const data = state.data;
  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3">
        <ul className="nav nav-tabs flex-nowrap overflow-auto">
          {TABS.map((tab) => (
            <li className="nav-item" key={tab}>
              <button
                type="button"
                className={`nav-link text-nowrap ${tab === status ? 'active' : ''}`}
                onClick={() => setParam('trang-thai', tab === 'pending' ? null : tab)}
              >
                {t.tabs[tab]}
                {tab === status && data && <span className="badge text-bg-secondary ms-2">{data.total}</span>}
              </button>
            </li>
          ))}
        </ul>
        <div className="d-flex gap-2">
          <label htmlFor={ids.type} className="visually-hidden">
            {t.columns.target}
          </label>
          <select id={ids.type} className="form-select form-select-sm" value={targetType} onChange={(e) => setParam('doi-tuong', e.target.value)}>
            <option value="">{t.allTypes}</option>
            {Object.entries(t.targetTypes).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <label htmlFor={ids.reason} className="visually-hidden">
            {t.columns.reason}
          </label>
          <select id={ids.reason} className="form-select form-select-sm" value={reason} onChange={(e) => setParam('ly-do', e.target.value)}>
            <option value="">{t.allReasons}</option>
            {Object.entries(t.reasons).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state.error && <ApiErrorAlert error={state.error} onRetry={load} />}
      {state.loading && !data && (
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      )}
      {data && data.items.length === 0 && <EmptyState icon="bi-flag" title={t.emptyTitle} description={t.emptyText} />}

      {data && data.items.length > 0 && (
        <div className={`card ${state.loading ? 'opacity-50' : ''}`}>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">{t.columns.target}</th>
                  <th scope="col">{t.columns.reason}</th>
                  <th scope="col">{t.columns.reporter}</th>
                  <th scope="col">{t.columns.createdAt}</th>
                  <th scope="col">{t.columns.status}</th>
                  <th scope="col">
                    <span className="visually-hidden">{vi.admin.common.view}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="small text-body-secondary">{t.targetTypes[r.targetType]}</div>
                      <div className="fw-semibold">{r.job?.title ?? r.employer?.name}</div>
                      {r.job && <div className="small text-body-secondary">{r.employer?.name}</div>}
                    </td>
                    <td>
                      <span className={`badge rounded-pill badge-soft ${r.reason === 'scam' ? 'badge-soft-danger' : 'badge-soft-warning'}`}>
                        {t.reasons[r.reason]}
                      </span>
                    </td>
                    <td className="small">{r.reporter?.email}</td>
                    <td className="small">{formatDateTime(r.createdAt)}</td>
                    <td>
                      <StatusBadge domain="report" status={r.status} audience="admin" />
                    </td>
                    <td className="text-end">
                      <Link to={`/admin/bao-cao-vi-pham/${r.id}`} className="btn btn-sm btn-outline-primary">
                        {vi.admin.common.view}
                      </Link>
                    </td>
                  </tr>
                ))}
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
