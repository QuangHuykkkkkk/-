import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getAdminReport, listAdminReports, resolveReport } from '../../../api/reportsApi';
import LockAccountModal from '../../../components/admin/LockAccountModal';
import EmptyState from '../../../components/common/EmptyState';
import LoadError from '../../../components/common/LoadError';
import PageHeader from '../../../components/common/PageHeader';
import SkeletonBlocks from '../../../components/common/SkeletonBlocks';
import ReviewQueueLayout from '../../../components/review/ReviewQueueLayout';
import useDeferredActions from '../../../hooks/useDeferredActions';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import useMediaQuery from '../../../hooks/useMediaQuery';
import useToast from '../../../hooks/useToast';
import useUrlFilters from '../../../hooks/useUrlFilters';
import vi from '../../../i18n/vi';
import { refreshQueueCounts } from '../../../utils/queueCounts';
import { newIdempotencyKey } from '../../../utils/studentProfile';
import ReportDecisionPanel from './ReportDecisionPanel';
import ReportDetail from './ReportDetail';
import ReportList from './ReportList';
import { REPORT_TABS } from './reportConfig';
import '../../../components/reports/Reports.css';

const t = vi.adminReports;
const BASE = '/admin/bao-cao';
const PAGE_SIZE = 20;
const UNDO_MS = 5000;

