/**
 * Khung hiển thị chung cho các trang lỗi: icon lớn, mã lỗi, tiêu đề, một câu giải thích, nút hành động.
 *
 * @param {object} props
 * @param {string} props.icon            Lớp Bootstrap Icons
 * @param {string} [props.code]          Ví dụ "404"
 * @param {string} props.title
 * @param {React.ReactNode} props.description
 * @param {React.ReactNode} props.actions
 * @param {React.ReactNode} [props.children]  Nội dung thêm (ví dụ lý do khoá)
 * @param {'secondary'|'danger'|'warning'} [props.tone='secondary']
 */
export default function ErrorView({ icon, code, title, description, actions, children, tone = 'secondary' }) {
  return (
    <section className="text-center" style={{ maxWidth: 520 }}>
      <i className={`bi ${icon} d-block mb-3 text-${tone}-emphasis`} style={{ fontSize: '4rem' }} aria-hidden="true" />
      {code && <p className="fw-semibold text-body-secondary mb-1">{code}</p>}
      <h1 className="h3 fw-bold">{title}</h1>
      <p className="text-body-secondary">{description}</p>
      {children}
      <div className="d-flex flex-wrap justify-content-center gap-2 mt-4">{actions}</div>
    </section>
  );
}
