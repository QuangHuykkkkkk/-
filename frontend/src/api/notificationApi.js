import client from './client';

/** Thông báo trong hệ thống (mọi vai trò) */
const unwrap = (response) => response.data?.data ?? response.data;

export const listNotifications = (params) => client.get('/notifications', { params }).then(unwrap);
export const unreadCount = () => client.get('/notifications/unread-count').then(unwrap);
export const markRead = (id) => client.post(`/notifications/${id}/read`).then(unwrap);
export const markAllRead = () => client.post('/notifications/read-all').then(unwrap);
