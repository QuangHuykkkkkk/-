import { readDecrypted, removeFile } from '../../services/secureStorage.js';
import ApiError from '../../utils/ApiError.js';
import * as verificationRepository from './verification.repository.js';

const DOC_TYPE_TO_API = {
  BUSINESS_LICENSE: 'businessLicense',
  IDENTITY_CARD: 'idFront',
  IDENTITY_CARD_BACK: 'idBack',
  FACE_SELFIE: 'selfie',
  STORE_PHOTO: 'workplacePhoto',
  OTHER: 'other',
};

const STATUS_FROM_API = { pending: 'PENDING', approved: 'APPROVED', rejected: 'REJECTED' };

const lower = (value) => value?.toLowerCase() ?? null;

const toListItem = (request) => ({
  id: request.id,
  companyName: request.companyName,
  employerType: lower(request.employerType),
  taxCode: request.taxCode,
  representativeName: request.representativeName,
  email: request.employerProfile?.user?.email ?? null,
  status: lower(request.status),
  riskLevel: lower(request.riskLevel),
  faceMatchScore: request.faceMatchScore,
  submittedAt: request.submittedAt,
  reviewedAt: request.reviewedAt,
});

/** GET /admin/verifications?status=pending&page=1&pageSize=10 */
export const list = async ({ status = 'pending', page = 1, pageSize = 10 }) => {
  const size = Math.min(Math.max(Number(pageSize) || 10, 1), 50);
  const current = Math.max(Number(page) || 1, 1);
  const { items, total } = await verificationRepository.listRequests({
    status: STATUS_FROM_API[status] ?? null,
    skip: (current - 1) * size,
    take: size,
  });
  return { items: items.map(toListItem), total, page: current, pageSize: size };
};

const loadRequest = async (id) => {
  const request = await verificationRepository.findRequestDetail(Number(id));
  if (!request) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ xác minh');
  return request;
};

/** GET /admin/verifications/:id */
export const detail = async (id) => {
  const request = await loadRequest(id);
  const profile = request.employerProfile;
  return {
    ...toListItem(request),
    representativeIdLast4: request.representativeIdLast4,
    representativeDob: request.representativeDob,
    identity: {
      gender: request.representativeGender,
      hometown: request.representativeHometown,
      residence: request.representativeAddress,
      issuedAt: request.idIssuedAt,
      issuedBy: request.idIssuedBy,
      expiresAt: request.idExpiresAt,
    },
    licenseRepresentative: request.licenseRepresentative,
    contactPhone: request.contactPhone,
    contactEmail: request.contactEmail,
    address: request.address,
    note: request.note,
    consentAt: request.consentAt,
    checks: request.checks ?? [],
    taxLookup: request.taxLookupName
      ? { name: request.taxLookupName, address: request.taxLookupAddress, status: request.taxLookupStatus }
      : null,
    rejectionReason: request.rejectionReason,
    reviewedBy: request.reviewedBy,
    documents: request.documents.map((doc) => ({
      id: doc.id,
      type: DOC_TYPE_TO_API[doc.documentType],
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      fileSize: doc.fileSize,
      quality: doc.quality,
      deleted: Boolean(doc.deletedAt),
    })),
    account: {
      userId: profile.user.id,
      email: profile.user.email,
      status: lower(profile.user.status),
      createdAt: profile.user.createdAt,
      emailVerifiedAt: profile.user.emailVerifiedAt,
      website: profile.website,
      totalRequests: profile._count.verificationRequests,
      totalReports: profile._count.reports,
    },
  };
};

/** GET /admin/verifications/:id/documents/:documentId/file → { buffer, mimeType } */
export const documentFile = async (id, documentId) => {
  const doc = await verificationRepository.findDocument(Number(id), Number(documentId));
  if (!doc) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy giấy tờ');
  if (doc.deletedAt) throw new ApiError(410, 'FILE_DELETED', 'Ảnh đã được xoá theo chính sách bảo vệ dữ liệu');
  try {
    return { buffer: await readDecrypted(doc.fileUrl), mimeType: doc.mimeType ?? 'application/octet-stream' };
  } catch {
    throw new ApiError(500, 'FILE_UNREADABLE', 'Không đọc được file (thiếu file hoặc sai khoá mã hoá)');
  }
};

/** Ảnh khuôn mặt chỉ cần cho lúc duyệt — xoá file sau khi có quyết định (giảm dữ liệu sinh trắc học lưu giữ) */
const purgeSelfies = async (requestId) => {
  const selfies = await verificationRepository.findSelfies(requestId);
  await Promise.all(selfies.map((doc) => removeFile(doc.fileUrl).catch(() => {})));
  if (selfies.length) await verificationRepository.markDocumentsDeleted(selfies.map((doc) => doc.id));
};

const decide = async (id, reviewerId, approved, reason) => {
  const request = await loadRequest(id);
  const done = await verificationRepository.decide({
    requestId: request.id,
    profileId: request.employerProfileId,
    userId: request.employerProfile.user.id,
    reviewerId,
    approved,
    reason,
    notification: approved
      ? {
          title: 'Đơn vị đã được xác minh',
          content: `${request.companyName} đã được xác minh. Tin tuyển dụng của bạn sẽ hiển thị huy hiệu "Đã xác minh".`,
          link: '/ntd/xac-minh',
        }
      : {
          title: 'Hồ sơ xác minh chưa được duyệt',
          content: `Lý do: ${reason}. Vui lòng bổ sung và gửi lại.`,
          link: '/ntd/xac-minh',
        },
  });
  if (!done) throw new ApiError(409, 'ALREADY_REVIEWED', 'Hồ sơ này đã được xử lý trước đó');
  await purgeSelfies(request.id);
  return { id: request.id, status: approved ? 'approved' : 'rejected' };
};

export const approve = (id, reviewerId) => decide(id, reviewerId, true, null);
export const reject = (id, reviewerId, reason) => decide(id, reviewerId, false, reason.trim());
