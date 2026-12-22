import { BSON } from 'mongodb';
import { getDb } from '@/db';
import { ApiError } from '@/mock';
import { deliverWorkspacePush } from './web-push';
import { deleteLocationData, setupLocationIndexes } from './location-verification';
import { deleteBillingDocuments } from './billing-documents';

const MAX_WORKSPACE_BYTES = 14 * 1024 * 1024;
let indexes;

export async function crmCollections() {
  const db = getDb();
  const workspaces = db.collection('crm_workspaces');
  const sessions = db.collection('crm_sessions');
  const limits = db.collection('crm_rate_limits');
  indexes ??= Promise.all([
    setupLocationIndexes(db),
    workspaces.createIndex({ 'state.users.email': 1 }, { unique: true, name: 'account_email' }),
    workspaces.createIndex({ 'state.websites.secret': 1 }, { sparse: true, name: 'website_secret' }),
    sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    sessions.createIndex({ companyId: 1, userId: 1 }),
    limits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('crm_billing_documents').createIndex({ companyId: 1, kind: 1, status: 1, createdAt: -1 }),
    db.collection('crm_billing_documents').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('crm_billing_chunks').createIndex({ documentId: 1, index: 1 }),
    db.collection('crm_billing_chunks').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('crm_password_resets').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('crm_push_subscriptions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('crm_push_subscriptions').createIndex({ companyId: 1, userId: 1 }),
    db.collection('crm_push_subscriptions').createIndex({ sessionId: 1 }),
  ]).catch((error) => {
    indexes = undefined;
    throw error;
  });
  await indexes;
  return { workspaces, sessions, limits };
}

export async function runWorkspaceRequest(workspaces, workspace, run) {
  for (let attempt = 0; workspace && attempt < 8; attempt += 1) {
    const { _id, revision, state } = workspace;
    const previous = BSON.serialize(state);
    const previousNotifications = new Set(state.notifications.map((notification) => notification.id));
    const output = await run(state, revision);
    if (!state.companies.length) {
      const deleted = await getDb().client.withSession((session) => session.withTransaction(async () => {
        const result = await workspaces.deleteOne({ _id, revision }, { session });
        if (result.deletedCount) {
          await deleteBillingDocuments(_id, session);
          await deleteLocationData(getDb(), _id, session);
        }
        return result.deletedCount;
      }));
      if (deleted) return output;
    } else {
      const next = BSON.serialize(state, { ignoreUndefined: true });
      if (previous.equals(next)) return output;
      if (next.byteLength > MAX_WORKSPACE_BYTES) throw new ApiError(413, 'This workspace has reached its storage limit.');
      const saved = await workspaces.updateOne({ _id, revision }, { $set: { state }, $inc: { revision: 1 } });
      if (saved.modifiedCount) {
        await deliverWorkspacePush(state, _id, state.notifications.filter((notification) => !previousNotifications.has(notification.id)))
          .catch((error) => console.warn('Workspace push failed', { code: error.code || error.name }));
        return output;
      }
    }
    workspace = await workspaces.findOne({ _id });
  }
  if (!workspace) throw new ApiError(401, 'This workspace is no longer available.');
  throw new ApiError(409, 'The workspace changed during this request. Please try again.');
}
