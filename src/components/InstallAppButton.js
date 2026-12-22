'use client';

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { APP_NAME } from '@/lib/config';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui';

export function InstallAppButton({ dock = false, collapsed = false }) {
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(null);
  const [instructions, setInstructions] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const refresh = () => {
      setPrompt(window.founderInstallPrompt || null);
      setInstalled(displayMode.matches || navigator.standalone === true);
    };
    const onInstalled = () => { setInstalled(true); setInstructions(false); };
    refresh();
    window.addEventListener('founderos:install-available', refresh);
    window.addEventListener('appinstalled', onInstalled);
    displayMode.addEventListener('change', refresh);
    return () => {
      window.removeEventListener('founderos:install-available', refresh);
      window.removeEventListener('appinstalled', onInstalled);
      displayMode.removeEventListener('change', refresh);
    };
  }, []);

  async function install() {
    if (!prompt) {
      setInstructions((value) => !value);
      return;
    }
    setBusy(true);
    setInstructions(false);
    let accepted = false;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      accepted = choice.outcome === 'accepted';
    } catch {
      setInstructions(true);
    } finally {
      if (window.founderInstallPrompt === prompt) window.founderInstallPrompt = null;
      window.dispatchEvent(new Event('founderos:install-available'));
      if (accepted) setInstalled(true);
      setBusy(false);
    }
  }

  if (installed !== false) return null;

  return (
    <div>
      {dock ? (
        <button type="button" onClick={install} disabled={busy} className={cn('fo-dock-item w-full text-[var(--link)]', collapsed && 'justify-center px-0')} title="Install app" aria-label="Install app" aria-expanded={!prompt ? instructions : undefined}>
          <Download className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          {!collapsed && <span>Install app</span>}
          {collapsed && <span className="fo-dock-tooltip">Install app</span>}
        </button>
      ) : (
        <Button type="button" variant="outline" size="lg" icon={Download} className="w-full" loading={busy} onClick={install} aria-expanded={!prompt ? instructions : undefined}>Install app</Button>
      )}
      {instructions && <p className={cn('py-2 text-xs leading-relaxed text-[var(--muted)]', dock ? 'px-3' : 'text-center')}>Use your browser menu to install or add {APP_NAME} to your home screen. On iPhone or iPad, use Safari’s Share menu and Add to Home Screen.</p>}
    </div>
  );
}
