import { api } from './http';
export const settingsService = {
  get: () => api.get('/settings'),
  update: (data) => api.patch('/settings', data),
  permissions: () => api.get('/settings/permissions'),
  updatePermissions: (matrix) => api.patch('/settings/permissions', matrix),
  company: () => api.get('/company'),
  updateCompany: (data) => api.patch('/company', data),
  deleteCompany: (confirmation) => api.request('DELETE', '/company', { body: { confirmation } }),
  resetDemo: () => api.post('/demo/reset'),
};
