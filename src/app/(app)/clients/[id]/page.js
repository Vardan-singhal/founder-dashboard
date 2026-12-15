'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Pencil, Trash2, Plus, Phone, Mail, MapPin, Star, PlusCircle, FolderPlus, CalendarPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useQuery } from '@/hooks/useQuery';
import { clientsService } from '@/services';
import { LEAD_STAGES, PROJECT_STATUSES, VISIT_STATUSES, USER_STATUSES } from '@/lib/constants';
import { fmtDate, fmtDateTime } from '@/lib/utils';
import { Badge, Button, Card, ConfirmDialog, DescriptionList, ErrorState, Field, Input, Modal, PageHeader, Progress, Skeleton, StatusBadge, Tabs, Timeline, Checkbox } from '@/components/ui';
import { InteractionModal } from '@/components/leads/LeadDialogs';
import { ClientFormModal } from '@/components/clients/ClientFormModal';

export default function ClientDetailPage() {
  const { id } = useParams(); const router = useRouter(); const toast = useToast(); const { can, userName } = useAuth();
  const { data: c, loading, error, refetch, setData } = useQuery(() => clientsService.get(id), [id]);
  const [modal, setModal] = useState(null); const [tab, setTab] = useState('timeline');
  const act = async (fn, ok) => { try { const r = await fn(); if (ok) toast.success(ok); if (r?.id) setData(r); else refetch(true); } catch (e) { toast.error(e); } };
  if (loading && !c) return <div className="space-y-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-64" /></div>;
  if (error && !c) return <ErrorState error={error} onRetry={refetch} />;
  const canEdit = can('clients', 'edit');
  return <div className="space-y-6">
    <PageHeader back="/clients" title={c.company || c.name} badge={<StatusBadge list={USER_STATUSES} value={c.status} />} subtitle={<span className="flex flex-wrap gap-x-3">{c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{c.phone}</a>}{c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" />{c.email}</a>}{c.address && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{c.address}</span>}</span>}
      actions={<>
        <Button variant="secondary" icon={PlusCircle} onClick={() => setModal('interaction')}>Log interaction</Button>
        {can('projects', 'create') && <Link href={`/projects?new=1&clientId=${c.id}`}><Button variant="secondary" icon={FolderPlus}>New project</Button></Link>}
        {can('meetings', 'create') && <Link href={`/meetings?new=1&clientId=${c.id}`}><Button variant="secondary" icon={CalendarPlus}>Meeting</Button></Link>}
        {can('visits', 'create') && <Link href={`/visits?new=1&clientId=${c.id}`}><Button variant="secondary" icon={MapPin}>Plan visit</Button></Link>}
        {canEdit && <Button variant="ghost" icon={Pencil} onClick={() => setModal('edit')}>Edit</Button>}
        {can('clients', 'delete') && <Button variant="ghost" icon={Trash2} className="text-rose-600" onClick={() => setModal('delete')}>Delete</Button>}
      </>} />
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card dense padded={false}>
          <Tabs className="px-4" value={tab} onChange={setTab} tabs={[{ key: 'timeline', label: 'Timeline', count: c.timeline.length }, { key: 'projects', label: 'Projects', count: c.projects.length }, { key: 'leads', label: 'Leads', count: c.leads.length }, { key: 'visits', label: 'Visits', count: c.visits.length }, { key: 'meetings', label: 'Meetings', count: c.meetings.length }]} />
          <div className="p-4 sm:p-5">
            {tab === 'timeline' && <Timeline items={c.timeline} userName={userName} />}
            {tab === 'projects' && (!c.projects.length ? <p className="text-sm text-slate-500">No projects yet.</p> : <ul className="divide-y divide-slate-100 dark:divide-slate-700">{c.projects.map((p) => <li key={p.id} className="flex items-center gap-3 py-3"><div className="min-w-0 flex-1"><Link href={`/projects/${p.id}`} className="font-medium hover:text-indigo-600">{p.name}</Link><p className="text-xs text-slate-500">Manager: {userName(p.managerId)} · Deadline {fmtDate(p.deadline)}</p></div><StatusBadge list={PROJECT_STATUSES} value={p.status} /></li>)}</ul>)}
            {tab === 'leads' && (!c.leads.length ? <p className="text-sm text-slate-500">No linked leads.</p> : <ul className="divide-y divide-slate-100 dark:divide-slate-700">{c.leads.map((l) => <li key={l.id} className="flex items-center gap-3 py-3"><div className="min-w-0 flex-1"><Link href={`/leads/${l.id}`} className="font-medium hover:text-indigo-600">{l.name}</Link><p className="text-xs text-slate-500">{l.source} · {userName(l.assigneeId)}</p></div><StatusBadge list={LEAD_STAGES} value={l.stage} /></li>)}</ul>)}
            {tab === 'visits' && (!c.visits.length ? <p className="text-sm text-slate-500">No visits yet.</p> : <ul className="divide-y divide-slate-100 dark:divide-slate-700">{c.visits.map((v) => <li key={v.id} className="flex items-center gap-3 py-3"><div className="min-w-0 flex-1"><Link href={`/visits/${v.id}`} className="font-medium hover:text-indigo-600">{v.purpose}</Link><p className="text-xs text-slate-500">{fmtDateTime(v.scheduledAt)} · {userName(v.employeeId)}</p></div><StatusBadge list={VISIT_STATUSES} value={v.status} /></li>)}</ul>)}
            {tab === 'meetings' && (!c.meetings.length ? <p className="text-sm text-slate-500">No meetings yet.</p> : <ul className="divide-y divide-slate-100 dark:divide-slate-700">{c.meetings.map((m) => <li key={m.id} className="py-3"><Link href={`/meetings?open=${m.id}`} className="font-medium hover:text-indigo-600">{m.title}</Link><p className="text-xs text-slate-500">{fmtDateTime(m.start)} · {m.status}</p></li>)}</ul>)}
          </div>
        </Card>
      </div>
      <div className="space-y-6">
        <Card title="Contacts" actions={canEdit && <Button size="xs" variant="secondary" icon={Plus} onClick={() => setModal({ contact: {} })}>Add</Button>}>
          <ul className="space-y-3">{c.contacts.map((ct) => <li key={ct.id} className="flex items-start gap-3 text-sm"><div className="min-w-0 flex-1"><p className="flex items-center gap-1 font-medium">{ct.name}{ct.primary && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}</p><p className="text-xs text-slate-500">{ct.role}</p>{ct.phone && <a href={`tel:${ct.phone}`} className="block text-xs text-indigo-600">{ct.phone}</a>}{ct.email && <a href={`mailto:${ct.email}`} className="block text-xs text-indigo-600">{ct.email}</a>}</div>{canEdit && <div className="flex gap-1"><Button size="xs" variant="ghost" onClick={() => setModal({ contact: ct })}>Edit</Button>{!ct.primary && <Button size="xs" variant="ghost" className="text-rose-600" onClick={() => act(() => clientsService.removeContact(c.id, ct.id), 'Contact removed')}>Remove</Button>}</div>}</li>)}</ul>
        </Card>
        <Card title="Profile"><DescriptionList className="sm:grid-cols-1" items={[['Primary contact', c.name], ['Industry', c.industry || '—'], ['City', c.city || '—'], ['Account owner', c.owner?.name || '—'], ['Client since', fmtDate(c.createdAt)], ['Notes', c.notes || '—']]} /></Card>
      </div>
    </div>
    <ClientFormModal open={modal === 'edit'} client={c} onClose={() => setModal(null)} onSaved={(r) => setData(r)} />
    <InteractionModal open={modal === 'interaction'} onClose={() => setModal(null)} onSubmit={async (f) => { const r = await clientsService.addInteraction(c.id, f); setData(r); }} />
    <ContactModal open={!!modal?.contact} contact={modal?.contact} onClose={() => setModal(null)} onSave={async (f) => act(() => (modal.contact.id ? clientsService.updateContact(c.id, modal.contact.id, f) : clientsService.addContact(c.id, f)), 'Contact saved')} />
    <ConfirmDialog open={modal === 'delete'} onClose={() => setModal(null)} title="Delete client?" message="Projects and history linked to this client will lose their reference." confirmLabel="Delete" onConfirm={async () => { try { await clientsService.remove(c.id); toast.success('Client deleted'); router.push('/clients'); } catch (e) { toast.error(e); } }} />
  </div>;
}
function ContactModal({ open, onClose, contact, onSave }) {
  const [f, setF] = useState({ name: '', role: '', phone: '', email: '', primary: false }); const [busy, setBusy] = useState(false);
  const key = contact?.id || 'new';
  const [seen, setSeen] = useState(null); if (open && seen !== key) { setSeen(key); setF({ name: contact?.name || '', role: contact?.role || '', phone: contact?.phone || '', email: contact?.email || '', primary: !!contact?.primary }); }
  if (!open && seen !== null) setSeen(null);
  return <Modal open={open} onClose={onClose} title={contact?.id ? 'Edit contact' : 'Add contact'} size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.name.trim()} onClick={async () => { setBusy(true); await onSave(f); setBusy(false); onClose(); }}>Save</Button></>}><div className="space-y-3"><Field label="Name" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Role"><Input value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} /></Field><Field label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field><Field label="Email"><Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field><Checkbox label="Primary contact" checked={f.primary} onChange={(e) => setF({ ...f, primary: e.target.checked })} /></div></Modal>;
}
