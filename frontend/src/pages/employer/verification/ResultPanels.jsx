import { useId } from 'react';
import vi from '../../../i18n/vi';
import { formatDate } from '../../../utils/format';

const t = vi.verification;

/** Một dòng "nhãn — giá trị" chỉ đọc */
function ReadRow({ label, children }) {
  return (
    <div className="row g-1 py-1 small">
      <div className="col-5 col-sm-4 text-body-secondary">{label}</div>
      <div className="col-7 col-sm-8 fw-medium text-break">{children}</div>
    </div>
  );
}

const missing = <span className="text-body-tertiary fst-italic">{t.licenseResult.notRead}</span>;

/** Kết quả đọc giấy phép kinh doanh + tra cứu Cục Thuế */
export function LicenseResultPanel({ value }) {
  const r = t.licenseResult;
  const data = value?.extracted;
  const lookup = data?.taxLookup;

  return (
    <section className="card h-100">
      <div className="card-body">
        <h3 className="h6 fw-semibold mb-2">{r.title}</h3>
        {!value?.file && <p className="small text-body-secondary mb-0">{r.empty}</p>}
        {value?.state === 'checking' && (
          <div className="small text-body-secondary d-flex align-items-center gap-2">
            <span className="spinner-border spinner-border-sm" aria-hidden="true" />
            {r.reading}
          </div>
        )}
        {data && value.state !== 'checking' && (
          <>
            <ReadRow label={r.taxCode}>
              {data.taxCodes?.length ? (
                <>
                  <span className="font-monospace">{data.taxCodes.join(', ')}</span>{' '}
                  {data.taxCodeMatches ? (
                    <span className="badge rounded-pill badge-soft badge-soft-success ms-1">
                      <i className="bi bi-check-circle-fill" aria-hidden="true" />
                      {r.matchProfile}
                    </span>
                  ) : (
                    <span className="badge rounded-pill badge-soft badge-soft-danger ms-1">
                      <i className="bi bi-x-circle-fill" aria-hidden="true" />
                      {r.notMatchProfile(data.profileTaxCode)}
                    </span>
                  )}
                </>
              ) : (
                missing
              )}
            </ReadRow>
            <ReadRow label={r.companyName}>{data.companyName || missing}</ReadRow>
            <ReadRow label={r.address}>{data.address || missing}</ReadRow>
            <ReadRow label={r.representative}>{data.representative || missing}</ReadRow>

            <h4 className="h6 fw-semibold mt-3 mb-1 small text-uppercase text-body-secondary">{r.lookupTitle}</h4>
            {!lookup && <p className="small text-body-secondary mb-0">{r.lookupPersonal}</p>}
            {lookup?.unavailable && <p className="small text-warning-emphasis mb-0">{r.lookupUnavailable}</p>}
            {lookup && !lookup.unavailable && lookup.found === false && (
              <p className="small text-danger fw-medium mb-0">{r.lookupNotFound}</p>
            )}
            {lookup?.found && (
              <>
                <ReadRow label={r.lookupName}>{lookup.name}</ReadRow>
                <ReadRow label={r.lookupStatus}>
                  <span className={lookup.active === false ? 'text-danger' : 'text-success'}>{lookup.status ?? '—'}</span>
                </ReadRow>
              </>
            )}
            <p className="small text-body-tertiary mt-2 mb-0">{r.ocrNote}</p>
          </>
        )}
      </div>
    </section>
  );
}

/** Ô nhập có nhãn bên trái, giống form kết quả trong mẫu */
function FieldRow({ label, error, hint, children, id }) {
  return (
    <div className="row g-2 align-items-start mb-2">
      <label htmlFor={id} className="col-sm-4 col-form-label col-form-label-sm text-body-secondary">
        {label}
      </label>
      <div className="col-sm-8">
        {children}
        {error && (
          <div className="invalid-feedback d-block" role="alert">
            {error}
          </div>
        )}
        {hint && !error && <div className="form-text mt-0">{hint}</div>}
      </div>
    </div>
  );
}

/**
 * Thông tin CCCD (mặt trước + mặt sau) — điền sẵn từ QR/OCR, người dùng sửa được.
 * @param {object} props
 * @param {object} props.values  { idNumber, representativeName, dob, gender, residence, hometown, expiresAt, issuedBy, issuedAt }
 * @param {(field: string, value: string) => void} props.onChange
 * @param {object} props.errors
 * @param {string|null} props.computedExpiry  Ngày hết hạn tính theo tuổi (gợi ý)
 */
