'use client';

import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { USE_COOKIE_SESSION } from '@/lib/config';
import { dismissPushConsent, enableDevicePush, preparePush, pushConsentDismissed, pushService, supportsPush } from '@/services/push';
import { Button, Modal } from '@/components/ui';

export function PushConsent() {
  const { user } = useAuth();
  const toast = useToast();
  const justInstalled = useRef(false);
  const [prompt, setPrompt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const accountId = user?.mustChangePassword ? null : user?.id;

  useEffect(() => {
    if (!USE_COOKIE_SESSION || !supportsPush()) return;
    let cancelled = false;
    let checking = false;

    async function check() {
      const installed = justInstalled.current || window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
      if (!installed || !accountId || checking || pushConsentDismissed(accountId) || Notification.permission === 'denied') return;
      checking = true;
      try {
        const config = await pushService.config();
        if (!config.configured || cancelled) return;
        const registration = await navigator.serviceWorker.getRegistration('/');
        const existing = await registration?.pushManager.getSubscription();
        if (existing && Notification.permission === 'granted' && (await pushService.status(existing.endpoint)).enabled) return;
        const device = await preparePush(config);
        if (!cancelled && !pushConsentDismissed(accountId)) setPrompt({ accountId, device });
      } catch {
        // The next online or visible event can retry when the CRM is reachable.
      } finally {
        checking = false;
      }
    }

    const installed = () => { justInstalled.current = true; check(); };
    const visible = () => { if (document.visibilityState === 'visible') check(); };
    const enabled = () => setPrompt(null);
    window.addEventListener('appinstalled', installed);
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('founderos:push-enabled', enabled);
    check();
    return () => {
      cancelled = true;
      window.removeEventListener('appinstalled', installed);
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('founderos:push-enabled', enabled);
    };
  }, [accountId]);

  if (!prompt || prompt.accountId !== accountId) return null;

  function dismiss() {
    dismissPushConsent(accountId);
    setPrompt(null);
    setError('');
  }

  async function allow() {
    setBusy(true);
    setError('');
    try {
      await enableDevicePush(prompt.device);
      toast.success('Push notifications enabled on this device.');
    } catch (failure) {
      if (Notification.permission === 'denied' || failure.name === 'NotAllowedError') dismiss();
      else setError('Push notifications could not be enabled. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <Modal open title="Enable push notifications" size="sm" onClose={() => { if (!busy) dismiss(); }}
    footer={<>
      <Button variant="secondary" disabled={busy} onClick={dismiss}>Not now</Button>
      <Button icon={Bell} loading={busy} onClick={allow}>Allow notifications</Button>
    </>}>
    <p className="text-sm text-[var(--muted)]">Get CRM alerts on this device, even when the app is closed.</p>
    {error && <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
  </Modal>;
}
