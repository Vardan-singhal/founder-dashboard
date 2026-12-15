import { api } from './http';
export const meetingsService = {
  list: (params) => api.get('/meetings', params),
  get: (id) => api.get(`/meetings/${id}`),
  create: (data) => api.post('/meetings', data),
  update: (id, data) => api.patch(`/meetings/${id}`, data),
  remove: (id) => api.delete(`/meetings/${id}`),
  setStatus: (id, status, notes) => api.post(`/meetings/${id}/status`, { status, notes }),
  addActionItem: (id, text) => api.post(`/meetings/${id}/action-items`, { text }),
  updateActionItem: (id, aid, data) => api.patch(`/meetings/${id}/action-items/${aid}`, data),
  convertActionItem: (id, aid, data) => api.post(`/meetings/${id}/action-items/${aid}/convert`, data),
};
