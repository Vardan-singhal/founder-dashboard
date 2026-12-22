// The ONLY transport in the app. Screens never import mock data; they call services, which call `api`.
import { USE_MOCK_DATA, USE_COOKIE_SESSION, API_BASE_URL, STORAGE_KEYS } from '@/lib/config';

export class HttpError extends Error { constructor(status, message, code, details) { super(message); this.status = status; this.code = code || 'ERROR'; this.details = details; } }
export const isNetworkError = (e) => e?.code === 'NETWORK' || e?.status === 0 || e?.name === 'TypeError';
export function inInstalledApp() {
  return typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
}
export const getToken = () => (typeof window === 'undefined' ? null : localStorage.getItem(STORAGE_KEYS.token));
export const setToken = (t) => { if (typeof window === 'undefined') return; if (t) localStorage.setItem(STORAGE_KEYS.token, t); else localStorage.removeItem(STORAGE_KEYS.token); };

let mockMod = null;
async function viaMock(method, path, params, body) {
  if (!mockMod) mockMod = await import('@/mock');
  try { return await mockMod.mockRequest(method, path, { params, body, token: getToken() }); }
  catch (e) { throw e instanceof HttpError ? e : Object.assign(new HttpError(e.status ?? 500, e.message, e.code), { cause: e }); }
}
function buildUrl(path, params) {
  const qs = new URLSearchParams(); Object.entries(params || {}).forEach(([k, v]) => { if (v != null && v !== '') qs.set(k, v); });
  const base = API_BASE_URL.replace(/\/$/, ''); const q = qs.toString(); return `${base}${path}${q ? (path.includes('?') ? '&' : '?') + q : ''}`;
}
async function viaHttp(method, path, params, body, headers = {}) {
  const token = USE_COOKIE_SESSION ? null : getToken(); let res;
  const multipart = body instanceof FormData;
  try { res = await fetch(buildUrl(path, params), { method, headers: { ...(!multipart ? { 'Content-Type': 'application/json' } : {}), Accept: 'application/json', ...(USE_COOKIE_SESSION && inInstalledApp() ? { 'X-Founder-Client': 'pwa' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: multipart ? body : body !== undefined ? JSON.stringify(body) : undefined, credentials: 'include' }); }
  catch (e) { throw new HttpError(0, 'Network error. Check your connection.', 'NETWORK'); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(res.status, json.error?.message || res.statusText || 'Request failed', json.error?.code, json.error?.details);
  return json.data !== undefined ? json.data : json;
}
export async function request(method, path, { params, body, headers } = {}) {
  try { return USE_MOCK_DATA ? await viaMock(method, path, params, body) : await viaHttp(method, path, params, body, headers); }
  catch (e) { if (e.status === 401 && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('founderos:unauthorized')); throw e; }
}
export const api = {
  request,
  get: (path, params) => request('GET', path, { params }),
  post: (path, body, headers) => request('POST', path, { body: body ?? {}, headers }),
  patch: (path, body) => request('PATCH', path, { body: body ?? {} }),
  delete: (path) => request('DELETE', path),
};
