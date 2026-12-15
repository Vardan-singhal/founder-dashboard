'use client';
import { useEffect } from 'react';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AuthProvider } from '@/context/AuthContext';
import { AppStateProvider } from '@/context/AppStateContext';

function PWARegister() {
  useEffect(() => { if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {}); }, []);
  return null;
}
export function Providers({ children }) {
  return (
    <ThemeProvider><ToastProvider><AuthProvider><AppStateProvider>{children}<PWARegister /></AppStateProvider></AuthProvider></ToastProvider></ThemeProvider>
  );
}
