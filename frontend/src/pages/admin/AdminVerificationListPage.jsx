import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as adminVerificationApi from '../../api/adminVerificationApi';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import Pagination from '../../components/common/Pagination';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import { formatDateTime } from '../../utils/format';
import ApiErrorAlert from '../auth/ApiErrorAlert';
import { RequestStatusBadge, RiskBadge } from './verification/verificationUi';

const t = vi.adminVerification;
const TABS = ['pending', 'approved', 'rejected', 'all'];
const PAGE_SIZE = 10;

/** Admin: danh sách hồ sơ xác minh nhà tuyển dụng. */
export default function AdminVerificationListPage() {
  useDocumentTitle(t.title);
  const [searchParams, setSearchParams] = useSearchParams();
  const status = TABS.includes(searchParams.get('trang-thai')) ? searchParams.get('trang-thai') : 'pending';
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await adminVerificationApi.listVerifications({ status, page, pageSize: PAGE_SIZE });
      setState({ loading: false, error: null, data });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, [status, page]);

  useEffect(() => {
    load();
  }, [load]);

  const selectTab = (tab) => setSearchParams(tab === 'pending' ? {} : { 'trang-thai': tab });
  const { data } = state;

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <ul className="nav nav-tabs mb-3">
        {TABS.map((tab) => (
          <li className="nav-item" key={tab}>
            <button
              type="button"
              className={`nav-link ${tab === status ? 'active' : ''}`}
              aria-current={tab === status ? 'page' : undefined}
              onClick={() => selectTab(tab)}
            >
              {t.tabs[tab]}
              {tab === status && data && <span className="badge text-bg-secondary ms-2">{data.total}</span>}
            </button>
          </li>
        ))}
      </ul>

      {state.error && <ApiErrorAlert error={state.error} onRetry={load} retrying={state.loading} />}

      {state.loading && !data && (
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      )}

      {data && data.items.length === 0 && <EmptyState icon="bi-patch-check" title={t.emptyTitle} description={t.emptyText} />}

      {data && data.items.length > 0 && (
        <div className={`card ${state.loading ? 'opacity-50' : ''}`}>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">{t.columns.company}</th>
                  <th scope="col">{t.columns.taxCode}</th>
                  <th scope="col">{t.columns.risk}</th>
                  <th scope="col">{t.columns.face}</th>
                  <th scope="col">{t.columns.submittedAt}</th>
                  {status === 'all' && <th scope="col">{t.columns.status}</th>}
                  <th scope="col" className="text-end">
                    <span className="visually-hidden">{t.view}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="fw-semibold">{item.companyName}</div>
                      <div className="small text-body-secondary">
                        {vi.employerProfile.types[item.employerType]?.label} · {item.email}
                      </div>
                    </td>
                    <td className="font-monospace small">{item.taxCode ?? '—'}</td>
                    <td>
                      <RiskBadge level={item.riskLevel} />
                    </td>
                    <td>{item.faceMatchScore !== null ? `${Math.round(item.faceMatchScore)}%` : '—'}</td>
                    <td className="small">{formatDateTime(item.submittedAt)}</td>
                    {status === 'all' && (
                      <td>
                        <RequestStatusBadge status={item.status} />
                      </td>
                    )}
                    <td className="text-end">
                      <Link to={`/admin/duyet-xac-minh/${item.id}`} className="btn btn-sm btn-outline-primary">
                        {t.view}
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
