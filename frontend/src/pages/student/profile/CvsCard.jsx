import { useId, useState } from 'react';
import { archiveCv, restoreCv, updateCv } from '../../../api/studentApi';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import useCvUpload from '../../../components/student/useCvUpload';
import useCvViewer from '../../../components/student/useCvViewer';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { formatDate } from '../../../utils/format';
import ProfileSection from './ProfileSection';

const t = vi.studentProfile.cv;

const sizeText = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Một dòng CV: tên (đổi tại chỗ), ngày tải, dung lượng, badge Mặc định + thao tác */
function CvRow({ cv, archived, onView, onRename, onDefault, onArchive, onRestore }) {
  const inputId = useId();
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(cv.title);
  const [error, setError] = useState('');

  const commit = async (event) => {
    event.preventDefault();
    if (!title.trim()) return setError(vi.validation.fieldRequired);
    const result = await onRename(cv, title.trim());
    if (result.ok) setRenaming(false);
    else if (result.fields?.title) setError(result.fields.title);
    return undefined;
  };

  return (
    <li className="list-group-item d-flex flex-wrap align-items-center gap-2 py-3">
      <i className="bi bi-file-earmark-pdf fs-3 text-danger" aria-hidden="true" />
      <div className="flex-grow-1 min-w-0">
        {renaming ? (
          <form className="d-flex flex-wrap gap-2" onSubmit={commit} noValidate>
            <label htmlFor={inputId} className="visually-hidden">
              {t.titleLabel}
            </label>
            <input
              id={inputId}
              className={`form-control form-control-sm ${error ? 'is-invalid' : ''}`}
              style={{ maxWidth: 280 }}
              value={title}
              maxLength={150}
              autoFocus
              onChange={(e) => {
                setTitle(e.target.value);
                setError('');
              }}
            />
            <button type="submit" className="btn btn-sm btn-primary">
              {vi.student.save}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => {
                setRenaming(false);
                setTitle(cv.title);
              }}
            >
              {vi.student.cancel}
            </button>
            {error && <div className="invalid-feedback d-block w-100">{error}</div>}
          </form>
        ) : (
          <div className="fw-semibold text-break">
            {cv.title}
            {cv.isDefault && <span className="badge rounded-pill badge-soft badge-soft-success ms-2">{t.default}</span>}
          </div>
        )}
        <div className="small text-body-secondary">
          {t.uploadedAt(formatDate(cv.createdAt))} · {sizeText(cv.sizeBytes)}
        </div>
      </div>
      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => onView(cv)}>
        <i className="bi bi-eye me-1" aria-hidden="true" />
        {t.view}
      </button>
      {archived ? (
        <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => onRestore(cv)}>
          {t.restore}
        </button>
      ) : (
        <div className="dropdown">
          <button type="button" className="btn btn-sm btn-outline-secondary" data-bs-toggle="dropdown" aria-expanded="false" aria-label={t.actionsFor(cv.title)}>
            <i className="bi bi-three-dots" aria-hidden="true" />
          </button>
          <ul className="dropdown-menu dropdown-menu-end">
            {!cv.isDefault && (
              <li>
                <button type="button" className="dropdown-item" onClick={() => onDefault(cv)}>
                  <i className="bi bi-star me-2" aria-hidden="true" />
                  {t.makeDefault}
                </button>
              </li>
            )}
            <li>
              <button type="button" className="dropdown-item" onClick={() => setRenaming(true)}>
                <i className="bi bi-input-cursor-text me-2" aria-hidden="true" />
                {t.rename}
              </button>
            </li>
            <li>
              <button type="button" className="dropdown-item text-danger" onClick={() => onArchive(cv)}>
                <i className="bi bi-archive me-2" aria-hidden="true" />
                {t.archive}
              </button>
            </li>
          </ul>
        </div>
      )}
    </li>
  );
}

/**
 * Thẻ "CV": không có Xoá, chỉ Lưu trữ (đơn đã gửi vẫn giữ CV cũ); khôi phục từ mục "CV đã lưu trữ".
 * Thao tác lưu ngay (không có chế độ sửa).
 */
export default function CvsCard({ data, save, onProfile }) {
  const toast = useToast();
  const listId = useId();
  const max = data.config?.maxActiveCvs ?? 5;
  const [archiving, setArchiving] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const { open: view, viewer } = useCvViewer();
  const upload = useCvUpload({
    onUploaded: (profile) => {
      onProfile(profile);
      toast.success(t.added);
    },
    onError: (message) => toast.error(message),
  });
  const full = data.cvs.length >= max;

  return (
    <ProfileSection
      id="cvs"
      title={vi.studentProfile.sections.cvs}
      actions={
        <button type="button" className="btn btn-sm btn-primary" onClick={upload.pick} disabled={full || upload.progress !== null}>
          {t.upload}
        </button>
      }
    >
      <input {...upload.inputProps} />
      <p className="small text-body-secondary">{full ? t.maxReached(max) : t.uploadHint(max)}</p>
      {upload.progress !== null && (
        <div className="mb-3" role="status">
          <div className="small mb-1">{t.uploading(upload.progress)}</div>
          <div className="progress" style={{ height: 6 }}>
            <div className="progress-bar" style={{ width: `${upload.progress}%` }} />
          </div>
        </div>
      )}

      {data.cvs.length ? (
        <ul className="list-group">
          {data.cvs.map((cv) => (
            <CvRow
              key={cv.id}
              cv={cv}
              onView={view}
              onRename={(c, title) => save(() => updateCv(c.id, { title }), 'cvs', { message: t.renamed, keepEditing: true })}
              onDefault={(c) => save(() => updateCv(c.id, { isDefault: true }), 'cvs', { message: t.defaultSet, keepEditing: true })}
              onArchive={setArchiving}
            />
          ))}
        </ul>
      ) : (
        <p className="text-body-secondary mb-0">{t.empty}</p>
      )}

      {data.archivedCvs?.length > 0 && (
        <div className="mt-3">
          <button type="button" className="btn btn-link btn-sm px-0" aria-expanded={showArchived} aria-controls={listId} onClick={() => setShowArchived((x) => !x)}>
            <i className={`bi ${showArchived ? 'bi-chevron-down' : 'bi-chevron-right'} me-1`} aria-hidden="true" />
            {t.archivedTitle(data.archivedCvs.length)}
          </button>
          {showArchived && (
            <ul id={listId} className="list-group mt-2">
              {data.archivedCvs.map((cv) => (
                <CvRow
                  key={cv.id}
                  cv={cv}
                  archived
                  onView={view}
                  onRestore={(c) => save(() => restoreCv(c.id), 'cvs', { message: t.restored, keepEditing: true })}
                />
              ))}
            </ul>
          )}
        </div>
      )}

      <ConfirmDialog
        show={Boolean(archiving)}
        title={archiving ? t.archiveTitle(archiving.title) : ''}
        description={t.archiveText}
        confirmLabel={t.archive}
        onConfirm={async () => {
          await save(() => archiveCv(archiving.id), 'cvs', { message: t.archived, keepEditing: true });
          setArchiving(null);
        }}
        onCancel={() => setArchiving(null)}
      />
      {viewer}
    </ProfileSection>
  );
}
