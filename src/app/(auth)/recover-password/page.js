'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authService } from '@/services';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button, Card, Field, Input, Spinner } from '@/components/ui';

function subscribeToHash(callback) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function getToken() {
  return new URLSearchParams(window.location.hash.slice(1)).get('token') || '';
}

export default function RecoverPasswordPage() {
  const token = useSyncExternalStore(subscribeToHash, getToken, () => null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { refresh } = useAuth();
  const toast = useToast();
  const router = useRouter();

  async function submit(event) {
    event.preventDefault();
    if (password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await authService.resetPassword(token, password);
      await refresh();
      toast.success('Password reset successfully. Sign in with your new password.');
      router.replace('/login');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (token === null) return <Spinner />;
  return <div className="w-full max-w-md">
    <h1 className="mb-3 text-3xl font-bold text-[var(--heading)]">Reset your password</h1>
    <p className="mb-6 text-sm text-[var(--muted)]">Choose a new password to access your workspace.</p>
    <Card>
      {/^[a-f0-9]{64}$/.test(token) ? <form onSubmit={submit} className="space-y-4">
        <Field label="New password" required hint="Use at least 8 characters.">
          <Input type="password" aria-label="New password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
        </Field>
        <Field label="Confirm password" required>
          <Input type="password" aria-label="Confirm password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
        </Field>
        {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
        <Button type="submit" className="w-full" loading={busy}>Reset password</Button>
      </form> : <p role="alert" className="text-sm text-[var(--danger)]">This reset link is invalid. Request a new one.</p>}
      <Link href="/forgot-password" className="mt-5 block text-center text-sm font-semibold text-[var(--link)] hover:underline">Request a new reset link</Link>
      <Link href="/login" className="mt-3 block text-center text-sm text-[var(--muted)] hover:underline">Back to sign in</Link>
    </Card>
  </div>;
}
