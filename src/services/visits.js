import { USE_MOCK_DATA } from '@/lib/config';
import { api } from './http';
import { runOrQueue } from './offlineQueue';
const recordId = () => USE_MOCK_DATA ? {} : { reportId: crypto.randomUUID() };
export const visitsService = {
  list: (params) => api.get('/visits', params),
  live: (date) => api.get('/visits/live', { date }),
  get: (id) => api.get(`/visits/${id}`),
  create: (data) => api.post('/visits', data),
  update: (id, data) => api.patch(`/visits/${id}`, data),
  remove: (id) => api.delete(`/visits/${id}`),
  bulkDelete: (ids) => api.post('/visits/bulk-delete', { ids }),
  start: (id) => api.post(`/visits/${id}/start`),
  markMissed: (id, reason) => api.post(`/visits/${id}/missed`, { reason }),
  // Offline-capable: returns { queued: true } when stored on the device for later sync.
  checkIn: (id, position, accountId) => runOrQueue('POST', `/visits/${id}/check-in`, { ...position, ...recordId(), at: new Date().toISOString() }, { entityId: id, label: 'Check-in', accountId, locationKind: 'visit-in' }),
  checkOut: (id, data, accountId) => runOrQueue('POST', `/visits/${id}/check-out`, { ...data, ...recordId(), at: new Date().toISOString() }, { entityId: id, label: 'Check-out', accountId, locationKind: 'visit-out' }),
};
