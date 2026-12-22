'use client';

import { useEffect } from 'react';
import { USE_COOKIE_SESSION } from '@/lib/config';
import { authService } from '@/services/auth';
import { inInstalledApp } from '@/services/http';

const activityInterval = 15_000;
const idleLimit = 60 * 60 * 1000;
const activityEvents = ['pointerdown', 'keydown', 'wheel', 'touchmove'];

export function useWebIdleSession(accountId) {
  useEffect(() => {
    if (!accountId || !USE_COOKIE_SESSION || inInstalledApp()) return;

    let disposed = false;
    let inFlight = false;
    let pendingActivity = null;
    let lastHeartbeat = -Infinity;
    let deadline = Date.now() + idleLimit;
    let heartbeatTimer;
    let expiryTimer;

    function scheduleExpiry() {
      clearTimeout(expiryTimer);
      expiryTimer = setTimeout(check, Math.max(250, deadline - Date.now()));
    }

    function scheduleActivity() {
      clearTimeout(heartbeatTimer);
      if (pendingActivity === null || !navigator.onLine) return;
      const delay = Math.max(0, lastHeartbeat + activityInterval - performance.now());
      heartbeatTimer = setTimeout(() => sync(true), delay);
    }

    async function sync(touch) {
      if (disposed || inFlight) return;
      const age = touch && pendingActivity !== null ? Math.floor(performance.now() - pendingActivity) : Infinity;
      if (touch) pendingActivity = null;
      inFlight = true;
      if (age <= activityInterval) lastHeartbeat = performance.now();
      try {
        const status = age <= activityInterval ? await authService.recordActivity(age) : await authService.sessionStatus();
        if (disposed || status.remainingMs == null) return;
        deadline = Date.now() + status.remainingMs;
        scheduleExpiry();
      } catch (error) {
        if (disposed || error.status === 401) return;
        if (Date.now() >= deadline) window.dispatchEvent(new Event('founderos:unauthorized'));
        else scheduleExpiry();
      } finally {
        inFlight = false;
        if (!disposed) scheduleActivity();
      }
    }

    function check() {
      if (Date.now() >= deadline && !navigator.onLine) {
        window.dispatchEvent(new Event('founderos:unauthorized'));
      } else {
        sync(false);
      }
    }

    function activity(event) {
      if (!event.isTrusted || document.visibilityState !== 'visible') return;
      pendingActivity = performance.now();
      scheduleActivity();
    }

    function resume() {
      if (document.visibilityState !== 'visible') return;
      check();
    }

    for (const event of activityEvents) window.addEventListener(event, activity, { passive: true });
    window.addEventListener('online', resume);
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', resume);
    check();
    return () => {
      disposed = true;
      clearTimeout(expiryTimer);
      clearTimeout(heartbeatTimer);
      for (const event of activityEvents) window.removeEventListener(event, activity);
      window.removeEventListener('online', resume);
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [accountId]);
}
