import { api } from './http';
import { runOrQueue } from './offlineQueue';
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
  checkIn: (id, position) => runOrQueue('POST', `/visits/${id}/check-in`, { ...position, at: new Date().toISOString() }, { entityId: id, label: 'Check-in' }),
  checkOut: (id, data) => runOrQueue('POST', `/visits/${id}/check-out`, { ...data, at: new Date().toISOString() }, { entityId: id, label: 'Check-out' }),
};
