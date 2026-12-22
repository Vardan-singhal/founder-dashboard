import assert from 'node:assert/strict';
import { randomBytes, randomUUID, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({ resolve(specifier, context, next) {
  if (context.parentURL?.includes('/node_modules/')) return next(specifier, context);
  if (specifier === 'next/server') return next('next/server.js', context);
  if (specifier.startsWith('@/') || specifier.startsWith('.')) {
    const base = specifier.startsWith('@/') ? resolve(root, 'src', specifier.slice(2)) : resolve(dirname(fileURLToPath(context.parentURL)), specifier);
    for (const file of [base, base + '.js', base + '.ts', resolve(base, 'index.js'), resolve(base, 'index.ts')]) {
      if (existsSync(file) && statSync(file).isFile()) return next(pathToFileURL(file).href, context);
    }
  }
  return next(specifier, context);
} });

process.env.MONGODB_DB = 'crm_location_test_' + randomBytes(8).toString('hex');
process.env.LOCATION_TIME_ZONE = 'UTC';
const minute = new Date().getUTCHours();
process.env.LOCATION_WORK_START = String((minute + 22) % 24).padStart(2, '0') + ':00';
process.env.LOCATION_WORK_END = String((minute + 2) % 24).padStart(2, '0') + ':00';
process.env.LOCATION_OFFICE_QR_SECRET = randomBytes(32).toString('hex');
process.env.LOCATION_OTP_SECRET = randomBytes(32).toString('hex');
process.env.LOCATION_OFFICE_PUBLIC_IPS = '203.0.113.7';
process.env.VERCEL = '1';

const { NextRequest } = await import('next/server.js');
const { getDb } = await import('../src/db/index.ts');
const { crmRequest } = await import('../src/server/crm-api.js');
const { crmCollections } = await import('../src/server/crm-store.js');
const { digest } = await import('../src/server/crm-auth.js');
const { buildSeed } = await import('../src/mock/seed.js');
const { ensureDepartments } = await import('../src/mock/departments.js');
const { officeCode, otpDigest } = await import('../src/server/location-policy.mjs');

test('location verification via CRM API and MongoDB', async (t) => {
  const db = getDb();
  const base = 'https://crm.test';
  const company = buildSeed();
  ensureDepartments(company);
  const owner = company.users.find((user) => user.role === 'owner');
  const employee = company.users.find((user) => user.role === 'employee');
  const manager = company.users.find((user) => user.id === employee.reportingManagerId);
  const otherManager = company.users.find((user) => user.role === 'manager' && user.id !== manager.id);
  const client = company.clients[0];
  const visit = { ...company.visits[0], id: 'location-qa-visit', employeeId: employee.id, assignedBy: manager.id, clientId: client.id, status: 'planned', checkIn: null, checkOut: null, lat: 18.5, lng: 73.8, scheduledAt: new Date().toISOString() };
  client.phone = '+919876543210';
  company.visits.unshift(visit);
  const credential = 'test-credential';
  const cookies = new Map();
  const key = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const fixture = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#884422' } }).jpeg().toBuffer();
  const selfie = 'data:image/jpeg;base64,' + fixture.toString('base64');
  const pos = { lat: visit.lat, lng: visit.lng, accuracy: 10 };
  const checkInPath = '/visits/' + visit.id + '/check-in';

  async function request(path, { user = employee, body, status = 200, method = body === undefined ? 'GET' : 'POST', headers } = {}) {
    const url = new URL(base + '/api/v1' + path);
    const request = new NextRequest(url, { method, headers: { ...(user ? { cookie: cookies.get(user.id) } : {}), ...(body ? { origin: base, 'content-type': 'application/json' } : {}), ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    const response = await crmRequest(request, { params: Promise.resolve({ path: url.pathname.slice(8).split('/').map(decodeURIComponent) }) });
    if (response.headers.get('content-type') === 'image/jpeg') { assert.equal(response.status, status); return Buffer.from(await response.arrayBuffer()); }
    const json = await response.json();
    assert.equal(response.status, status, path + ' ' + JSON.stringify(json.error || ''));
    return json.data || json.error;
  }
  async function challenge(kind, visitId) {
    const result = await request('/location/challenge', { body: { kind, visitId } });
    assert.equal(result.expiresIn, 60);
    return { challenge: result.challenge, reportId: randomUUID() };
  }
  async function android(kind, flags = {}) {
    const proof = await challenge(kind);
    const bytes = Buffer.from(JSON.stringify({ ...proof, kind, ...pos, fixAgeMs: 100, mock: false, ...flags }));
    return { payload: bytes.toString('base64url'), signature: sign('sha256', bytes, key.privateKey).toString('base64url') };
  }

  try {
    const collections = await crmCollections();
    for (const user of [owner, employee, manager, otherManager]) {
      const token = randomBytes(32).toString('hex');
      cookies.set(user.id, '__Host-founder_web_session=' + token);
      company.passwords[user.id] = credential;
      await collections.sessions.insertOne({ _id: digest(token), mode: 'web', companyId: user.companyId, userId: user.id,
        credential: digest(credential), expiresAt: new Date(Date.now() + 3600000) });
    }
    await collections.workspaces.insertOne({ _id: employee.companyId, state: company, revision: 0 });
    await request('/location/consent', { body: { version: 1 } });

    await t.test('unauthenticated endpoints and direct coordinates without a challenge are rejected', async () => {
      await request('/location/challenge', { user: null, body: { kind: 'ping' }, status: 401 });
      await request(checkInPath, { body: { ...pos, verified: true, employeeId: owner.id }, status: 409 });
    });

    await t.test('unregistered Android device is rejected', async () => {
      await request('/location/android', { body: await android('ping'), status: 403 });
    });

    await t.test('mock flag is rejected and audited for a registered device', async () => {
      await db.collection('crm_location_devices').insertOne({ _id: employee.companyId + ':' + employee.id,
        companyId: employee.companyId, employeeId: employee.id, boundAt: new Date(), publicKey: key.publicKey.export({ format: 'der', type: 'spki' }).toString('base64url') });
      const result = await request('/location/android', { body: await android('ping', { mock: true }), status: 422 });
      assert.match(result.message, /mock/i);
      assert.equal(await db.collection('crm_location_audit').countDocuments({ status: 'rejected', reasons: 'Mock location reported.' }), 1);
    });

    await t.test('expired office QR and expired challenge are rejected', async () => {
      const code = officeCode(employee.companyId, new Date(Date.now() - 61000), process.env.LOCATION_OFFICE_QR_SECRET);
      await request('/tracking/shift/start', { body: { ...await challenge('office-in'), selfie, officeCode: code },
        headers: { 'x-vercel-forwarded-for': '203.0.113.7' }, status: 422 });
      const proof = await challenge('office-in');
      await db.collection('crm_location_challenges').updateOne({ _id: digest(proof.challenge) }, { $set: { expiresAt: new Date(Date.now() - 1) } });
      await request('/tracking/shift/start', { body: { ...proof, selfie }, status: 409 });
    });

    await t.test('valid office QR and trusted office IP verify attendance', async () => {
      const proof = await challenge('office-in');
      const remaining = 30000 - Date.now() % 30000;
      if (remaining < 2200) await new Promise((resolve) => setTimeout(resolve, remaining + 50));
      const code = officeCode(employee.companyId, new Date(), process.env.LOCATION_OFFICE_QR_SECRET);
      const result = await request('/tracking/shift/start', { body: { ...proof, selfie, officeCode: code },
        headers: { 'x-vercel-forwarded-for': '203.0.113.7' } });
      assert.equal(result.verification.status, 'verified');
      const entered = Date.parse(result.trackingUntil);
      assert.ok(entered > Date.now());
      await request('/tracking/shift/end', { body: await challenge('shift-out') });
    });

    await t.test('wrong client OTP consumes an attempt and never verifies', async () => {
      const id = employee.companyId + ':' + visit.id + ':' + employee.id;
      const otps = db.collection('crm_location_otps');
      await otps.insertOne({ _id: id, companyId: employee.companyId, employeeId: employee.id, clientId: client.id,
        phoneHash: digest(client.phone), hash: otpDigest(process.env.LOCATION_OTP_SECRET, id, '123456'), expiresAt: new Date(Date.now() + 300000), attempts: 0, sent: true });
      await request(checkInPath, { body: { ...await challenge('visit-in', visit.id), ...pos, selfie, otp: '000000' }, status: 422 });
      assert.equal((await otps.findOne({ _id: id })).attempts, 1);
    });

    await t.test('tracking gaps are flagged once and review stays team-scoped', async () => {
      const now = new Date();
      await collections.workspaces.updateOne({ _id: employee.companyId }, { $push: { 'state.shifts': {
        id: 'qa-gap-shift', companyId: employee.companyId, userId: employee.id, status: 'ended',
        startedAt: new Date(now.getTime() - 3600000).toISOString(), endedAt: now.toISOString(), trackingUntil: now.toISOString(),
      } }, $inc: { revision: 1 } });
      for (let attempt = 0; attempt < 2; attempt++) {
        const data = await request('/location/audit?status=suspicious', { user: manager });
        assert.equal(data.records.filter((record) => record.shiftId === 'qa-gap-shift').length, 1);
      }
      const data = await request('/location/audit?status=suspicious', { user: otherManager });
      assert.ok(!data.records.some((record) => record.shiftId === 'qa-gap-shift'));
    });

    await t.test('GPS alone is unverified and a challenge cannot be replayed', async () => {
      const body = { ...await challenge('visit-in', visit.id), ...pos, selfie, verified: true, status: 'verified', at: '2000-01-01T00:00:00.000Z' };
      const result = await request(checkInPath, { body });
      assert.equal(result.checkIn.verification.status, 'unverified');
      assert.notEqual(result.checkIn.at, body.at);
      await request(checkInPath, { body, status: 409 });
      const reviewer = await request('/location/audit', { user: manager });
      const report = reviewer.records.find((event) => event.type === 'report' && event.kind === 'visit-in');
      assert.ok(report);
      const outsider = await request('/location/audit', { user: otherManager });
      assert.equal(outsider.records.length, 0);
      await request('/location/audit/' + encodeURIComponent(report._id) + '/selfie', { user: otherManager, status: 404 });
      const image = await request('/location/audit/' + encodeURIComponent(report._id) + '/selfie', { user: manager });
      assert.equal((await sharp(image).metadata()).width, 64);
      await request('/location/audit/' + encodeURIComponent(report._id) + '/review', { user: manager, body: { decision: 'acknowledged', reason: 'Evidence reviewed' } });
    });
  } finally {
    await db.dropDatabase();
    await globalThis.founderCrmMongoClient.close();
  }
});
