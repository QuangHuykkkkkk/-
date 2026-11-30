import { useState } from 'react';
import { getSessions, revokeOtherSessions, revokeSession } from '../../api/accountApi';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import LoadError from '../../components/common/LoadError';
import PageHeader from '../../components/common/PageHeader';
import SkeletonBlocks from '../../components/common/SkeletonBlocks';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { timeAgo } from '../../utils/format';
import './Account.css';

const t = vi.account.sessions;
const DEVICE_ICONS = { mobile: 'bi-phone', tablet: 'bi-tablet', desktop: 'bi-laptop', unknown: 'bi-question-circle' };

/** Phiên đăng nhập của tôi */
export default function SessionsPage() {
  const title = vi.account.items.sessions.label;
  useDocumentTitle(title);
  const toast = useToast();
  const { data, error, reload } = useFetch(getSessions, []);
  // target giữ lại khi hộp thoại đang đóng để tiêu đề không bị trống
  const [target, setTarget] = useState(null);
  const [dialog, setDialog] = useState(null); // 'one' | 'others'

  const confirm = async () => {
    try {
      if (dialog === 'others') {
        const { revokedSessions } = await revokeOtherSessions();
        toast.success(t.revokedOthers(revokedSessions));
      } else {
        await revokeSession(target.id);
        toast.success(t.revoked);
      }
    } catch (err) {
      toast.error(err?.message || vi.errors.generic);
    } finally {
      setDialog(null);
      reload();
    }
  };

  let body;
  if (error && !data) body = <LoadError message={vi.account.loadError} onRetry={reload} />;
  else if (!data) body = <SkeletonBlocks heights={[80, 80]} />;
  else {
    const hasOthers = data.some((s) => !s.current);
    body = (
      <>
        <ul className="list-group mb-3">
          {data.map((s) => (
            <li key={s.id} className="list-group-item d-flex flex-wrap align-items-center gap-3 py-3">
              <span className="session-icon" aria-hidden="true">
                <i className={`bi ${DEVICE_ICONS[s.device]}`} />
              </span>
              <div className="min-w-0 flex-grow-1">
                <div className="fw-semibold">
                  {s.label}{' '}
                  {s.current && <span className="badge rounded-pill badge-soft badge-soft-success">{t.current}</span>}
                </div>
                <div className="small text-body-secondary">
                  {[s.location ?? (s.ipMasked && t.ip(s.ipMasked)), t.lastActive(timeAgo(s.lastActiveAt))].filter(Boolean).join(' · ')}
                </div>
              </div>
              {!s.current && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  aria-label={t.revokeOf(s.label)}
                  onClick={() => {
                    setTarget(s);
                    setDialog('one');
                  }}
                >
                  {t.revoke}
                </button>
              )}
            </li>
          ))}
        </ul>
        {hasOthers ? (
          <button type="button" className="btn btn-outline-danger" onClick={() => setDialog('others')}>
            <i className="bi bi-box-arrow-right me-1" aria-hidden="true" />
            {t.revokeOthers}
          </button>
        ) : (
          <p className="text-body-secondary">{t.onlyThis}</p>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader title={title} subtitle={t.intro} />
      {body}
      <ConfirmDialog
        show={dialog === 'one'}
        tone="danger"
        title={target ? t.revokeTitle(target.label) : ''}
        description={t.revokeText}
        confirmLabel={t.revoke}
        onConfirm={confirm}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        show={dialog === 'others'}
        tone="danger"
        title={`${t.revokeOthers}?`}
        description={t.revokeOthersText}
        confirmLabel={t.revokeOthers}
        onConfirm={confirm}
        onCancel={() => setDialog(null)}
      />
    </>
  );
}
