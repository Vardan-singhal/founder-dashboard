'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Navigation, MapPin, LogOut, Camera, Pencil, Trash2, XCircle, CheckCircle2, AlertTriangle, CloudUpload, Phone, WifiOff } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAppState } from '@/context/AppStateContext';
import { useQuery } from '@/hooks/useQuery';
import { useGeolocation } from '@/hooks/useGeolocation';
import { visitsService, hasQueued } from '@/services';
import { USE_MOCK_DATA } from '@/lib/config';
import { VISIT_STATUSES } from '@/lib/constants';
import { evaluateCheckIn, isLateArrival } from '@/lib/rules';
import { cn, fmtDateTime, fmtTime, fmtDistance, fmtMinutes, readFileAsDataUrl } from '@/lib/utils';
import { Badge, Button, Card, ConfirmDialog, DescriptionList, ErrorState, Field, Modal, PageHeader, Skeleton, StatusBadge, Textarea } from '@/components/ui';
import { LocationCheckIn, VerificationBadge } from '@/components/LocationCheckIn';
import { MapView } from '@/components/MapView';
import { VisitFormModal } from '@/components/visits/VisitFormModal';

export default function VisitDetailPage() {
  const { id } = useParams(); const router = useRouter(); const toast = useToast(); const { can, user, isEmployee, settings } = useAuth(); const { offline } = useAppState();
  const { data: v, loading, error, refetch, setData } = useQuery(() => visitsService.get(id), [id]);
  const geo = useGeolocation(); const [modal, setModal] = useState(null); const [busy, setBusy] = useState(false); const [queued, setQueued] = useState(false); const [preview, setPreview] = useState(null);
  useEffect(() => { setQueued(hasQueued(id)); const h = () => { setQueued(hasQueued(id)); refetch(true); }; window.addEventListener('founderos:synced', h); window.addEventListener('founderos:queue', h); return () => { window.removeEventListener('founderos:synced', h); window.removeEventListener('founderos:queue', h); }; }, [id, refetch]);
  if (loading && !v) return <div className="space-y-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-72" /></div>;
  if (error && !v) return <ErrorState error={error} onRetry={refetch} />;
  const mine = v.employeeId === user.id; const radius = v.radiusM || settings?.visitRadiusM || 150; const canAct = mine && can('visits', 'edit'); const canManage = !isEmployee && can('visits', 'edit');
  const act = async (fn, ok) => { setBusy(true); try { const r = await fn(); if (ok) toast.success(ok); if (r?.id) setData((d) => ({ ...d, ...r })); else refetch(true); } catch (e) { toast.error(e); } finally { setBusy(false); } };
  const doCheckIn = async (pos) => {
    setBusy(true);
    try {
      const r = await visitsService.checkIn(v.id, pos, user.id);
      if (r.queued) { const ev = evaluateCheckIn(v, pos, radius); setData((d) => ({ ...d, status: 'arrived', syncStatus: 'pending', checkIn: { at: new Date().toISOString(), lat: pos.lat, lng: pos.lng, accuracy: pos.accuracy, distanceM: ev.distanceM, verification: { status: 'unverified', reasons: ['Pending offline sync'] } } })); setQueued(true); toast.info('Offline: check-in saved on this device and will sync automatically.'); }
      else { setData((d) => ({ ...d, ...r.data })); toast.success('Checked in ? ' + (r.data.checkIn.verification?.status || 'unverified')); }
      return true;
    } catch (e) { toast.error(e); return false; } finally { setBusy(false); }
  };
  const arrive = async (proof) => { try { const pos = await geo.getPosition(); return doCheckIn({ ...pos, ...proof }); } catch (e) { setPreview({ error: e.message }); return false; } };
  const markers = [{ id: 'target', lat: v.lat, lng: v.lng, color: '#3A2F6B', label: '1', popup: <span>Assigned location<br />{v.address}</span> }];
  if (v.checkIn?.lat != null) markers.push({ id: 'checkin', lat: v.checkIn.lat, lng: v.checkIn.lng, type: 'dot', color: (v.checkIn.verification?.status === 'verified') ? '#4E9B7E' : '#C95B5B', popup: <span>Check-in position · {fmtDistance(v.checkIn.distanceM)} away</span> });
  return <div className="space-y-5">
    <PageHeader back="/visits" title={v.purpose} badge={<><StatusBadge list={VISIT_STATUSES} value={v.status} />{(queued || v.syncStatus === 'pending') && <Badge color="amber"><CloudUpload className="h-3 w-3" /> pending sync</Badge>}{!offline.online && <Badge color="rose"><WifiOff className="h-3 w-3" /> offline</Badge>}</>} subtitle={<span>{fmtDateTime(v.scheduledAt)} · {v.employeeName}{v.leadName && <> · Lead: <Link href={`/leads/${v.leadId}`} className="text-indigo-600 hover:underline">{v.leadName}</Link></>}{v.clientName && <> · Client: <Link href={`/clients/${v.clientId}`} className="text-indigo-600 hover:underline">{v.clientName}</Link></>}</span>}
      actions={<>{canManage && v.status === 'planned' && <Button variant="ghost" icon={Pencil} onClick={() => setModal('edit')}>Edit</Button>}{canManage && !['completed', 'missed'].includes(v.status) && <Button variant="ghost" icon={XCircle} className="text-rose-600" onClick={() => setModal('missed')}>Mark missed</Button>}{can('visits', 'delete') && <Button variant="ghost" icon={Trash2} className="text-rose-600" onClick={() => setModal('delete')}>Delete</Button>}</>} />
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <div className="relative">
          <MapView className="h-80 sm:h-[420px]" markers={markers} circles={[{ lat: v.lat, lng: v.lng, radius, color: '#7F9FD6' }]} fitKey={`${v.id}-${markers.length}`} />
          <div className="fo-glass-strong absolute left-4 top-4 max-w-[calc(100%_-_72px)] rounded-[18px] p-4 sm:max-w-sm">
            <p className="fo-eyebrow mb-1 text-[9px]">Assigned location</p>
            <p className="text-[13px] font-bold leading-snug text-[var(--heading)] dark:text-[var(--slate-600)]">{v.placeName || v.address}</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">{v.address}</p>
            <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--muted)]"><span className="tabular font-semibold">{fmtTime(v.scheduledAt)}</span><span>·</span><span>{v.employeeName}</span></div>
          </div>
        </div>
        <Card title="Visit record" dense><DescriptionList items={[['Address', v.address], ['Scheduled', fmtDateTime(v.scheduledAt)], ['Assigned by', v.assignedByName], ['Verification radius', `${radius} m`], ['Coordinates', `${Number(v.lat).toFixed(5)}, ${Number(v.lng).toFixed(5)}`], v.lead?.phone && ['Contact', <a key="ph" href={`tel:${v.lead.phone}`} className="inline-flex items-center gap-1 text-indigo-600"><Phone className="h-3.5 w-3.5" />{v.lead.phone}</a>]]} /><div className="mt-3 flex flex-wrap gap-2"><a href={`https://www.google.com/maps/dir/?api=1&destination=${v.lat},${v.lng}`} target="_blank" rel="noreferrer"><Button variant="secondary" size="sm" icon={Navigation}>Navigate</Button></a></div></Card>
        {(v.checkIn || v.checkOut) && <Card title="Check-in / check-out record">
          <div className="grid gap-4 sm:grid-cols-2">
            {v.checkIn && <div className={cn('rounded-xl border p-3', (v.checkIn.verification?.status === 'verified') ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40' : 'border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40')}><p className="flex items-center gap-2 text-sm font-semibold">{(v.checkIn.verification?.status === 'verified') ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertTriangle className="h-4 w-4 text-rose-600" />}Arrived {fmtTime(v.checkIn.at)}<VerificationBadge verification={v.checkIn.verification} />{isLateArrival(v, settings) && <Badge color="amber">late</Badge>}</p><p className="mt-1 text-xs">{v.checkIn.distanceM == null ? 'No device position recorded' : `${fmtDistance(v.checkIn.distanceM)} from assigned location · ${v.checkIn.verification?.status || 'unverified'}`}{v.checkIn.accuracy ? ` · ±${v.checkIn.accuracy} m accuracy` : ''}{v.checkIn.offlineQueued ? ' · synced from offline queue' : ''}</p></div>}
            {v.checkOut && <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="flex items-center gap-2 text-sm font-semibold"><LogOut className="h-4 w-4" />Checked out {fmtTime(v.checkOut.at)}</p><p className="mt-1 text-xs">{fmtMinutes(v.checkOut.durationMin)} on site</p>{v.checkOut.note && <p className="mt-2 text-sm">{v.checkOut.note}</p>}{v.checkOut.photoUrl && <img src={v.checkOut.photoUrl} alt="Visit" className="mt-2 max-h-48 rounded-lg object-cover" />}</div>}
          </div>
        </Card>}
        {v.status === 'missed' && <Card><p className="text-sm text-rose-700 dark:text-rose-300">Marked missed {v.missedAt ? fmtDateTime(v.missedAt) : ''}{v.missedReason ? ` — ${v.missedReason}` : ''}.</p></Card>}
      </div>
      <div className="space-y-4">
        {canAct && ['planned', 'on_the_way', 'arrived'].includes(v.status) && <Card title="Field actions" subtitle="Large buttons for use on the move">
          <div className="space-y-3">
            {v.status === 'planned' && <Button size="xl" variant="secondary" className="w-full" icon={Navigation} loading={busy} onClick={() => act(() => visitsService.start(v.id), 'Marked on the way')}>On my way</Button>}
            {['planned', 'on_the_way'].includes(v.status) && <Button size="xl" className="w-full" icon={MapPin} loading={busy || geo.busy} onClick={() => USE_MOCK_DATA ? arrive() : setModal('checkin')}>I&apos;ve arrived</Button>}
            {v.status === 'arrived' && <Button size="xl" variant="success" className="w-full" icon={LogOut} loading={busy} onClick={() => setModal('checkout')}>Check out</Button>}
            <p className="text-xs text-slate-500">Check-in records the time and your device position and compares it with the assigned location ({radius} m radius). Works offline — it will sync when you are back online.</p>
            {preview?.error && <div className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950 dark:text-rose-200"><p>{preview.error}</p><div className="mt-2 flex flex-wrap gap-2"><Button size="xs" variant="secondary" onClick={() => USE_MOCK_DATA ? arrive() : setModal('checkin')}>Retry</Button>{USE_MOCK_DATA && <><Button size="xs" variant="outline" onClick={() => doCheckIn({ lat: v.lat + 0.0003, lng: v.lng - 0.0002, accuracy: 15, simulated: true })}>Simulate: at location</Button><Button size="xs" variant="outline" onClick={() => doCheckIn({ lat: v.lat + 0.004, lng: v.lng, accuracy: 20, simulated: true })}>Simulate: 450 m away</Button></>}</div></div>}
          </div>
        </Card>}
        {!canAct && !canManage && <Card><p className="text-sm text-slate-500">Only the assigned employee can check in or out of this visit.</p></Card>}
        <Card title="Status flow"><ol className="space-y-2 text-sm">{VISIT_STATUSES.filter((s) => s.value !== 'missed').map((s, i) => { const idx = VISIT_STATUSES.findIndex((x) => x.value === v.status); const done = v.status !== 'missed' && i <= idx; return <li key={s.value} className="flex items-center gap-2"><span className={cn('h-2.5 w-2.5 rounded-full', done ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-600')} /><span className={cn(done ? 'font-medium' : 'text-slate-500')}>{s.label}</span>{s.value === 'arrived' && v.checkIn && <span className="ml-auto text-xs text-slate-500">{fmtTime(v.checkIn.at)}</span>}{s.value === 'completed' && v.checkOut && <span className="ml-auto text-xs text-slate-500">{fmtTime(v.checkOut.at)}</span>}</li>; })}{v.status === 'missed' && <li className="flex items-center gap-2 text-rose-600"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Missed</li>}</ol></Card>
      </div>
    </div>
    {modal === 'checkin' && <LocationCheckIn kind="visit" visitId={v.id} onClose={() => setModal(null)} onSubmit={arrive} />}
    <CheckOutModal open={modal === 'checkout'} onClose={() => setModal(null)} onSubmit={async (data) => { const r = await visitsService.checkOut(v.id, data, user.id); if (r.queued) { setData((d) => ({ ...d, status: 'completed', syncStatus: 'pending', checkOut: { at: new Date().toISOString(), ...data, durationMin: null } })); setQueued(true); toast.info('Offline: check-out queued for sync.'); } else { setData((d) => ({ ...d, ...r.data })); toast.success(`Checked out · ${fmtMinutes(r.data.checkOut.durationMin)} on site`); } }} />
    <VisitFormModal open={modal === 'edit'} visit={v} onClose={() => setModal(null)} onSaved={(r) => setData((d) => ({ ...d, ...r }))} />
    <Modal open={modal === 'missed'} onClose={() => setModal(null)} title="Mark visit as missed" size="sm" footer={<><Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button><Button variant="danger" loading={busy} onClick={() => act(() => visitsService.markMissed(v.id, preview?.reason || ''), 'Visit marked missed').then(() => setModal(null))}>Mark missed</Button></>}><Field label="Reason"><Textarea value={preview?.reason || ''} onChange={(e) => setPreview({ ...preview, reason: e.target.value })} /></Field></Modal>
    <ConfirmDialog open={modal === 'delete'} onClose={() => setModal(null)} title="Delete visit?" confirmLabel="Delete" message="The check-in record will be lost." onConfirm={async () => { try { await visitsService.remove(v.id); toast.success('Visit deleted'); router.push('/visits'); } catch (e) { toast.error(e); } }} />
  </div>;
}
function CheckOutModal({ open, onClose, onSubmit }) {
  const [note, setNote] = useState(''); const [photo, setPhoto] = useState(null); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setNote(''); setPhoto(null); } }, [open]);
  return <Modal open={open} onClose={onClose} title="Check out" description="Add a short visit note and an optional photo." size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="success" size="lg" loading={busy} onClick={async () => { setBusy(true); try { await onSubmit({ note, photoDataUrl: photo }); onClose(); } finally { setBusy(false); } }}>Complete visit</Button></>}>
    <div className="space-y-4"><Field label="Visit note"><Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Outcome, next steps, who you met…" /></Field>
      <Field label="Photo (optional)"><label className="flex h-32 cursor-pointer flex-col items-center justify-center rounded-[16px] border border-dashed border-[var(--control-border)] bg-[var(--input)] text-sm text-[var(--muted)] transition-colors hover:border-[var(--blue)]">{photo ? <img src={photo} alt="preview" className="h-full rounded-lg object-cover" /> : <><Camera className="mb-1 h-6 w-6" />Tap to take or choose a photo</>}<input type="file" accept="image/*" capture="environment" className="hidden" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setPhoto(await readFileAsDataUrl(file, 800)); }} /></label></Field></div>
  </Modal>;
}
