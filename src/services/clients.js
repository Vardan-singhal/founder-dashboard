import { api } from './http';
export const clientsService = {
  list: (params) => api.get('/clients', params),
  get: (id) => api.get(`/clients/${id}`),
  create: (data) => api.post('/clients', data),
  update: (id, data) => api.patch(`/clients/${id}`, data),
  remove: (id) => api.delete(`/clients/${id}`),
  bulkDelete: (ids) => api.post('/clients/bulk-delete', { ids }),
  addContact: (id, data) => api.post(`/clients/${id}/contacts`, data),
  updateContact: (id, cid, data) => api.patch(`/clients/${id}/contacts/${cid}`, data),
  removeContact: (id, cid) => api.delete(`/clients/${id}/contacts/${cid}`),
  addInteraction: (id, data) => api.post(`/clients/${id}/interactions`, data),
};
