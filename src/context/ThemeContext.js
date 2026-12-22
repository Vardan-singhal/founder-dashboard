'use client';

import { createContext, useContext, useSyncExternalStore } from 'react';
import { STORAGE_KEYS } from '@/lib/config';

const Ctx = createContext({ theme: 'light', toggle: () => {} });
const themeEvent = 'founderos:theme-changed';
let sessionTheme;

function getTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  return sessionTheme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}

function applyTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute('content', theme === 'dark' ? '#1B2040' : '#A9C4EC'));
}

function subscribe(callback) {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const update = () => {
    applyTheme(getTheme());
    callback();
  };
  media.addEventListener('change', update);
  window.addEventListener('storage', update);
  window.addEventListener(themeEvent, update);
  window.addEventListener('pageshow', update);
  update();
  return () => {
    media.removeEventListener('change', update);
    window.removeEventListener('storage', update);
    window.removeEventListener(themeEvent, update);
    window.removeEventListener('pageshow', update);
  };
}

function toggle() {
  const next = getTheme() === 'dark' ? 'light' : 'dark';
  sessionTheme = next;
  try { localStorage.setItem(STORAGE_KEYS.theme, next); } catch { /* Keep the session preference. */ }
  applyTheme(next);
  window.dispatchEvent(new Event(themeEvent));
}

export function ThemeProvider({ children }) {
  const theme = useSyncExternalStore(subscribe, getTheme, () => 'light');
  return <Ctx.Provider value={{ theme, toggle }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
