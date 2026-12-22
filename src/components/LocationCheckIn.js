'use client';

import { useState } from 'react';
import { api } from '@/services';
import { useAuth } from '@/context/AuthContext';
import { USE_MOCK_DATA } from '@/lib/config';
import { Badge, Button, Field, Input, Modal } from '@/components/ui';

export function VerificationBadge({ verification }) {
  const status = verification?.status || 'unverified';
  return <Badge color={{ verified: 'success', suspicious: 'warning', rejected: 'danger' }[status] || 'slate'}>{status}</Badge>;
}

export function LocationCheckIn({ kind, visitId, onClose, onSubmit }) {
  const { user, setUser } = useAuth();
  const [consent, setConsent] = useState(false);
  const [proof, setProof] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const accepted = USE_MOCK_DATA || user?.locationConsentVersion === 1;
  const office = kind === 'office';
  async function run(task) {
    setBusy(true);
    setMessage('');
    try { await task(); } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return <Modal open title={office ? 'Office check-in' : 'Visit check-in'} onClose={onClose} size="sm" footer={accepted ?
    <Button loading={busy} onClick={() => run(async () => {
      const saved = await onSubmit(office ? {} : { otp: proof.trim() });
      if (saved !== false) onClose();
    })}>Check in</Button> :
    <Button loading={busy} disabled={!consent} onClick={() => run(async () => setUser(await api.post('/location/consent', { version: 1 })))}>Accept and continue</Button>}>
    <div className="space-y-3">
      {!accepted ? <><p className="text-sm">Founder OS records your check-in time, location, accuracy and verification outcome during working hours. Active shift tracking records positions until you check out or working hours end. Authorized managers use this evidence to review attendance and visits.</p>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /> I agree to this use of location data.</label></> :
        <>
          {!office && <>
            <Field label="Client verification code">
              <Input aria-label="Client verification code" inputMode="numeric" maxLength={6} value={proof} onChange={(event) => setProof(event.target.value)} />
            </Field>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(async () => {
              await api.post('/location/visit-otp', { visitId });
              setMessage('Code sent to the registered client number.');
            })}>Send code to client</Button>
          </>}
          <p className="text-xs text-[var(--muted)]">Check-ins without independent proof are recorded for review.</p>
        </>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </div>
  </Modal>;
}
