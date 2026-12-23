'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, LockKeyhole, Mail } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { USE_MOCK_DATA } from '@/lib/config';
import { Button, Card, Field, Input, Segmented } from '@/components/ui';
import { InstallAppButton } from '@/components/InstallAppButton';

const DEMO = [
  { label: 'Owner', email: 'rohan@nexorainteriors.in' },
  { label: 'Sales manager', email: 'priya@nexorainteriors.in' },
  { label: 'Delivery manager', email: 'amit@nexorainteriors.in' },
  { label: 'Sales employee', email: 'sneha@nexorainteriors.in' },
  { label: 'Site employee', email: 'vikram@nexorainteriors.in' },
];

function loginDestination(account) {
  if (account?.mustChangePassword) return '/reset-password';
  const next = new URLSearchParams(window.location.search).get('next');
  if (next?.startsWith('/')) {
    try {
      const url = new URL(next, window.location.origin);
      const appSection = /^\/(dashboard|action-centre|activity|clients|departments|employees|enquiries|invoices|leads|meetings|notifications|projects|quotations|reports|search|settings|tasks|tracking|visits)(?:\/|$)/;
      if (url.origin === window.location.origin && appSection.test(url.pathname)) return url.pathname + url.search + url.hash;
    } catch { /* Use the dashboard if the destination is invalid. */ }
  }
  return '/dashboard';
}

export default function LoginPage() {
  const { login, user, loading } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [form, setForm] = useState({ email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loginType, setLoginType] = useState('owner');

  useEffect(() => { if (!loading && user) router.replace(loginDestination(user)); }, [user, loading, router]);
  const submit = async (e, creds) => {
    e?.preventDefault();
    const c = creds || form;
    const destination = loginDestination();
    setBusy(true); setError('');
    try {
      const account = await login(c.email, c.password);
      if (!account?.mustChangePassword) toast.success('Welcome back');
      router.replace(account?.mustChangePassword ? '/reset-password' : destination);
    }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="w-full max-w-md">
      <div className="mb-7">
        <p className="fo-eyebrow mb-2">Welcome back</p>
        <h1 className="text-[32px] font-bold leading-tight tracking-[-.035em] text-[var(--heading)] dark:text-[var(--slate-600)]">Sign in to your workspace</h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">Pick up where your team left off.</p>
      </div>

      <Card dense padded={false} className="overflow-hidden">
        <form onSubmit={submit} className="space-y-5 p-6 sm:p-7">
          <div className="space-y-2">
            <Segmented value={loginType} onChange={setLoginType} options={[{ value: 'owner', label: 'Owner login' }, { value: 'staff', label: 'Employee login' }]} />
            {loginType === 'staff' && <p className="text-xs leading-relaxed text-[var(--muted)]">Employees and managers can sign in with their work email and password. First time? Use the temporary password from your welcome email.</p>}
          </div>
          <Field label="Work email" required>
            <div className="relative"><Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" /><Input type="email" aria-label="Work email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@company.com" className="fo-input-icon" /></div>
          </Field>
          <Field label="Password" required>
            <div className="relative"><LockKeyhole className="pointer-events-none absolute z-10 left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" strokeWidth={1.8} aria-hidden="true" /><Input type="password" aria-label="Password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Enter your password" className="fo-input-icon" /></div>
          </Field>
          {!USE_MOCK_DATA && <div className="flex justify-end"><Link href="/forgot-password" className="text-sm font-semibold text-[var(--link)] hover:underline">Forgot password?</Link></div>}
          {error && <p role="alert" className="rounded-[14px] bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] px-4 py-3 text-[13px] font-medium text-[var(--status-text)]">{error}</p>}
          <div className="space-y-3">
            <Button type="submit" size="lg" className="w-full" loading={busy}>Sign in</Button>
            <InstallAppButton />
          </div>
        </form>
        <div className="border-t border-[var(--divider)] px-6 py-4 text-center text-[13px] text-[var(--muted)]">New company? <Link href="/register" className="font-semibold text-[var(--link)] hover:underline">Create your workspace</Link></div>
      </Card>

      {USE_MOCK_DATA && (
        <Card className="mt-4" title="Explore the demo" subtitle="One click to sign in · password123" dense>
          <div className="flex flex-wrap gap-2">{DEMO.map((d) => <Button key={d.email} variant="secondary" size="sm" disabled={busy} onClick={(e) => submit(e, { email: d.email, password: 'password123' })}>{d.label}<ArrowRight className="h-3.5 w-3.5" /></Button>)}</div>
        </Card>
      )}
    </div>
  );
}
