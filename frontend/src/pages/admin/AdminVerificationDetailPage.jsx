import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import * as adminVerificationApi from '../../api/adminVerificationApi';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import PageHeader from '../../components/common/PageHeader';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useToast from '../../hooks/useToast';
import vi from '../../i18n/vi';
import { formatDate, formatDateTime } from '../../utils/format';
import ApiErrorAlert from '../auth/ApiErrorAlert';
import { CheckResultList, RequestStatusBadge, RiskBadge, SecureImage } from './verification/verificationUi';

const t = vi.adminVerification;
const f = t.fields;

function InfoRows({ rows }) {
  return (
    <dl className="row small mb-0">
      {rows
        .filter(([, value]) => value !== undefined)
        .map(([label, value]) => (
          <div key={label} className="col-12 d-flex border-bottom py-2">
            <dt className="text-body-secondary fw-normal me-3" style={{ minWidth: 150 }}>
              {label}
            </dt>
            <dd className="mb-0 fw-medium text-break">{value || '—'}</dd>
          </div>
        ))}
    </dl>
  );
}

/** Admin: xem chi tiết, đối chiếu và duyệt / từ chối một hồ sơ xác minh. */
export default function AdminVerificationDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [dialog, setDialog] = useState(null); // 'approve' | 'reject' | null
  useDocumentTitle(state.data?.companyName ?? t.title);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      setState({ loading: false, error: null, data: await adminVerificationApi.getVerification(id) });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (reason) => {
    try {
      if (dialog === 'approve') {
        await adminVerificationApi.approveVerification(id);
        toast.success(t.approved);
      } else {
        await adminVerificationApi.rejectVerification(id, reason);
        toast.success(t.rejected);
      }
      setDialog(null);
      await load();
    } catch (error) {
      toast.error(error.message);
      setDialog(null);
      if (error.code === 'ALREADY_REVIEWED') load();
    }
  };

  const breadcrumbs = [{ label: t.back, to: '/admin/duyet-xac-minh' }, { label: state.data?.companyName ?? '…' }];

  if (state.loading && !state.data) {
    return (
      <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
        <span className="spinner-border spinner-border-sm" aria-hidden="true" />
        {vi.common.loading}
      </div>
    );
  }
  if (state.error) {
    return (
      <>
        <PageHeader title={t.title} breadcrumbs={breadcrumbs} />
        <ApiErrorAlert error={state.error} onRetry={state.error.status === 404 ? undefined : load} />
      </>
    );
  }

  const data = state.data;
  const docsOf = (type) => data.documents.filter((doc) => doc.type === type);
  const idFront = docsOf('idFront')[0];
  const selfies = docsOf('selfie');
  const frontSelfie = selfies.find((doc) => doc.fileName.includes('front')) ?? selfies[0];
  const pending = data.status === 'pending';
  const imageStyle = { width: '100%', height: 220 };

  return (
    <>
      <PageHeader
        title={data.companyName}
        subtitle={`${vi.employerProfile.types[data.employerType]?.label} · ${formatDateTime(data.submittedAt)}`}
        breadcrumbs={breadcrumbs}
        actions={
          <div className="d-flex flex-wrap align-items-center gap-2">
            <RiskBadge level={data.riskLevel} />
            <RequestStatusBadge status={data.status} />
          </div>
        }
      />

      {!pending && (
        <div className={`alert ${data.status === 'approved' ? 'alert-success' : 'alert-danger'}`} role="status">
          <InfoRows
            rows={[
              [f.reviewedBy, data.reviewedBy?.fullName || data.reviewedBy?.email],
              [f.reviewedAt, formatDateTime(data.reviewedAt)],
              ...(data.rejectionReason ? [[f.rejectionReason, data.rejectionReason]] : []),
            ]}
          />
        </div>
      )}

      <div className="row g-4">
        <div className="col-xl-7">
          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-3">{t.sections.faceCompare}</h2>
              <div className="row g-3">
                <div className="col-6">
                  <div className="small text-body-secondary mb-1">{t.idCardPhoto}</div>
                  {idFront && <SecureImage requestId={data.id} document={idFront} alt={t.idCardPhoto} style={imageStyle} />}
                </div>
                <div className="col-6">
                  <div className="small text-body-secondary mb-1">{t.selfiePhoto}</div>
                  {frontSelfie && (
                    <SecureImage requestId={data.id} document={frontSelfie} alt={t.selfiePhoto} style={imageStyle} />
                  )}
                </div>
              </div>
              {data.faceMatchScore !== null && (
                <div className="mt-2 fw-semibold">{t.similarity(Math.round(data.faceMatchScore))}</div>
              )}
            </div>
          </section>

          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-3">{t.sections.documents}</h2>
              <div className="row g-3">
                {data.documents.map((doc) => (
                  <div className="col-sm-6 col-lg-4" key={doc.id}>
                    <SecureImage requestId={data.id} document={doc} alt={t.documentTypes[doc.type]} style={{ width: '100%', height: 160 }} />
                    <div className="small mt-1">
                      {t.documentTypes[doc.type]}
                      {doc.quality?.sharpness !== undefined && (
                        <span className="text-body-tertiary">
                          {' '}
                          · {doc.quality.width}×{doc.quality.height}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>

        <div className="col-xl-5">
          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.sections.checks}</h2>
              <CheckResultList checks={data.checks} />
            </div>
          </section>

          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.sections.identity}</h2>
              <InfoRows
                rows={[
                  [f.representative, data.representativeName],
                  [f.idNumber, data.representativeIdLast4 ? `••••••••${data.representativeIdLast4}` : null],
                  [f.dob, data.representativeDob ? formatDate(data.representativeDob) : null],
                  [f.gender, data.identity?.gender],
                  [f.residence, data.identity?.residence],
                  [f.hometown, data.identity?.hometown],
                  [f.issuedAt, data.identity?.issuedAt ? formatDate(data.identity.issuedAt) : null],
                  [f.issuedBy, data.identity?.issuedBy],
                  [f.expiresAt, data.identity?.expiresAt ? formatDate(data.identity.expiresAt) : f.noExpiry],
                  [f.licenseRepresentative, data.licenseRepresentative],
                ]}
              />
            </div>
          </section>

          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.sections.declared}</h2>
              <InfoRows
                rows={[
                  [f.companyName, data.companyName],
                  [f.taxCode, data.taxCode],
                  [f.phone, data.contactPhone],
                  [f.email, data.contactEmail],
                  [f.address, data.address],
                  [f.note, data.note],
                  [f.consentAt, formatDateTime(data.consentAt)],
                ]}
              />
            </div>
          </section>

          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.sections.taxLookup}</h2>
              {data.taxLookup ? (
                <InfoRows
                  rows={[
                    [f.lookupName, data.taxLookup.name],
                    [f.lookupAddress, data.taxLookup.address],
                    [f.lookupStatus, data.taxLookup.status],
                  ]}
                />
              ) : (
                <p className="small text-body-secondary mb-0">{t.noLookup}</p>
              )}
            </div>
          </section>

          <section className="card mb-4">
            <div className="card-body">
              <h2 className="h6 fw-semibold mb-2">{t.sections.account}</h2>
              <InfoRows
                rows={[
                  [f.accountEmail, data.account.email],
                  [f.createdAt, formatDateTime(data.account.createdAt)],
                  [f.website, data.account.website],
                  [f.totalRequests, String(data.account.totalRequests)],
                  [f.totalReports, String(data.account.totalReports)],
                ]}
              />
            </div>
          </section>
        </div>
      </div>

      {pending && (
        <div className="position-sticky bottom-0 bg-body border-top py-3 d-flex flex-wrap gap-2 justify-content-end">
          <button type="button" className="btn btn-outline-danger" onClick={() => setDialog('reject')}>
            <i className="bi bi-x-circle me-1" aria-hidden="true" />
            {t.reject}
          </button>
          <button type="button" className="btn btn-success" onClick={() => setDialog('approve')}>
            <i className="bi bi-patch-check me-1" aria-hidden="true" />
            {t.approve}
          </button>
        </div>
      )}

      <ConfirmDialog
        show={dialog === 'approve'}
        title={t.approveTitle}
        description={
          <>
            <p className="mb-2">{t.approveText(data.companyName)}</p>
            {data.riskLevel === 'high' && <p className="text-danger fw-medium mb-0">{t.approveHighRisk}</p>}
          </>
        }
        confirmLabel={t.approve}
        onConfirm={decide}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        show={dialog === 'reject'}
        title={t.rejectTitle}
        description={t.rejectText}
        confirmLabel={t.reject}
        tone="danger"
        requireReason
        reasonPresets={t.rejectPresets}
        onConfirm={decide}
        onCancel={() => setDialog(null)}
      />
    </>
  );
}
