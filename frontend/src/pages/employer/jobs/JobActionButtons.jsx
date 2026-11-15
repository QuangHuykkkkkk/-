import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as jobApi from '../../../api/jobApi';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { jobPath } from '../../../utils/jobFormat';

const t = vi.jobs.my;

/** Thao tác được phép theo trạng thái tin (khớp vòng đời phía backend) */
const ACTIONS = {
  draft: ['edit', 'submit', 'duplicate', 'delete'],
  pending_review: ['view', 'edit', 'close'],
  open: ['view', 'edit', 'pause', 'close', 'duplicate', 'viewPublic'],
  paused: ['view', 'edit', 'resume', 'close', 'duplicate'],
  rejected: ['edit', 'duplicate', 'delete'],
  closed: ['view', 'duplicate'],
  hidden: ['view', 'duplicate'],
};
const CONFIRM = ['close', 'delete', 'pause'];
const ICONS = {
  view: 'bi-eye',
  edit: 'bi-pencil',
  submit: 'bi-send',
  pause: 'bi-pause-circle',
  resume: 'bi-play-circle',
  close: 'bi-x-octagon',
  duplicate: 'bi-copy',
  delete: 'bi-trash3',
  viewPublic: 'bi-box-arrow-up-right',
};

/**
 * Các nút thao tác trên một tin.
 * @param {object} props
 * @param {object} props.job
 * @param {() => void} props.onChanged   Gọi sau khi thao tác thành công (tải lại dữ liệu)
 * @param {boolean} [props.canPublish]   false → ẩn "Gửi đăng" / "Mở lại"
 * @param {string[]} [props.exclude]     Bỏ bớt nút (ví dụ 'view' khi đang ở trang chi tiết)
 * @param {'sm'|'md'} [props.size='sm']
 */
export default function JobActionButtons({ job, onChanged, canPublish = true, exclude = [], size = 'sm' }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const run = async (action) => {
    setBusy(action);
    try {
      if (action === 'submit') {
        const result = await jobApi.submitJob(job.id);
        toast.success(result.message);
      } else if (action === 'delete') {
        await jobApi.deleteJob(job.id);
        toast.success(t.done.delete);
      } else {
        const result = await jobApi.jobAction(job.id, action);
        toast.success(t.done[action]);
        if (action === 'duplicate') {
          navigate(`/ntd/tin-tuyen-dung/${result.id}/sua`);
          return;
        }
      }
      setConfirm(null);
      onChanged?.(action);
    } catch (error) {
      setConfirm(null);
      if (error.data?.errors) {
        // Tin nháp chưa đủ thông tin để gửi đăng → mở form sửa
        toast.error(error.message);
        navigate(`/ntd/tin-tuyen-dung/${job.id}/sua`);
      } else {
        toast.error(error.message);
      }
    } finally {
      setBusy(null);
    }
  };

  const actions = (ACTIONS[job.status] ?? []).filter(
    (a) => !exclude.includes(a) && (canPublish || !['submit', 'resume'].includes(a)),
  );
  const btn = size === 'sm' ? 'btn-sm' : '';

  return (
    <>
      <div className="d-flex flex-wrap gap-1">
        {actions.map((action) => {
          if (action === 'view') {
            return (
              <Link key={action} to={`/ntd/tin-tuyen-dung/${job.id}`} className={`btn ${btn} btn-outline-secondary`}>
                <i className={`bi ${ICONS[action]} me-1`} aria-hidden="true" />
                {t.actions[action]}
              </Link>
            );
          }
          if (action === 'edit') {
            return (
              <Link key={action} to={`/ntd/tin-tuyen-dung/${job.id}/sua`} className={`btn ${btn} btn-outline-primary`}>
                <i className={`bi ${ICONS[action]} me-1`} aria-hidden="true" />
                {t.actions[action]}
              </Link>
            );
          }
          if (action === 'viewPublic') {
            return (
              <Link key={action} to={jobPath(job)} className={`btn ${btn} btn-link`} target="_blank">
                <i className={`bi ${ICONS[action]} me-1`} aria-hidden="true" />
                {t.actions[action]}
              </Link>
            );
          }
          const danger = ['close', 'delete'].includes(action);
          return (
            <button
              key={action}
              type="button"
              className={`btn ${btn} ${action === 'submit' ? 'btn-primary' : danger ? 'btn-outline-danger' : 'btn-outline-secondary'}`}
              disabled={Boolean(busy)}
              onClick={() => (CONFIRM.includes(action) ? setConfirm(action) : run(action))}
            >
              {busy === action ? (
                <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
              ) : (
                <i className={`bi ${ICONS[action]} me-1`} aria-hidden="true" />
              )}
              {t.actions[action]}
            </button>
          );
        })}
      </div>

      <ConfirmDialog
        show={Boolean(confirm)}
        title={confirm ? t.confirm[confirm].title : ''}
        description={confirm ? t.confirm[confirm].text : ''}
        confirmLabel={confirm ? t.confirm[confirm].ok : ''}
        tone={confirm === 'pause' ? 'default' : 'danger'}
        onConfirm={() => run(confirm)}
        onCancel={() => setConfirm(null)}
      />
    </>
  );
}
