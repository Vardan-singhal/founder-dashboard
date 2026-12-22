import { createHash, createPublicKey, randomBytes, randomInt, verify } from 'node:crypto';
import { BSON } from 'mongodb';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { getDb } from '@/db';
import { ApiError, executeRoute } from '@/mock';
import { inTeam } from '@/mock/handlers.core';
import { distanceMeters } from '@/lib/rules';
import { crmId, digest, rateLimit } from './crm-auth';
import { deliverWorkspacePush } from './web-push';
import { consentVersion, inWorkWindow, judge, locationKinds, officeCode, officeNetwork, otpDigest, policy, safePosition, statuses, validOfficeCode, validOtp, windowEnds } from './location-policy.mjs';
import { playIntegrity, sendVisitCode } from './location-providers.mjs';

const fail = (status, message) => { throw new ApiError(status, message); };
const idValid = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id);
const bounded = (value, size) => typeof value === 'string' && value.length > 0 && value.length <= size;
const visitRoute = /^\/visits\/([^/]+)\/(check-in|check-out)$/;
const shiftRoutes = { '/tracking/shift/start': 'office-in', '/tracking/shift/end': 'shift-out', '/tracking/pings': 'ping' };

export function locationRoute(path, method) {
  return path.startsWith('/location/') || (method === 'POST' && (Object.hasOwn(shiftRoutes, path) || visitRoute.test(path) || path === '/tracking/consent')) ||
    (method === 'GET' && ['/tracking/shift/current', '/tracking/team', '/tracking/history'].includes(path));
}

export function pruneWorkspaceLocation(state, companyId, now = new Date()) {
  const configured = Number(state.workspaceConfig[companyId]?.settings?.retentionDays) || 60;
  const days = Math.min(configured, policy().retentionDays);
  const cutoff = now.getTime() - Math.max(1, days) * 86400000;
  state.pings = state.pings.filter((ping) => ping.companyId !== companyId || Date.parse(ping.at) >= cutoff);
  for (const visit of state.visits) {
    if (visit.companyId !== companyId) continue;
    if (visit.checkIn && Date.parse(visit.checkIn.at) < cutoff) {
      for (const key of ['lat', 'lng', 'accuracy', 'distanceM', 'locationReportId']) delete visit.checkIn[key];
    }
    if (visit.checkOut && Date.parse(visit.checkOut.at) < cutoff) delete visit.checkOut.photoUrl;
  }
  for (const shift of state.shifts) {
    if (shift.companyId === companyId && shift.status === 'active' && (!shift.trackingUntil || Date.parse(shift.trackingUntil) <= now.getTime())) {
      shift.status = 'ended';
      shift.endedAt = shift.trackingUntil || now.toISOString();
    }
  }
}

export async function setupLocationIndexes(db) {
  await Promise.all([
    ...['crm_location_challenges', 'crm_location_otps', 'crm_location_audit', 'crm_location_selfies'].map((name) => db.collection(name).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })),
    db.collection('crm_location_audit').createIndex({ companyId: 1, employeeId: 1, at: -1 }),
    db.collection('crm_location_audit').createIndex({ companyId: 1, shiftId: 1, at: -1 }),
    db.collection('crm_location_devices').createIndex({ companyId: 1 }),
  ]);
}

export async function deleteLocationData(db, companyId, session) {
  for (const name of ['crm_location_challenges', 'crm_location_otps', 'crm_location_audit', 'crm_location_selfies', 'crm_location_devices']) {
    await db.collection(name).deleteMany({ companyId }, { session });
  }
}

function employeeVisit(state, user, id) {
  if (!idValid(id)) fail(422, 'Invalid visit ID.');
  const visit = state.visits.find((v) => v.companyId === user.companyId && v.id === id && v.employeeId === user.id);
  if (!visit) fail(404, 'The visit is not assigned to you.');
  return visit;
}

function canReview(state, user, id) {
  return user.role === 'owner' || (user.role === 'manager' && state.users.some((u) => u.companyId === user.companyId && u.id === id && u.reportingManagerId === user.id && inTeam(state, user, id)));
}

