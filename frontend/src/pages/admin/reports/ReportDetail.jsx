import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import StatusBadge from '../../../components/common/StatusBadge';
import VerifiedBadge from '../../../components/common/VerifiedBadge';
import JobDetailView from '../../../components/jobs/JobDetailView';
import DocumentViewer from '../../../components/review/DocumentViewer';
import vi from '../../../i18n/vi';
import { formatDate, formatDateTime, formatWaiting } from '../../../utils/format';
import { SeverityDot } from './ReportList';
import '../moderation/Moderation.css';

const t = vi.adminReports;
const ACTION_ICONS = { submitted: 'bi-flag', assigned: 'bi-person-check', note: 'bi-sticky', resolved: 'bi-check2-circle' };

function Section({ title, children }) {
  const id = useId();
  return (
    <section className="card" aria-labelledby={id}>
      <div className="card-body">
        <h2 id={id} className="h6 fw-bold">
          {title}
        </h2>
        {children}
      </div>
    </section>
  );
}

/** Báo cáo khác: link giữ nguyên bộ lọc đang xem */
function ReportRow({ item, title, linkTo }) {
  return (
    <li className="d-flex flex-wrap align-items-center gap-2 py-1">
      <SeverityDot severity={item.severity} />
      <Link to={linkTo(item.id)}>#{item.id}</Link>
      <span className="text-break">{title}</span>
      <span className="text-body-secondary">
        {item.resolution ? t.resolutions[item.resolution] : vi.status.report[item.status]}
        {item.assignedTo && ` · ${item.assignedTo.name}`}
      </span>
    </li>
  );
}

function Target({ target }) {
  if (target.deleted) return <p className="text-body-secondary mb-0">{t.targetDeleted}</p>;
  if (target.type === 'job_post') {
    const { moderation } = target;
    return (
      <>
        <div className="mb-3">
          <StatusBadge domain="job" status={target.status} audience="admin" size="md" />
        </div>
        <JobDetailView job={{ ...moderation.job, id: moderation.id }} employer={moderation.employer} mode="moderation" />
      </>
    );
  }
  const { employer } = target;
  return (
    <>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        <Link to={`/nha-tuyen-dung/${employer.slug}`} className="fw-semibold">
          {employer.name}
        </Link>
        <StatusBadge domain="verification" status={employer.verificationStatus} audience="admin" />
      </div>
      <h3 className="small text-body-secondary mb-1">{t.employerDescription}</h3>
      <p className="report-description mb-2">{employer.description || '—'}</p>
      {employer.website && (
        <a href={employer.website} target="_blank" rel="noopener noreferrer nofollow" className="small text-break">
          {employer.website}
        </a>
      )}
    </>
  );
}

/**
 * Nội dung một báo cáo: thông tin, bằng chứng, người báo cáo, đối tượng, NTD, báo cáo liên quan, lịch sử.
 * @param {{ detail: object, linkTo: (id: number) => string }} props  detail: GET /admin/reports/:id
 */
