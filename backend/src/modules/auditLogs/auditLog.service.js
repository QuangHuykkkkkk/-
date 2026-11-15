import { parsePage, searchText } from '../../utils/pagination.js';
import * as auditLogRepository from './auditLog.repository.js';

/**
 * Xem nhật ký thao tác của quản trị viên (chỉ đọc — nhật ký không sửa / xoá được qua API).
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Ngày theo giờ Việt Nam → mốc đầu / cuối ngày */
const dayStart = (value) => (DATE.test(value ?? '') ? new Date(`${value}T00:00:00+07:00`) : null);
const dayEnd = (value) => (DATE.test(value ?? '') ? new Date(`${value}T23:59:59.999+07:00`) : null);

const ACTION_GROUPS = ['user', 'job', 'verification', 'report', 'category'];
const TARGET_TYPES = ['user', 'job', 'verification', 'report', 'industry', 'skill', 'location'];

/** GET /admin/audit-logs?action=user&targetType=&actorId=&q=&from=&to=&page= */
export const list = async (query) => {
  const paging = parsePage(query, { defaultSize: 20, maxSize: 100 });
  const filters = {
    action: ACTION_GROUPS.includes(query.action) ? `${query.action}.` : null,
    targetType: TARGET_TYPES.includes(query.targetType) ? query.targetType : null,
    actorId: Number(query.actorId) || null,
    q: searchText(query.q),
    from: dayStart(query.from),
    to: dayEnd(query.to),
  };
  const [{ items, total }, actors] = await Promise.all([
    auditLogRepository.list(filters, paging),
    auditLogRepository.listActors(),
  ]);
  return {
    items: items.map((log) => ({
      id: log.id,
      action: log.action,
      targetType: log.targetType,
      targetId: log.targetId,
      summary: log.summary,
      metadata: log.metadata,
      ip: log.ip,
      createdAt: log.createdAt,
      actor: log.actor ? { id: log.actor.id, name: log.actor.fullName || log.actor.email } : null,
    })),
    total,
    page: paging.page,
    pageSize: paging.pageSize,
    actors: actors.map((a) => ({ id: a.id, name: a.fullName || a.email })),
  };
};
