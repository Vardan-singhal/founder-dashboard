'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { notificationsService, locationsService, flushQueue, queueCount } from '@/services';
import { STORAGE_KEYS } from '@/lib/config';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
const Ctx = createContext(null);

export function AppStateProvider({ children }) {
  const { user: account, settings } = useAuth(); const toast = useToast();
  const user = account?.mustChangePassword ? null : account;
  // ---- notifications ----
  const [notif, setNotif] = useState({ items: [], unreadCount: 0 });
  const refreshNotifications = useCallback(async () => { if (!user) return; try { const r = await notificationsService.unread(); setNotif({ items: r.items, unreadCount: r.unreadCount }); } catch { /* silent */ } }, [user]);
  useEffect(() => { refreshNotifications(); const id = setInterval(refreshNotifications, 30000); const onFocus = () => refreshNotifications(); window.addEventListener('focus', onFocus); return () => { clearInterval(id); window.removeEventListener('focus', onFocus); }; }, [refreshNotifications]);
  // ---- offline queue ----
  const [online, setOnline] = useState(true); const [pending, setPending] = useState(0);
  const sync = useCallback(async () => { if (!user || !queueCount()) return; const r = await flushQueue(); setPending(r.pending); if (r.synced) toast.success(`${r.synced} queued field action${r.synced > 1 ? 's' : ''} synced`); if (r.failed) toast.error(`${r.failed} queued action${r.failed > 1 ? 's' : ''} were rejected by the server`); window.dispatchEvent(new CustomEvent('founderos:synced')); }, [toast, user]);
  useEffect(() => {
    setOnline(navigator.onLine); setPending(queueCount());
    const up = () => { setOnline(true); toast.info('Back online. Syncing queued actions…'); sync(); }; const down = () => { setOnline(false); toast.info('You are offline. Check-ins will be queued on this device.'); };
    const q = (e) => setPending(e.detail.count);
    window.addEventListener('online', up); window.addEventListener('offline', down); window.addEventListener('founderos:queue', q);
    if (navigator.onLine) sync();
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); window.removeEventListener('founderos:queue', q); };
  }, [sync, toast]);
  // ---- shift tracking (Level 2, opt-in, only while app is open) ----
  const [shift, setShift] = useState(null); const [lastPing, setLastPing] = useState(null); const [pingError, setPingError] = useState(null); const timer = useRef(null);
  const refreshShift = useCallback(async () => { if (!user) return; try { const r = await locationsService.currentShift(); setShift(r.shift); setLastPing(r.lastPing); if (r.shift) localStorage.setItem(STORAGE_KEYS.shift, r.shift.id); else localStorage.removeItem(STORAGE_KEYS.shift); } catch { /* silent */ } }, [user]);
  useEffect(() => { refreshShift(); }, [refreshShift]);
  const recordPing = useCallback(() => new Promise((resolve) => {
    if (!navigator.geolocation) { setPingError('Geolocation not supported'); return resolve(null); }
    navigator.geolocation.getCurrentPosition(async (pos) => { const p = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy), at: new Date().toISOString() }; try { await locationsService.sendPings([p]); setLastPing(p); setPingError(null); } catch (e) { setPingError(e.message); } resolve(p); }, (err) => { setPingError(err.message); resolve(null); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  }), []);
  useEffect(() => {
    clearInterval(timer.current);
    if (user && shift?.userId === user.id && shift.status === 'active') { recordPing(); timer.current = setInterval(recordPing, Math.max(1, settings?.trackingIntervalMin || 5) * 60000); }
    return () => clearInterval(timer.current);
  }, [user, shift, settings?.trackingIntervalMin, recordPing]);
  const startShift = useCallback(async () => { const s = await locationsService.startShift(); setShift(s); return s; }, []);
  const endShift = useCallback(async () => { const s = await locationsService.endShift(); setShift(null); setLastPing(null); return s; }, []);

  const value = useMemo(() => ({ notifications: { ...notif, refresh: refreshNotifications, markRead: async (ids) => { await notificationsService.markRead(ids); refreshNotifications(); }, markAllRead: async () => { await notificationsService.markAllRead(); refreshNotifications(); } }, offline: { online, pending, sync }, tracking: { shift, active: shift?.status === 'active', lastPing, pingError, startShift, endShift, refresh: refreshShift, recordPing } }), [notif, refreshNotifications, online, pending, sync, shift, lastPing, pingError, startShift, endShift, refreshShift, recordPing]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useAppState = () => useContext(Ctx);
