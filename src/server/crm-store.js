import { BSON } from 'mongodb';
import { getDb } from '@/db';
import { ApiError } from '@/mock';

const MAX_WORKSPACE_BYTES = 14 * 1024 * 1024;
let indexes;

export async function crmCollections() {
  const db = getDb();
  const workspaces = db.collection('crm_workspaces');
  const sessions = db.collection('crm_sessions');
  const limits = db.collection('crm_rate_limits');
  indexes ??= Promise.all([
    workspaces.createIndex({ 'state.users.email': 1 }, { unique: true, name: 'account_email' }),
    workspaces.createIndex({ 'state.websites.secret': 1 }, { sparse: true, name: 'website_secret' }),
    sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    sessions.createIndex({ companyId: 1, userId: 1 }),
    limits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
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
    const output = await run(state, revision);
    if (!state.companies.length) {
      const deleted = await workspaces.deleteOne({ _id, revision });
      if (deleted.deletedCount) return output;
    } else {
      const next = BSON.serialize(state, { ignoreUndefined: true });
      if (previous.equals(next)) return output;
      if (next.byteLength > MAX_WORKSPACE_BYTES) throw new ApiError(413, 'This workspace has reached its storage limit.');
      const saved = await workspaces.updateOne({ _id, revision }, { $set: { state }, $inc: { revision: 1 } });
      if (saved.modifiedCount) return output;
    }
    workspace = await workspaces.findOne({ _id });
  }
  if (!workspace) throw new ApiError(401, 'This workspace is no longer available.');
  throw new ApiError(409, 'The workspace changed during this request. Please try again.');
}
