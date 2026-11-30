import prisma from '../config/prisma.js';
import { maskIp, parseUserAgent } from '../utils/client.js';

/**
 * Phiên đăng nhập = chuỗi refresh token cùng session_id; mỗi phiên có tối đa 1 token còn hiệu lực.
 */

const activeWhere = (userId) => ({ userId, revokedAt: null, expiresAt: { gt: new Date() } });

export const listSessions = async (userId, currentSessionId = null) => {
  const rows = await prisma.refreshToken.findMany({ where: activeWhere(userId), orderBy: { createdAt: 'desc' } });
  return rows
    .map((r) => {
      const { device, browser, os, label } = parseUserAgent(r.userAgent);
      return {
        id: r.sessionId,
        device,
        browser,
        os,
        label,
        /** Hệ thống không tra cứu vị trí theo IP → luôn null, giao diện hiện IP đã che */
        location: null,
        ipMasked: maskIp(r.ip),
        startedAt: r.sessionStartedAt ?? r.createdAt,
        lastActiveAt: r.createdAt,
        expiresAt: r.expiresAt,
        current: Boolean(currentSessionId) && r.sessionId === currentSessionId,
      };
    })
    .sort((a, b) => Number(b.current) - Number(a.current) || b.lastActiveAt - a.lastActiveAt);
};

/** Đăng xuất các phiên khác (exceptSessionId = null → mọi phiên). @returns số phiên đã đăng xuất */
export const revokeSessions = async (db, userId, { exceptSessionId = null, sessionId = null } = {}) => {
  const { count } = await db.refreshToken.updateMany({
    where: {
      ...activeWhere(userId),
      ...(sessionId && { sessionId }),
      ...(exceptSessionId && { OR: [{ sessionId: null }, { sessionId: { not: exceptSessionId } }] }),
    },
    data: { revokedAt: new Date() },
  });
  return count;
};
