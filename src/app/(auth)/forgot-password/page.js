'use client';

import { useState } from 'react';
import Link from 'next/link';
import { authService } from '@/services';
import { Button, Card, Field, Input } from '@/components/ui';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await authService.forgotPassword(email);
      setSent(true);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="w-full max-w-md">
    <h1 className="mb-3 text-3xl font-bold text-[var(--heading)]">Forgot your password?</h1>
    <p className="mb-6 text-sm text-[var(--muted)]">Enter your registered email to receive a password reset link.</p>
    <Card>
      {sent ? <p role="status" className="text-sm leading-relaxed text-[var(--text)]">If an active account exists for this email, a password reset link will be sent. Check your inbox and spam folder. The link expires in 30 minutes.</p> :
        <form onSubmit={submit} className="space-y-4">
          <Field label="Registered email" required>
            <Input type="email" aria-label="Registered email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" />
          </Field>
          {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
          <Button type="submit" className="w-full" loading={busy}>Send reset link</Button>
        </form>}
      <Link href="/login" className="mt-5 block text-center text-sm font-semibold text-[var(--link)] hover:underline">Back to sign in</Link>
    </Card>
  </div>;
}
