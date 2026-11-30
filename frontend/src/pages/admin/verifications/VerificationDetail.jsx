import { useState } from 'react';
import { getFileViewUrl } from '../../../api/filesApi';
import StatusBadge from '../../../components/common/StatusBadge';
import DocumentViewer from '../../../components/review/DocumentViewer';
import useFetch from '../../../hooks/useFetch';
import vi from '../../../i18n/vi';
import { formatDateTime } from '../../../utils/format';
import { similarity } from '../../employer/verification/ekyc/ekycValidation';
import { DETAIL_FIELDS, EKYC_FIELDS } from './verificationConfig';

const t = vi.adminVerification;
const e = vi.ekyc;

/** Kết quả bước Xác thực CCCD (eKYC) đã được server kiểm tra lại */
function EkycPanel({ ekyc }) {
  if (!ekyc) {
    return <p className="small text-body-secondary">{t.ekycMissing}</p>;
  }
  const manual = new Set(ekyc.manualEdits ?? []);
  return (
    <div className="row g-3">
      <div className="col-lg-7">
        <table className="table table-sm align-middle mb-0">
          <tbody>
            {EKYC_FIELDS.map(([key, format, labelKey]) => (
              <tr key={key} className={manual.has(labelKey ?? key) ? 'table-warning' : ''}>
                <th scope="row" className="fw-normal text-body-secondary" style={{ width: '38%' }}>
                  {e.fields[labelKey ?? key]}
                </th>
                <td className="fw-medium">
                  {format ? format(ekyc[key]) : ekyc[key] || '—'}
                  {manual.has(labelKey ?? key) && (
                    <span className="badge rounded-pill badge-soft badge-soft-warning ms-2">{e.sources.manual}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small text-body-secondary mt-2 mb-0">
          {t.ekycSources(ekyc.sources?.qr, ekyc.sources?.ocr)}
          {manual.size > 0 && <span className="text-warning-emphasis"> · {t.ekycManual(manual.size)}</span>}
        </p>
      </div>
      <div className="col-lg-5">
        <ul className="list-unstyled small d-grid gap-1 mb-2">
          {(ekyc.checks ?? []).map((check) => (
            <li key={check.key} className="d-flex gap-2">
              <i className={`bi ${check.passed ? 'bi-check-circle-fill text-success' : 'bi-x-circle-fill text-danger'}`} aria-hidden="true" />
              <span>
                {check.label}
                {check.detail && <span className="text-body-secondary"> · {check.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
        {ekyc.face && (
          <div className="small text-body-secondary">
            {e.faceSimilarity(similarity(ekyc.face.distance))}
            {ekyc.face.completedAt && <> · {formatDateTime(ekyc.face.completedAt)}</>}
          </div>
        )}
      </div>
    </div>
  );
}

/** Thumbnail giấy tờ: ảnh lấy qua link xem có hạn; PDF hiện icon + tên tệp */
function DocumentThumb({ doc, onOpen, changed }) {
  const isImage = doc.file?.mimeType?.startsWith('image/');
  const view = useFetch(() => (doc.file && isImage ? getFileViewUrl(doc.file.id) : Promise.resolve(null)), [doc.file?.id]);

  return (
    <div className="col">
      <div className="small fw-medium mb-1 d-flex align-items-center gap-1">
        <span className="text-truncate">{doc.label}</span>
        {changed && <span className="badge rounded-pill badge-soft badge-soft-warning">{t.replaced}</span>}
      </div>
      {doc.file ? (
        <button type="button" className="doc-thumb" onClick={onOpen} aria-label={t.openDocument(doc.label)}>
          {isImage ? (
            view.data?.url ? (
              <img src={view.data.url} alt="" />
            ) : (
              <span className="spinner-border spinner-border-sm text-body-secondary" aria-hidden="true" />
            )
          ) : (
            <span className="text-center p-2">
              <i className="bi bi-file-earmark-pdf fs-1 text-danger-emphasis d-block" aria-hidden="true" />
              <span className="small text-break">{doc.file.originalName}</span>
            </span>
          )}
        </button>
      ) : (
        <div className="doc-thumb text-body-secondary small">{t.missingDocument}</div>
      )}
    </div>
  );
}

/**
 * Nội dung một hồ sơ xác minh: bảng thông tin (so sánh với lần trước nếu có) + lưới giấy tờ.
 * @param {{ detail: object }} props
 */
export default function VerificationDetail({ detail }) {
  const [viewerIndex, setViewerIndex] = useState(null);
  const previous = detail.previous;
  const viewable = detail.documents.filter((d) => d.file);
  const previousDoc = (key) => previous?.documents.find((d) => d.key === key)?.file?.id;

  return (
    <section className="card">
      <div className="card-body">
        <div className="d-flex flex-wrap align-items-start gap-2 mb-3">
          <div className="flex-grow-1">
            <h2 className="h5 fw-bold mb-1">{detail.employerName}</h2>
            <div className="small text-body-secondary">
              {vi.employerTypes[detail.data.employerType]?.label} · {t.attempt(detail.attempt)} · {formatDateTime(detail.submittedAt)}
            </div>
          </div>
          <StatusBadge domain="verification" status={detail.status} audience="admin" />
        </div>

        {previous?.decisionReason && (
          <div className="alert alert-secondary py-2 small" role="note">
            <i className="bi bi-arrow-repeat me-1" aria-hidden="true" />
            {t.previousDecision(previous.decisionReason)}
          </div>
        )}

        <h3 className="h6 fw-bold">{t.submittedInfo}</h3>
        <div className="table-responsive">
          <table className="table table-sm align-middle">
            <thead className="table-light">
              <tr>
                <th scope="col" style={{ width: '28%' }}>
                  {t.field}
                </th>
                <th scope="col">{t.current}</th>
                {previous && <th scope="col">{t.previous}</th>}
              </tr>
            </thead>
            <tbody>
              {DETAIL_FIELDS.map((field) => {
                const now = field.value(detail.data);
                const before = previous ? field.value(previous.data) : null;
                const changed = previous && now !== before;
                return (
                  <tr key={field.key} className={changed ? 'table-warning' : ''}>
                    <th scope="row" className="fw-normal text-body-secondary">
                      {field.label}
                    </th>
                    <td className="fw-medium">
                      {now || '—'}
                      {changed && <span className="visually-hidden"> ({t.changedLegend})</span>}
                    </td>
                    {previous && <td className="text-body-secondary">{before || '—'}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {previous && (
          <p className="small text-body-secondary mt-n2">
            <span className="d-inline-block rounded me-1 align-middle bg-warning-subtle border" style={{ width: 14, height: 14 }} aria-hidden="true" />
            {t.changedLegend}
          </p>
        )}

        <h3 className="h6 fw-bold mt-4">{t.ekycTitle}</h3>
        <EkycPanel ekyc={detail.ekyc} />

        <h3 className="h6 fw-bold mt-4">{t.documents}</h3>
        <p className="small text-body-secondary">
          <i className="bi bi-journal-check me-1" aria-hidden="true" />
          {t.viewLogged}
        </p>
        <div className="row row-cols-2 row-cols-md-3 g-3">
          {detail.documents.map((doc) => (
            <DocumentThumb
              key={doc.key}
              doc={doc}
              changed={Boolean(previous && doc.file && previousDoc(doc.key) !== doc.file.id)}
              onOpen={() => setViewerIndex(viewable.findIndex((d) => d.key === doc.key))}
            />
          ))}
        </div>
      </div>

      <DocumentViewer documents={detail.documents} index={viewerIndex} onIndexChange={setViewerIndex} />
    </section>
  );
}
