import { getInitials } from '../../utils/format';

/**
 * Logo đơn vị (nếu có) hoặc chữ viết tắt tên.
 * @param {{ company: { name: string, logoUrl?: string|null }, size?: number }} props
 */
export default function CompanyLogo({ company, size = 56 }) {
  if (company.logoUrl) {
    return <img src={company.logoUrl} alt="" width={size} height={size} className="rounded border object-fit-contain bg-body flex-shrink-0" />;
  }
  return (
    <span
      className="rounded bg-primary-subtle text-primary-emphasis fw-bold d-inline-flex align-items-center justify-content-center flex-shrink-0"
      style={{ width: size, height: size, fontSize: size / 2.6 }}
      aria-hidden="true"
    >
      {getInitials(company.name)}
    </span>
  );
}
