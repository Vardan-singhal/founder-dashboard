import { api } from './http';
// In-app only today. Additional channels (email, WhatsApp) plug in here later without touching screens.
export const NOTIFICATION_CHANNELS = ['in_app'];
export const notificationsService = {
  list: (params) => api.get('/notifications', params),
  unread: () => api.get('/notifications', { unread: 'true', pageSize: 20 }),
  sync: () => api.get('/sync'),
  markRead: (ids) => api.post('/notifications/read', { ids }),
  markAllRead: () => api.post('/notifications/read-all'),
};
export const activityService = { list: (params) => api.get('/activity', params) };
