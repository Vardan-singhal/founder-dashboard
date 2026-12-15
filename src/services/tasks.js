import { api } from './http';
export const tasksService = {
  list: (params) => api.get('/tasks', params),
  get: (id) => api.get(`/tasks/${id}`),
  create: (data) => api.post('/tasks', data),
  update: (id, data) => api.patch(`/tasks/${id}`, data),
  remove: (id) => api.delete(`/tasks/${id}`),
  bulkDelete: (ids) => api.post('/tasks/bulk-delete', { ids }),
  bulkAssign: (ids, assigneeId) => api.post('/tasks/bulk-assign', { ids, assigneeId }),
  setStatus: (id, status) => api.post(`/tasks/${id}/status`, { status }),
  addUpdate: (id, text, type = 'update') => api.post(`/tasks/${id}/updates`, { text, type }),
  complete: (id, note) => api.post(`/tasks/${id}/complete`, { note }),
  review: (id, decision, comment) => api.post(`/tasks/${id}/review`, { decision, comment }),
};
