import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import * as jobApi from '../../../api/jobApi';
import PageHeader from '../../../components/common/PageHeader';
import StatusBadge from '../../../components/common/StatusBadge';
import JobDetailView from '../../../components/jobs/JobDetailView';
import ModerationPanel from '../../../components/jobs/ModerationPanel';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import vi from '../../../i18n/vi';
import { formatDateTime } from '../../../utils/format';
import ApiErrorAlert from '../../auth/ApiErrorAlert';
import JobActionButtons from './JobActionButtons';

const t = vi.jobs;

/** Nhà tuyển dụng: xem chi tiết một tin của mình + thao tác. */
export default function EmployerJobDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true, error: null, job: null });
  useDocumentTitle(state.job?.title ?? t.my.title);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      setState({ loading: false, error: null, job: await jobApi.getMyJob(id) });
    } catch (error) {
      setState({ loading: false, error, job: null });
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (state.loading && !state.job) {
    return (
      <div className="d-flex align-items-center gap-2 text-body-secondary py-5">
        <span className="spinner-border spinner-border-sm" aria-hidden="true" />
        {vi.common.loading}
      </div>
    );
  }
  if (state.error) return <ApiErrorAlert error={state.error} onRetry={state.error.status === 404 ? undefined : load} />;

  const job = state.job;
  return (
    <>
      <PageHeader
        title={job.title}
        breadcrumbs={[{ label: t.my.title, to: '/ntd/tin-tuyen-dung' }, { label: job.title }]}
        subtitle={
          <span className="d-flex flex-wrap gap-3 small">
            {job.publishedAt && <span>{t.detail.published(formatDateTime(job.publishedAt))}</span>}
            <span>{t.my.views(job.viewCount)}</span>
            <span>{t.my.applications(job.applicationCount)}</span>
          </span>
        }
        actions={<StatusBadge domain="job" status={job.status} audience="employer" size="md" />}
      />
      <div className="mb-4">
        <JobActionButtons
          job={job}
          onChanged={(action) => (action === 'delete' ? navigate('/ntd/tin-tuyen-dung', { replace: true }) : load())}
          exclude={['view']}
          size="md"
        />
      </div>
      <JobDetailView job={job} aside={<ModerationPanel job={job} />} />
    </>
  );
}
