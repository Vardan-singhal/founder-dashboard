'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { authService } from '@/services';
import { Button, Card, Field, Input, Spinner } from '@/components/ui';

export default function FirstPasswordPage() {
  const { user, loading, refresh, logout } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmation: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || busy) return;
    if (!user) router.replace('/login');
    else if (!user.mustChangePassword) router.replace('/dashboard');
  }, [user, loading, busy, router]);

  if (loading || !user?.mustChangePassword) {
    return <div className="flex justify-center"><Spinner className="h-8 w-8" /></div>;
  }

  const changeField = (field) => (event) => setForm({ ...form, [field]: event.target.value });
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (form.newPassword !== form.confirmation) {
      setError('The new passwords do not match.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await authService.changePassword(form.currentPassword, form.newPassword);
      toast.success('Password updated. Sign in again with your new password.');
      await refresh();
      router.replace('/login');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      await logout();
      router.replace('/login');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="w-full max-w-md">
    <h1 className="mb-3 text-3xl font-bold text-[var(--heading)]">Set your password</h1>
    <p className="mb-6 text-sm text-[var(--muted)]">Enter the temporary password from your welcome email and choose a new password for {user.email}.</p>
    <Card>
      <form className="space-y-4" onSubmit={submit}>
        <Field label="Temporary password" required>
          <Input type="password" aria-label="Temporary password" autoComplete="current-password" required value={form.currentPassword} onChange={changeField('currentPassword')} />
        </Field>
        <Field label="New password" hint="Use at least 12 characters." required>
          <Input type="password" aria-label="New password" autoComplete="new-password" required minLength={12} value={form.newPassword} onChange={changeField('newPassword')} />
        </Field>
        <Field label="Confirm new password" required>
          <Input type="password" aria-label="Confirm new password" autoComplete="new-password" required value={form.confirmation} onChange={changeField('confirmation')} />
        </Field>
        {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
        <Button type="submit" className="w-full" loading={busy}>Save new password</Button>
        <Button variant="ghost" className="w-full" disabled={busy} onClick={signOut}>Back to sign in</Button>
      </form>
    </Card>
  </div>;
}
