import { api } from './http';
export const enquiriesService = {
  list: (params) => api.get('/enquiries', params),
  get: (id) => api.get(`/enquiries/${id}`),
  create: (data) => api.post('/enquiries', data),
  bulkAssign: (ids, assigneeId) => api.post('/enquiries/bulk-assign', { ids, assigneeId }),
  // Public intake used by the embeddable form preview (same endpoint websites call).
  submitPublic: (websiteKey, payload) => api.post(`/public/enquiries?key=${encodeURIComponent(websiteKey)}`, payload, { 'X-Website-Key': websiteKey }),
};