export function IdentityResultPanels({ values, onChange, errors, computedExpiry, autoFilled }) {
  const i = t.identity;
  const base = useId();
  const input = (field, props = {}) => (
    <input
      id={`${base}-${field}`}
      className={`form-control form-control-sm ${errors[field] ? 'is-invalid' : ''}`}
      value={values[field]}
      onChange={(e) => onChange(field, e.target.value)}
      {...props}
    />
  );

  return (
    <>
      <section className="card mb-3">
        <div className="card-body">
          <h3 className="h6 fw-semibold mb-2">{i.frontTitle}</h3>
          {autoFilled && (
            <p className="small text-body-secondary">
              <i className="bi bi-magic me-1" aria-hidden="true" />
              {i.autoFilled}
            </p>
          )}
          <FieldRow label={i.idNumber} id={`${base}-idNumber`} error={errors.idNumber}>
            {input('idNumber', { inputMode: 'numeric', maxLength: 12, onChange: (e) => onChange('idNumber', e.target.value.replace(/\D/g, '')) })}
          </FieldRow>
          <FieldRow label={i.fullName} id={`${base}-representativeName`} error={errors.representativeName}>
            {input('representativeName', { maxLength: 100, autoComplete: 'name' })}
          </FieldRow>
          <FieldRow label={i.dob} id={`${base}-dob`} error={errors.dob}>
            {input('dob', { type: 'date' })}
          </FieldRow>
          <FieldRow label={i.gender} id={`${base}-gender`} error={errors.gender}>
            <select
              id={`${base}-gender`}
              className={`form-select form-select-sm ${errors.gender ? 'is-invalid' : ''}`}
              value={values.gender}
              onChange={(e) => onChange('gender', e.target.value)}
            >
              <option value="">{vi.employerProfile.selectPlaceholder}</option>
              {i.genders.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </FieldRow>
          <FieldRow label={i.residence} id={`${base}-residence`} error={errors.residence}>
            {input('residence', { maxLength: 255 })}
          </FieldRow>
          <FieldRow label={i.hometown} id={`${base}-hometown`} error={errors.hometown}>
            {input('hometown', { maxLength: 255 })}
          </FieldRow>
          <FieldRow
            label={i.expiresAt}
            id={`${base}-expiresAt`}
            error={errors.expiresAt}
            hint={i.expiresAtHint(computedExpiry ? formatDate(computedExpiry) : null)}
          >
            {input('expiresAt', { type: 'date' })}
          </FieldRow>
        </div>
      </section>

      <section className="card mb-3">
        <div className="card-body">
          <h3 className="h6 fw-semibold mb-2">{i.backTitle}</h3>
          <FieldRow label={i.issuedBy} id={`${base}-issuedBy`} error={errors.issuedBy}>
            {input('issuedBy', { maxLength: 150 })}
          </FieldRow>
          <FieldRow label={i.issuedAt} id={`${base}-issuedAt`} error={errors.issuedAt}>
            {input('issuedAt', { type: 'date' })}
          </FieldRow>
        </div>
      </section>
    </>
  );
}

const FACE_TONE = {
  none: 'text-body-secondary',
  waiting: 'text-body-secondary',
  checking: 'text-body-secondary',
  match: 'text-success',
  review: 'text-warning-emphasis',
  failed: 'text-danger',
  expired: 'text-warning-emphasis',
};
const FACE_ICON = {
  match: 'bi-check-circle-fill',
  review: 'bi-exclamation-triangle-fill',
  failed: 'bi-x-circle-fill',
  expired: 'bi-clock-history',
};

/**
 * Kết quả xác thực gương mặt + đối chiếu với người đại diện trên giấy phép.
 * @param {object} props
 * @param {'none'|'waiting'|'checking'|'match'|'review'|'failed'|'expired'} props.status
 * @param {number|null} props.similarity
 * @param {string} [props.message]       Lý do không đạt
 * @param {string|null} props.licenseRepresentative  Người đại diện đọc được trên giấy phép
 * @param {boolean|null} props.licenseMatch
 */
export function FaceResultPanel({ status, similarity, message, licenseRepresentative, licenseMatch, idPhotoUrl, selfieUrl }) {
  const i = t.identity;
  const photo = (url, label, mirror = false) => (
    <figure className="mb-0 text-center flex-fill" style={{ maxWidth: 200 }}>
      <div className="rounded border bg-body-tertiary overflow-hidden" style={{ aspectRatio: '3 / 4' }}>
        {url ? (
          <img
            src={url}
            alt={label}
            className="w-100 h-100"
            style={{ objectFit: mirror ? 'cover' : 'contain', transform: mirror ? 'scaleX(-1)' : undefined }}
          />
        ) : (
          <div className="w-100 h-100 d-flex align-items-center justify-content-center text-body-tertiary">
            <i className="bi bi-person fs-1" aria-hidden="true" />
          </div>
        )}
      </div>
      <figcaption className="small text-body-secondary mt-1">{label}</figcaption>
    </figure>
  );

  return (
    <section className="card">
      <div className="card-body">
        <h3 className="h6 fw-semibold mb-2">{i.faceTitle}</h3>
        <div className="d-flex align-items-center justify-content-center gap-2 mb-3">
          {photo(idPhotoUrl, i.compareIdPhoto)}
          <i
            className={`bi fs-3 ${
              status === 'match' ? 'bi-check-circle-fill text-success' : status === 'failed' ? 'bi-x-circle-fill text-danger' : 'bi-arrow-left-right text-body-tertiary'
            }`}
            aria-hidden="true"
          />
          {photo(selfieUrl, i.compareSelfie, true)}
        </div>
        <ReadRow label={i.faceStatus}>
          <span className={`fw-semibold ${FACE_TONE[status]}`} aria-live="polite">
            {status === 'checking' && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {FACE_ICON[status] && <i className={`bi ${FACE_ICON[status]} me-1`} aria-hidden="true" />}
            {i.faceStatuses[status]}
          </span>
          {message && <div className="small text-danger mt-1">{message}</div>}
        </ReadRow>
        {similarity !== null && similarity !== undefined && (
          <ReadRow label={i.faceSimilarity}>{similarity}%</ReadRow>
        )}
        {licenseRepresentative && (
          <ReadRow label={i.licenseLink}>
            {licenseRepresentative}
            {licenseMatch !== null && (
              <div className={`small ${licenseMatch ? 'text-success' : 'text-danger'}`}>
                <i className={`bi ${licenseMatch ? 'bi-check-circle-fill' : 'bi-x-circle-fill'} me-1`} aria-hidden="true" />
                {licenseMatch ? i.licenseLinkMatch : i.licenseLinkMismatch}
              </div>
            )}
          </ReadRow>
        )}
      </div>
    </section>
  );
}

export { ReadRow };
