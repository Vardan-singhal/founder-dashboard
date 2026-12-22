import { api } from './http';

export const pushService = {
  config: () => api.get('/push/config'),
  status: (endpoint) => api.post('/push/status', { endpoint }),
  subscribe: (subscription) => api.post('/push/subscribe', { subscription }),
  unsubscribe: (endpoint) => api.post('/push/unsubscribe', { endpoint }),
  test: (endpoint) => api.post('/push/test', { endpoint }),
};


const dismissed = new Set();
const consentKey = (accountId) => 'founderos_push_dismissed:' + accountId;

export function pushConsentDismissed(accountId) {
  if (dismissed.has(accountId)) return true;
  try { return localStorage.getItem(consentKey(accountId)) === '1'; }
  catch { return false; }
}

export function dismissPushConsent(accountId) {
  dismissed.add(accountId);
  try { localStorage.setItem(consentKey(accountId), '1'); } catch { /* Keep the choice for this launch. */ }
}

export function supportsPush() {
  return window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function applicationKey(publicKey) {
  const decoded = atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - publicKey.length % 4) % 4));
  return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
}

export async function preparePush(config) {
  if (!config.configured) throw new Error('Push notifications are not configured.');
  const registration = await navigator.serviceWorker.register('/sw.js');
  const { pushManager } = registration.active ? registration : await navigator.serviceWorker.ready;
  const key = applicationKey(config.publicKey);
  const subscription = await pushManager.getSubscription();
  return { pushManager, key, subscription };
}

export async function enableDevicePush({ pushManager, key, subscription }) {
  if (subscription?.options.applicationServerKey &&
      String(new Uint8Array(subscription.options.applicationServerKey)) !== String(key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  // Start subscribe within the consent tap so the browser can show its native prompt.
  const active = subscription || await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await pushService.subscribe(active.toJSON());
  window.dispatchEvent(new Event('founderos:push-enabled'));
}
