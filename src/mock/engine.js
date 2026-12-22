// In-browser mock server. Behaves like the real API: persists to localStorage, paginates, filters, sorts,
// scopes data by role, simulates latency and occasional failures. Routes are registered in ./handlers.js.
import { STORAGE_KEYS, MOCK_DELAY, MOCK_ERROR_RATE } from '@/lib/config';
import { DEFAULT_SETTINGS } from '@/lib/constants';
import { uid } from '@/lib/utils';
import { buildSeed, defaultPermissions, SEED_VERSION } from './seed';
import { ensureDepartments } from './departments';

export class ApiError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code || (status === 401 ? 'UNAUTHENTICATED' : status === 403 ? 'FORBIDDEN' : status === 404 ? 'NOT_FOUND' : status === 422 ? 'VALIDATION' : 'ERROR'); }
}

let db = null;
let persisted = null;
const routes = [];
const isBrowser = () => typeof window !== 'undefined';

export function workspaceConfig(database, companyId) {
  return database.workspaceConfig[companyId] ??= {
    settings: structuredClone(DEFAULT_SETTINGS),
    permissions: defaultPermissions(),
  };
}

function migrateWorkspaceData(database) {
  if (!database.workspaceConfig) {
    database.workspaceConfig = {};
    const userCompanies = new Map(database.users.map((user) => [user.id, user.companyId]));
    for (const company of database.companies) {
      const config = workspaceConfig(database, company.id);
      const defaults = config.permissions;
      config.settings = { ...config.settings, ...structuredClone(database.settings) };
      const assignment = config.settings.assignment;
      const localIds = assignment.userIds.filter((id) => userCompanies.get(id) === company.id);
      if (localIds.length !== assignment.userIds.length) config.settings.assignment = { ...assignment, userIds: localIds, cursor: 0 };
      config.permissions = database.permissions ? structuredClone(database.permissions) : defaults;
      for (const key of ['invoices', 'quotations']) config.permissions.manager[key] ??= defaults.manager[key];
    }
    delete database.settings;
    delete database.permissions;
    for (const notification of database.notifications) notification.companyId = userCompanies.get(notification.userId) ?? notification.companyId;
    for (const activity of database.activities) activity.companyId = userCompanies.get(activity.actorId) ?? activity.companyId;
  }
  const enquiries = new Map(database.enquiries.map((row) => [row.id, row.companyId]));
  const websites = new Map(database.websites.map((row) => [row.id, row.companyId]));
  database.submissions = database.submissions.filter((row) => {
    row.companyId ??= enquiries.get(row.enquiryId) ?? websites.get(row.websiteId);
    return Boolean(row.companyId);
  });
  return database;
}

export function loadDb() {
  if (isBrowser()) {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.db);
      if (db && raw === persisted) return db;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.version === SEED_VERSION) {
          persisted = raw;
          db = migrateWorkspaceData(parsed);
          return db;
        }
      }
    } catch { /* corrupted storage: reseed */ }
  } else if (db) return db;
  db = buildSeed(new Date()); saveDb(); return db;
}
export function saveDb(required = false) {
  if (!isBrowser() || !db) return;
  try {
    const raw = JSON.stringify(db);
    if (raw !== persisted) {
      localStorage.setItem(STORAGE_KEYS.db, raw);
      persisted = raw;
    }
  } catch (error) {
    if (required) {
      db = null;
      throw new ApiError(500, 'The deletion could not be saved. Please try again.');
    }
    console.warn('mock db save failed', error);
  }
}
export function resetDb() { db = buildSeed(new Date()); saveDb(); return db; }

/** route('GET', '/leads/:id', handler, { public: true }) */
export function route(method, pattern, handler, opts = {}) { routes.push({ method, parts: pattern.split('/').filter(Boolean), handler, ...opts }); }
function match(method, pathname) {
  const parts = pathname.split('/').filter(Boolean);
  for (const r of routes) {
    if (r.method !== method || r.parts.length !== parts.length) continue;
    const params = {}; let ok = true;
    for (let i = 0; i < parts.length; i++) { if (r.parts[i].startsWith(':')) params[r.parts[i].slice(1)] = decodeURIComponent(parts[i]); else if (r.parts[i] !== parts[i]) { ok = false; break; } }
    if (ok) return { ...r, params };
  }
  return null;
}
const delay = () => new Promise((res) => setTimeout(res, MOCK_DELAY[0] + Math.random() * Math.max(0, MOCK_DELAY[1] - MOCK_DELAY[0])));

