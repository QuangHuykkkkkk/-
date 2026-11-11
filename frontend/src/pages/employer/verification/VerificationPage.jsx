import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getVerification } from '../../../api/employerApi';
import PageHeader from '../../../components/common/PageHeader';
import StatusBadge from '../../../components/common/StatusBadge';
import VerifiedBadge from '../../../components/common/VerifiedBadge';
import { VERIFICATION_LOCKED_STATUSES } from '../../../constants/employer';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import useFetch from '../../../hooks/useFetch';
import vi from '../../../i18n/vi';
import { formatDate, formatDateTime } from '../../../utils/format';
import VerificationWizard from './VerificationWizard';
import './Verification.css';

const t = vi.verification;

/** Lịch sử các lần gửi (mới nhất trước) */
function History({ history }) {
  return (
    <section className="card mt-4">
      <div className="card-header bg-body">
        <h2 className="h6 fw-bold mb-0">{t.historyTitle}</h2>
      </div>
      <div className="card-body">
        {history.length === 0 ? (
          <p className="text-body-secondary mb-0">{t.noHistory}</p>
        ) : (
          <ol className="verification-timeline">
            {history.map((item) => (
              <li key={item.id}>
                <span className="verification-timeline-dot" aria-hidden="true" />
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <span className="fw-semibold">{t.attempt(item.attempt)}</span>
                  <span className="small text-body-secondary">{formatDateTime(item.submittedAt)}</span>
                  <StatusBadge domain="verification" status={item.status} audience="employer" />
                </div>
                {item.decisionReason && (
                  <div className="small mt-1">
                    <span className="text-body-secondary">{t.reason}:</span> {item.decisionReason}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

/** Trang trạng thái: Chờ duyệt / Đã xác minh */
function StatusView({ verification, onUpdateLegal }) {
  const { status, current, config, verifiedAt, verifiedInfo } = verification;
  return (
    <section className="card">
      <div className="card-body p-4">
        <h2 className="h6 text-body-secondary fw-semibold mb-3">{t.statusCardTitle}</h2>
        <div className="d-flex flex-wrap align-items-center gap-3 mb-2">
          <StatusBadge domain="verification" status={status} audience="employer" size="md" />
          {status === 'verified' && <VerifiedBadge verifiedAt={verifiedAt} />}
        </div>
        {current && <p className="mb-1">{t.submittedAt(formatDate(current.submittedAt))}</p>}
        {status === 'pending' && (
          <p className="text-body-secondary mb-0">
            <i className="bi bi-clock-history me-1" aria-hidden="true" />
            {t.pendingSla(config.slaText)}
          </p>
        )}
        {status === 'verified' && (
          <>
            <p className="mb-3">{t.verifiedAt(formatDate(verifiedAt))}</p>
            {verifiedInfo && (
              <>
                <h3 className="h6 fw-bold">{t.verifiedInfoTitle}</h3>
                <dl className="row small mb-3">
                  <dt className="col-sm-4 fw-normal text-body-secondary">{t.fields.legalName}</dt>
                  <dd className="col-sm-8">{verifiedInfo.legalName}</dd>
                  <dt className="col-sm-4 fw-normal text-body-secondary">{t.fields.taxCode}</dt>
                  <dd className="col-sm-8">{verifiedInfo.taxCode || '—'}</dd>
                  <dt className="col-sm-4 fw-normal text-body-secondary">{t.fields.registeredAddress}</dt>
                  <dd className="col-sm-8 mb-0">{verifiedInfo.registeredAddress}</dd>
                </dl>
              </>
            )}
            <button type="button" className="btn btn-outline-primary" onClick={onUpdateLegal}>
              <i className="bi bi-pencil-square me-1" aria-hidden="true" />
              {t.updateLegal}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

/** /ntd/xac-minh — Xác minh nhà tuyển dụng */
export default function VerificationPage() {
  useDocumentTitle(t.title);
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, error, reload } = useFetch(getVerification, []);
  const updating = searchParams.get('cap-nhat') === '1';
  const [wizardKey, setWizardKey] = useState(0);

  const header = (
    <PageHeader title={t.title} subtitle={t.subtitle} breadcrumbs={[{ label: vi.dashboard.employerArea, to: '/ntd' }, { label: t.title }]} />
  );

  if (error && !data) {
    return (
      <>
        {header}
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <span className="flex-grow-1">{t.loadError}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
            {vi.common.retry}
          </button>
        </div>
      </>
    );
  }

  if (!data) {
    return (
      <>
        {header}
        <div className="card placeholder-glow" aria-busy="true">
          <div className="card-body">
            <span className="placeholder col-12 mb-3 d-block" style={{ height: 8 }} />
            <span className="placeholder col-5 placeholder-lg mb-3 d-block" />
            <span className="placeholder col-10 d-block mb-2" />
            <span className="placeholder col-8 d-block" />
          </div>
        </div>
      </>
    );
  }

  const { status, current, history } = data;
  const canUpdate = status === 'verified' && updating;
  const showStatus = VERIFICATION_LOCKED_STATUSES.includes(status) && !canUpdate;
  const mode = canUpdate ? 'update' : ['needs_more_info', 'rejected'].includes(status) ? 'fix' : 'new';

  const afterSubmit = () => {
    setSearchParams({}, { replace: true });
    setWizardKey((k) => k + 1);
    reload();
  };

  return (
    <>
      {header}

      {mode === 'fix' && current && (
        <div className={`alert ${status === 'rejected' ? 'alert-danger' : 'alert-warning'}`} role="alert">
          <h2 className="h6 fw-bold">{status === 'rejected' ? t.rejectedTitle : t.needsMoreInfoTitle}</h2>
          <p className="mb-1">
            <span className="fw-semibold">{t.reason}:</span> {current.decisionReason}
          </p>
          {current.fixGuidance && (
            <p className="mb-0">
              <span className="fw-semibold">{t.fixGuidance}:</span> {current.fixGuidance}
            </p>
          )}
        </div>
      )}

      {mode === 'update' && (
        <div className="alert alert-info d-flex flex-wrap align-items-center gap-2" role="note">
          <span className="flex-grow-1">{t.updateLegalNote}</span>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setSearchParams({})}>
            {t.cancelUpdate}
          </button>
        </div>
      )}

      {showStatus ? (
        <StatusView verification={data} onUpdateLegal={() => setSearchParams({ 'cap-nhat': '1' })} />
      ) : (
        <VerificationWizard key={`${mode}-${wizardKey}`} verification={data} mode={mode} onSubmitted={afterSubmit} />
      )}

      {history.length > 0 && <History history={history} />}
    </>
  );
}
