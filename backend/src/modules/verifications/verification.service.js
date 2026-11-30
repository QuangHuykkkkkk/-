import { FLAGGABLE_FIELDS, LEGACY_DOCUMENT_LABELS, VERIFICATION_REQUIREMENTS } from '../../config/verification.js';
import { fullAddress, getCatalogLookup } from '../../services/catalogLookup.js';
import ApiError from '../../utils/ApiError.js';
import { EMPLOYER_TYPE_TO_API, REQUEST_STATUS_TO_API, REQUEST_STATUS_TO_DB } from '../../utils/enums.js';
import { isUniqueViolation, notFound, parsePaging, toId, validationError } from '../../utils/http.js';
import { trimOrNull } from '../../utils/text.js';
import { presentFile } from '../files/file.service.js';
import { presentRequest, requestData } from '../employers/employer.service.js';
import * as repo from './verification.repository.js';

/**
 * Admin › Duyệt xác minh NTD (Đợt 1 — Bước 2.4).
 */

/** GET /admin/verifications?status=&page=&pageSize= — "Chờ duyệt": cũ nhất trước; các tab khác: mới quyết định trước */
export const list = async (query) => {
  const apiStatus = REQUEST_STATUS_TO_DB[query.status] ? query.status : 'pending';
  const status = REQUEST_STATUS_TO_DB[apiStatus];
  const { page, pageSize, skip, take } = parsePaging(query, { defaultSize: 20, maxSize: 100 });
  const orderBy = status === 'PENDING' ? [{ submittedAt: 'asc' }, { id: 'asc' }] : [{ reviewedAt: 'desc' }, { id: 'desc' }];

  const [rows, total] = await repo.listRequests({ status, orderBy, skip, take });
  return {
    items: rows.map((r) => ({
      id: r.id,
      employerName: r.employerProfile?.companyName || r.companyName,
      legalName: r.companyName,
      employerType: EMPLOYER_TYPE_TO_API[r.employerType],
      attempt: r.attempt,
      status: REQUEST_STATUS_TO_API[r.status],
      submittedAt: r.submittedAt,
      decidedAt: r.reviewedAt,
    })),
    total,
    page,
    pageSize,
  };
};

/** Giấy tờ theo danh sách bắt buộc của loại hình (giữ cả giấy tờ ngoài danh sách nếu có) */
const documentsList = (request) => {
  const type = EMPLOYER_TYPE_TO_API[request.employerType];
  const required = VERIFICATION_REQUIREMENTS[type] ?? [];
  const byKey = new Map(request.documents.map((d) => [d.documentKey, d.file]));
  const extra = request.documents
    .filter((d) => !required.some((r) => r.key === d.documentKey))
    .map((d) => ({ key: d.documentKey, label: LEGACY_DOCUMENT_LABELS[d.documentKey] ?? d.documentKey }));
  return [...required, ...extra].map(({ key, label }) => ({ key, label, file: presentFile(byKey.get(key) ?? null) }));
};

/** GET /admin/verifications/:id → request + documents + previous (lần gửi trước để so sánh) */
export const detail = async (idParam) => {
  const id = toId(idParam);
  const request = id ? await repo.findRequest(id) : null;
  if (!request) throw notFound('Không tìm thấy yêu cầu xác minh');

  const { locations } = await getCatalogLookup();
  const previous = request.attempt > 1 ? await repo.findAttempt(request.employerProfileId, request.attempt - 1) : null;
  return {
    ...presentRequest(request, locations),
    documents: documentsList(request),
    previous: previous
      ? {
          id: previous.id,
          status: REQUEST_STATUS_TO_API[previous.status],
          decisionReason: previous.decisionReason,
          fixGuidance: previous.fixGuidance,
          flaggedFields: Array.isArray(previous.flaggedFields) ? previous.flaggedFields : [],
          decidedAt: previous.reviewedAt,
          data: requestData(previous, locations),
          documents: documentsList(previous),
        }
      : null,
  };
};

