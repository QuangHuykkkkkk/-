import client from './client';
import unwrap from './unwrap';

/**
 * API đề nghị nhận việc (Đợt 3 — Bước 3).
 * status: sent | accepted | declined | superseded | revoked | expired. Nội dung bất biến sau khi gửi; sửa = phiên bản mới.
 */

// ---------- Nhà tuyển dụng ----------

/** Điền sẵn form: { mode: new|revise, canSend, application, candidate, currentOffer, nextVersionNo, prefill, job, jobSchedules, limits, notes } */
export const getOfferDraft = (applicationId) => client.get(`/employer/applications/${applicationId}/offer-draft`).then(unwrap);

/** Xem trước đúng giao diện SV (không lưu) → { letter, warnings } */
export const previewOffer = (applicationId, payload) => client.post(`/employer/applications/${applicationId}/offers/preview`, payload).then(unwrap);

/** Gửi đề nghị / phiên bản mới → { offer, warnings, application } */
export const sendOffer = (applicationId, payload, idempotencyKey) =>
  client.post(`/employer/applications/${applicationId}/offers`, payload, { headers: { 'Idempotency-Key': idempotencyKey } }).then(unwrap);

/** Các phiên bản của đơn (mới nhất trước, kèm changedFields) */
export const listOfferVersions = (applicationId) => client.get(`/employer/applications/${applicationId}/offers`).then(unwrap);

/** { tab, page, pageSize } → { tab, counts, items, total, page, pageSize } */
export const listEmployerOffers = (params) => client.get('/employer/offers', { params }).then(unwrap);

/** Một phiên bản (nội dung bất biến) → { offer, employer, job, candidate, diffFromJob, applicationId, latestOfferId, allowedActions } */
export const getEmployerOffer = (id) => client.get(`/employer/offers/${id}`).then(unwrap);

export const revokeOffer = (id, reason, idempotencyKey) =>
  client.post(`/employer/offers/${id}/revoke`, { reason }, { headers: { 'Idempotency-Key': idempotencyKey } }).then(unwrap);

// ---------- Sinh viên ----------

/** → { offer, employer, job, diffFromJob, applicationId, applicationStatus, latestOfferId, isLatest, allowedActions, notice, countdown } */
export const getStudentOffer = (id) => client.get(`/student/offers/${id}`).then(unwrap);

/** → { applicationId, status: 'hired', offerId } | 409 OFFER_NOT_OPEN */
export const acceptOffer = (id, versionNo, idempotencyKey) =>
  client.post(`/student/offers/${id}/accept`, { versionNo, acknowledged: true }, { headers: { 'Idempotency-Key': idempotencyKey } }).then(unwrap);

/** { reasonCode?: other_job|schedule|salary|other, reason? } */
export const declineOffer = (id, payload, idempotencyKey) =>
  client.post(`/student/offers/${id}/decline`, payload, { headers: { 'Idempotency-Key': idempotencyKey } }).then(unwrap);