export default function ReportDetail({ detail, linkTo }) {
  const [viewing, setViewing] = useState(null);
  const { report, reporter, evidences, target, employerSummary: employer, related, actions } = detail;
  const documents = evidences.map((file, i) => ({ key: String(file.id), label: t.evidenceLabel(i + 1), file }));

  return (
    <div className="d-grid gap-3">
      <section className="card">
        <div className="card-body">
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
            <StatusBadge domain="report" status={report.status} audience="admin" size="md" />
            <span className="d-inline-flex align-items-center gap-1 small">
              <span className={`severity-dot is-${report.severity}`} aria-hidden="true" />
              {t.severity[report.severity]}
            </span>
            <span className="small text-body-secondary">
              {report.resolvedAt ? t.handlingTime(formatWaiting(report.waitingHours)) : t.waiting(formatWaiting(report.waitingHours))}
            </span>
          </div>
          <h2 className="h5 fw-bold mb-1">{report.reason}</h2>
          <p className="small text-body-secondary">{t.sentAt(formatDateTime(report.createdAt))}</p>
          <h3 className="h6">{t.description}</h3>
          <p className="report-description">{report.description || '—'}</p>

          <h3 className="h6">{t.evidence(evidences.length)}</h3>
          {evidences.length ? (
            <div className="row row-cols-2 row-cols-md-3 g-2">
              {documents.map((doc, i) => (
                <div className="col" key={doc.key}>
                  <button type="button" className="doc-thumb" onClick={() => setViewing(i)} aria-label={t.openEvidence(doc.file.originalName)}>
                    <span className="text-center px-2 w-100">
                      <i className={`bi ${doc.file.mimeType === 'application/pdf' ? 'bi-file-earmark-pdf' : 'bi-file-earmark-image'} fs-3 d-block`} aria-hidden="true" />
                      <span className="small text-truncate d-block">{doc.file.originalName}</span>
                    </span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-body-secondary mb-0">{t.noEvidence}</p>
          )}
        </div>
      </section>

      <Section title={t.reporter}>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <Link to={`/admin/nguoi-dung/${reporter.id}`} className="fw-semibold">
            {reporter.name}
          </Link>
          <span className="badge rounded-pill badge-soft badge-soft-neutral">{vi.roles[reporter.role]}</span>
        </div>
        <p className="small text-body-secondary mb-2">
          <i className="bi bi-lock me-1" aria-hidden="true" />
          {t.reporterPrivate}
        </p>
        {reporter.otherCount > 0 && (
          <details className="small">
            <summary>{t.reporterOthers(reporter.otherCount)}</summary>
            <ul className="list-unstyled mt-2 mb-0">
              {reporter.otherReports.map((r) => (
                <ReportRow key={r.id} item={r} title={`${r.reason}: ${r.targetTitle}`} linkTo={linkTo} />
              ))}
            </ul>
          </details>
        )}
      </Section>

      <Section title={`${t.target}: ${target.title}`}>
        <Target target={target} />
      </Section>

      {employer && (
        <Section title={t.employer}>
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
            <span className="fw-semibold">{employer.name}</span>
            <VerifiedBadge verifiedAt={employer.verifiedAt} />
            <StatusBadge domain="account" status={employer.accountStatus} audience="admin" />
          </div>
          <ul className="list-unstyled small mb-2 d-grid gap-1">
            <li>{t.joined(formatDate(employer.joinedAt))}</li>
            <li>{t.jobsPosted(employer.jobsPosted)}</li>
            <li className={employer.jobsRejectedOrHidden ? 'text-danger-emphasis' : undefined}>{t.jobsBad(employer.jobsRejectedOrHidden)}</li>
            <li className={employer.otherReportCount ? 'text-danger-emphasis' : undefined}>{t.otherReports(employer.otherReportCount)}</li>
          </ul>
          <h3 className="h6">{t.pastReports}</h3>
          {employer.pastReports.length ? (
            <ul className="list-unstyled small">
              {employer.pastReports.map((r) => (
                <ReportRow key={r.id} item={{ ...r, status: 'resolved' }} title={`${r.reason}: ${r.targetTitle} (${formatDate(r.resolvedAt)})`} linkTo={linkTo} />
              ))}
            </ul>
          ) : (
            <p className="small text-body-secondary">{t.noPastReports}</p>
          )}
          <Link to={`/admin/nguoi-dung/${employer.userId}`} className="small">
            {t.openUser}
            <i className="bi bi-arrow-right ms-1" aria-hidden="true" />
          </Link>
        </Section>
      )}

      <Section title={t.related(related.length)}>
        {related.length ? (
          <ul className="list-unstyled small mb-0">
            {related.map((r) => (
              <ReportRow key={r.id} item={r} title={`${r.reason} · ${r.reporterName} · ${formatDate(r.createdAt)}`} linkTo={linkTo} />
            ))}
          </ul>
        ) : (
          <p className="small text-body-secondary mb-0">{t.noRelated}</p>
        )}
      </Section>

      <Section title={t.timeline}>
        <ol className="list-unstyled mb-0 moderation-timeline">
          {actions.map((action) => (
            <li key={action.id} className="d-flex gap-2 pb-2">
              <i className={`bi ${ACTION_ICONS[action.type] ?? 'bi-dot'}`} aria-hidden="true" />
              <div className="small min-w-0">
                <span className="fw-semibold">{t.actions[action.type] ?? action.type}</span>
                {action.resolution && <>: {t.resolutions[action.resolution]}</>}
                <span className="text-body-secondary">
                  {' '}
                  · {action.actor} · {formatDateTime(action.createdAt)}
                </span>
                {action.note && <div className="report-description">{action.note}</div>}
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <DocumentViewer documents={documents} index={viewing} onIndexChange={setViewing} />
    </div>
  );
}