const ACTIONS = {
  approve: { request: 'APPROVED', profile: 'VERIFIED' },
  needs_more_info: { request: 'NEEDS_MORE_INFO', profile: 'NEEDS_MORE_INFO' },
  reject: { request: 'REJECTED', profile: 'REJECTED' },
};

const NOTIFY = {
  approve: { type: 'verification.approved', title: 'Đơn vị của bạn đã được xác minh', content: 'Bạn có thể gửi duyệt tin tuyển dụng ngay bây giờ.' },
  needs_more_info: { type: 'verification.needs_more_info', title: 'Hồ sơ xác minh cần bổ sung' },
  reject: { type: 'verification.rejected', title: 'Hồ sơ xác minh bị từ chối' },
};

/** Chỉ nhận các khoá hợp lệ: trường của wizard hoặc documents.<key> */
const cleanFlags = (flags) =>
  [...new Set(Array.isArray(flags) ? flags : [])]
    .map(String)
    .filter((f) => FLAGGABLE_FIELDS.includes(f) || /^documents\.[a-z0-9_]{1,50}$/.test(f))
    .slice(0, 30);

/** POST /admin/verifications/:id/decision { action, reason, fixGuidance, flaggedFields[] } */
export const decide = async (idParam, body, admin) => {
  const id = toId(idParam);
  const request = id ? await repo.findRequest(id) : null;
  if (!request) throw notFound('Không tìm thấy yêu cầu xác minh');

  const action = ACTIONS[body.action];
  if (!action) throw validationError({ action: 'Quyết định không hợp lệ' });
  const reason = trimOrNull(body.reason);
  if (body.action !== 'approve' && !reason) throw validationError({ reason: 'Vui lòng nhập lý do' });
  if (reason && reason.length > 1000) throw validationError({ reason: 'Lý do tối đa 1000 ký tự' });
  const fixGuidance = trimOrNull(body.fixGuidance);
  if (fixGuidance && fixGuidance.length > 1000) throw validationError({ fixGuidance: 'Hướng dẫn tối đa 1000 ký tự' });
  if (request.status !== 'PENDING') throw new ApiError(409, 'ALREADY_DECIDED', 'Yêu cầu này đã được xử lý');

  const approve = body.action === 'approve';
  const now = new Date();
  const { locations } = await getCatalogLookup();
  const chain = requestData(request, locations).registeredLocation;

  const profileData = { verificationStatus: action.profile };
  if (approve) {
    Object.assign(profileData, {
      verifiedAt: now,
      legalName: request.companyName,
      taxCode: request.taxCode,
      registeredLocationId: request.locationId,
      registeredAddress: fullAddress(locations, request.address, chain).slice(0, 500),
      employerType: request.employerType,
    });
  }

  const notify = NOTIFY[body.action];
  let decided;
  try {
    decided = await repo.decide({
      requestId: request.id,
      requestData: {
        status: action.request,
        decisionReason: approve ? null : reason,
        fixGuidance: approve ? null : fixGuidance,
        flaggedFields: approve ? [] : cleanFlags(body.flaggedFields),
        reviewedById: admin.id,
        reviewedAt: now,
      },
      profileId: request.employerProfileId,
      profileData,
      notification: {
        userId: request.employerProfile.userId,
        type: notify.type,
        title: notify.title,
        body: notify.content ?? reason ?? '',
        linkUrl: '/ntd/xac-minh',
      },
    });
  } catch (error) {
    if (isUniqueViolation(error) && String(error?.meta?.target ?? '').includes('tax_code')) {
      throw new ApiError(409, 'TAX_CODE_TAKEN', 'Mã số thuế này đã được một nhà tuyển dụng khác xác minh');
    }
    throw error;
  }
  if (!decided) throw new ApiError(409, 'ALREADY_DECIDED', 'Yêu cầu này đã được xử lý');

  return presentRequest(await repo.findRequest(request.id), locations);
};
