// Offline queue for field actions (check-in / check-out). Items are replayed in order when the connection returns.
import { STORAGE_KEYS } from '@/lib/config';
import { uid } from '@/lib/utils';
import { api, isNetworkError } from './http';
import { locationProof } from './locations';

const read = () => { try { return JSON.parse(localStorage.getItem(STORAGE_KEYS.queue) || '[]'); } catch { return []; } };
const write = (q) => { localStorage.setItem(STORAGE_KEYS.queue, JSON.stringify(q)); window.dispatchEvent(new CustomEvent('founderos:queue', { detail: { count: q.length } })); };
export const readQueue = read;
export const queueCount = () => (typeof window === 'undefined' ? 0 : read().length);
export function discardVisitQueue(visitIds) {
  const deleted = new Set(visitIds);
  write(read().filter((item) => !deleted.has(item.entityId)));
}
export function enqueue(item) { const q = read(); q.push({ id: uid('q'), createdAt: new Date().toISOString(), ...item }); write(q); return q.length; }
export function hasQueued(entityId) { return read().some((i) => i.entityId === entityId); }
/** Runs a request; if offline, stores it for later and returns { queued: true }. */
export async function runOrQueue(method, path, body, meta = {}) {
  const queue = () => {
    const saved = { ...body };
    delete saved.otp;
    enqueue({ method, path, body: saved, ...meta });
    return { queued: true };
  };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return queue();
  try {
    const input = meta.locationKind ? await locationProof(meta.locationKind, body, meta.entityId) : body;
    return { queued: false, data: await api.request(method, path, { body: input }) };
  }
  catch (e) { if (isNetworkError(e)) return queue(); throw e; }
}
export async function flushQueue(accountId) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { synced: 0, failed: 0, pending: read().length };
  const q = read(); const remaining = []; let synced = 0, failed = 0;
  for (const item of q) {
    if (item.accountId && item.accountId !== accountId) { remaining.push(item); continue; }
    try {
      let body = { ...item.body, offlineQueued: true, at: item.body?.at || item.createdAt };
      if (item.path.endsWith('/check-in') || item.path.endsWith('/check-out')) body = await locationProof(item.path.endsWith('/check-in') ? 'visit-in' : 'visit-out', body, item.entityId);
      await api.request(item.method, item.path, { body });
      synced++;
    }
    catch (e) { if (isNetworkError(e)) remaining.push(item); else if (e.status === 409 && e.message === 'This location report was already used.') synced++; else failed++; }
  }
  write(remaining); return { synced, failed, pending: remaining.length };
}
