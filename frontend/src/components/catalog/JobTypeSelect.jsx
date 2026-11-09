import vi from '../../i18n/vi';
import CatalogSelect from './CatalogSelect';

/**
 * Chọn loại hình công việc (danh mục job-types, chỉ mục đang dùng).
 * Props giống CatalogSelect trừ `type`; `label` mặc định "Loại hình công việc".
 */
export default function JobTypeSelect({ label = vi.pickers.jobType, ...props }) {
  return <CatalogSelect type="job-types" label={label} {...props} />;
}
