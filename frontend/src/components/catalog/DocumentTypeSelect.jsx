import vi from '../../i18n/vi';
import CatalogSelect from './CatalogSelect';

/**
 * Chọn loại giấy tờ xác minh (danh mục verification-document-types, chỉ mục đang dùng).
 * Props giống CatalogSelect trừ `type`; `label` mặc định "Loại giấy tờ".
 */
export default function DocumentTypeSelect({ label = vi.pickers.documentType, ...props }) {
  return <CatalogSelect type="verification-document-types" label={label} {...props} />;
}
