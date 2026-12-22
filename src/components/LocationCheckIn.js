'use client';

import { useEffect, useRef, useState } from 'react';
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
  const [photo, setPhoto] = useState('');
  const [camera, setCamera] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const video = useRef(null);
  const accepted = USE_MOCK_DATA || user?.locationConsentVersion === 1;
  const office = kind === 'office';
  useEffect(() => {
    if (!camera) return;
    let live = true, stream, timer;
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('This device cannot open the camera.');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: camera === 'qr' ? 'environment' : 'user' }, audio: false });
        if (!live) { stream.getTracks().forEach((track) => track.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
        if (camera !== 'qr' || !live) return;
        const { default: scan } = await import('jsqr');
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d', { willReadFrequently: true });
        timer = setInterval(() => {
          const current = video.current;
          if (!live || !current?.videoWidth) return;
          canvas.width = Math.min(current.videoWidth, 640);
          canvas.height = Math.round(current.videoHeight * canvas.width / current.videoWidth);
          context.drawImage(current, 0, 0, canvas.width, canvas.height);
          const result = scan(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          if (result && /^\d+\.[A-Za-z0-9_-]{43}$/.test(result.data)) {
            setProof(result.data);
            setCamera(null);
          }
        }, 250);
      } catch (failure) {
        if (!live) return;
        setMessage(failure.message || 'Camera unavailable.');
        setCamera(null);
      }
    }
    start();
    return () => { live = false; clearInterval(timer); stream?.getTracks().forEach((track) => track.stop()); };
  }, [camera]);

  async function run(task) {
    setBusy(true);
    setMessage('');
    try { await task(); } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  function capture() {
    const current = video.current;
    if (!current?.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(current.videoWidth, 640);
    canvas.height = Math.round(current.videoHeight * canvas.width / current.videoWidth);
    canvas.getContext('2d').drawImage(current, 0, 0, canvas.width, canvas.height);
    setPhoto(canvas.toDataURL('image/jpeg', 0.78));
    setCamera(null);
  }

  return <Modal open title={office ? 'Office check-in' : 'Visit check-in'} onClose={onClose} size="sm" footer={accepted ?
    <Button loading={busy} disabled={!photo} onClick={() => run(async () => {
      const saved = await onSubmit({ selfie: photo, ...(office ? { officeCode: proof.trim() } : { otp: proof.trim() }) });
      if (saved !== false) onClose();
    })}>Check in</Button> :
    <Button loading={busy} disabled={!consent} onClick={() => run(async () => setUser(await api.post('/location/consent', { version: 1 })))}>Accept and continue</Button>}>
    <div className="space-y-3">
      {!accepted ? <><p className="text-sm">Founder OS records your check-in photo, check-in time, location, accuracy and verification outcome during working hours. Active shift tracking records positions until you check out or working hours end. Authorized managers use this evidence to review attendance and visits.</p>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /> I agree to this use of location and camera data.</label></> :
        <>
          <Field label={office ? 'Office QR code' : 'Client verification code'}>
            <Input aria-label={office ? 'Office QR code' : 'Client verification code'} inputMode={office ? 'text' : 'numeric'} maxLength={office ? 64 : 6} value={proof} onChange={(event) => setProof(event.target.value)} />
          </Field>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => office ? setCamera('qr') : run(async () => {
            await api.post('/location/visit-otp', { visitId });
            setMessage('Code sent to the registered client number.');
          })}>{office ? 'Scan office QR' : 'Send code to client'}</Button>
          <p className="text-xs text-[var(--muted)]">Check-ins without independent proof are recorded for review.</p>
          {camera ? <><video ref={video} autoPlay muted playsInline className="w-full rounded-xl" />{camera === 'selfie' && <Button size="sm" onClick={capture}>Capture selfie</Button>} <Button size="sm" variant="secondary" onClick={() => setCamera(null)}>Close camera</Button></> : <Button size="sm" variant="secondary" onClick={() => setCamera('selfie')}>{photo ? 'Retake selfie' : 'Open selfie camera'}</Button>}
          {photo && !camera && <p className="text-xs text-[var(--muted)]">Selfie captured for private review.</p>}
        </>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </div>
  </Modal>;
}
