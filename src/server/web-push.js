import { sendNotification } from 'web-push';
import { getDb } from '@/db';
import { ApiError } from '@/mock';
import { digest } from './crm-auth';

function vapidDetails() {
  const subject = process.env.VAPID_SUBJECT?.trim();
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  return subject && publicKey && privateKey ? { subject, publicKey, privateKey } : null;
}

function endpointId(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) throw new ApiError(422, 'Invalid push subscription.');
  let url;
  try { url = new URL(endpoint); } catch { throw new ApiError(422, 'Invalid push subscription.'); }
  const host = url.hostname;
  const supported = ['fcm.googleapis.com', 'android.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'].includes(host) ||
    host.endsWith('.notify.windows.com') || host.endsWith('.wns.windows.com') || host.endsWith('.push.apple.com') || host.endsWith('.push.services.mozilla.com');
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !supported) {
    throw new ApiError(422, 'Unsupported browser push service.');
  }
  return digest(endpoint);
}

function validKey(key, length) {
  return typeof key === 'string' && /^[A-Za-z0-9_-]+$/.test(key) && Buffer.from(key, 'base64url').length === length;
}

async function send(subscription, payload) {
  const vapid = vapidDetails();
  if (!vapid) throw new ApiError(503, 'Push notifications are not configured.');
  try {
    await sendNotification(subscription.value, JSON.stringify(payload), {
      vapidDetails: vapid, TTL: 86400, urgency: 'normal', timeout: 5000,
    });
  } catch (error) {
    if ([404, 410].includes(error.statusCode)) {
      await getDb().collection('crm_push_subscriptions').deleteOne({ _id: subscription._id, sessionId: subscription.sessionId });
    }
    throw error;
  }
}

export async function pushRequest({ user, session, path, body }) {
  const collection = getDb().collection('crm_push_subscriptions');
  if (path === '/push/config') {
    const vapid = vapidDetails();
    return { configured: !!vapid, publicKey: vapid?.publicKey || null };
  }
  const endpoint = path === '/push/subscribe' ? body.subscription?.endpoint : body.endpoint;
  const _id = endpointId(endpoint);
  const scope = { _id, companyId: user.companyId, userId: user.id, sessionId: session._id };
  if (path === '/push/status') return { enabled: Boolean(await collection.findOne(scope, { projection: { _id: 1 } })) };
  if (path === '/push/unsubscribe') {
    await collection.deleteOne(scope);
    return { enabled: false };
  }
  if (path === '/push/test') {
    const subscription = await collection.findOne(scope);
    if (!subscription) throw new ApiError(404, 'Enable push notifications on this device first.');
    try {
      await send(subscription, { id: 'test-' + Date.now(), title: 'Founder OS', body: 'Push notifications are working on this device.', link: '/notifications', mode: session.mode === 'web' ? 'web' : 'pwa' });
      return { accepted: true };
    } catch {
      throw new ApiError(502, 'The browser push service did not accept the notification. Try enabling notifications again.');
    }
  }
  if (path === '/push/subscribe') {
    if (!vapidDetails()) throw new ApiError(503, 'Push notifications are not configured.');
    const { keys } = body.subscription;
    if (!validKey(keys?.p256dh, 65) || !validKey(keys?.auth, 16) || Buffer.from(keys.p256dh, 'base64url')[0] !== 4) {
      throw new ApiError(422, 'Invalid browser push keys.');
    }
    await collection.updateOne({ _id }, { $set: { companyId: scope.companyId, userId: scope.userId, sessionId: scope.sessionId, value: { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }, expiresAt: session.absoluteExpiresAt || session.expiresAt } }, { upsert: true });
    return { enabled: true };
  }
  throw new ApiError(404, 'Push endpoint not found.');
}

function pushMessage(notification) {
  const actor = notification.actorName || 'Founder OS';
  const action = notification.title || 'CRM update';
  const title = action.startsWith(actor + ' ') || action.startsWith(actor + ':') ? action : actor + ': ' + action;
  return { title: title.slice(0, 160), body: String(notification.body || '').slice(0, 500) };
}

export async function deliverWorkspacePush(state, companyId, notifications) {
  if (!vapidDetails() || !notifications.length) return;
  const recipients = new Map();
  for (const notification of notifications) {
    if (notification.companyId !== companyId) continue;
    const byLink = recipients.get(notification.userId) || new Map();
    const link = notification.link || '/notifications';
    const entries = byLink.get(link) || [];
    entries.push(notification);
    byLink.set(link, entries);
    recipients.set(notification.userId, byLink);
  }
  if (!recipients.size) return;
  const db = getDb();
  const subscriptions = await db.collection('crm_push_subscriptions').find({
    companyId, userId: { $in: [...recipients.keys()] }, expiresAt: { $gt: new Date() },
  }).toArray();
  if (!subscriptions.length) return;
  const sessions = await db.collection('crm_sessions').find({
    _id: { $in: subscriptions.map((subscription) => subscription.sessionId) }, expiresAt: { $gt: new Date() },
  }).toArray();
  const activeSessions = new Map(sessions.map((session) => [session._id, session]));
  await Promise.allSettled(subscriptions.map(async (subscription) => {
    const user = state.users.find((member) => member.id === subscription.userId && member.status === 'active' && !member.mustChangePassword);
    const session = activeSessions.get(subscription.sessionId);
    if (!user || !session || session.companyId !== companyId || session.userId !== user.id ||
        session.credential !== digest(state.passwords[user.id] || '')) return;
    await Promise.all([...recipients.get(user.id)].map(async ([link, messages]) => {
      const details = messages.map(pushMessage);
      const actors = new Set(messages.map((message) => message.actorName || 'Founder OS'));
      const payload = details.length === 1 ? details[0] : {
        title: (actors.size === 1 ? [...actors][0] + ': ' : '') + messages.length + ' new CRM updates',
        body: details.map(({ title, body }) => body ? title + ' - ' + body : title).join('\n').slice(0, 650),
      };
      await send(subscription, { id: messages[0].id, ...payload, link, mode: session.mode === 'web' ? 'web' : 'pwa' })
        .catch((error) => console.warn('Web push failed', { code: error.statusCode || error.code || error.name }));
    }));
  }));
}
