import assert from 'node:assert/strict';
import { randomBytes, randomUUID, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';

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

process.env.DATABASE_SCHEMA = 'crm_location_test_' + randomBytes(8).toString('hex');
process.env.LOCATION_TIME_ZONE = 'UTC';
const minute = new Date().getUTCHours();
process.env.LOCATION_WORK_START = String((minute + 22) % 24).padStart(2, '0') + ':00';
process.env.LOCATION_WORK_END = String((minute + 2) % 24).padStart(2, '0') + ':00';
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
const { otpDigest } = await import('../src/server/location-policy.mjs');

test('location verification via CRM API and PostgreSQL', async (t) => {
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
  const pos = { lat: visit.lat, lng: visit.lng, accuracy: 10 };
  const checkInPath = '/visits/' + visit.id + '/check-in';

  async function request(path, { user = employee, body, status = 200, method = body === undefined ? 'GET' : 'POST', headers } = {}) {
    const url = new URL(base + '/api/v1' + path);
    const request = new NextRequest(url, { method, headers: { ...(user ? { cookie: cookies.get(user.id) } : {}), ...(body ? { origin: base, 'content-type': 'application/json' } : {}), ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    const response = await crmRequest(request, { params: Promise.resolve({ path: url.pathname.slice(8).split('/').map(decodeURIComponent) }) });
    const json = await response.json();
    assert.equal(response.status, status, path + ' ' + JSON.stringify(json.error || ''));
    const cookie = response.headers.getSetCookie().find((value) => value.startsWith('__Host-founder_web_session='));
    if (cookie && json.data?.user) cookies.set(json.data.user.id, cookie.split(';')[0]);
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

    await t.test('workspace registration and login use PostgreSQL with unique email addresses', async () => {
      const account = { companyName: 'PostgreSQL QA', ownerName: 'QA Owner', email: 'pg-qa@example.invalid', password: randomBytes(16).toString('hex') };
      const created = await request('/auth/register', { user: null, body: account });
      await request('/auth/register', { user: null, body: account, status: 409 });
      const login = await request('/auth/login', { user: null, body: { email: account.email, password: account.password } });
      assert.equal(login.user.id, created.user.id);
      const who = await request('/auth/me', { user: login.user });
      assert.equal(who.user.id, created.user.id);
      await request('/company', { method: 'DELETE', body: { confirmation: account.companyName }, user: login.user });
      assert.equal(await db.workspaceByEmail(account.email), null);
    });

    await t.test('billing PDFs round-trip through PostgreSQL bytea', async () => {
      const id = randomUUID();
      const pdf = Buffer.from('%PDF-1.4\nCRM PostgreSQL round-trip\x00\x01\n%%EOF');
      const bytes = pdf.toString('base64');
      const endpoint = '/billing/documents';
      await request(endpoint + '/start', { user: owner, body: {
        id, clientId: client.id, kind: 'invoice', filename: 'pg-check.pdf', number: 'PG-TEST-1',
        size: pdf.length, hash: digest(pdf), currency: 'INR', total: 10,
      } });
      await request(endpoint + '/chunk', { user: owner, body: { id, index: 0, bytes } });
      const completed = await request(endpoint + '/complete', { user: owner, body: { id } });
      assert.equal(completed.id, id);
      const list = await request(endpoint + '?kind=invoice&q=PG-TEST', { user: owner });
      assert.ok(list.items.some((item) => item.id === id));
      const download = await request(endpoint + '/' + id + '/chunk?index=0', { user: owner });
      assert.equal(download.bytes, bytes);
    });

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
      assert.equal(await db.collection('crm_location_audit').countDocuments({ status: 'rejected', reasons: ['Mock location reported.'] }), 1);
    });

    await t.test('expired challenge is rejected', async () => {
      const proof = await challenge('office-in');
      await db.collection('crm_location_challenges').updateOne({ _id: digest(proof.challenge) }, { $set: { expiresAt: new Date(Date.now() - 1) } });
      await request('/tracking/shift/start', { body: proof, status: 409 });
    });

    await t.test('trusted office IP verifies attendance without a camera', async () => {
      const proof = await challenge('office-in');
      const result = await request('/tracking/shift/start', { body: proof,
        headers: { 'x-vercel-forwarded-for': '203.0.113.7' } });
      assert.equal(result.verification.status, 'verified');
      const entered = Date.parse(result.trackingUntil);
      assert.ok(entered > Date.now());
      await request('/tracking/shift/end', { body: await challenge('shift-out') });
    });

    await t.test('retired office QR cannot verify attendance from outside the office', async () => {
      await request('/location/office-qr', { user: owner, status: 404 });
      const result = await request('/tracking/shift/start', { body: { ...await challenge('office-in'), officeCode: 'legacy-code' },
        headers: { 'x-vercel-forwarded-for': '203.0.113.8' } });
      assert.equal(result.verification.status, 'unverified');
      await request('/tracking/shift/end', { body: await challenge('shift-out') });
    });

    await t.test('wrong client OTP consumes an attempt and never verifies', async () => {
      const id = employee.companyId + ':' + visit.id + ':' + employee.id;
      const otps = db.collection('crm_location_otps');
      await otps.insertOne({ _id: id, companyId: employee.companyId, employeeId: employee.id, clientId: client.id,
        phoneHash: digest(client.phone), hash: otpDigest(process.env.LOCATION_OTP_SECRET, id, '123456'), expiresAt: new Date(Date.now() + 300000), attempts: 0, sent: true });
      await request(checkInPath, { body: { ...await challenge('visit-in', visit.id), ...pos, otp: '000000' }, status: 422 });
      assert.equal((await otps.findOne({ _id: id })).attempts, 1);
    });

    await t.test('tracking gaps are flagged once and review stays team-scoped', async () => {
      const now = new Date();
      const { state, revision } = await collections.workspaces.findOne({ _id: employee.companyId });
      state.shifts.push({
        id: 'qa-gap-shift', companyId: employee.companyId, userId: employee.id, status: 'ended',
        startedAt: new Date(now.getTime() - 3600000).toISOString(), endedAt: now.toISOString(), trackingUntil: now.toISOString(),
      });
      await collections.workspaces.updateOne({ _id: employee.companyId, revision }, { $set: { state }, $inc: { revision: 1 } });
      for (let attempt = 0; attempt < 2; attempt++) {
        const data = await request('/location/audit?status=suspicious', { user: manager });
        assert.equal(data.records.filter((record) => record.shiftId === 'qa-gap-shift').length, 1);
      }
      const data = await request('/location/audit?status=suspicious', { user: otherManager });
      assert.ok(!data.records.some((record) => record.shiftId === 'qa-gap-shift'));
    });

    await t.test('GPS alone is unverified and a challenge cannot be replayed', async () => {
      const body = { ...await challenge('visit-in', visit.id), ...pos, verified: true, status: 'verified', at: '2000-01-01T00:00:00.000Z' };
      const result = await request(checkInPath, { body });
      assert.equal(result.checkIn.verification.status, 'unverified');
      assert.notEqual(result.checkIn.at, body.at);
      await request(checkInPath, { body, status: 409 });
      const reviewer = await request('/location/audit', { user: manager });
      const report = reviewer.records.find((event) => event.type === 'report' && event.kind === 'visit-in');
      assert.ok(report);
      const outsider = await request('/location/audit', { user: otherManager });
      assert.equal(outsider.records.length, 0);
      assert.equal(Object.hasOwn(report, 'hasSelfie'), false);
      await request('/location/audit/' + encodeURIComponent(report._id) + '/selfie', { user: manager, status: 404 });
      await request('/location/audit/' + encodeURIComponent(report._id) + '/review', { user: manager, body: { decision: 'acknowledged', reason: 'Evidence reviewed' } });
      const checkout = await request('/visits/' + visit.id + '/check-out', {
        body: { ...await challenge('visit-out', visit.id), note: 'Visit complete', photoDataUrl: 'data:image/jpeg;base64,bGVnYWN5' },
      });
      assert.equal(checkout.checkOut.note, 'Visit complete');
      assert.equal(checkout.checkOut.photoUrl, null);
    });
  } finally {
    await db.pool.query('DROP SCHEMA IF EXISTS "' + process.env.DATABASE_SCHEMA + '" CASCADE');
    await db.pool.end();
  }
});
