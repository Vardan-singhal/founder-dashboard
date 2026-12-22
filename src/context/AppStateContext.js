'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { notificationsService, locationsService, flushQueue, queueCount } from '@/services';
import { STORAGE_KEYS, USE_COOKIE_SESSION, USE_MOCK_DATA } from '@/lib/config';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { playNotificationSound, unlockNotificationSound } from '@/lib/notification-sound';
const Ctx = createContext(null);

export function AppStateProvider({ children }) {
  const { user: account, settings, refresh } = useAuth(); const toast = useToast(); const router = useRouter();
  const user = account?.mustChangePassword ? null : account;
  // ---- notifications ----
  const [notif, setNotif] = useState({ accountId: null, items: [], unreadCount: 0 });
  const accountId = user?.id;
  const accountRole = user?.role;
  const poll = useRef({ accountId: null, revision: null, seen: new Set(), busy: false });
  useEffect(() => {
    document.addEventListener('pointerdown', unlockNotificationSound);
    document.addEventListener('keydown', unlockNotificationSound);
    return () => {
      document.removeEventListener('pointerdown', unlockNotificationSound);
      document.removeEventListener('keydown', unlockNotificationSound);
    };
  }, []);
  const refreshNotifications = useCallback(async () => {
    if (!accountId) return;
    const current = poll.current;
    if (current.accountId !== accountId || current.busy) return;
    current.busy = true;
    try {
      const result = USE_COOKIE_SESSION || USE_MOCK_DATA ? await notificationsService.sync() : await notificationsService.unread();
      if (poll.current !== current) return;
      const fresh = result.items.filter((item) => !current.seen.has(item.id));
      if (current.revision !== null && fresh.length) {
        const latest = fresh[0];
        toast.info(fresh.length === 1 ? [latest.title, latest.body].filter(Boolean).join(' — ') : `${fresh.length} new notifications. ${latest.title}`, {
          action: { label: 'View', onClick: () => router.push('/notifications') },
        });
        playNotificationSound();
      }
      for (const item of result.items) current.seen.add(item.id);
      if (current.seen.size > 1000) current.seen = new Set(result.items.map((item) => item.id));
      const revision = result.revision ?? Date.now();
      const changed = current.revision !== null && current.revision !== revision;
      current.revision = revision;
      setNotif({ accountId, items: result.items, unreadCount: result.unreadCount });
      if (changed) {
        await refresh();
        window.dispatchEvent(new Event('founderos:workspace-updated'));
      }
    } catch { /* Retry on the next poll or focus. */ }
    finally { current.busy = false; }
  }, [accountId, refresh, toast, router]);
  useEffect(() => {
    poll.current = { accountId, revision: null, seen: new Set(), busy: false };
    if (!accountId) return;
    const check = () => { if (document.visibilityState === 'visible' && navigator.onLine) refreshNotifications(); };
    refreshNotifications();
    const timer = setInterval(check, 5000);
    window.addEventListener('focus', check);
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', check);
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', check);
      poll.current = { accountId: null, revision: null, seen: new Set(), busy: false };
    };
  }, [accountId, refreshNotifications]);
  // ---- offline queue ----
  const [online, setOnline] = useState(true); const [pending, setPending] = useState(0);
  const sync = useCallback(async () => { if (!user || !queueCount()) return; const r = await flushQueue(user.id); setPending(r.pending); if (r.synced) toast.success(`${r.synced} queued field action${r.synced > 1 ? 's' : ''} synced`); if (r.failed) toast.error(`${r.failed} queued action${r.failed > 1 ? 's' : ''} were rejected by the server`); window.dispatchEvent(new CustomEvent('founderos:synced')); }, [toast, user]);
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
  const refreshShift = useCallback(async () => { if (!accountId || accountRole === 'owner') { setShift(null); setLastPing(null); return; } try { const r = await locationsService.currentShift(); setShift(r.shift); setLastPing(r.lastPing); if (r.shift) localStorage.setItem(STORAGE_KEYS.shift, r.shift.id); else localStorage.removeItem(STORAGE_KEYS.shift); } catch { /* silent */ } }, [accountId, accountRole]);
  useEffect(() => { refreshShift(); }, [refreshShift]);
  const recordPing = useCallback(() => new Promise((resolve) => {
    if (document.visibilityState !== 'visible' || (shift?.trackingUntil && Date.parse(shift.trackingUntil) - Date.now() <= 15000)) return resolve(null);
    if (!navigator.geolocation) { setPingError('Geolocation not supported'); return resolve(null); }
    navigator.geolocation.getCurrentPosition(async (pos) => { const p = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy), at: new Date().toISOString() }; try { await locationsService.sendPings([p]); setLastPing(p); setPingError(null); } catch (e) { setPingError(e.message); } resolve(p); }, (err) => { setPingError(err.message); resolve(null); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  }), [shift?.trackingUntil]);
  const activeShiftId = shift?.userId === accountId && shift?.status === 'active' && accountRole !== 'owner' ? shift.id : null;
  useEffect(() => {
    clearInterval(timer.current);
    if (!activeShiftId) return;
    recordPing();
    timer.current = setInterval(recordPing, Math.max(1, settings?.trackingIntervalMin || 5) * 60000);
    const cutoff = shift?.trackingUntil ? setTimeout(() => { clearInterval(timer.current); refreshShift(); }, Math.max(0, Date.parse(shift.trackingUntil) - Date.now())) : null;
    return () => { clearInterval(timer.current); clearTimeout(cutoff); };
  }, [activeShiftId, settings?.trackingIntervalMin, recordPing, refreshShift, shift?.trackingUntil]);
  const startShift = useCallback(async (proof) => { const s = await locationsService.startShift(proof); setShift(s); return s; }, []);
  const endShift = useCallback(async () => { const s = await locationsService.endShift(); setShift(null); setLastPing(null); return s; }, []);

  const value = useMemo(() => ({ notifications: { items: notif.accountId === accountId ? notif.items : [], unreadCount: notif.accountId === accountId ? notif.unreadCount : 0, refresh: refreshNotifications, markRead: async (ids) => { await notificationsService.markRead(ids); refreshNotifications(); }, markAllRead: async () => { await notificationsService.markAllRead(); refreshNotifications(); } }, offline: { online, pending, sync }, tracking: { shift, active: !!activeShiftId, lastPing, pingError, startShift, endShift, refresh: refreshShift, recordPing } }), [notif, accountId, refreshNotifications, online, pending, sync, shift, activeShiftId, lastPing, pingError, startShift, endShift, refreshShift, recordPing]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useAppState = () => useContext(Ctx);