/** /admin/bao-cao và /admin/bao-cao/:id — xử lý báo cáo vi phạm */
export default function ReportQueuePage() {
  useDocumentTitle(t.title);
  const { id } = useParams();
  const selectedId = id ? Number(id) : null;
  const navigate = useNavigate();
  const toast = useToast();
  const isXl = useMediaQuery('(min-width: 1200px)');
  const filters = useUrlFilters();
  const { get } = filters;

  const tab = REPORT_TABS.find((x) => x.slug === get('muc')) ?? REPORT_TABS[0];
  const grouped = get('gom') === '1';
  const params = {
    tab: tab.tab,
    page: Math.max(Number(get('trang')) || 1, 1),
    pageSize: PAGE_SIZE,
    ...(get('pham-vi') === 'tat-ca' && { scope: 'all' }),
    ...(get('ly-do') && { reasonId: get('ly-do') }),
    ...(get('doi-tuong') && { targetType: get('doi-tuong') }),
    ...(get('tu') && { from: get('tu') }),
    ...(get('den') && { to: get('den') }),
    ...(grouped && { grouped: 1 }),
  };
  const listKey = JSON.stringify(params);
  const query = filters.searchParams.toString();
  const suffix = query ? `?${query}` : '';
  const linkTo = (itemId) => `${BASE}/${itemId}${suffix}`;
  const listPath = `${BASE}${suffix}`;

  const list = useFetch(() => listAdminReports(params).then((data) => ({ ...data, forKey: listKey })), [listKey]);
  const detail = useFetch(() => (selectedId ? getAdminReport(selectedId) : Promise.resolve(null)), [selectedId]);
  const current = detail.data?.report.id === selectedId ? detail.data : null;

  const deferred = useDeferredActions(UNDO_MS);
  const [hiddenIds, setHiddenIds] = useState([]);
  const [lockRequest, setLockRequest] = useState(null);

  const isHidden = (item) => (item.reportIds ?? [item.id]).every((rid) => hiddenIds.includes(rid));
  const items = list.data?.forKey === listKey ? list.data.items.filter((item) => !isHidden(item)) : [];

  // Màn hình rộng: tự mở báo cáo đầu tiên khi danh sách của bộ lọc hiện tại đã tải xong
  useEffect(() => {
    if (isXl && !selectedId && list.data?.forKey === listKey && !list.loading && items.length) {
      navigate(linkTo(items[0].id), { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isXl, selectedId, items.length, list.data, list.loading]);

  const refresh = () => {
    list.reload();
    refreshQueueCounts();
  };

  /** Chuyển sang mục kế tiếp sau khi xử lý các báo cáo `ids` */
  const goNext = (ids) => {
    const isDone = (item) => (item.reportIds ?? [item.id]).every((rid) => ids.includes(rid));
    const index = items.findIndex((item) => (item.reportIds ?? [item.id]).includes(selectedId));
    const remaining = items.filter((item) => !isDone(item) && item.id !== selectedId);
    const next = remaining[Math.min(Math.max(index, 0), remaining.length - 1)];
    navigate(next ? linkTo(next.id) : listPath);
  };

  const notifySkipped = (result) => {
    if (result?.skipped?.length) toast.info(t.skipped(result.skipped.length));
  };

  // Kết luận (trừ khoá tài khoản): gửi sau 5 giây để có thể hoàn tác
  const handleResolve = (payload, label) => {
    const reportId = selectedId;
    const ids = [reportId, ...payload.applyToRelatedIds];
    const key = newIdempotencyKey();
    const show = () => setHiddenIds((list2) => list2.filter((x) => !ids.includes(x)));
    setHiddenIds((list2) => [...list2, ...ids]);
    goNext(ids);

    deferred.schedule(
      reportId,
      async () => {
        notifySkipped(await resolveReport(reportId, payload, key));
        show();
        refresh();
      },
      (error) => {
        show();
        refresh();
        toast.error(t.resolveFailed(error?.message || vi.errors.generic));
      },
    );

    toast.success(t.resolvedToast(label), {
      delay: UNDO_MS,
      action: {
        label: vi.common.undo,
        onClick: () => {
          if (!deferred.cancel(reportId)) return;
          show();
          navigate(linkTo(reportId));
          toast.info(t.undone);
        },
      },
    });
  };

  // Khoá tài khoản: gửi ngay, không hoàn tác
  const handleLocked = (result) => {
    setLockRequest(null);
    toast.success(vi.lockAccount.done);
    notifySkipped(result);
    goNext(result.resolvedIds ?? [selectedId]);
    refresh();
  };

  const updateDetail = (data) => {
    detail.setData(data);
    refresh();
  };

  const changeTab = (slug) => {
    const next = new URLSearchParams(filters.searchParams);
    ['trang', 'pham-vi', 'muc'].forEach((key) => next.delete(key));
    if (slug !== REPORT_TABS[0].slug) next.set('muc', slug);
    navigate(`${BASE}${next.size ? `?${next}` : ''}`);
  };

  let contentNode;
  let decisionNode = null;
  if (!selectedId) {
    contentNode = (
      <div className="card">
        <EmptyState icon="bi-flag" title={t.title} description={t.pickOne} />
      </div>
    );
  } else if (detail.error) {
    contentNode = <LoadError message={detail.error.status === 404 ? detail.error.message : t.loadError} onRetry={detail.reload} />;
  } else if (!current) {
    contentNode = <SkeletonBlocks heights={[220, 100, 400]} />;
  } else {
    contentNode = <ReportDetail key={selectedId} detail={current} linkTo={linkTo} />;
    decisionNode = (
      <ReportDecisionPanel
        detail={current}
        grouped={grouped}
        onUpdated={updateDetail}
        onReload={() => {
          detail.reload();
          list.reload();
        }}
        onResolve={handleResolve}
        onLock={(payload) => setLockRequest({ payload, reportId: selectedId, userId: current.employerSummary.userId })}
      />
    );
  }

  return (
    <>
      <PageHeader title={t.title} />
      <ReviewQueueLayout
        list={
          <ReportList
            filters={filters}
            active={tab}
            onTabChange={changeTab}
            list={list}
            items={items}
            selectedId={selectedId}
            linkTo={linkTo}
            pageSize={PAGE_SIZE}
          />
        }
        content={contentNode}
        decision={decisionNode}
        hasSelection={Boolean(selectedId)}
        backTo={listPath}
        backLabel={t.backToList}
      />
      <LockAccountModal
        show={Boolean(lockRequest)}
        userId={lockRequest?.userId ?? null}
        reportId={lockRequest?.reportId}
        onSubmit={(lock, key) => resolveReport(lockRequest.reportId, { ...lockRequest.payload, lock }, key)}
        onLocked={handleLocked}
        onClose={() => setLockRequest(null)}
      />
    </>
  );
}
