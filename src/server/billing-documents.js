import { createHash } from 'node:crypto';
import { getDb } from '@/db';
import { ApiError, executeRoute } from '@/mock';
import { scopedClients } from '@/mock/handlers.core';
import { BILLING_CHUNK_BYTES, MAX_BILLING_DOCUMENT_BYTES } from '@/lib/billing-share';
import { crmId, digest } from './crm-auth';
import { deliverWorkspacePush } from './web-push';

const stageLifetime = 24 * 60 * 60 * 1000;
const missing = () => new ApiError(404, 'Generated document not found.');
const kinds = ['invoice', 'quotation'];
const validId = (id) => typeof id === 'string' && /^[a-f0-9-]{36}$/i.test(id);

function requirePermission(state, user, kind, create = false) {
  if (!kinds.includes(kind)) throw new ApiError(422, 'Select a valid document type.');
  if (user.role === 'owner') return;
  const permission = state.workspaceConfig[user.companyId]?.permissions[user.role];
  const billingPermission = permission?.[kind === 'invoice' ? 'invoices' : 'quotations'];
  if (!permission?.clients?.view || !billingPermission?.view || (create && !billingPermission.create)) {
    throw new ApiError(403, 'You do not have permission to access this document.');
  }
}

function clientSnapshot(client) {
  return { id: client.id, name: client.name, company: client.company || '', email: client.email || '', phone: client.phone || '' };
}

function publicDocument(record, clients) {
  const current = clients.find((client) => client.id === record.clientId);
  return {
    id: record.id, kind: record.kind, number: record.number, filename: record.filename,
    size: record.size, hash: record.hash, chunkCount: record.chunkCount,
    currency: record.currency, total: record.total, createdAt: record.createdAt, creatorName: record.creatorName,
    originalClient: record.client, client: current ? clientSnapshot(current) : { ...record.client, email: '', deleted: true },
  };
}

function documentKey(companyId, id) {
  if (!validId(id)) throw missing();
  return companyId + ':' + id;
}

function validateMetadata(body) {
  if (!validId(body.id) || typeof body.clientId !== 'string' || !body.clientId ||
      typeof body.number !== 'string' || !body.number.trim() || body.number.length > 160 || /[\r\n]/.test(body.number) ||
      typeof body.filename !== 'string' || !/^[a-z0-9_-][a-z0-9._-]{0,115}\.pdf$/i.test(body.filename) ||
      !Number.isSafeInteger(body.size) || body.size < 5 || body.size > MAX_BILLING_DOCUMENT_BYTES ||
      typeof body.hash !== 'string' || !/^[a-f0-9]{64}$/.test(body.hash) ||
      !['INR', 'USD', 'EUR', 'GBP'].includes(body.currency) ||
      typeof body.total !== 'number' || body.total < 0 || !Number.isSafeInteger(Math.round(body.total * 100))) {
    throw new ApiError(422, 'Supply valid document details and a PDF of up to 64 MiB.');
  }
}

async function finalize(db, key, user, session) {
  const documents = db.collection('crm_billing_documents');
  const chunks = db.collection('crm_billing_chunks');
  const outcome = await db.client.withSession((transaction) => transaction.withTransaction(async () => {
    const options = { session: transaction };
    const workspace = await db.collection('crm_workspaces').findOne({ _id: user.companyId }, options);
    const current = workspace?.state.users.find((member) => member.id === user.id && member.status === 'active');
    const credential = current && workspace.state.passwords[current.id];
    if (!current || current.mustChangePassword || !credential || session.credential !== digest(credential) ||
        !(await db.collection('crm_sessions').findOne({ _id: session._id, expiresAt: { $gt: new Date() } }, options))) {
      throw new ApiError(401, 'Session expired. Please sign in again.');
    }
    const record = await documents.findOne({ _id: key, createdBy: current.id }, options);
    if (!record) throw missing();
    requirePermission(workspace.state, current, record.kind, true);
    const clients = scopedClients(workspace.state, current);
    if (!clients.some((client) => client.id === record.clientId)) throw missing();
    if (record.status === 'ready') return { document: publicDocument(record, clients) };
    if (record.expiresAt <= new Date()) throw new ApiError(410, 'This upload expired. Please generate the document again.');
    const hash = createHash('sha256');
    let count = 0;
    let size = 0;
    const cursor = chunks.find({ documentId: key }, options).sort({ index: 1 });
    for await (const chunk of cursor) {
      if (chunk.index !== count) throw new ApiError(409, 'Some PDF pages are still uploading. Retry saving.');
      const bytes = Buffer.from(chunk.bytes.buffer);
      hash.update(bytes);
      size += bytes.length;
      count++;
    }
    if (count !== record.chunkCount || size !== record.size || hash.digest('hex') !== record.hash) {
      throw new ApiError(409, 'The uploaded PDF is incomplete or damaged. Retry saving.');
    }
    await chunks.updateMany({ documentId: key }, { $unset: { expiresAt: '' } }, options);
    await documents.updateOne({ _id: key }, { $set: { status: 'ready' }, $unset: { expiresAt: '' } }, options);
    const state = workspace.state;
    const activityCount = state.activities.length;
    const notificationCount = state.notifications.length;
    executeRoute(state, 'POST', '/billing/document-generated', {
      user: current, makeId: crmId, body: { id: record.id, kind: record.kind, number: record.number },
    });
    const activities = state.activities.slice(0, state.activities.length - activityCount);
    const notifications = state.notifications.slice(0, state.notifications.length - notificationCount);
    await db.collection('crm_workspaces').updateOne({ _id: user.companyId }, {
      $inc: { revision: 1 },
      $push: {
        'state.activities': { $each: activities, $position: 0 },
        'state.notifications': { $each: notifications, $position: 0 },
      },
    }, options);
    return { document: publicDocument(record, clients), state, notifications };
  }));
  if (outcome.notifications?.length) {
    await deliverWorkspacePush(outcome.state, user.companyId, outcome.notifications)
      .catch((error) => console.warn('Billing push failed', { code: error.code || error.name }));
  }
  return outcome.document;
}

