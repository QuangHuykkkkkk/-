import useTooltip from '../../hooks/useTooltip';
import vi from '../../i18n/vi';
import { formatDate, formatDateTime, formatSalary, getInitials } from '../../utils/format';
import StatusBadge from '../common/StatusBadge';
import VerifiedBadge from '../common/VerifiedBadge';
import './OfferLetter.css';

const t = vi.offerLetter;

/** Badge "Khác tin đăng" + tooltip giá trị trong tin (đọc được bằng bàn phím và trình đọc màn hình) */
function DiffBadge({ diff }) {
  const detail = diff.direction === 'lower' ? t.diffLower : diff.direction === 'higher' ? t.diffHigher : diff.direction === 'unit' ? t.diffUnit : null;
  const tip = t.diffTooltip(diff.jobValue);
  const ref = useTooltip(tip);
  const tone = diff.direction === 'lower' ? 'warning' : 'info';
  return (
    <span ref={ref} tabIndex={0} className={`badge rounded-pill badge-soft badge-soft-${tone} ms-2 offer-diff-badge`} aria-label={`${t.diffBadge}${detail ? ` (${detail})` : ''}. ${tip}`}>
      <i className="bi bi-info-circle me-1" aria-hidden="true" />
      {t.diffBadge}
    </span>
  );
}

function Row({ label, children, diff, emphasis = false }) {
  return (
    <div className="offer-letter-row">
      <dt>{label}</dt>
      <dd className={emphasis ? 'offer-letter-salary' : undefined}>
        {children}
        {diff && <DiffBadge diff={diff} />}
      </dd>
    </div>
  );
}

/**
 * Thư đề nghị nhận việc — dùng chung cho xem trước phía NTD và trang phản hồi của SV.
 * @param {object} props
 * @param {{ offer: object, employer: object, job: object, candidate?: { name }, diffFromJob?: { field, jobValue, direction? }[], scheduleNoteHint?: string }} props.letter
 * @param {boolean} [props.preview=false]       Bản xem trước (chưa gửi)
 * @param {'student'|'employer'} [props.audience='student']
 * @param {boolean} [props.showStatus=false]
 */
export default function OfferLetter({ letter, preview = false, audience = 'student', showStatus = false }) {
  const { offer, employer, job, candidate, diffFromJob = [], scheduleNoteHint } = letter;
  const diffOf = (field) => diffFromJob.find((d) => d.field === field);
  return (
    <article className="offer-letter" aria-label={`${t.title} · ${t.version(offer.versionNo)}`}>
      {preview && (
        <div className="offer-letter-preview-note">
          <i className="bi bi-eye me-1" aria-hidden="true" />
          {t.previewNote}
        </div>
      )}
      <header className="offer-letter-head">
        <div className="d-flex align-items-center gap-3">
          {employer.logoUrl ? (
            <img src={employer.logoUrl} alt="" className="offer-letter-logo" />
          ) : (
            <span className="offer-letter-logo offer-letter-logo-fallback" aria-hidden="true">
              {getInitials(employer.name)}
            </span>
          )}
          <div className="min-w-0">
            <div className="fw-semibold d-flex flex-wrap align-items-center gap-1">
              {employer.name}
              <VerifiedBadge verifiedAt={employer.verifiedAt} />
            </div>
            <div className="small text-body-secondary">{job?.title}</div>
          </div>
        </div>
        <h2 className="offer-letter-title">{t.title}</h2>
        <div className="small text-body-secondary offer-letter-meta">
          <span>{t.sentAt(formatDate(offer.sentAt))}</span>
          <span>
            <span className="badge rounded-pill badge-soft badge-soft-neutral">{t.version(offer.versionNo)}</span>
            {showStatus && <StatusBadge domain="offer" status={offer.status} audience={audience} className="ms-1" />}
          </span>
          {candidate?.name && <span>{t.to(candidate.name)}</span>}
        </div>
      </header>

      <dl className="offer-letter-table">
        <Row label={t.position} diff={diffOf('positionTitle')}>
          {offer.positionTitle}
        </Row>
        <Row label={t.salary} diff={diffOf('salaryAmount')} emphasis>
          {offer.salaryAmount !== null && offer.salaryAmount !== undefined ? formatSalary(offer.salaryAmount, offer.salaryAmount, offer.salaryUnit) : '—'}
        </Row>
        {offer.salaryNote && (
          <Row label={t.salaryNote} diff={diffOf('salaryNote')}>
            {offer.salaryNote}
          </Row>
        )}
        <Row label={t.location} diff={diffOf('workLocation')}>
          {offer.workLocation}
        </Row>
        <Row label={t.startDate}>{offer.startDate ? formatDate(offer.startDate) : '—'}</Row>
        <Row label={t.schedule} diff={diffOf('scheduleNote')}>
          <span style={{ whiteSpace: 'pre-line' }}>{offer.scheduleNote}</span>
          {scheduleNoteHint && <div className="small text-body-secondary mt-1">{scheduleNoteHint}</div>}
        </Row>
      </dl>

      <section className="offer-letter-section">
        <h3>{t.content}</h3>
        <p style={{ whiteSpace: 'pre-line' }}>{offer.content}</p>
      </section>
      {offer.conditionsNote && (
        <section className="offer-letter-section">
          <h3>{t.conditions}</h3>
          <p style={{ whiteSpace: 'pre-line' }}>{offer.conditionsNote}</p>
        </section>
      )}
      {offer.expiresAt && (
        <footer className="offer-letter-foot">
          <i className="bi bi-hourglass-split me-1" aria-hidden="true" />
          {t.expiresAt(formatDateTime(offer.expiresAt))}
        </footer>
      )}
    </article>
  );
}
