import { useRef, useState } from 'react';
import { getEmployerOffer, revokeOffer } from '../../../api/offersApi';
import AppModal from '../../../components/common/AppModal';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import OfferLetter from '../../../components/offers/OfferLetter';
import useToast from '../../../hooks/useToast';
import vi from '../../../i18n/vi';
import { newIdempotencyKey } from '../../../utils/studentProfile';
import OfferCompare from './OfferCompare';

const t = vi.offerManage;

/**
 * Thao tác đề nghị phía NTD: xem một phiên bản (nội dung bất biến), so sánh hai phiên bản, thu hồi (bắt buộc lý do).
 * @param {{ onChanged: () => void }} options
 * @returns {{ view: (offerId) => void, compare: (older, newer) => void, revoke: (offer) => void, elements: JSX.Element }}
 */
export default function useOfferManager({ onChanged }) {
  const toast = useToast();
  const [viewing, setViewing] = useState(null); // letter
  const [comparing, setComparing] = useState(null); // { older, newer }
  const [revoking, setRevoking] = useState(null); // { offer, key }
  const loading = useRef(false);
  const changedRef = useRef(onChanged);
  changedRef.current = onChanged;

  const view = async (offerId) => {
    if (loading.current) return;
    loading.current = true;
    try {
      setViewing(await getEmployerOffer(offerId));
    } catch (err) {
      toast.error(err?.message || vi.errors.generic);
    } finally {
      loading.current = false;
    }
  };

  const confirmRevoke = async (reason) => {
    const { offer, key } = revoking;
    try {
      await revokeOffer(offer.id, reason, key);
      toast.success(t.revoked);
    } catch (err) {
      toast.error(err?.code === 'OFFER_NOT_OPEN' ? t.revokeChanged : err?.message || vi.errors.generic);
    } finally {
      setRevoking(null);
      changedRef.current?.();
    }
  };

  const elements = (
    <>
      <AppModal show={Boolean(viewing)} size="lg" title={viewing ? t.viewTitle(viewing.offer.versionNo) : ''} onHide={() => setViewing(null)}>
        {viewing && (
          <>
            {viewing.offer.revokedReason && <div className="alert alert-danger small">{t.revokedReason(viewing.offer.revokedReason)}</div>}
            {viewing.offer.declineReason && <div className="alert alert-secondary small">{t.declineReason(viewing.offer.declineReason)}</div>}
            <OfferLetter letter={viewing} audience="employer" showStatus />
          </>
        )}
      </AppModal>
      <AppModal show={Boolean(comparing)} size="xl" title={comparing ? t.compareTitle(comparing.older.versionNo, comparing.newer.versionNo) : ''} onHide={() => setComparing(null)}>
        {comparing && <OfferCompare older={comparing.older} newer={comparing.newer} />}
      </AppModal>
      <ConfirmDialog
        show={Boolean(revoking)}
        title={revoking ? t.revokeTitle(revoking.offer.versionNo) : ''}
        description={t.revokeText}
        confirmLabel={t.revoke}
        tone="danger"
        requireReason
        reasonPresets={t.revokePresets}
        onConfirm={confirmRevoke}
        onCancel={() => setRevoking(null)}
      />
    </>
  );

  return {
    view,
    compare: (older, newer) => setComparing({ older, newer }),
    revoke: (offer) => setRevoking({ offer, key: newIdempotencyKey() }),
    elements,
  };
}
