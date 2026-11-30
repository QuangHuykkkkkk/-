import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { decideModerationJob, getModerationJob, listModerationJobs } from '../../../api/adminModerationApi';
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
import ModerationDecisionPanel from './ModerationDecisionPanel';
import ModerationDetail from './ModerationDetail';
import ModerationList from './ModerationList';
import { MODERATION_TABS } from './moderationConfig';
import './Moderation.css';

const t = vi.moderation;
const BASE = '/admin/kiem-duyet-tin';
const PAGE_SIZE = 20;
const UNDO_MS = 5000;

/** Phím tắt không chạy khi đang gõ hoặc khi có hộp thoại mở */
const isTyping = (event) =>
  event.target.closest?.('input, textarea, select, [contenteditable="true"]') ||
  document.body.classList.contains('modal-open') ||
  event.ctrlKey ||
  event.metaKey ||
  event.altKey;

/** /admin/kiem-duyet-tin và /admin/kiem-duyet-tin/:id — Kiểm duyệt tin tuyển dụng */
export default function ModerationQueuePage() {
  useDocumentTitle(t.title);
  const { id } = useParams();
  const selectedId = id ? Number(id) : null;
  const navigate = useNavigate();
  const toast = useToast();
  const isXl = useMediaQuery('(min-width: 1200px)');
  const [searchParams] = useSearchParams();

  const tab = MODERATION_TABS.find((x) => x.slug === searchParams.get('muc')) ?? MODERATION_TABS[0];
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);
  const query = searchParams.toString();
  const linkTo = (itemId) => `${BASE}/${itemId}${query ? `?${query}` : ''}`;
  const listPath = `${BASE}${query ? `?${query}` : ''}`;

  const list = useFetch(
    () => listModerationJobs({ tab: tab.tab, page, pageSize: PAGE_SIZE }).then((data) => ({ ...data, forTab: tab.tab })),
    [tab.tab, page],
  );
  const detail = useFetch(() => (selectedId ? getModerationJob(selectedId) : Promise.resolve(null)), [selectedId]);

  const deferred = useDeferredActions(UNDO_MS);
  const [hiddenIds, setHiddenIds] = useState([]);
  const [approveSignal, setApproveSignal] = useState(0);

  const items = (list.data?.items ?? []).filter((item) => !hiddenIds.includes(item.id));
  const total = Math.max(0, (list.data?.total ?? 0) - hiddenIds.filter((hid) => list.data?.items.some((i) => i.id === hid)).length);

  // Màn hình rộng: tự mở tin đầu tiên của hàng đợi
  useEffect(() => {
    // Chờ danh sách của tab hiện tại tải xong (tránh mở nhầm mục của tab trước)
    if (isXl && !selectedId && list.data?.forTab === tab.tab && items.length) navigate(linkTo(items[0].id), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isXl, selectedId, items.length, list.data]);

  const move = (delta) => {
    const index = items.findIndex((item) => item.id === selectedId);
    const target = items[index === -1 ? 0 : index + delta];
    if (target) navigate(linkTo(target.id));
  };

  // Phím tắt: J/K chuyển tin, A phê duyệt (vẫn qua ConfirmDialog)
  useEffect(() => {
    const onKey = (event) => {
      if (isTyping(event)) return;
      const key = event.key.toLowerCase();
      if (key === 'j') move(1);
      else if (key === 'k') move(-1);
      else if (key === 'a' && detail.data?.revision && detail.data.id === selectedId) setApproveSignal((n) => n + 1);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleDecide = (decision) => {
    const current = detail.data;
    const title = (current.revision?.data ?? current.job).title || vi.jobs.detail.untitled;
    const index = items.findIndex((item) => item.id === current.id);
    const remaining = items.filter((item) => item.id !== current.id);
    const next = remaining[Math.min(Math.max(index, 0), remaining.length - 1)];
    const payload = { ...decision, revisionId: current.revision?.id ?? null };

    // Ẩn ngay khỏi hàng đợi và chuyển sang tin kế tiếp; API chỉ gửi sau 5 giây
    setHiddenIds((ids) => [...ids, current.id]);
    navigate(next ? linkTo(next.id) : listPath);

    deferred.schedule(
      current.id,
      async () => {
        await decideModerationJob(current.id, payload);
        setHiddenIds((ids) => ids.filter((hid) => hid !== current.id));
        list.reload();
        refreshQueueCounts();
      },
      (error) => {
        setHiddenIds((ids) => ids.filter((hid) => hid !== current.id));
        list.reload();
        toast.error(error?.code === 'REVISION_CHANGED' ? t.staleRevision : t.sendFailed(title));
      },
    );

    toast.success(t.toast[decision.action](title), {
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

  // Đổi tab: về danh sách của tab đó (bỏ tin đang chọn và số trang)
  const changeTab = (slug) => navigate(`${BASE}${slug === MODERATION_TABS[0].slug ? '' : `?muc=${slug}`}`);

  const listNode = (
    <ModerationList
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
        <span className="flex-grow-1">{detail.error.status === 404 ? detail.error.message : t.loadError}</span>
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
    contentNode = <ModerationDetail key={detail.data.id} detail={detail.data} />;
    decisionNode = <ModerationDecisionPanel detail={detail.data} onDecide={handleDecide} approveSignal={approveSignal} />;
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
