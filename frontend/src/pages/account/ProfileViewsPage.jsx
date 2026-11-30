import { Link, useSearchParams } from 'react-router-dom';
import { listProfileViews } from '../../api/accountApi';
import EmptyState from '../../components/common/EmptyState';
import LoadError from '../../components/common/LoadError';
import PageHeader from '../../components/common/PageHeader';
import Pagination from '../../components/common/Pagination';
import SkeletonBlocks from '../../components/common/SkeletonBlocks';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import vi from '../../i18n/vi';
import { formatDateTime } from '../../utils/format';
import './Account.css';

const t = vi.account.views;
const PAGE_SIZE = 20;

/** "Ai xem hồ sơ của tôi": /sinh-vien/tai-khoan/luot-xem-ho-so */
export default function ProfileViewsPage() {
  const title = vi.account.items.views.label;
  useDocumentTitle(title);
  const [searchParams] = useSearchParams();
  const page = Math.max(Number(searchParams.get('trang')) || 1, 1);
  const { data, loading, error, reload } = useFetch(() => listProfileViews({ page, pageSize: PAGE_SIZE }), [page]);

  let body;
  if (error) body = <LoadError message={vi.account.loadError} onRetry={reload} />;
  else if (!data) body = <SkeletonBlocks heights={[72, 72, 72]} />;
  else if (!data.items.length) {
    body = (
      <div className="card">
        <EmptyState icon="bi-person-lines-fill" title={t.empty} description={t.emptyText} />
      </div>
    );
  } else {
    body = (
      <>
        <ul className={`list-group mb-3 ${loading ? 'opacity-75' : ''}`}>
          {data.items.map((item) => (
            <li key={item.id} className="list-group-item d-flex align-items-start gap-3 py-3">
              <span className="session-icon" aria-hidden="true">
                <i className={`bi ${item.what === 'cv' ? 'bi-file-earmark-person' : 'bi-eye'}`} />
              </span>
              <div className="min-w-0 flex-grow-1">
                <div>
                  {item.employer.slug ? (
                    <Link to={`/nha-tuyen-dung/${item.employer.slug}`} className="fw-semibold">
                      {item.employer.name}
                    </Link>
                  ) : (
                    <span className="fw-semibold">{item.employer.name}</span>
                  )}{' '}
                  <span className={`badge rounded-pill badge-soft badge-soft-${item.what === 'cv' ? 'info' : 'neutral'}`}>{t.what[item.what]}</span>
                </div>
                <Link to={`/sinh-vien/don-ung-tuyen/${item.applicationId}`} className="small text-break">
                  {t.job(item.job.title)}
                </Link>
                <div className="small text-body-secondary">{formatDateTime(item.viewedAt)}</div>
              </div>
            </li>
          ))}
        </ul>
        <Pagination totalPages={Math.ceil(data.total / PAGE_SIZE)} loading={loading} />
      </>
    );
  }

  return (
    <>
      <PageHeader title={title} subtitle={t.intro} />
      {body}
    </>
  );
}
