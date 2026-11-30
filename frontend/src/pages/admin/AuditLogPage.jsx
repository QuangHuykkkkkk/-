import AuditLog from '../../components/audit/AuditLog';
import PageHeader from '../../components/common/PageHeader';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import vi from '../../i18n/vi';

/** /admin/nhat-ky — nhật ký hoạt động, chỉ đọc */
export default function AuditLogPage() {
  useDocumentTitle(vi.audit.title);
  return (
    <>
      <PageHeader title={vi.audit.title} subtitle={vi.audit.subtitle} />
      <AuditLog />
    </>
  );
}