export async function billingDocumentRequest({ user, session, state, method, path, query, body }) {
  const db = getDb();
  const documents = db.collection('crm_billing_documents');
  const chunks = db.collection('crm_billing_chunks');
  const clients = scopedClients(state, user);
  const companyId = user.companyId;

  if (method === 'GET' && path === '/billing/documents') {
    requirePermission(state, user, query.kind);
    const filter = { companyId, kind: query.kind, status: 'ready' };
    if (user.role !== 'owner') filter.clientId = { $in: clients.map((client) => client.id) };
    const q = String(query.q || '').trim().slice(0, 160);
    if (q) {
      const pattern = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = ['number', 'client.name', 'client.company', 'creatorName'].map((field) => ({ [field]: { $regex: pattern, $options: 'i' } }));
    }
    const pageSize = Math.min(50, Math.max(1, Number.parseInt(query.pageSize, 10) || 20));
    const page = Math.min(100000, Math.max(1, Number.parseInt(query.page, 10) || 1));
    const [total, records] = await Promise.all([
      documents.countDocuments(filter),
      documents.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray(),
    ]);
    return { items: records.map((record) => publicDocument(record, clients)), total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  if (method === 'POST' && path === '/billing/documents/start') {
    validateMetadata(body);
    requirePermission(state, user, body.kind, true);
    const client = clients.find((entry) => entry.id === body.clientId);
    if (!client) throw missing();
    const _id = documentKey(companyId, body.id);
    const createdAt = new Date();
    const metadata = {
      id: body.id, companyId, kind: body.kind, clientId: client.id, number: body.number.trim(),
      filename: body.filename, size: body.size, hash: body.hash, currency: body.currency, total: body.total,
      createdBy: user.id, creatorName: user.name, client: clientSnapshot(client),
      chunkCount: Math.ceil(body.size / BILLING_CHUNK_BYTES), status: 'pending', createdAt,
      expiresAt: new Date(createdAt.getTime() + stageLifetime),
    };
    const record = await documents.findOneAndUpdate({ _id }, { $setOnInsert: metadata }, { upsert: true, returnDocument: 'after' });
    if (['createdBy', 'kind', 'clientId', 'number', 'filename', 'size', 'hash', 'currency', 'total'].some((key) => record[key] !== metadata[key])) {
      throw new ApiError(409, 'This document ID is already in use.');
    }
    return { ready: record.status === 'ready' };
  }

  const id = method === 'GET' ? path.match(/^\/billing\/documents\/([^/]+)\/chunk$/)?.[1] : body.id;
  const key = documentKey(companyId, id);
  const record = await documents.findOne({ _id: key });
  if (!record) throw missing();
  requirePermission(state, user, record.kind, method !== 'GET');
  if (user.role !== 'owner' && !clients.some((client) => client.id === record.clientId)) throw missing();

  if (method === 'GET' && record.status === 'ready') {
    const index = Number(query.index);
    if (query.index == null || !Number.isInteger(index) || index < 0 || index >= record.chunkCount) throw missing();
    const chunk = await chunks.findOne({ documentId: key, index });
    if (!chunk) throw missing();
    return { bytes: Buffer.from(chunk.bytes.buffer).toString('base64') };
  }

  if (method !== 'POST' || record.createdBy !== user.id) throw missing();
  if (path === '/billing/documents/complete') return finalize(db, key, user, session);
  if (path !== '/billing/documents/chunk') throw missing();
  if (record.status === 'ready') return { ok: true };
  if (record.expiresAt <= new Date()) throw new ApiError(410, 'This upload expired. Please generate the document again.');
  const { index, bytes: encoded } = body;
  if (!Number.isInteger(index) || index < 0 || index >= record.chunkCount ||
      typeof encoded !== 'string' || encoded.length > Math.ceil(BILLING_CHUNK_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new ApiError(422, 'Invalid PDF chunk.');
  }
  const bytes = Buffer.from(encoded, 'base64');
  const expected = index === record.chunkCount - 1 ? record.size - index * BILLING_CHUNK_BYTES : BILLING_CHUNK_BYTES;
  if (bytes.length !== expected || (index === 0 && bytes.subarray(0, 5).toString() !== '%PDF-')) throw new ApiError(422, 'Invalid PDF file.');
  const hash = createHash('sha256').update(bytes).digest('hex');
  const chunk = await chunks.findOneAndUpdate({ _id: key + ':' + index }, {
    $setOnInsert: { companyId, documentId: key, index, bytes, hash, expiresAt: record.expiresAt },
  }, { upsert: true, returnDocument: 'after', projection: { hash: 1 } });
  if (chunk.hash !== hash) throw new ApiError(409, 'Uploaded PDF chunk differs from the original.');
  return { ok: true };
}

export async function deleteBillingDocuments(companyId, session) {
  const db = getDb();
  await db.collection('crm_billing_documents').deleteMany({ companyId }, { session });
  await db.collection('crm_billing_chunks').deleteMany({ companyId }, { session });
}
