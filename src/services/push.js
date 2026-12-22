import { api } from './http';

export const pushService = {
  config: () => api.get('/push/config'),
  status: (endpoint) => api.post('/push/status', { endpoint }),
  subscribe: (subscription) => api.post('/push/subscribe', { subscription }),
  unsubscribe: (endpoint) => api.post('/push/unsubscribe', { endpoint }),
  test: (endpoint) => api.post('/push/test', { endpoint }),
};
