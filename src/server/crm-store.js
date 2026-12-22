import { getDb } from '@/db';
import { ApiError } from '@/mock';
import { deliverWorkspacePush } from './web-push';
import { deleteLocationData } from './location-verification';
import { deleteBillingDocuments } from './billing-documents';

const MAX_WORKSPACE_BYTES = 14 * 1024 * 1024;

export async function crmCollections() {
  const db = getDb();
  const workspaces = db.collection('crm_workspaces');
  const sessions = db.collection('crm_sessions');
  const limits = db.collection('crm_rate_limits');
  await db.initialize();
  await db.pruneExpired();
  return { workspaces, sessions, limits };
}

export async function runWorkspaceRequest(workspaces, workspace, run) {
  for (let attempt = 0; workspace && attempt < 8; attempt += 1) {
    const { _id, revision, state } = workspace;
    const previous = JSON.stringify(state);
    const previousNotifications = new Set(state.notifications.map((notification) => notification.id));
    const output = await run(state, revision);
    if (!state.companies.length) {
      const deleted = await getDb().transaction(async (session) => {
        const result = await workspaces.deleteOne({ _id, revision }, { session });
        if (result.deletedCount) {
          await deleteBillingDocuments(_id, session);
          await deleteLocationData(getDb(), _id, session);
          for (const name of ['crm_sessions', 'crm_password_resets', 'crm_push_subscriptions']) {
            await getDb().collection(name).deleteMany({ companyId: _id }, { session });
          }
        }
        return result.deletedCount;
      });
      if (deleted) return output;
    } else {
      const next = JSON.stringify(state);
      if (previous === next) return output;
      if (Buffer.byteLength(next) > MAX_WORKSPACE_BYTES) throw new ApiError(413, 'This workspace has reached its storage limit.');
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
