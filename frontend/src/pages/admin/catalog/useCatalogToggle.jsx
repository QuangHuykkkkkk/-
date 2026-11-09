import { useState } from 'react';
import { updateCatalogItem } from '../../../api/catalogApi';
import { clearCatalogCache } from '../../../components/catalog/catalogCache';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { isVersionConflict } from '../../../utils/apiErrors';
import { usageOf } from './catalogConfig';

const t = vi.catalog;

/**
 * Bật/tắt "Đang dùng" cho một mục danh mục.
 * - Tắt mục đang được tham chiếu → ConfirmDialog nêu rõ hệ quả.
 * - Gửi kèm version; 409 VERSION_CONFLICT → conflict = true (giao diện hiện "Tải lại", không ghi đè).
 *
 * @param {string} type
 * @param {{ onUpdated: (item: object) => void }} options
 * @returns {{ requestToggle: (item) => void, pendingId: number|null, conflict: boolean, clearConflict: () => void, dialog: JSX.Element }}
 */
export default function useCatalogToggle(type, { onUpdated }) {
  const toast = useToast();
  const [pendingId, setPendingId] = useState(null);
  const [conflict, setConflict] = useState(false);
  // Giữ mục cuối cùng để nội dung hộp thoại không biến mất khi đang đóng
  const [confirm, setConfirm] = useState({ show: false, item: null });

  const apply = async (item, isActive) => {
    setPendingId(item.id);
    try {
      const updated = await updateCatalogItem(type, item.id, { isActive, version: item.version });
      clearCatalogCache(type);
      onUpdated(updated);
      toast.success(isActive ? t.activated(item.name) : t.deactivated(item.name));
    } catch (error) {
      if (isVersionConflict(error)) setConflict(true);
      else toast.error(error.message || t.saveFailed);
    } finally {
      setPendingId(null);
    }
  };

  const requestToggle = (item) => {
    if (item.isActive && usageOf(item) > 0) setConfirm({ show: true, item });
    else apply(item, !item.isActive);
  };

  const close = () => setConfirm((prev) => ({ ...prev, show: false }));

  const dialog = (
    <ConfirmDialog
      show={confirm.show}
      tone="danger"
      title={confirm.item ? t.deactivate.title(confirm.item.name) : ''}
      description={confirm.item ? t.deactivate.usage[type](confirm.item) : ''}
      confirmLabel={t.deactivate.confirm}
      onConfirm={async () => {
        await apply(confirm.item, false);
        close();
      }}
      onCancel={close}
    />
  );

  return { requestToggle, pendingId, conflict, clearConflict: () => setConflict(false), dialog };
}
