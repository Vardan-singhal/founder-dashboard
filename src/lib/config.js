// Single switch between the in-browser mock engine and the real backend.
// Flip NEXT_PUBLIC_USE_MOCK_DATA=false and set NEXT_PUBLIC_API_BASE_URL to go live. No screen changes needed.
export const USE_MOCK_DATA = (process.env.NEXT_PUBLIC_USE_MOCK_DATA ?? 'true') !== 'false';
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || '/api/v1';
export const USE_COOKIE_SESSION = !USE_MOCK_DATA && API_BASE_URL.replace(/\/$/, '') === '/api/v1';
export const MOCK_ERROR_RATE = Number(process.env.NEXT_PUBLIC_MOCK_ERROR_RATE ?? 0.04);
export const MOCK_DELAY = [Number(process.env.NEXT_PUBLIC_MOCK_MIN_DELAY ?? 200), Number(process.env.NEXT_PUBLIC_MOCK_MAX_DELAY ?? 700)];
export const ENABLE_ROLE_SWITCHER = USE_MOCK_DATA && (process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER ?? 'true') !== 'false';
export const STORAGE_KEYS = { db: 'founderos_db_v1', token: 'founderos_token', theme: 'founderos_theme', queue: 'founderos_offline_queue', shift: 'founderos_active_shift', sidebar: 'founderos_sidebar' };
export const APP_NAME = 'Arka Founder Dashboard';
