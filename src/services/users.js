import { api } from './http';
export const usersService = {
  list: (params) => api.get('/users', params),
  directory: () => api.get('/users/directory'),
  get: (id) => api.get(`/users/${id}`),
  performance: (id, params) => api.get(`/users/${id}/performance`, params),
  create: (data) => api.post('/users', data),
  update: (id, data) => api.patch(`/users/${id}`, data),
  resendInvitation: (id) => api.post(`/users/${id}/resend-invitation`, {}),
  setStatus: (id, status) => api.post(`/users/${id}/status`, { status }),
  bulkStatus: (ids, status) => api.post('/users/bulk-status', { ids, status }),
  remove: (id) => api.delete(`/users/${id}`),
  bulkRemove: (ids) => api.post('/users/bulk-delete', { ids }),
};