function requireStaff(state, user, kind) {
  if (user.role === 'owner') fail(403, 'Staff accounts submit location reports.');
  const permissions = state.workspaceConfig[user.companyId]?.permissions?.[user.role];
  if (kind.startsWith('visit') && !permissions?.visits?.edit) fail(403, 'Visit editing is unavailable.');
  if (['ping', 'office-in', 'shift-out'].includes(kind) && !permissions?.tracking?.view) fail(403, 'Tracking is unavailable.');
}

function captureJpeg(value) {
  if (!bounded(value, 650000) || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) fail(422, 'Capture a selfie with the camera.');
  const bytes = Buffer.from(value.slice(23), 'base64');
  if (bytes.length < 100 || bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) fail(422, 'Invalid camera image.');
  return bytes;
}

function decodeAndroid(body) {
  if (!bounded(body.payload, 12000) || !/^[A-Za-z0-9_-]+$/.test(body.payload) || !bounded(body.signature, 192)) fail(422, 'Missing Android report signature.');
  let payload;
  const bytes = Buffer.from(body.payload, 'base64url');
  try { payload = JSON.parse(bytes.toString('utf8')); } catch { fail(422, 'Invalid Android report.'); }
  if (!payload || Array.isArray(payload) || typeof payload !== 'object') fail(422, 'Invalid Android report.');
  return { payload, bytes };
}

function androidKey(encoded) {
  if (!bounded(encoded, 200) || !/^[A-Za-z0-9_-]+$/.test(encoded)) fail(422, 'Invalid device public key.');
  let key;
  try { key = createPublicKey({ key: Buffer.from(encoded, 'base64url'), format: 'der', type: 'spki' }); } catch { fail(422, 'Invalid device public key.'); }
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails.namedCurve !== 'prime256v1') fail(422, 'Expected a P-256 device key.');
  return key;
}

async function attest(body, bytes, challenge, now) {
  if (!bounded(body.integrityToken, 16000)) return null;
  const hash = createHash('sha256').update(bytes).digest('base64url');
  return playIntegrity(body.integrityToken, hash, challenge.createdAt.getTime(), now.getTime()).catch(() => null);
}

function anomalies(recent, point, now, interval, config, shiftStart) {
  const reasons = [];
  const last = recent[0];
  const from = last ? last.at : shiftStart && new Date(shiftStart);
  const seconds = from ? (now - from) / 1000 : 0;
  if (seconds > interval * 60 * 2.5) reasons.push('Tracking gap');
  if (!last || !point || !seconds) return reasons;
  const distance = distanceMeters(last.lat, last.lng, point.lat, point.lng);
  if (distance / Math.max(seconds, 1) * 3.6 > config.speed) reasons.push('Impossible speed');
  if (distance >= config.jump && seconds <= interval * 60 * 2) reasons.push('Large location jump');
  if (recent.length >= 3 && recent.slice(0, 3).every((previous) => previous.lat === point.lat && previous.lng === point.lng)) reasons.push('Exact repeated coordinates');
  return reasons;
}

