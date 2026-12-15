import { api } from './http';
export const reportsService = {
  dashboard: () => api.get('/dashboard'),
  actionCentre: () => api.get('/action-centre'),
  sales: (params) => api.get('/reports/sales', params),
  team: (params) => api.get('/reports/team', params),
  projects: (params) => api.get('/reports/projects', params),
  visits: (params) => api.get('/reports/visits', params),
};
export const searchService = { search: (q) => api.get('/search', { q }) };
