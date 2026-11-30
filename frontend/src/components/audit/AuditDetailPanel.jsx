import { Link } from 'react-router-dom';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { formatDateTime } from '../../utils/format';
import OffcanvasPanel from '../common/OffcanvasPanel';
import './Audit.css';

const t = vi.audit;

const show = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
};

/**
 * Chi tiết một dòng nhật ký: bảng trước / sau, thông tin thêm, IP đã che, trình duyệt rút gọn.
 * @param {{ entry: object|null, open: boolean, onClose: () => void }} props
 */
export default function AuditDetailPanel({ entry, open, onClose }) {
  const toast = useToast();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(entry, null, 2));
      toast.success(t.copied);
    } catch {
      toast.error(t.copyFailed);
    }
  };

  return (
    <OffcanvasPanel
      open={open}
      onClose={onClose}
      title={t.detail}
      className="audit-panel"
      footer={
        <button type="button" className="btn btn-outline-secondary" onClick={copy}>
          <i className="bi bi-clipboard me-1" aria-hidden="true" />
          {t.copyJson}
        </button>
      }
    >
      {entry && (
        <>
          <h3 className="h5 fw-bold mb-1">{entry.actionLabel}</h3>
          <p className="text-body-secondary small">
            {formatDateTime(entry.occurredAt)} · {entry.actor ? `${entry.actor.name} (${vi.roles[entry.actor.role]})` : t.system}
          </p>
          <p>
            <span className="text-body-secondary">{entry.entity.typeLabel}: </span>
            {entry.entity.url ? <Link to={entry.entity.url}>{entry.entity.label || `#${entry.entity.id}`}</Link> : entry.entity.label || `#${entry.entity.id}`}
          </p>
          {entry.summary && <p>{entry.summary}</p>}

          <h4 className="h6 fw-bold">{t.changes}</h4>
          {entry.changes.length ? (
            <div className="table-responsive mb-3" tabIndex={0} role="region" aria-label={t.changes}>
              <table className="table table-sm table-bordered mb-0">
                <thead>
                  <tr>
                    <th scope="col">{t.field}</th>
                    <th scope="col">{t.before}</th>
                    <th scope="col">{t.after}</th>
                  </tr>
                </thead>
                <tbody>
                  {entry.changes.map((change) => (
                    <tr key={change.field}>
                      <th scope="row" className="fw-normal">
                        {change.label}
                      </th>
                      <td className="audit-before">{show(change.before)}</td>
                      <td className="audit-after">{show(change.after)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="small text-body-secondary">{t.noChanges}</p>
          )}

          <h4 className="h6 fw-bold">{t.metadata}</h4>
          <dl className="small mb-0">
            {Object.entries(entry.metadata).map(([key, value]) => (
              <div className="row g-1 mb-1" key={key}>
                <dt className="col-5 fw-normal text-body-secondary">{t.metadataLabels[key] ?? key}</dt>
                <dd className="col-7 mb-0 text-break">{Array.isArray(value) ? value.join(', ') : show(value)}</dd>
              </div>
            ))}
            {[
              [t.ip, entry.ip],
              [t.userAgent, entry.userAgent],
            ].map(([label, value]) => (
              <div className="row g-1 mb-1" key={label}>
                <dt className="col-5 fw-normal text-body-secondary">{label}</dt>
                <dd className="col-7 mb-0">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </OffcanvasPanel>
  );
}
