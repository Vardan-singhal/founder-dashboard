'use client';
import { useEffect, useState } from 'react';
import { addMinutes } from 'date-fns';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { visitsService } from '@/services';
import { toInputDateTime } from '@/lib/utils';
import { Button, Field, Input, Modal } from '@/components/ui';
import { AddressSearch } from '@/components/AddressSearch';
import { ClientSelect, LeadSelect, UserSelect } from '@/components/pickers';

export function VisitFormModal({ open, onClose, visit, defaults = {}, onSaved }) {
  const toast = useToast(); const { user, isEmployee } = useAuth(); const [busy, setBusy] = useState(false);
  const empty = { employeeId: isEmployee ? user.id : '', leadId: '', clientId: '', purpose: '', scheduledAt: '', loc: { address: '', lat: null, lng: null, placeName: '' } };
  const [f, setF] = useState(empty);
  useEffect(() => { if (open) setF(visit ? { employeeId: visit.employeeId, leadId: visit.leadId || '', clientId: visit.clientId || '', purpose: visit.purpose, scheduledAt: toInputDateTime(visit.scheduledAt), loc: { address: visit.address, lat: visit.lat, lng: visit.lng, placeName: visit.placeName } } : { ...empty, leadId: defaults.leadId || '', clientId: defaults.clientId || '', scheduledAt: toInputDateTime(addMinutes(new Date(), 120 - (new Date().getMinutes() % 30))) }); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, visit]);
  const valid = f.employeeId && f.scheduledAt && f.loc.lat != null && f.loc.lng != null && f.loc.address;
  return <Modal open={open} onClose={onClose} title={visit ? 'Edit visit' : 'Assign a field visit'} size="lg" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!valid} onClick={async () => { setBusy(true); try { const payload = { employeeId: f.employeeId, leadId: f.leadId || null, clientId: f.clientId || null, purpose: f.purpose || 'Field visit', scheduledAt: new Date(f.scheduledAt).toISOString(), address: f.loc.address, placeName: f.loc.placeName || f.loc.address.split(',')[0], lat: f.loc.lat, lng: f.loc.lng }; const r = visit ? await visitsService.update(visit.id, payload) : await visitsService.create(payload); toast.success(visit ? 'Visit updated' : 'Visit assigned'); onSaved?.(r); onClose(); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>{visit ? 'Save' : 'Assign visit'}</Button></>}>
    <div className="grid gap-4 sm:grid-cols-2">
      {!isEmployee && <Field label="Sales employee" required><UserSelect value={f.employeeId} onChange={(v) => setF({ ...f, employeeId: v || '' })} /></Field>}
      <Field label="Date & time" required><Input type="datetime-local" value={f.scheduledAt} onChange={(e) => setF({ ...f, scheduledAt: e.target.value })} /></Field>
      <Field label="Purpose" className={isEmployee ? '' : 'sm:col-span-2'}><Input value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} placeholder="e.g. Site survey, proposal discussion" /></Field>
      <Field label="Linked lead"><LeadSelect value={f.leadId} onChange={(v) => setF({ ...f, leadId: v || '' })} placeholder="None" /></Field>
      <Field label="Linked client"><ClientSelect value={f.clientId} onChange={(v) => setF({ ...f, clientId: v || '' })} placeholder="None" /></Field>
      <div className="sm:col-span-2"><p className="mb-2 text-sm font-medium">Location <span className="text-rose-500">*</span></p><AddressSearch value={f.loc} onChange={(loc) => setF({ ...f, loc })} /></div>
    </div>
  </Modal>;
}
