'use client';
import { useEffect } from 'react';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider, useToast } from '@/context/ToastContext';
import { AuthProvider } from '@/context/AuthContext';
import { AppStateProvider } from '@/context/AppStateContext';
import { PushConsent } from '@/components/PushConsent';

function PWARegister() {
  const toast = useToast();
  useEffect(() => {
    const workers = 'serviceWorker' in navigator && window.isSecureContext && process.env.NODE_ENV === 'production' ? navigator.serviceWorker : null;
    let registration;
    let controller = workers?.controller;
    let lastCheck = 0;
    const checkUpdate = () => {
      if (!registration || document.visibilityState !== 'visible' || Date.now() - lastCheck < 30000) return;
      lastCheck = Date.now();
      registration.update().catch(() => {});
    };
    const controllerChanged = () => {
      if (controller && workers.controller !== controller) {
        toast.info('An updated CRM version is ready.', {
          duration: 15000,
          action: { label: 'Refresh app', onClick: () => window.location.reload() },
        });
      }
      controller = workers.controller;
    };
    if (workers) {
      workers.addEventListener('controllerchange', controllerChanged);
      workers.register('/sw.js').then((result) => { registration = result; lastCheck = Date.now(); }).catch(() => {});
      document.addEventListener('visibilitychange', checkUpdate);
      window.addEventListener('pageshow', checkUpdate);
    }
    const viewport = window.visualViewport;
    const resize = () => {
      const root = document.documentElement;
      const unzoomed = viewport && viewport.scale === 1;
      root.style.setProperty('--fo-visible-height', unzoomed ? viewport.height + 'px' : '100dvh');
      root.style.setProperty('--fo-visible-top', unzoomed ? viewport.offsetTop + 'px' : '0px');
      root.toggleAttribute('data-keyboard-open', Boolean(unzoomed && window.innerHeight - viewport.height > 140));
    };
    resize();
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    window.addEventListener('resize', resize);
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
      workers?.removeEventListener('controllerchange', controllerChanged);
      document.removeEventListener('visibilitychange', checkUpdate);
      window.removeEventListener('pageshow', checkUpdate);
      window.removeEventListener('beforeinstallprompt', capture);
      window.removeEventListener('appinstalled', installed);
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
      window.removeEventListener('resize', resize);
    };
  }, [toast]);
  return null;
}
export function Providers({ children }) {
  return (
    <ThemeProvider><ToastProvider><AuthProvider><AppStateProvider>{children}<PWARegister /><PushConsent /></AppStateProvider></AuthProvider></ToastProvider></ThemeProvider>
  );
}
