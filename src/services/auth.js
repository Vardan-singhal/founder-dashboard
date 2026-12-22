import { api, setToken } from './http';
export const authService = {
  login: async (email, password) => { const r = await api.post('/auth/login', { email, password }); setToken(r.token); return r; },
  register: async (data) => { const r = await api.post('/auth/register', data); setToken(r.token); return r; },
  logout: async () => { try { await api.post('/auth/logout'); } finally { setToken(null); } },
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token, newPassword) => api.post('/auth/reset-password', { token, newPassword }),
  sessionStatus: () => api.get('/auth/session'),
  recordActivity: (activityDelay) => api.post('/auth/session', { activityDelay }),
  me: () => api.get('/auth/me'),
  updateProfile: (data) => api.patch('/auth/profile', data),
  changePassword: (currentPassword, newPassword) => api.post('/auth/change-password', { currentPassword, newPassword }),
  // Development only: impersonate a seeded user (mock mode). The real backend has no such endpoint.
  switchUser: (userId) => { setToken(`mock:${userId}`); },
};