export function resolveUser(database, token) {
  if (!token || !token.startsWith('mock:')) return null;
  const u = database.users.find((x) => x.id === token.slice(5));
  return u && u.status === 'active' ? u : null;
}

// ---- query helpers shared by handlers ----
const get = (o, k) => k.split('.').reduce((a, b) => (a == null ? a : a[b]), o);
const cmp = (a, b) => { if (a == null && b == null) return 0; if (a == null) return 1; if (b == null) return -1; if (typeof a === 'number' && typeof b === 'number') return a - b; return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }); };
export function paginate(items, query = {}, { searchKeys = [], defaultSort = 'createdAt', defaultOrder = 'desc' } = {}) {
  let list = items;
  const q = String(query.q || '').toLowerCase().trim();
  if (q) list = list.filter((x) => searchKeys.some((k) => String(get(x, k) ?? '').toLowerCase().includes(q)));
  const sort = query.sort || defaultSort, order = (query.order || defaultOrder) === 'asc' ? 1 : -1;
  list = [...list].sort((a, b) => cmp(get(a, sort), get(b, sort)) * order);
  const page = Math.max(1, Number(query.page) || 1), pageSize = Math.min(500, Math.max(1, Number(query.pageSize) || 20)), total = list.length;
  return { items: list.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}
/** Exact-match filters; comma separated values act as IN (...). Empty values are ignored. */
export function applyFilters(items, query, fields) {
  return fields.reduce((list, f) => {
    const v = query[f]; if (v == null || v === '' || v === 'all') return list;
    const set = String(v).split(',');
    return list.filter((x) => set.includes(String(get(x, f) ?? '')));
  }, items);
}
export function inRange(dateStr, from, to) {
  if (!dateStr) return false; const t = new Date(dateStr).getTime();
  if (from && t < new Date(from).setHours(0, 0, 0, 0)) return false;
  if (to && t > new Date(to).setHours(23, 59, 59, 999)) return false;
  return true;
}
export const requireFields = (body, fields) => { const missing = fields.filter((f) => body[f] == null || body[f] === ''); if (missing.length) throw new ApiError(422, `Missing required field${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`); };
export const findOr404 = (list, id, label = 'Record') => { const x = list.find((i) => i.id === id); if (!x) throw new ApiError(404, `${label} not found`); return x; };

function buildCtx(database, user, params, query, body, makeId) {
  const now = new Date();
  const config = user ? workspaceConfig(database, user.companyId) : null;
  const ctx = {
    db: database, user, config, params, query, body: body || {}, now, iso: now.toISOString(), uid: makeId,
    can(module, action) { if (!user) return false; if (user.role === 'owner') return true; return !!config.permissions?.[user.role]?.[module]?.[action]; },
    assert(module, action) { if (!ctx.can(module, action)) throw new ApiError(403, `Your role is not allowed to ${action} ${module.replace('_', ' ')}`); },
    notify(userIds, n) { [...new Set((Array.isArray(userIds) ? userIds : [userIds]).filter(Boolean))].forEach((userId) => { const recipient = database.users.find((entry) => entry.id === userId); if (!recipient || (user && recipient.companyId !== user.companyId) || (userId === user?.id && !n.self)) return; database.notifications.unshift({ id: makeId('ntf'), companyId: recipient.companyId, userId, read: false, createdAt: ctx.iso, channel: 'in_app', actorId: user?.id || null, actorName: user?.name || 'Founder OS', ...n }); }); },
    log(action, entityType, entityId, entityName, meta = {}) { database.activities.unshift({ id: makeId('act'), companyId: user.companyId, actorId: user.id, actorName: user.name, action, entityType, entityId, entityName, meta, at: ctx.iso }); },
  };
  return ctx;
}

/** Entry point used by services/http.js in mock mode. */
export async function mockRequest(method, path, { params = {}, body, token } = {}) {
  await delay();
  if (isBrowser() && navigator.onLine === false) { const e = new Error('You are offline'); e.code = 'NETWORK'; e.status = 0; throw e; }
  const dispatch = () => dispatchRequest(method, path, params, body, token);
  return isBrowser() && navigator.locks ? navigator.locks.request(STORAGE_KEYS.db, dispatch) : dispatch();
}

function dispatchRequest(method, path, params, body, token) {
  const database = loadDb();
  const [pathname, qs] = path.split('?');
  const query = { ...Object.fromEntries(new URLSearchParams(qs || '')), ...Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== '')) };
  const user = resolveUser(database, token);
  const { result, persistRequired } = executeRoute(database, method, pathname, { user, query, body, simulate: true });
  saveDb(persistRequired);
  return result;
}

