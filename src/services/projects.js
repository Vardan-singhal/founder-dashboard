import { api } from './http';
export const projectsService = {
  list: (params) => api.get('/projects', params),
  get: (id) => api.get(`/projects/${id}`),
  create: (data) => api.post('/projects', data),
  update: (id, data) => api.patch(`/projects/${id}`, data),
  remove: (id) => api.delete(`/projects/${id}`),
  bulkDelete: (ids) => api.post('/projects/bulk-delete', { ids }),
  changeRequest: (id, data) => api.post(`/projects/${id}/change-request`, data),
};
