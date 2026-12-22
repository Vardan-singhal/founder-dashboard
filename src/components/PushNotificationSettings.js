'use client';

import { useEffect, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { APP_NAME, USE_COOKIE_SESSION } from '@/lib/config';
import { dismissPushConsent, enableDevicePush, preparePush, pushService, supportsPush } from '@/services/push';
import { Button, Card, Badge } from '@/components/ui';

export function PushNotificationSettings() {
  const { user } = useAuth();
  const toast = useToast();
  const [state, setState] = useState({ loading: true, enabled: false, available: false, configured: false, permission: '' });
  const [busy, setBusy] = useState(false);
  const accountId = user?.id;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const available = supportsPush();
      if (!available || !USE_COOKIE_SESSION) {
        if (!cancelled) setState({ loading: false, enabled: false, available, configured: false, permission: '' });
        return;
      }
      try {
        const config = await pushService.config();
        const registration = await navigator.serviceWorker.getRegistration('/');
        const subscription = await registration?.pushManager.getSubscription();
        const enabled = subscription && config.configured ? (await pushService.status(subscription.endpoint)).enabled : false;
        if (!cancelled) setState({ loading: false, available, configured: config.configured, enabled, permission: Notification.permission });
      } catch {
        if (!cancelled) setState({ loading: false, available, configured: false, enabled: false, permission: Notification.permission });
      }
    }
    load();
    window.addEventListener('founderos:push-enabled', load);
    return () => { cancelled = true; window.removeEventListener('founderos:push-enabled', load); };
  }, [accountId]);

  async function enable() {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      setState((previous) => ({ ...previous, permission }));
      if (permission !== 'granted') {
        toast.error('Allow notifications in your browser settings to enable push.');
        return;
      }
      await enableDevicePush(await preparePush(await pushService.config()));
      setState((previous) => ({ ...previous, enabled: true, configured: true }));
      toast.success('Push notifications enabled on this device.');
    } catch (error) {
      toast.error(error);
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await pushService.unsubscribe(subscription.endpoint);
        await subscription.unsubscribe();
      }
      dismissPushConsent(accountId);
      setState((previous) => ({ ...previous, enabled: false }));
      toast.success('Push notifications disabled on this device.');
    } catch (error) {
      toast.error(error);
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) throw new Error('Enable push notifications on this device first.');
      await pushService.test(subscription.endpoint);
      toast.success('The browser push service accepted your test notification.');
    } catch (error) {
      toast.error(error);
    } finally {
      setBusy(false);
    }
  }

  const message = state.loading ? 'Checking this device…'
    : !USE_COOKIE_SESSION ? 'Push notifications are available in the live CRM.'
      : !state.available ? `Install ${APP_NAME} to your home screen on iPhone or iPad, or use a browser that supports push notifications.`
        : !state.configured ? 'Push notifications are awaiting server configuration.'
          : state.permission === 'denied' ? 'Notifications are blocked. Allow them in your browser or app settings.'
            : state.enabled ? 'Receive CRM alerts on this device even when the app is closed.'
              : 'Allow push notifications to receive your CRM alerts when the app is closed.';

  return <Card title="Device push notifications" icon={Bell} subtitle={message} className="mb-4">
    <div className="flex flex-wrap items-center gap-3">
      <Badge color={state.enabled ? 'emerald' : 'slate'}>{state.enabled ? 'Enabled' : 'Disabled'}</Badge>
      {state.available && state.configured && !state.loading && (state.enabled
        ? <><Button size="sm" variant="secondary" onClick={test} disabled={busy}>Send test notification</Button><Button size="sm" variant="secondary" icon={BellOff} onClick={disable} disabled={busy}>Disable</Button></>
        : <Button size="sm" icon={Bell} onClick={enable} loading={busy} disabled={state.permission === 'denied'}>Enable push notifications</Button>)}
    </div>
  </Card>;
}
