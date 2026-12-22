'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button, Card, Field, Input } from '@/components/ui';
import { InstallAppButton } from '@/components/InstallAppButton';

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [f, setF] = useState({ companyName: '', industry: '', city: '', ownerName: '', email: '', phone: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const minimumPasswordLength = 8;

  const submit = async (e) => {
    e.preventDefault();
    if (f.password.length < minimumPasswordLength) return setError(`Use at least ${minimumPasswordLength} characters for your password.`);
    if (f.password !== f.confirm) return setError('Those passwords do not match.');
    setBusy(true); setError('');
    try { await register(f); toast.success('Your workspace is ready'); router.replace('/dashboard'); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="w-full max-w-xl">
      <div className="mb-6">
        <p className="fo-eyebrow mb-2">A fresh start</p>
        <h1 className="text-[32px] font-bold leading-tight tracking-[-.035em] text-[var(--heading)] dark:text-[var(--slate-600)]">Create your company workspace</h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">You’ll start as the Owner. Add managers and employees whenever you’re ready.</p>
      </div>
      <Card dense padded={false}>
        <form onSubmit={submit} className="space-y-5 p-6 sm:p-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name" required className="sm:col-span-2"><Input required value={f.companyName} onChange={set('companyName')} placeholder="e.g. Nexora Interiors" /></Field>
            <Field label="Industry"><Input value={f.industry} onChange={set('industry')} placeholder="e.g. Interior services" /></Field>
            <Field label="City"><Input value={f.city} onChange={set('city')} placeholder="e.g. Pune" /></Field>
            <Field label="Your name" required><Input required value={f.ownerName} onChange={set('ownerName')} /></Field>
            <Field label="Phone"><Input value={f.phone} onChange={set('phone')} placeholder="+91" /></Field>
            <Field label="Work email" required className="sm:col-span-2"><Input type="email" required value={f.email} onChange={set('email')} placeholder="you@company.com" /></Field>
            <Field label="Password" required hint={`At least ${minimumPasswordLength} characters`}><Input type="password" required value={f.password} onChange={set('password')} /></Field>
            <Field label="Confirm password" required><Input type="password" required value={f.confirm} onChange={set('confirm')} /></Field>
          </div>
          {error && <p role="alert" className="rounded-[14px] bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] px-4 py-3 text-[13px] font-medium text-[var(--status-text)]">{error}</p>}
          <div className="space-y-3">
            <Button type="submit" size="lg" className="w-full" loading={busy}>Create workspace</Button>
            <InstallAppButton />
          </div>
        </form>
        <div className="border-t border-[var(--divider)] px-6 py-4 text-center text-[13px] text-[var(--muted)]">Already have a workspace? <Link href="/login" className="font-semibold text-[var(--link)] hover:underline">Sign in</Link></div>
      </Card>
    </div>
  );
}
