import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as employerApi from '../../api/employerApi';
import EmptyState from '../../components/common/EmptyState';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';
import { formatDate, formatDateTime } from '../../utils/format';
import ApiErrorAlert from '../auth/ApiErrorAlert';
import VerificationWizard from './verification/VerificationWizard';

const t = vi.verification;

/** Trang xác minh đơn vị: giấy phép kinh doanh + danh tính người đại diện (CCCD + khuôn mặt). */
export default function EmployerVerificationPage() {
  useDocumentTitle(t.title);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await employerApi.getVerification();
      setState({ loading: false, error: null, data });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (state.loading) {
    return (
      <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
        <span className="spinner-border spinner-border-sm" aria-hidden="true" />
        {vi.common.loading}
      </div>
    );
  }
  if (state.error) return <ApiErrorAlert error={state.error} onRetry={load} />;

  const { data } = state;
  const header = (
    <PageHeader
      title={t.title}
      subtitle={t.subtitle}
      actions={<StatusBadge domain="verification" status={data.status} audience="employer" size="md" />}
    />
  );

  // Hồ sơ cũ loại "cá nhân" (không còn hỗ trợ) cũng phải cập nhật hồ sơ trước
  if (!data.profileComplete || !['company', 'store'].includes(data.employerType)) {
    return (
      <>
        {header}
        <EmptyState
          icon="bi-building-exclamation"
          title={t.needProfileTitle}
          description={t.needProfileText}
          action={
            <Link to="/ntd/ho-so-don-vi" className="btn btn-primary">
              {t.goToProfile}
            </Link>
          }
        />
      </>
    );
  }

  if (data.status === 'pending') {
    return (
      <>
        {header}
        <div className="card" style={{ maxWidth: 720 }}>
          <div className="card-body d-flex gap-3">
            <i className="bi bi-hourglass-split fs-2 text-info" aria-hidden="true" />
            <div>
              <h2 className="h5 fw-semibold">{t.pendingTitle}</h2>
              <p className="mb-2 text-body-secondary">{t.pendingText(formatDateTime(data.latestRequest?.submittedAt))}</p>
              <p className="small text-body-secondary mb-0">{t.privacyNote}</p>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (data.status === 'verified') {
    return (
      <>
        {header}
        <div className="card border-success" style={{ maxWidth: 720 }}>
          <div className="card-body d-flex gap-3">
            <i className="bi bi-patch-check-fill fs-2 text-success" aria-hidden="true" />
            <div>
              <h2 className="h5 fw-semibold">{t.verifiedTitle}</h2>
              <p className="mb-2">{t.verifiedText(formatDate(data.verifiedAt))}</p>
              <p className="small text-body-secondary mb-0">{t.verifiedChangeNote}</p>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {header}

      {data.status === 'rejected' && data.latestRequest?.rejectionReason && (
        <div className="alert alert-danger" role="alert">
          <div className="fw-semibold">{t.rejectedTitle}</div>
          <div>
            {t.rejectedReason}: {data.latestRequest.rejectionReason}
          </div>
          <div className="small mt-1">{t.rejectedAction}</div>
        </div>
      )}

      <details className="card mb-4">
        <summary className="card-body py-3 fw-semibold" style={{ cursor: 'pointer' }}>
          <i className="bi bi-shield-check me-2 text-primary" aria-hidden="true" />
          {t.whyTitle}
        </summary>
        <div className="card-body pt-0">
          <ul className="small mb-2">
            {t.why.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="small text-body-secondary mb-0">
            <i className="bi bi-lock me-1" aria-hidden="true" />
            {t.privacyNote}
          </p>
        </div>
      </details>

      <VerificationWizard employerType={data.employerType} onSubmitted={load} />
    </>
  );
}
