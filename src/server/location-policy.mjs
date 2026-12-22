import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

export const consentVersion = 1;
export const locationKinds = ['office-in', 'shift-out', 'ping', 'visit-in', 'visit-out', 'bind'];
export const statuses = ['verified', 'suspicious', 'unverified', 'rejected'];

export function policy(env = process.env) {
  const timezone = env.LOCATION_TIME_ZONE || 'Asia/Kolkata';
  const start = env.LOCATION_WORK_START || '09:00';
  const end = env.LOCATION_WORK_END || '18:00';
  const clock = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
  if (!clock.test(start) || !clock.test(end) || start === end) throw new Error('Invalid working hours.');
  const formatter = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const positive = (input, fallback) => Number(input) > 0 && Number.isFinite(Number(input)) ? Number(input) : fallback;
  return { timezone, start, end, formatter, accuracy: positive(env.LOCATION_MAX_ACCURACY_M, 75),
    fixAge: positive(env.LOCATION_MAX_FIX_AGE_MS, 15000), retentionDays: Math.min(365, positive(env.LOCATION_RETENTION_DAYS, 60)),
    speed: positive(env.LOCATION_MAX_SPEED_KMH, 160), jump: positive(env.LOCATION_JUMP_M, 1000) };
}

export function inWorkWindow(now, { formatter, start, end }) {
  const time = formatter.format(now);
  return start < end ? time >= start && time < end : time >= start || time < end;
}

export function windowEnds(now, config) {
  if (!inWorkWindow(now, config)) return null;
  const minute = Math.floor(now.getTime() / 60000) * 60000;
  for (let offset = 1; offset <= 26 * 60; offset++) {
    const tick = new Date(minute + offset * 60000);
    if (!inWorkWindow(tick, config)) return tick;
  }
  return null;
}

export function safePosition(input) {
  const { lat, lng, accuracy } = input;
  if (![lat, lng, accuracy].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || accuracy <= 0 || accuracy > 100000) return null;
  return { lat, lng, accuracy };
}

function mac(secret, input) {
  return createHmac('sha256', secret).update(input).digest('base64url');
}

export function secureEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function officeCode(companyId, now, secret) {
  if (!secret || secret.length < 32) return null;
  const slot = Math.floor(now.getTime() / 30000);
  return slot + '.' + mac(secret, companyId + ':' + slot);
}

export function validOfficeCode(companyId, code, now, secret) {
  const expected = officeCode(companyId, now, secret);
  return expected !== null && secureEqual(expected, code);
}

export function officeNetwork(headers, env = process.env) {
  if (env.VERCEL !== '1') return false;
  const ip = headers.get('x-vercel-forwarded-for')?.trim();
  return !!ip && isIP(ip) !== 0 && (env.LOCATION_OFFICE_PUBLIC_IPS || '').split(',').some((entry) => entry.trim() === ip);
}

export function otpDigest(secret, id, value) { return mac(secret, id + ':' + value); }
export function validOtp(entry, candidate, secret, now) {
  return !!entry && entry.attempts <= 5 && !entry.usedAt && entry.expiresAt > now && /^\d{6}$/.test(candidate || '') &&
    secureEqual(entry.hash, otpDigest(secret, entry._id, candidate));
}

export function judge({ platform, kind, mock, fixAgeMs, offline, position, office, otp, integrity, distanceM, radius, reasons = [] }, config) {
  if (mock === true) return { status: 'rejected', reasons: ['Mock location reported'] };
  if (platform === 'android' && position && (!Number.isInteger(fixAgeMs) || fixAgeMs < 0 || fixAgeMs > config.fixAge)) {
    return { status: 'rejected', reasons: ['Stale Android location fix'] };
  }
  if (platform === 'android' && position && position.accuracy > config.accuracy) {
    return { status: 'rejected', reasons: ['Android location accuracy is below the configured requirement'] };
  }
  if (offline) return { status: 'unverified', reasons: ['Offline report', ...reasons] };
  if (position && position.accuracy > config.accuracy) reasons.push('Poor GPS accuracy');
  if (distanceM != null && distanceM > radius) reasons.push('Outside assigned visit radius');
  if (platform === 'browser' && !office && !otp) {
    return { status: 'unverified', reasons: ['No independent proof of presence', ...reasons], flags: reasons };
  }
  if (reasons.length) return { status: 'suspicious', reasons, flags: reasons };
  if (platform === 'android' && !integrity) return { status: 'unverified', reasons: ['Play Integrity unavailable'] };
  if (kind === 'office-in' && office) return { status: 'verified', reasons: ['Office network and current office QR matched'] };
  if (kind === 'visit-in' && otp && position && distanceM != null) return { status: 'verified', reasons: ['Client OTP and visit radius matched'] };
  if (kind === 'ping' && platform === 'android' && integrity) return { status: 'verified', reasons: ['Registered device signature and Play Integrity matched'] };
  return { status: 'unverified', reasons: [position ? 'No independent proof of presence' : 'No location proof for this action'] };
}
