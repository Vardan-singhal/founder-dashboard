'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService, usersService, departmentsService, settingsService, getToken, setToken } from '@/services';
import { USE_COOKIE_SESSION } from '@/lib/config';
import { useWebIdleSession } from '@/hooks/useWebIdleSession';
const Ctx = createContext(null);
export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, company: null, permissions: null, settings: null, directory: [], departments: [] });
  useWebIdleSession(state.user?.mustChangePassword ? null : state.user?.id);
  const load = useCallback(async (reportError = false) => {
    if (!USE_COOKIE_SESSION && !getToken()) { setState((s) => ({ ...s, loading: false, user: null })); return; }
    try {
      const me = await authService.me();
      if (me.user.mustChangePassword) {
        setState({ loading: false, user: me.user, company: me.company, permissions: null, settings: null, directory: [], departments: [] });
        return me.user;
      }
      const [permissions, settings, directory, departments] = await Promise.all([settingsService.permissions(), settingsService.get(), usersService.directory(), departmentsService.list()]);
      const next = { loading: false, user: me.user, company: me.company, permissions, settings, directory, departments };
      setState((previous) => {
        for (const key of ['user', 'company', 'permissions', 'settings', 'directory', 'departments']) {
          if (JSON.stringify(previous[key]) === JSON.stringify(next[key])) next[key] = previous[key];
        }
        return previous.loading === next.loading && Object.keys(next).every((key) => previous[key] === next[key]) ? previous : next;
      });
      return me.user;
    } catch (e) {
      if (e.status === 401 || e.status === 403) {
        setToken(null);
        setState((s) => ({ ...s, loading: false, user: null }));
      } else {
        setState((s) => ({ ...s, loading: false }));
      }
      if (reportError === true) throw e;
    }
  }, []);
  useEffect(() => { load(); const onUnauth = () => { setToken(null); setState((s) => ({ ...s, user: null, loading: false })); }; window.addEventListener('founderos:unauthorized', onUnauth); return () => window.removeEventListener('founderos:unauthorized', onUnauth); }, [load]);
  const value = useMemo(() => ({
    ...state,
    isOwner: state.user?.role === 'owner', isManager: state.user?.role === 'manager', isEmployee: state.user?.role === 'employee',
    can: (module, action = 'view') => { const u = state.user; if (!u) return false; if (u.role === 'owner') return true; if (module === 'departments') return action === 'view'; return !!state.permissions?.[u.role]?.[module]?.[action]; },
    login: async (email, password) => { await authService.login(email, password); return load(true); },
    register: async (data) => { await authService.register(data); await load(true); },
    logout: async () => { await authService.logout(); setState((s) => ({ ...s, user: null, company: null })); },
    switchUser: async (id) => { authService.switchUser(id); setState((s) => ({ ...s, loading: true })); await load(); },
    refresh: load,
    setUser: (user) => setState((s) => ({ ...s, user })),
    setSettings: (settings) => setState((s) => ({ ...s, settings })),
    setPermissions: (permissions) => setState((s) => ({ ...s, permissions })),
    userName: (id) => state.directory.find((u) => u.id === id)?.name || (id ? 'Unknown' : '—'),
    userById: (id) => state.directory.find((u) => u.id === id) || null,
    departmentName: (id) => state.departments.find((department) => department.id === id)?.name || '—',
    meetingAttendees: (departmentId) => state.directory.filter((person) => person.status === 'active' &&
      (!departmentId || person.role === 'owner' || person.departmentId === departmentId)),
    teamMembers: () => { const u = state.user; if (!u) return []; const act = state.directory.filter((x) => x.status === 'active'); if (u.role === 'owner') return act; if (u.role === 'manager') return act.filter((x) => x.id === u.id || x.reportingManagerId === u.id); return act.filter((x) => x.id === u.id); },
    assignableUsers: () => { const u = state.user; if (!u) return []; const act = state.directory.filter((x) => x.status === 'active' && x.role !== 'owner'); if (u.role === 'owner') return act; if (u.role === 'manager') return act.filter((x) => x.reportingManagerId === u.id || x.id === u.id); return act.filter((x) => x.id === u.id); },
  }), [state, load]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
