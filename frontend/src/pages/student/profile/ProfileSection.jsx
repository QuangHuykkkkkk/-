import vi from '../../../i18n/vi';

/**
 * Thẻ một nhóm hồ sơ: tiêu đề + nút "Sửa" (chế độ xem) hoặc form ngay trong thẻ (chế độ sửa).
 * @param {object} props
 * @param {string} props.id            Khoá nhóm (basic, education…) — id phần tử là `profile-${id}`
 * @param {string} props.title
 * @param {boolean} [props.editing]
 * @param {() => void} [props.onEdit] Không truyền = thẻ không có chế độ sửa
 * @param {React.ReactNode} [props.actions]  Nút riêng cạnh tiêu đề
 * @param {React.ReactNode} props.children
 */
export default function ProfileSection({ id, title, editing = false, onEdit, actions, children }) {
  return (
    <section id={`profile-${id}`} className={`card profile-section mb-3 ${editing ? 'is-editing' : ''}`} aria-labelledby={`profile-${id}-title`}>
      <div className="card-header bg-body d-flex align-items-center gap-2">
        <h2 id={`profile-${id}-title`} className="h6 fw-bold mb-0 me-auto" tabIndex={-1}>
          {title}
        </h2>
        {actions}
        {onEdit && !editing && (
          <button type="button" className="btn btn-sm btn-outline-primary" onClick={onEdit} aria-label={`${vi.student.edit} ${title.toLowerCase()}`}>
            <i className="bi bi-pencil me-1" aria-hidden="true" />
            {vi.student.edit}
          </button>
        )}
      </div>
      <div className="card-body">{children}</div>
    </section>
  );
}

/** Hàng nút Lưu / Huỷ ở cuối form trong thẻ */
export function EditActions({ saving, onCancel, disabled }) {
  return (
    <div className="d-flex gap-2 mt-3">
      <button type="submit" className="btn btn-primary" disabled={saving || disabled}>
        {saving && <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />}
        {vi.student.save}
      </button>
      <button type="button" className="btn btn-outline-secondary" onClick={onCancel} disabled={saving}>
        {vi.student.cancel}
      </button>
    </div>
  );
}
