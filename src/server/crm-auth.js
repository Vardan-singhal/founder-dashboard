import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { NextResponse } from 'next/server';
import { ApiError } from '@/mock';

const deriveKey = promisify(scrypt);
const scryptOptions = { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };
const sessionLifetime = 7 * 24 * 60 * 60;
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
  const protocol = process.env.VERCEL === '1' ? 'https:' : request.nextUrl.protocol;
  const host = request.headers.get('host') || request.nextUrl.host;
  return new URL(`${protocol}//${host}`).origin;
}

function cookieName(request) {
  return crmOrigin(request).startsWith('https:') ? '__Host-founder_session' : 'founder_session';
}

export function sessionToken(request) {
  const token = request.cookies.get(cookieName(request))?.value;
  return token && /^[\da-f]{64}$/.test(token) ? digest(token) : null;
}

export async function issueSession(request, sessions, user, credential, data, previous) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + sessionLifetime * 1000);
  await sessions.insertOne({
    _id: digest(token), companyId: user.companyId, userId: user.id,
    credential: digest(credential), expiresAt,
  });
  if (previous) await sessions.deleteOne({ _id: previous });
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
