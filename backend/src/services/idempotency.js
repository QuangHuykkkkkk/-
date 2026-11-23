import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { isUniqueViolation, validationError } from '../utils/http.js';

/**
 * Chống bấm hai lần cho thao tác quan trọng (header Idempotency-Key, UUID do client tạo khi mở hộp xác nhận).
 * Gửi lại cùng khoá + cùng thao tác → trả lại kết quả lần trước kèm replayed = true, không làm lại.
 * Không gửi khoá → chạy bình thường (các kiểm tra trạng thái vẫn chặn thao tác lặp).
 */

const KEY_REGEX = /^[A-Za-z0-9_-]{8,64}$/;

export const parseIdempotencyKey = (header) => {
  if (header === undefined || header === null || header === '') return null;
  const key = String(header).trim();
  if (!KEY_REGEX.test(key)) throw validationError({ idempotencyKey: 'Idempotency-Key gồm 8–64 ký tự chữ, số, gạch ngang' });
  return key;
};

const findRecord = (userId, key) => prisma.idempotencyRecord.findUnique({ where: { userId_key: { userId, key } } });

const replay = (record, scope) => {
  if (record.scope !== scope) {
    throw new ApiError(422, 'IDEMPOTENCY_KEY_REUSED', 'Khoá chống trùng đã dùng cho thao tác khác, vui lòng tải lại trang');
  }
  return { ...record.response, replayed: true };
};

/**
 * @param {{ id: number }} user
 * @param {string|undefined} header  giá trị header Idempotency-Key
 * @param {string} scope             thao tác, ví dụ `offer.accept:15`
 * @param {() => Promise<object>} fn
 */
export const idempotent = async (user, header, scope, fn) => {
  const key = parseIdempotencyKey(header);
  if (!key) return fn();

  const existing = await findRecord(user.id, key);
  if (existing) return replay(existing, scope);

  let result;
  try {
    result = await fn();
  } catch (error) {
    // Request song song cùng khoá: request kia đã làm xong → trả kết quả của nó
    const done = await findRecord(user.id, key);
    if (done) return replay(done, scope);
    throw error;
  }
  try {
    await prisma.idempotencyRecord.create({
      data: { userId: user.id, key, scope, response: JSON.parse(JSON.stringify(result ?? {})) },
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }
  return result;
};

/** Xoá bản ghi cũ (chạy định kỳ) */
export const purgeIdempotencyRecords = (olderThanDays = 7) =>
  prisma.idempotencyRecord.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - olderThanDays * 86_400_000) } } });
