import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { listStudentInterviews } from '../../api/interviewsApi';
import EmptyState from '../../components/common/EmptyState';
import InterviewCard from '../../components/student/InterviewCard';
import RescheduleRequestModal from '../../components/student/RescheduleRequestModal';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import useFetch from '../../hooks/useFetch';
import vi from '../../i18n/vi';
import './Student.css';

const t = vi.studentInterviews;
/** Tab trên URL (?tab=) ↔ tab API */
const TABS = { 'sap-toi': 'upcoming', 'da-qua': 'past', 'da-huy': 'cancelled' };

/** Lịch phỏng vấn của sinh viên: /sinh-vien/lich-phong-van */
export default function InterviewsPage() {
  useDocumentTitle(t.title);
  const [params, setParams] = useSearchParams();
  const tabParam = TABS[params.get('tab')] ? params.get('tab') : 'sap-toi';
  const tab = TABS[tabParam];
  const { data, loading, error, reload } = useFetch(() => listStudentInterviews(tab), [tab]);
  const [rescheduling, setRescheduling] = useState(null);
  const items = data?.tab === tab ? data.items : null;

  let body;
  if (error && !items) {
    body = (
      <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
        <span className="me-auto">{t.loadError}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={reload}>
          {vi.common.retry}
        </button>
      </div>
    );
  } else if (!items) {
    body = (
      <div className="d-grid gap-3 placeholder-glow" aria-busy="true">
        <span className="visually-hidden">{vi.common.loading}</span>
        {[0, 1].map((i) => (
          <span key={i} className="placeholder w-100 rounded d-block" style={{ height: 180 }} />
        ))}
      </div>
    );
  } else if (!items.length) {
    body = (
      <EmptyState
        icon="bi-calendar-event"
        title={t.empty[tab]}
        description={tab === 'upcoming' ? t.emptyText : undefined}
        action={
          tab === 'upcoming' ? (
            <Link to="/viec-lam" className="btn btn-primary">
              {t.browseJobs}
            </Link>
          ) : undefined
        }
      />
    );
  } else {
    body = (
      <div className={`d-grid gap-3 ${loading ? 'opacity-75' : ''}`}>
        {items.map((iv) => (
          <InterviewCard key={iv.id} interview={iv} onChanged={reload} onReschedule={setRescheduling} />
        ))}
      </div>
    );
  }

  return (
    <div className="student-page-narrow">
      <h1 className="h3 fw-bold mb-1">{t.title}</h1>
      <p className="text-body-secondary">{t.subtitle}</p>

      <ul className="nav nav-pills flex-nowrap overflow-auto gap-1 mb-3 pb-1" aria-label={t.tabsLabel}>
        {Object.entries(TABS).map(([key, value]) => (
          <li key={key} className="nav-item">
            <button
              type="button"
              className={`nav-link text-nowrap ${tabParam === key ? 'active' : ''}`}
              aria-current={tabParam === key ? 'true' : undefined}
              onClick={() => setParams(key === 'sap-toi' ? {} : { tab: key }, { replace: true })}
            >
              {t.tabs[value]}
              {data?.counts && (
                <span className={`badge rounded-pill ms-1 ${tabParam === key ? 'text-bg-light' : 'text-bg-secondary'}`}>{data.counts[value]}</span>
              )}
            </button>
          </li>
        ))}
      </ul>

      {body}

      <RescheduleRequestModal
        interview={rescheduling}
        onHide={() => setRescheduling(null)}
        onSent={() => {
          setRescheduling(null);
          reload();
        }}
      />
    </div>
  );
}