export function executeRoute(database, method, pathname, { user, query = {}, body, simulate = false, makeId = uid } = {}) {
  ensureDepartments(database);
  const m = match(method, pathname);
  if (!m) throw new ApiError(404, `No route for ${method} ${pathname}`);
  if (!m.public && !user) throw new ApiError(401, 'Session expired. Please sign in again.');
  if (user?.role === 'owner' && /^\/tracking\/(consent|shift|pings)(?:\/|$)/.test(pathname)) {
    throw new ApiError(403, 'Owners can view team locations without starting a personal shift.');
  }
  if (simulate && method === 'GET' && !m.noFail && Math.random() < MOCK_ERROR_RATE) throw new ApiError(503, 'Temporary server error (simulated). Please retry.');
  const ctx = buildCtx(database, user, m.params, query, body, makeId);
  const lastActivity = database.activities[0]?.id;
  const lastNotification = database.notifications[0]?.id;
  const result = m.handler(ctx);
  if (user && database.companies.some((company) => company.id === user.companyId)) {
    if (method !== 'GET' && database.activities[0]?.id === lastActivity) {
      const entity = pathname.match(/^\/(clients|meetings|leads|projects|tasks|visits)\/([^/]+)(?:\/|$)/);
      if (entity) {
        const record = database[entity[1]].find((entry) => entry.id === entity[2] && entry.companyId === user.companyId);
        if (record) {
          const type = entity[1].slice(0, -1);
          ctx.log(`${type}.updated`, type, record.id, record.name || record.title || record.purpose);
        }
      }
    }
    const additions = [];
    for (const activity of database.activities) {
      if (activity.id === lastActivity) break;
      additions.push(activity);
    }
    const notified = new Set();
    for (const notification of database.notifications) {
      if (notification.id === lastNotification) break;
      notified.add(notification.userId);
    }
    const summaries = new Map();
    for (const activity of additions) {
      if (activity.companyId !== user.companyId) continue;
      const key = `${activity.entityType}:${activity.entityId}`;
      if (!summaries.has(key)) summaries.set(key, activity);
    }
    for (const activity of summaries.values()) {
      const recipients = new Set();
      if (user.role !== 'owner') {
        for (const member of database.users) {
          if (member.companyId === user.companyId && member.role === 'owner' && member.status === 'active') recipients.add(member.id);
        }
      }
      const collection = { user: 'users', lead: 'leads', client: 'clients', project: 'projects', task: 'tasks', meeting: 'meetings', visit: 'visits' }[activity.entityType];
      const record = collection ? database[collection].find((entry) => entry.id === activity.entityId && entry.companyId === user.companyId) : null;
      // Send ordinary record updates to their assigned person, without broadcasting to their team.
      if (record && !activity.action.includes('deleted')) {
        const assignee = record.assigneeId || record.employeeId || record.managerId || record.ownerUserId;
        if (assignee) recipients.add(assignee);
        if (activity.entityType === 'user') recipients.add(record.id);
        if (activity.entityType === 'meeting') {
          for (const id of [record.organizerId, ...record.attendeeIds]) recipients.add(id);
        }
      }
      const action = activity.action.split('.').at(-1).replaceAll('_', ' ');
      const link = activity.entityId && collection && record
        ? collection === 'users' ? `/employees/${activity.entityId}`
          : ['tasks', 'meetings'].includes(collection) ? `/${collection}?open=${activity.entityId}`
            : `/${collection}/${activity.entityId}`
        : '/activity';
      const automated = activity.action === 'visit.auto_missed' || !activity.actorId;
      const actorName = activity.action === 'visit.auto_missed' ? 'Founder OS' : activity.actorName || user.name;
      ctx.notify([...recipients].filter((id) => !notified.has(id)), {
        actorId: automated ? null : activity.actorId, actorName,
        type: activity.entityType, title: `${activity.entityType === 'user' ? 'Staff account' : activity.entityType} ${action}`,
        body: `${actorName}: ${activity.entityName || action}`, link,
      });
    }
  }
  return { result, persistRequired: m.persistRequired };
}
