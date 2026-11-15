import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as recruitmentApi from '../../api/recruitmentApi';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import { OfferSummary } from '../../components/recruitment/InterviewSummary';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import ApiErrorAlert from '../auth/ApiErrorAlert';

const t = vi.recruit.offers;
const TABS = ['all', 'pending', 'accepted', 'declined', 'expired', 'withdrawn'];

/** Nhà tuyển dụng: đề nghị nhận việc đã gửi. */
export default function EmployerOfferPage() {
  useDocumentTitle(t.title);
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const status = TABS.includes(searchParams.get('trang-thai')) ? searchParams.get('trang-thai') : 'all';
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [withdrawing, setWithdrawing] = useState(null);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      setState({ loading: false, error: null, data: await recruitmentApi.listOffers(status === 'all' ? null : status) });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const withdraw = async (reason) => {
    try {
      await recruitmentApi.withdrawOffer(withdrawing.id, reason);
      toast.success(t.done);
      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setWithdrawing(null);
    }
  };

  const data = state.data;
  const total = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : 0;
  const countOf = (key) => (key === 'all' ? total : (data?.counts[key] ?? 0));

  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <ul className="nav nav-pills flex-nowrap overflow-auto gap-1 mb-3 pb-1">
        {TABS.filter((key) => key === 'all' || key === status || countOf(key) > 0).map((key) => (
          <li className="nav-item" key={key}>
            <button type="button" className={`nav-link text-nowrap ${key === status ? 'active' : ''}`} onClick={() => setSearchParams(key === 'all' ? {} : { 'trang-thai': key })}>
              {t.tabs[key]}
              {data && <span className={`badge ms-2 ${key === status ? 'text-bg-light' : 'text-bg-secondary'}`}>{countOf(key)}</span>}
            </button>
          </li>
        ))}
      </ul>

      {state.error && <ApiErrorAlert error={state.error} onRetry={load} />}
      {state.loading && !data && (
        <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
          {vi.common.loading}
        </div>
      )}
      {data && data.items.length === 0 && <EmptyState icon="bi-envelope-paper" title={t.emptyTitle} description={t.emptyText} />}

      <div className={`d-flex flex-column gap-2 ${state.loading ? 'opacity-50' : ''}`}>
        {data?.items.map((o) => (
          <div key={o.id} className="card">
            <div className="card-body">
              <div className="mb-2">
                <Link to={`/ntd/ung-vien/${o.applicationId}`} className="fw-semibold text-decoration-none">
                  {o.candidate.name}
                </Link>
                <span className="text-body-secondary small"> · {o.job.title}</span>
              </div>
              <OfferSummary offer={o} audience="employer">
                {o.status === 'pending' && (
                  <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setWithdrawing(o)}>
                    {t.withdraw}
                  </button>
                )}
              </OfferSummary>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        show={Boolean(withdrawing)}
        title={t.withdrawTitle}
        description={t.withdrawText}
        confirmLabel={t.withdraw}
        tone="danger"
        requireReason
        reasonPresets={t.withdrawPresets}
        onConfirm={withdraw}
        onCancel={() => setWithdrawing(null)}
      />
    </>
  );
}
