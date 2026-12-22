import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { NextResponse } from 'next/server';
import { ApiError } from '@/mock';

const deriveKey = promisify(scrypt);
const scryptOptions = { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };
const sessionLifetime = 7 * 24 * 60 * 60;
const webIdleMs = 60 * 60 * 1000;
const maxActivityDelayMs = 15_000;
export const digest = (value) => createHash('sha256').update(value).digest('hex');
export const crmId = (prefix = 'id') => `${prefix}_${randomBytes(16).toString('hex')}`;

export function emailAddress(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(422, 'Enter a valid email address.');
  }
  return email;
}

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 256) {
    throw new ApiError(422, 'Use a password of at least 8 characters and at most 256 bytes.');
  }
  const salt = randomBytes(16).toString('hex');
  const hash = await deriveKey(password, salt, 64, scryptOptions);
  return `scrypt:${salt}:${hash.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || Buffer.byteLength(password) > 256) return false;
  const validHash = typeof stored === 'string' && /^scrypt:[\da-f]{32}:[\da-f]{128}$/.test(stored);
  const [, salt, hex] = validHash ? stored.split(':') : ['', '0'.repeat(32), '0'.repeat(128)];
  const actual = await deriveKey(password, salt, 64, scryptOptions);
  return timingSafeEqual(actual, Buffer.from(hex, 'hex')) && validHash;
}

export function crmOrigin(request) {
  const publicUrl = process.env.CRM_PUBLIC_URL?.trim();
  if (publicUrl && process.env.NODE_ENV !== 'development') {
    const url = new URL(publicUrl);
    if (!['http:', 'https:'].includes(url.protocol) || (process.env.VERCEL === '1' && url.protocol !== 'https:')) {
      throw new Error('CRM_PUBLIC_URL must be a valid HTTP or HTTPS URL (HTTPS on Vercel).');
    }
    return url.origin;
  }
  const protocol = process.env.VERCEL === '1' ? 'https:' : request.nextUrl.protocol;
  const host = request.headers.get('host') || request.nextUrl.host;
  return new URL(`${protocol}//${host}`).origin;
}

function sessionMode(request) {
  return request.headers.get('x-founder-client') === 'pwa' ? 'pwa' : 'web';
}

function cookieName(request) {
  const prefix = crmOrigin(request).startsWith('https:') ? '__Host-' : '';
  return prefix + (sessionMode(request) === 'pwa' ? 'founder_session' : 'founder_web_session');
}

export function sessionScope(request, token) {
  return { _id: token, mode: sessionMode(request) === 'web' ? 'web' : { $in: ['pwa', null] } };
}

export async function webSessionStatus(sessions, session, activityDelay) {
  if (session.mode !== 'web') return { remainingMs: null };
  const now = Date.now();
  let current = session;
  if (activityDelay !== undefined) {
    if (!Number.isInteger(activityDelay) || activityDelay < 0 || activityDelay > maxActivityDelayMs) {
      throw new ApiError(422, 'Invalid activity timestamp.');
    }
    const expiresAt = new Date(Math.min(now - activityDelay + webIdleMs, session.absoluteExpiresAt.getTime()));
    current = await sessions.findOneAndUpdate(
      { _id: session._id, mode: 'web', expiresAt: { $gt: new Date(now) } },
      { $max: { expiresAt } },
      { returnDocument: 'after', projection: { expiresAt: 1 } },
    );
  }
  if (!current || current.expiresAt.getTime() <= now) {
    throw new ApiError(401, 'Session expired. Please sign in again.');
  }
  return { remainingMs: current.expiresAt.getTime() - now };
}

export function sessionToken(request) {
  const token = request.cookies.get(cookieName(request))?.value;
  return token && /^[\da-f]{64}$/.test(token) ? digest(token) : null;
}

export async function issueSession(request, sessions, user, credential, data, previous) {
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  const mode = sessionMode(request);
  const absoluteExpiresAt = new Date(now + sessionLifetime * 1000);
  const expiry = mode === 'web' ? { absoluteExpiresAt, expiresAt: new Date(now + webIdleMs) } : { expiresAt: absoluteExpiresAt };
  await sessions.insertOne({
    _id: digest(token), companyId: user.companyId, userId: user.id,
    credential: digest(credential), mode, ...expiry,
  });
  if (previous) await sessions.deleteOne(sessionScope(request, previous));
  return sessionResponse(request, data, token, sessionLifetime);
}

export function sessionResponse(request, data, token = '', maxAge = 0) {
  const response = NextResponse.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
  const name = cookieName(request);
  response.cookies.set(name, token, {
    httpOnly: true, secure: name.startsWith('__Host-'), sameSite: 'lax', path: '/', maxAge,
  });
  return response;
}

export async function rateLimit(request, collection, action, maximum, seconds, shared = false) {
  const address = shared ? 'shared' : request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const windowMs = seconds * 1000;
  const bucket = Math.floor(Date.now() / windowMs);
  const key = digest(`${action}:${address}:${bucket}`);
  const record = await collection.findOneAndUpdate(
    { _id: key },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowMs) } },
    { upsert: true, returnDocument: 'after' },
  );
  if (record.count > maximum) throw new ApiError(429, 'Too many attempts. Please try again later.');
}
