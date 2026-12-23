'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { AppShell } from '@/components/layout/AppShell';
import { Spinner } from '@/components/ui';

export default function AppLayout({ children }) {
  const { user, loading } = useAuth(); const router = useRouter();
  useEffect(() => {
    if (loading) return;
    if (!user) {
      const target = window.location.pathname + window.location.search + window.location.hash;
      router.replace(target === '/dashboard' ? '/login' : `/login?next=${encodeURIComponent(target)}`);
    }
    else if (user.mustChangePassword) router.replace('/reset-password');
  }, [loading, user, router]);
  if (loading || !user || user.mustChangePassword) return <div className="grid min-h-screen place-items-center bg-slate-50 dark:bg-slate-950"><div className="flex flex-col items-center gap-3"><Spinner className="h-8 w-8" /><p className="text-sm text-slate-500">Loading your workspace…</p></div></div>;
  return <AppShell>{children}</AppShell>;
}
