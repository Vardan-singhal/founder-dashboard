// In-browser mock server. Behaves like the real API: persists to localStorage, paginates, filters, sorts,
// scopes data by role, simulates latency and occasional failures. Routes are registered in ./handlers.js.
import { STORAGE_KEYS, MOCK_DELAY, MOCK_ERROR_RATE } from '@/lib/config';
import { uid } from '@/lib/utils';
import { buildSeed, SEED_VERSION } from './seed';

export class ApiError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code || (status === 401 ? 'UNAUTHENTICATED' : status === 403 ? 'FORBIDDEN' : status === 404 ? 'NOT_FOUND' : status === 422 ? 'VALIDATION' : 'ERROR'); }
}

let db = null;
const routes = [];
const isBrowser = () => typeof window !== 'undefined';

export function loadDb() {
  if (db) return db;
  if (isBrowser()) {
    try { const raw = localStorage.getItem(STORAGE_KEYS.db); if (raw) { const parsed = JSON.parse(raw); if (parsed.version === SEED_VERSION) { db = parsed; for (const moduleKey of ['invoices', 'quotations']) db.permissions.manager[moduleKey] ??= { view: true, create: true, edit: false, delete: false, assign: false }; return db; } } } catch { /* corrupted storage: reseed */ }
  }
  db = buildSeed(new Date()); saveDb(); return db;
}
export function saveDb() { if (isBrowser() && db) { try { localStorage.setItem(STORAGE_KEYS.db, JSON.stringify(db)); } catch (e) { console.warn('mock db save failed', e); } } }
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

function buildCtx(database, user, params, query, body) {
  const now = new Date();
  const ctx = {
    db: database, user, params, query, body: body || {}, now, iso: now.toISOString(), uid,
    can(module, action) { if (!user) return false; if (user.role === 'owner') return true; return !!database.permissions?.[user.role]?.[module]?.[action]; },
    assert(module, action) { if (!ctx.can(module, action)) throw new ApiError(403, `Your role is not allowed to ${action} ${module.replace('_', ' ')}`); },
    notify(userIds, n) { [...new Set((Array.isArray(userIds) ? userIds : [userIds]).filter(Boolean))].forEach((userId) => { if (userId === user?.id && !n.self) return; database.notifications.unshift({ id: uid('ntf'), companyId: 'co1', userId, read: false, createdAt: ctx.iso, channel: 'in_app', ...n }); }); },
    log(action, entityType, entityId, entityName, meta = {}) { database.activities.unshift({ id: uid('act'), companyId: 'co1', actorId: user?.id || null, actorName: user?.name || 'System', action, entityType, entityId, entityName, meta, at: ctx.iso }); },
  };
  return ctx;
}

/** Entry point used by services/http.js in mock mode. */
export async function mockRequest(method, path, { params = {}, body, token } = {}) {
  await delay();
  if (isBrowser() && navigator.onLine === false) { const e = new Error('You are offline'); e.code = 'NETWORK'; e.status = 0; throw e; }
  const database = loadDb();
  const [pathname, qs] = path.split('?');
  const query = { ...Object.fromEntries(new URLSearchParams(qs || '')), ...Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== '')) };
  const m = match(method, pathname);
  if (!m) throw new ApiError(404, `No route for ${method} ${pathname}`);
  const user = resolveUser(database, token);
  if (!m.public && !user) throw new ApiError(401, 'Session expired. Please sign in again.');
  if (method === 'GET' && !m.noFail && Math.random() < MOCK_ERROR_RATE) throw new ApiError(503, 'Temporary server error (simulated). Please retry.');
  const ctx = buildCtx(database, user, m.params, query, body);
  const result = m.handler(ctx);
  saveDb();
  return result;
}
