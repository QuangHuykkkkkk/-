import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { decideVerification, getVerificationDetail, listVerifications } from '../../../api/adminVerificationApi';
import EmptyState from '../../../components/common/EmptyState';
import PageHeader from '../../../components/common/PageHeader';
import ReviewQueueLayout from '../../../components/review/ReviewQueueLayout';
import useDeferredActions from '../../../hooks/useDeferredActions';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import useMediaQuery from '../../../hooks/useMediaQuery';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { refreshQueueCounts } from '../../../utils/queueCounts';
import DecisionPanel from './DecisionPanel';
import VerificationDetail from './VerificationDetail';
import VerificationQueueList from './VerificationQueueList';
import { STATUS_TABS } from './verificationConfig';

const t = vi.adminVerification;
const PAGE_SIZE = 20;
const UNDO_MS = 5000;

/** Phím tắt không chạy khi đang gõ hoặc khi có hộp thoại mở */
const isTyping = (event) =>
  event.target.closest?.('input, textarea, select, [contenteditable="true"]') ||
  document.body.classList.contains('modal-open') ||
  event.ctrlKey ||
  event.metaKey ||
  event.altKey;

/** /admin/xac-minh và /admin/xac-minh/:id — Duyệt xác minh nhà tuyển dụng */
export default function VerificationQueuePage() {
  useDocumentTitle(t.title);
  const { id } = useParams();
  const selectedId = id ? Number(id) : null;
  const navigate = useNavigate();
  const toast = useToast();
  const isXl = useMediaQuery('(min-width: 1200px)');
  const [searchParams] = useSearchParams();

  const tab = STATUS_TABS.find((x) => x.slug === searchParams.get('trang_thai')) ?? STATUS_TABS[0];
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);
  const query = searchParams.toString();
  const linkTo = (itemId) => `/admin/xac-minh/${itemId}${query ? `?${query}` : ''}`;
  const listPath = `/admin/xac-minh${query ? `?${query}` : ''}`;

  const list = useFetch(
    () => listVerifications({ status: tab.status, page, pageSize: PAGE_SIZE }).then((data) => ({ ...data, forTab: tab.status })),
    [tab.status, page],
  );
  const detail = useFetch(() => (selectedId ? getVerificationDetail(selectedId) : Promise.resolve(null)), [selectedId]);

  const deferred = useDeferredActions(UNDO_MS);
  const [hiddenIds, setHiddenIds] = useState([]);
  const [approveSignal, setApproveSignal] = useState(0);

  const items = (list.data?.items ?? []).filter((item) => !hiddenIds.includes(item.id));
  const total = Math.max(0, (list.data?.total ?? 0) - hiddenIds.filter((hid) => list.data?.items.some((i) => i.id === hid)).length);

  // Màn hình rộng: tự mở mục đầu tiên của hàng đợi
  useEffect(() => {
    // Chờ danh sách của tab hiện tại tải xong (tránh mở nhầm mục của tab trước)
    if (isXl && !selectedId && list.data?.forTab === tab.status && items.length) navigate(linkTo(items[0].id), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isXl, selectedId, items.length, list.data]);

  const move = (delta) => {
    const index = items.findIndex((item) => item.id === selectedId);
    const target = items[index === -1 ? 0 : index + delta];
    if (target) navigate(linkTo(target.id));
  };

  // Phím tắt: J/K chuyển mục, A phê duyệt (vẫn qua ConfirmDialog)
  useEffect(() => {
    const onKey = (event) => {
      if (isTyping(event)) return;
      const key = event.key.toLowerCase();
      if (key === 'j') move(1);
      else if (key === 'k') move(-1);
      else if (key === 'a' && detail.data?.status === 'pending' && detail.data.id === selectedId) setApproveSignal((n) => n + 1);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleDecide = (decision) => {
    const current = detail.data;
    const index = items.findIndex((item) => item.id === current.id);
    const remaining = items.filter((item) => item.id !== current.id);
    const next = remaining[Math.min(Math.max(index, 0), remaining.length - 1)];

    // Ẩn ngay khỏi hàng đợi và chuyển sang mục kế tiếp; API chỉ gửi sau 5 giây
    setHiddenIds((ids) => [...ids, current.id]);
    navigate(next ? linkTo(next.id) : listPath);

    deferred.schedule(
      current.id,
      async () => {
        await decideVerification(current.id, decision);
        setHiddenIds((ids) => ids.filter((hid) => hid !== current.id));
        list.reload();
        refreshQueueCounts();
      },
      () => {
        setHiddenIds((ids) => ids.filter((hid) => hid !== current.id));
        list.reload();
        toast.error(t.sendFailed(current.employerName));
      },
    );

    toast.success(t.toast[decision.action](current.employerName), {
      delay: UNDO_MS,
      action: {
        label: vi.common.undo,
        onClick: () => {
          if (deferred.cancel(current.id)) {
            setHiddenIds((ids) => ids.filter((hid) => hid !== current.id));
            navigate(linkTo(current.id));
            toast.info(t.undone);
          }
        },
      },
    });
  };

  // Đổi tab: về danh sách của tab đó (bỏ mục đang chọn và số trang)
  const changeTab = (slug) => navigate(`/admin/xac-minh${slug === STATUS_TABS[0].slug ? '' : `?trang_thai=${slug}`}`);

  const listNode = (
    <VerificationQueueList
      activeSlug={tab.slug}
      onTabChange={changeTab}
      items={items}
      total={total}
      loading={list.loading}
      error={list.error}
      onRetry={list.reload}
      selectedId={selectedId}
      linkTo={linkTo}
      totalPages={Math.ceil((list.data?.total ?? 0) / PAGE_SIZE)}
    />
  );

  let contentNode;
  let decisionNode = null;
  if (!selectedId) {
    contentNode = (
      <div className="card">
        <EmptyState icon="bi-hand-index" title={t.title} description={t.pickOne} />
      </div>
    );
  } else if (detail.error) {
    contentNode = (
      <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
        <span className="flex-grow-1">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={detail.reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  } else if (!detail.data || detail.data.id !== selectedId) {
    contentNode = (
      <div className="card placeholder-glow" aria-busy="true">
        <div className="card-body">
          <span className="placeholder col-6 placeholder-lg d-block mb-3" />
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} className="placeholder col-12 d-block mb-2" />
          ))}
        </div>
      </div>
    );
  } else {
    contentNode = <VerificationDetail detail={detail.data} />;
    decisionNode = <DecisionPanel detail={detail.data} onDecide={handleDecide} approveSignal={approveSignal} />;
  }

  return (
    <>
      <PageHeader title={t.title} breadcrumbs={[{ label: vi.dashboard.adminArea, to: '/admin' }, { label: t.title }]} />
      <ReviewQueueLayout
        list={listNode}
        content={contentNode}
        decision={decisionNode}
        hasSelection={Boolean(selectedId)}
        backTo={listPath}
        backLabel={t.backToList}
      />
    </>
  );
}