export async function locationRequest({ request, state, user, session, limits, path, body, query }) {
  const db = getDb();
  const audit = db.collection('crm_location_audit');
  const selfies = db.collection('crm_location_selfies');
  const devices = db.collection('crm_location_devices');
  const challenges = db.collection('crm_location_challenges');
  const otps = db.collection('crm_location_otps');
  const companyId = user.companyId, employeeId = user.id, deviceId = companyId + ':' + employeeId;
  const now = new Date();
  const config = policy();
  const settings = state.workspaceConfig[companyId]?.settings || {};
  const interval = settings.trackingIntervalMin || 5;
  const retention = Math.min(config.retentionDays, Number(settings.retentionDays) > 0 ? Number(settings.retentionDays) : config.retentionDays);
  const expiresAt = new Date(now.getTime() + retention * 86400000);
  const method = request.method;
  const event = (data) => ({ _id: crmId('loc'), companyId, employeeId, actorId: user.id, at: now, expiresAt, ...data });
  await rateLimit(request, limits, 'location:' + companyId + ':' + employeeId, 120, 60, true);

  if (method === 'GET' && path === '/location/config') {
    return { consentVersion, accuracy: config.accuracy, fixAgeMs: config.fixAge, timezone: config.timezone, start: config.start, end: config.end,
      windowEndsAt: windowEnds(now, config), serverAt: now, intervalMin: interval, retentionDays: retention };
  }

  const reviewPath = path.match(/^\/location\/audit\/([^/]+)\/(selfie|review)$/);
  if ((path === '/location/audit' && method === 'GET') || reviewPath || path === '/location/device/reset') {
    if (!['owner', 'manager'].includes(user.role)) fail(403, 'Only owners and managers can review locations.');
    if (path === '/location/device/reset' && method === 'POST') {
      if (!idValid(body.employeeId) || !canReview(state, user, body.employeeId) || !state.users.some((u) => u.id === body.employeeId && u.companyId === companyId && u.role === 'employee')) fail(404, 'Employee not found.');
      const target = companyId + ':' + body.employeeId;
      const reason = typeof body.reason === 'string' && body.reason.trim().slice(0, 300);
      if (!reason) fail(422, 'Enter a reset reason.');
      await db.client.withSession((txn) => txn.withTransaction(async () => {
        const options = { session: txn };
        const workspaces = db.collection('crm_workspaces');
        const live = await workspaces.findOne({ _id: companyId }, options);
        const reviewer = live?.state.users.find((member) => member.id === user.id && member.status === 'active');
        if (!reviewer || !canReview(live.state, reviewer, body.employeeId)) fail(403, 'Employee is outside your team.');
        await workspaces.updateOne({ _id: companyId }, { $inc: { revision: 1 } }, options);
        await devices.updateOne({ _id: target }, { $set: { companyId, employeeId: body.employeeId, resetAt: new Date() }, $unset: { publicKey: '' } }, { session: txn, upsert: true });
        await audit.insertOne(event({ type: 'device-reset', employeeId: body.employeeId, reasons: [reason] }), { session: txn });
      }));
      return { ok: true };
    }
    if (reviewPath && /^[a-zA-Z0-9_:-]{1,300}$/.test(reviewPath[1])) {
      const record = await audit.findOne({ _id: reviewPath[1], companyId, type: 'report', expiresAt: { $gt: now } });
      if (!record || !canReview(state, user, record.employeeId)) fail(404, 'Location report not found.');
      if (reviewPath[2] === 'selfie' && method === 'GET') {
        const image = await selfies.findOne({ _id: record._id, companyId, expiresAt: { $gt: now } });
        if (!image) fail(404, 'Selfie unavailable.');
        return new Response(Buffer.from(image.bytes.buffer), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
      }
      if (reviewPath[2] === 'review' && method === 'POST') {
        const reason = typeof body.reason === 'string' && body.reason.trim().slice(0, 300);
        if (!reason || !['acknowledged', ...statuses].includes(body.decision)) fail(422, 'Select a review decision and enter a reason.');
        await audit.insertOne(event({ type: 'review', employeeId: record.employeeId, reportId: record._id, decision: body.decision, reasons: [reason] }));
        return { ok: true };
      }
    }
    if (path !== '/location/audit' || method !== 'GET') fail(404, 'Location route not found.');
    const filter = { companyId, expiresAt: { $gt: now } };
    const members = state.users.filter((u) => u.companyId === companyId && u.role !== 'owner' && canReview(state, user, u.id)).map((u) => ({ id: u.id, name: u.name, role: u.role }));
    if (query.employeeId && !idValid(query.employeeId)) fail(422, 'Invalid employee filter.');
    if (query.status && !statuses.includes(query.status)) fail(422, 'Invalid verification status.');
    if (query.employeeId && !canReview(state, user, query.employeeId)) fail(403, 'Employee is outside your team.');
    if (query.employeeId) filter.employeeId = query.employeeId;
    else if (user.role === 'manager') filter.employeeId = { $in: members.map((member) => member.id) };
    // A stopped device cannot submit its own gap report. Create one per missing interval series on review.
    const gapCandidates = state.shifts.filter((entry) => entry.companyId === companyId && entry.trackingUntil &&
      canReview(state, user, entry.userId) && (!query.employeeId || entry.userId === query.employeeId) &&
      (entry.status === 'active' || (now - new Date(entry.endedAt) < 86400000)))
      .slice(0, 100);
    if (gapCandidates.length) {
      const latestPings = await audit.aggregate([
        { $match: { companyId, shiftId: { $in: gapCandidates.map((shift) => shift.id) }, type: 'report', kind: 'ping', position: { $exists: true } } },
        { $group: { _id: '$shiftId', latest: { $max: '$at' } } },
      ]).toArray();
      const lastByShift = new Map(latestPings.map(({ _id, latest }) => [_id, latest]));
      const gaps = gapCandidates.flatMap((shift) => {
        const lastAt = lastByShift.get(shift.id) || new Date(shift.startedAt);
        const ended = Math.min(now.getTime(), Date.parse(shift.endedAt || shift.trackingUntil));
        if (!(ended - lastAt.getTime() > interval * 60000 * 2.5)) return [];
        return [event({ _id: 'gap:' + shift.id + ':' + lastAt.getTime(), type: 'report', platform: 'server', kind: 'ping',
          employeeId: shift.userId, actorId: null, shiftId: shift.id, status: 'suspicious', reasons: ['Tracking gap'] })];
      });
      if (gaps.length) {
        try { await audit.insertMany(gaps, { ordered: false }); }
        catch (error) { if (!error.writeErrors?.length || error.writeErrors.some((entry) => entry.code !== 11000)) throw error; }
      }
    }
    const status = statuses.includes(query.status) ? query.status : null;
    if (status) filter.status = status;
    if (query.before) {
      const before = new Date(query.before);
      if (!Number.isFinite(before.getTime())) fail(422, 'Invalid date filter.');
      filter.at = { $lt: before };
    }
    const records = await audit.find(filter).sort({ at: -1, _id: -1 }).limit(100).toArray();
    const ids = records.filter((record) => record.type === 'report').map((record) => record._id);
    const reviews = await audit.find({ companyId, type: 'review', reportId: { $in: ids }, expiresAt: { $gt: now } }).sort({ at: 1 }).toArray();
    const latest = new Map(reviews.map((review) => [review.reportId, review]));
    return { records: records.map((record) => ({ ...record, review: latest.get(record._id) })), members };
  }

  if (method === 'GET' && path === '/location/office-qr') {
    if (user.role !== 'owner') fail(403, 'Only the owner can display the office QR.');
    if (!officeNetwork(request.headers)) fail(403, 'Open the office display from its configured network.');
    const code = officeCode(companyId, now, process.env.LOCATION_OFFICE_QR_SECRET);
    if (!code) fail(503, 'Office QR signing is not configured.');
    return { code, image: await QRCode.toDataURL(code, { width: 320, margin: 2 }), refreshInMs: 30000 - now.getTime() % 30000 };
  }

  if (method === 'GET' && path === '/location/my-visits') {
    requireStaff(state, user, 'visit-in');
    return state.visits.filter((v) => v.companyId === companyId && v.employeeId === employeeId && ['planned', 'on_the_way', 'arrived'].includes(v.status))
      .slice(0, 100).map(({ id, purpose, scheduledAt, status }) => ({ id, purpose, scheduledAt, status }));
  }

  if (method === 'POST' && ['/tracking/consent', '/location/consent'].includes(path)) {
    if (user.role === 'owner' || body.version !== consentVersion) fail(422, 'Review and accept the current location consent.');
    return db.client.withSession((txn) => txn.withTransaction(async () => {
      const current = await db.collection('crm_workspaces').findOne({ _id: companyId }, { session: txn });
      const staff = current?.state.users.find((member) => member.id === employeeId && member.status === 'active');
      if (!staff) fail(401, 'Staff session expired.');
      const result = executeRoute(current.state, 'POST', '/tracking/consent', { user: staff, makeId: crmId }).result;
      staff.locationConsentVersion = consentVersion;
      await db.collection('crm_workspaces').updateOne({ _id: companyId, revision: current.revision }, { $set: { state: current.state }, $inc: { revision: 1 } }, { session: txn });
      return { ...result, locationConsentVersion: consentVersion };
    }));
  }

  if (method === 'GET' && ['/tracking/team', '/tracking/history'].includes(path)) {
    if (query.date && !Number.isFinite(Date.parse(query.date))) fail(422, 'Invalid tracking date.');
    return executeRoute(state, 'GET', path, { user, query, makeId: crmId }).result;
  }

  if (method === 'GET' && path === '/tracking/shift/current') {
    const result = executeRoute(state, 'GET', path, { user, query, makeId: crmId }).result;
    if (result.shift && (!result.shift.trackingUntil || new Date(result.shift.trackingUntil) <= now)) result.shift = null;
    return { ...result, intervalMin: interval, retentionDays: retention, serverAt: now };
  }

  if (method !== 'POST') fail(404, 'Location route not found.');
  if (path === '/location/challenge') {
    if (!locationKinds.includes(body.kind)) fail(422, 'Invalid location action.');
    requireStaff(state, user, body.kind);
    if (body.kind === 'bind' && user.role !== 'employee') fail(403, 'Only employees may bind Android devices.');
    if (body.kind.startsWith('visit')) employeeVisit(state, user, body.visitId);
    const token = randomBytes(32).toString('base64url');
    await challenges.insertOne({ _id: digest(token), companyId, employeeId, sessionId: session._id, kind: body.kind,
      visitId: body.kind.startsWith('visit') ? body.visitId : null, createdAt: now, expiresAt: new Date(now.getTime() + 60000) });
    return { challenge: token, expiresIn: 60 };
  }

  if (path === '/location/visit-otp') {
    requireStaff(state, user, 'visit-in');
    const visit = employeeVisit(state, user, body.visitId);
    if (user.locationConsentVersion !== consentVersion || !inWorkWindow(now, config) || !['planned', 'on_the_way'].includes(visit.status)) fail(409, 'Visit codes are available during the working window after consent.');
    const client = state.clients.find((c) => c.id === visit.clientId && c.companyId === companyId);
    const phone = client?.phone?.replace(/[\s().-]/g, '').replace(/^00/, '+');
    if (!phone || !/^\+[1-9]\d{7,14}$/.test(phone)) fail(422, 'Set the registered client phone number in international format.');
    const secret = process.env.LOCATION_OTP_SECRET;
    if (!secret || secret.length < 32) fail(503, 'SMS verification is not configured.');
    await rateLimit(request, limits, 'visit-otp:' + companyId + ':' + visit.id, 3, 900, true);
    const id = companyId + ':' + visit.id + ':' + employeeId;
    const code = randomInt(0, 1000000).toString().padStart(6, '0');
    const entry = { companyId, employeeId, clientId: client.id, phoneHash: digest(phone), hash: otpDigest(secret, id, code), attempts: 0, sent: false, expiresAt: new Date(now.getTime() + 300000) };
    try {
      await otps.updateOne({ _id: id, $or: [{ createdAt: { $lte: new Date(now.getTime() - 60000) } }, { createdAt: { $exists: false } }] }, { $set: { ...entry, createdAt: now }, $unset: { usedAt: '' } }, { upsert: true });
    } catch (error) {
      if (error.code === 11000) fail(429, 'Wait one minute before requesting another code.');
      throw error;
    }
    try { await sendVisitCode(phone, code); }
    catch { fail(503, 'The SMS provider could not send a verification code.'); }
    await otps.updateOne({ _id: id, hash: entry.hash }, { $set: { sent: true } });
    return { sent: true, expiresIn: 300 };
  }

  let kind = shiftRoutes[path];
  const visitMatch = path.match(visitRoute);
  if (visitMatch) kind = visitMatch[2] === 'check-in' ? 'visit-in' : 'visit-out';
  if (!kind && path !== '/location/android') fail(404, 'Location route not found.');
  let payload = body, bytes, challenge, position, selfie, visit;
  const android = path === '/location/android';
  const action = android ? 'android' : 'browser';
  try {
    if (android) {
      ({ payload, bytes } = decodeAndroid(body));
      kind = payload.kind;
      if (user.role !== 'employee' || !locationKinds.includes(kind)) fail(403, 'Invalid Android location action.');
    }
    requireStaff(state, user, kind);
    if (user.locationConsentVersion !== consentVersion && kind !== 'shift-out') fail(422, 'Accept the current location consent before proceeding.');
    const visitId = android ? payload.visitId : visitMatch?.[1];
    if (kind.startsWith('visit')) visit = employeeVisit(state, user, visitId);
    if (!bounded(payload.challenge, 64)) fail(409, 'A fresh one-time location challenge is required.');
    challenge = await challenges.findOneAndDelete({
      _id: digest(payload.challenge), companyId, employeeId, sessionId: session._id, kind, visitId: visit?.id || null, expiresAt: { $gt: now },
    });
    if (!challenge) fail(409, 'The location challenge expired or was already used.');
    if (!idValid(payload.reportId)) fail(422, 'Invalid location report ID.');

    const offline = payload.offline === true || (!android && body.offlineQueued === true);
    const reportKey = 'report:' + companyId + ':' + employeeId + ':' + payload.reportId;
    if (await audit.findOne({ _id: reportKey }, { projection: { _id: 1 } })) fail(409, 'This location report was already used.');
    const device = android ? await devices.findOne({ _id: deviceId }) : null;
    let integrity = false;
    if (android) {
      const publicKey = kind === 'bind' ? payload.publicKey : device?.publicKey;
      if (!publicKey) fail(403, 'Register this Android device first.');
      if (device?.resetAt && challenge.createdAt < device.resetAt) fail(409, 'Request a new challenge after the device reset.');
      if (!verify('sha256', bytes, androidKey(publicKey), Buffer.from(body.signature, 'base64url'))) fail(403, 'Invalid Android signature.');
      if (payload.mock === true) fail(422, 'Mock location reported.');
      if (!offline) {
        integrity = await attest(body, bytes, challenge, now);
        if (integrity === false) fail(403, 'Play Integrity rejected this Android report.');
      }
      if (kind === 'bind') {
        if (!integrity) fail(503, 'Play Integrity is required to register an Android device.');
        await db.client.withSession((txn) => txn.withTransaction(async () => {
          const options = { session: txn };
          const workspaces = db.collection('crm_workspaces');
          const workspace = await workspaces.findOne({ _id: companyId }, options);
          const staff = workspace?.state.users.find((member) => member.id === employeeId && member.status === 'active' && member.role === 'employee');
          if (!staff || staff.locationConsentVersion !== consentVersion || digest(workspace.state.passwords[employeeId] || '') !== session.credential) fail(401, 'Staff session expired.');
          const record = await devices.findOne({ _id: deviceId }, options);
          if (record?.publicKey && record.publicKey !== publicKey) fail(409, 'A device is already registered. Ask your manager to reset it.');
          if (record?.resetAt && challenge.createdAt < record.resetAt) fail(409, 'Request a new binding challenge.');
          await devices.updateOne({ _id: deviceId }, { $set: { companyId, employeeId, publicKey, boundAt: now } }, { session: txn, upsert: true });
          await audit.insertOne(event({ _id: reportKey, type: 'device-bound' }), options);
          await workspaces.updateOne({ _id: companyId }, { $inc: { revision: 1 } }, options);
        }));
        return { bound: true };
      }
    }

    const captured = offline ? new Date(payload.capturedAt || body.at) : now;
    if (!Number.isFinite(captured.getTime()) || captured > now || now - captured > 86400000) fail(422, 'Offline report timestamp is outside its sync window.');
    if (!['shift-out', 'visit-out'].includes(kind) && !inWorkWindow(captured, config)) fail(422, 'Location recording is outside working hours.');
    const input = body.pings?.length === 1 && !android ? body.pings[0] : payload;
    if (['shift-out', 'visit-out'].includes(kind) && (input.lat != null || input.lng != null)) fail(422, 'Checkout does not collect a location.');
    if (input.lat != null || input.lng != null || kind === 'ping' || android && ['office-in', 'visit-in'].includes(kind)) {
      position = safePosition(input);
      if (!position) fail(422, 'Invalid latitude, longitude or accuracy.');
    }
    if (['office-in', 'visit-in'].includes(kind)) {
      selfie = captureJpeg(body.selfie);
      if (android && payload.selfieHash !== digest(selfie)) fail(422, 'Camera image did not match the signed report.');
      try {
        selfie = await sharp(selfie, { limitInputPixels: 4_000_000 }).rotate().resize(640, 640, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
      } catch { fail(422, 'The captured selfie could not be decoded.'); }
    }
    const office = kind === 'office-in' && !offline && officeNetwork(request.headers) && validOfficeCode(companyId, payload.officeCode, now, process.env.LOCATION_OFFICE_QR_SECRET);
    if (kind === 'office-in' && payload.officeCode && !office) fail(422, 'Office network or QR is invalid or expired.');
    if (android && kind !== 'bind' && payload.mock !== false) fail(422, 'Android mock-location state is missing.');
    const currentShift = state.shifts.find((s) => s.userId === employeeId && s.status === 'active');
    if (kind === 'ping' && android && !offline && payload.shiftId !== currentShift?.id) fail(409, 'The checked-in shift changed.');
    if (kind === 'ping' && !offline && (!currentShift?.trackingUntil || new Date(currentShift.trackingUntil) <= now)) fail(409, 'Check in before sending a location.');
    if (kind === 'ping' && offline && (!android || !idValid(payload.shiftId))) fail(422, 'Offline positions must identify a signed Android shift.');
    const distanceM = visit && kind === 'visit-in' && position && Number.isFinite(visit.lat) && Number.isFinite(visit.lng) ? distanceMeters(position.lat, position.lng, visit.lat, visit.lng) : null;
    const radius = settings.visitRadiusM || 150;
    let otp = false;
    if (kind === 'visit-in' && payload.otp && !offline) {
      const secret = process.env.LOCATION_OTP_SECRET;
      if (!secret || secret.length < 32) fail(503, 'SMS verification is not configured.');
      const id = companyId + ':' + visit.id + ':' + employeeId;
      const currentClient = state.clients.find((client) => client.id === visit.clientId && client.companyId === companyId);
      const phone = currentClient?.phone?.replace(/[\s().-]/g, '').replace(/^00/, '+');
      const entry = await otps.findOneAndUpdate({ _id: id, clientId: visit.clientId, phoneHash: phone && digest(phone), sent: true, attempts: { $lt: 5 }, usedAt: { $exists: false }, expiresAt: { $gt: now } },
        { $inc: { attempts: 1 } }, { returnDocument: 'after' });
      if (!validOtp(entry, payload.otp, secret, now)) fail(422, 'The client code is incorrect, expired, or out of attempts.');
      otp = { id, hash: entry.hash };
    }

    const cutoff = kind === 'office-in' ? windowEnds(now, config) : null;
    if (kind === 'office-in' && (offline || !cutoff)) fail(422, 'Start a shift online during working hours.');
    const result = await db.client.withSession((txn) => txn.withTransaction(async () => {
      const options = { session: txn };
      const workspaces = db.collection('crm_workspaces');
      const workspace = await workspaces.findOne({ _id: companyId }, options);
      const live = workspace?.state;
      const staff = live?.users.find((member) => member.id === employeeId && member.status === 'active');
      if (!staff || (kind !== 'shift-out' && staff.locationConsentVersion !== consentVersion) || digest(live.passwords[employeeId] || '') !== session.credential ||
          !await db.collection('crm_sessions').findOne({ _id: session._id, expiresAt: { $gt: new Date() } }, options)) fail(401, 'Staff session expired.');
      requireStaff(live, staff, kind);
      if (android && !(await devices.findOne({ _id: deviceId, publicKey: device.publicKey, boundAt: device.boundAt }, options))) fail(403, 'Device registration changed.');
      if (visit) {
        const registered = employeeVisit(live, staff, visit.id);
        if (registered.clientId !== visit.clientId || registered.lat !== visit.lat || registered.lng !== visit.lng) fail(409, 'The assigned visit changed. Retry.');
        if (otp) {
          const latestPhone = live.clients.find((client) => client.id === registered.clientId)?.phone?.replace(/[\s().-]/g, '').replace(/^00/, '+');
          const used = await otps.updateOne({ _id: otp.id, hash: otp.hash, phoneHash: latestPhone && digest(latestPhone), usedAt: { $exists: false }, expiresAt: { $gt: new Date() } }, { $set: { usedAt: now } }, options);
          if (!used.modifiedCount) fail(409, 'The client code expired or was already used.');
        }
      }
      for (const shift of live.shifts) {
        if (shift.userId === employeeId && shift.status === 'active' && (!shift.trackingUntil || new Date(shift.trackingUntil) <= now)) {
          shift.status = 'ended';
          shift.endedAt = shift.trackingUntil || now.toISOString();
        }
      }
      const shift = live.shifts.find((entry) => entry.userId === employeeId && (offline ? entry.id === payload.shiftId : entry.status === 'active'));
      if (kind === 'ping' && (!shift || (offline && !shift.trackingUntil) || captured < new Date(shift.startedAt) || captured >= new Date(shift.endedAt || shift.trackingUntil))) fail(409, 'Report is outside its checked-in shift.');
      if (kind === 'office-in' && shift) fail(409, 'A shift is already active.');
      const recent = kind === 'ping' ? await audit.find({ companyId, employeeId, type: 'report', kind: 'ping', shiftId: shift.id, position: { $exists: true } }, options).sort({ at: -1 }).limit(3).toArray() : [];
      const verdict = judge({ platform: action, kind, mock: payload.mock, fixAgeMs: payload.fixAgeMs, offline, position, office, otp,
        integrity, distanceM, radius, reasons: kind === 'ping' && !offline ? anomalies(recent.map((r) => ({ ...r.position, at: r.at })), position, now, interval, config, shift.startedAt) : [] }, config);
      if (verdict.status === 'rejected') fail(422, verdict.reasons[0]);
      const report = event({ _id: reportKey, type: 'report', kind, platform: action, ...verdict, ...(position ? { position } : {}),
        ...(shift ? { shiftId: shift.id } : {}), ...(visit ? { visitId: visit.id } : {}), hasSelfie: !!selfie });
      await audit.insertOne(report, options);
      if (selfie) await selfies.insertOne({ _id: reportKey, companyId, employeeId, bytes: selfie, expiresAt }, options);
      const before = live.notifications.length;
      if ((verdict.status === 'suspicious' || verdict.flags?.length) && kind === 'ping') {
        const recipients = live.users.filter((member) => member.companyId === companyId && member.status === 'active' &&
          canReview(live, member, staff.id));
        for (const recipient of recipients) live.notifications.unshift({ id: crmId('ntf'), companyId, userId: recipient.id, actorName: staff.name,
          createdAt: now.toISOString(), read: false, title: 'Location report needs review', body: (verdict.flags || verdict.reasons).join(', '), link: '/tracking?review=1' });
      }
      const legacyPath = kind.startsWith('visit') ? '/visits/' + visit.id + (kind === 'visit-in' ? '/check-in' : '/check-out') :
        Object.entries(shiftRoutes).find(([, value]) => value === kind)?.[0];
      const note = typeof body.note === 'string' ? body.note.slice(0, 4000) : '';
      const photo = kind === 'visit-out' && typeof body.photoDataUrl === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(body.photoDataUrl) ? body.photoDataUrl : null;
      let data;
      if (kind === 'shift-out' && !shift) data = { endedAt: now.toISOString(), status: 'ended' };
      else if (kind === 'ping' && offline) {
        live.pings.push({ id: crmId('lp'), companyId, userId: employeeId, shiftId: shift.id, ...position, at: now.toISOString(), verification: verdict, expiresAt });
        shift.pingCount = (shift.pingCount || 0) + 1;
        data = { recorded: 1, pingCount: shift.pingCount };
      } else data = executeRoute(live, 'POST', legacyPath, { user: staff, makeId: crmId, body: {
        ...position, at: now.toISOString(), note, photoDataUrl: photo, offlineQueued: offline,
        verification: verdict, trackingUntil: cutoff?.toISOString(), locationReportId: reportKey,
      } }).result;
      pruneWorkspaceLocation(live, companyId, now);
      if (BSON.calculateObjectSize(live) > 14 * 1024 * 1024) fail(413, 'Workspace storage limit reached.');
      await workspaces.updateOne({ _id: companyId, revision: workspace.revision }, { $set: { state: live }, $inc: { revision: 1 } }, options);
      return { data, live, notifications: live.notifications.slice(0, Math.max(0, live.notifications.length - before)) };
    }));
    if (result.notifications.length) await deliverWorkspacePush(result.live, companyId, result.notifications).catch(() => {});
    return result.data;
  } catch (error) {
    const message = error.code === 11000 ? 'This location report was already used.' : error instanceof ApiError ? error.message : 'Location verification service failed.';
    await audit.insertOne(event({ type: 'rejection', kind: locationKinds.includes(kind) ? kind : 'unknown', platform: action, status: 'rejected', reasons: [message], ...(visit ? { visitId: visit.id } : {}) }));
    if (error.code === 11000) fail(409, message);
    throw error;
  }
}
