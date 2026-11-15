import { auditContext, recordAudit } from '../../services/auditLog.js';
import * as categoryService from './category.service.js';

const ok = (res, status, message, data) => res.status(status).json({ success: true, message, data });
const TARGET = { industries: 'industry', skills: 'skill', locations: 'location' };

export const list = async (req, res) =>
  ok(res, 200, 'Lấy danh mục thành công', await categoryService.list(req.params.type, req.query));

export const create = async (req, res) => {
  const { type } = req.params;
  const item = await categoryService.create(type, req.body);
  await recordAudit(auditContext(req), {
    action: 'category.create',
    targetType: TARGET[type],
    targetId: item.id,
    summary: `Thêm ${categoryService.LABELS[type]} "${item.name}"`,
  });
  ok(res, 201, 'Đã thêm', item);
};

export const update = async (req, res) => {
  const { type } = req.params;
  const { item, before } = await categoryService.update(type, req.params.id, req.body);
  const changes = [];
  if (before.name !== item.name) changes.push(`đổi tên "${before.name}" → "${item.name}"`);
  if (before.isActive !== undefined && before.isActive !== item.isActive) changes.push(item.isActive ? 'dùng lại' : 'ngừng dùng');
  if (before.description !== undefined && before.description !== item.description) changes.push('sửa mô tả');
  await recordAudit(auditContext(req), {
    action: 'category.update',
    targetType: TARGET[type],
    targetId: item.id,
    summary: `Sửa ${categoryService.LABELS[type]} "${item.name}"${changes.length ? `: ${changes.join(', ')}` : ''}`,
  });
  ok(res, 200, 'Đã lưu', item);
};

export const remove = async (req, res) => {
  const { type } = req.params;
  const item = await categoryService.remove(type, req.params.id);
  await recordAudit(auditContext(req), {
    action: 'category.delete',
    targetType: TARGET[type],
    targetId: item.id,
    summary: `Xoá ${categoryService.LABELS[type]} "${item.name}"`,
  });
  res.status(204).end();
};
