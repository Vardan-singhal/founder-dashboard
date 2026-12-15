'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { clientsService } from '@/services';
import { USER_STATUSES } from '@/lib/constants';
import { Button, Field, Input, Modal, Select, Textarea } from '@/components/ui';
import { UserSelect } from '@/components/pickers';

export function ClientFormModal({ open, onClose, client, onSaved }) {
  const toast = useToast(); const { isEmployee } = useAuth(); const [busy, setBusy] = useState(false);
  const empty = { name: '', company: '', industry: '', phone: '', email: '', address: '', city: '', ownerUserId: '', notes: '', status: 'active' };
  const [f, setF] = useState(empty);
  useEffect(() => { if (open) setF(client ? { ...empty, ...Object.fromEntries(Object.keys(empty).map((k) => [k, client[k] ?? ''])) } : empty); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, client]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return <Modal open={open} onClose={onClose} title={client ? 'Edit client' : 'New client'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.name.trim()} onClick={async () => { setBusy(true); try { const r = client ? await clientsService.update(client.id, f) : await clientsService.create({ ...f, ownerUserId: f.ownerUserId || undefined }); toast.success(client ? 'Client updated' : 'Client created'); onSaved?.(r); onClose(); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>{client ? 'Save' : 'Create'}</Button></>}>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Primary contact name" required><Input value={f.name} onChange={set('name')} /></Field><Field label="Company"><Input value={f.company} onChange={set('company')} /></Field><Field label="Industry"><Input value={f.industry} onChange={set('industry')} /></Field><Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field><Field label="Email"><Input value={f.email} onChange={set('email')} /></Field><Field label="City"><Input value={f.city} onChange={set('city')} /></Field><Field label="Address" className="sm:col-span-2"><Input value={f.address} onChange={set('address')} /></Field>{!isEmployee && <Field label="Account owner"><UserSelect value={f.ownerUserId} onChange={(v) => setF({ ...f, ownerUserId: v || '' })} placeholder="Me" /></Field>}{client && <Field label="Status"><Select value={f.status} onChange={set('status')} options={USER_STATUSES} /></Field>}<Field label="Notes" className="sm:col-span-2"><Textarea value={f.notes} onChange={set('notes')} /></Field></div>
  </Modal>;
}
