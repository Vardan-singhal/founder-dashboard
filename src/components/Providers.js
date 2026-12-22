'use client';
import { useEffect } from 'react';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AuthProvider } from '@/context/AuthContext';
import { AppStateProvider } from '@/context/AppStateContext';

function PWARegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator && window.isSecureContext && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    const capture = (event) => {
      event.preventDefault();
      window.founderInstallPrompt = event;
      window.dispatchEvent(new Event('founderos:install-available'));
    };
    const installed = () => {
      window.founderInstallPrompt = null;
      window.dispatchEvent(new Event('founderos:install-available'));
    };
    window.addEventListener('beforeinstallprompt', capture);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', capture);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);
  return null;
}
export function Providers({ children }) {
  return (
    <ThemeProvider><ToastProvider><AuthProvider><AppStateProvider>{children}<PWARegister /></AppStateProvider></AuthProvider></ToastProvider></ThemeProvider>
  );
}
