import { api } from './http';
export const integrationsService = {
  websites: () => api.get('/integrations/websites'),
  createWebsite: (data) => api.post('/integrations/websites', data),
  updateWebsite: (id, data) => api.patch(`/integrations/websites/${id}`, data),
  removeWebsite: (id) => api.delete(`/integrations/websites/${id}`),
  regenerateKey: (id) => api.post(`/integrations/websites/${id}/regenerate-key`),
  sendTest: (id, payload) => api.post(`/integrations/websites/${id}/test`, payload || {}),
  submissions: (params) => api.get('/integrations/submissions', params),
};
