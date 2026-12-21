import { api } from './http';

export const departmentsService = {
  list: () => api.get('/departments'),
  create: (name) => api.post('/departments', { name }),
  update: (id, name) => api.patch(`/departments/${id}`, { name }),
  remove: (id) => api.delete(`/departments/${id}`),
};
