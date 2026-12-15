'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Globe, UserPlus, Plus, Inbox, ExternalLink } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useListQuery, useQuery } from '@/hooks/useQuery';
import { enquiriesService, integrationsService, leadsService } from '@/services';
import { ENQUIRY_STATUSES, LEAD_STAGES, LEAD_SOURCES } from '@/lib/constants';
import { fmtDateTime, fmtRelative } from '@/lib/utils';
import { Badge, Button, Drawer, Field, Input, Modal, PageHeader, SearchInput, Select, StatusBadge, Tabs, Textarea, DescriptionList } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { RequireModule } from '@/components/layout/AppShell';
import { AssignModal } from '@/components/leads/LeadDialogs';
import { UserSelect } from '@/components/pickers';

export default function EnquiriesPage() { return <RequireModule module="enquiries"><Enquiries /></RequireModule>; }

function Enquiries() {
  const { can, isEmployee } = useAuth(); const toast = useToast();
  const [tab, setTab] = useState(isEmployee ? 'all' : 'unassigned'); const [website, setWebsite] = useState(''); const [modal, setModal] = useState(null); const [open, setOpen] = useState(null);
  const websites = useQuery(() => (can('integrations') ? integrationsService.websites() : Promise.resolve([])), []);
  const list = useListQuery((p) => enquiriesService.list(p), { sort: 'receivedAt', filters: { assigned: tab === 'unassigned' ? 'false' : '', websiteId: '' } });
  useEffect(() => { list.setFilters({ assigned: tab === 'unassigned' ? 'false' : '', websiteId: website }); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, website]);
  const unassignedCount = useQuery(() => enquiriesService.list({ assigned: 'false', pageSize: 1 }).then((r) => r.total), [list.data]);
  const cols = [
    { key: 'name', header: 'Enquiry', mobile: 'title', sortable: true, render: (e) => <div><p className="font-medium text-slate-900 dark:text-white">{e.name}</p><p className="text-xs text-slate-500">{e.phone}{e.email ? ` · ${e.email}` : ''}</p></div> },
    { key: 'message', header: 'Message', render: (e) => <p className="max-w-xs truncate text-sm text-slate-600 dark:text-slate-300" title={e.message}>{e.message}</p> },
    { key: 'websiteLabel', header: 'Website / campaign', render: (e) => <div className="text-xs"><p className="font-medium">{e.websiteLabel}</p><p className="text-slate-500">{e.campaign || '—'}</p></div> },
    { key: 'status', header: 'Status', render: (e) => <div className="flex flex-col gap-1"><StatusBadge list={ENQUIRY_STATUSES} value={e.status} />{e.lead && <StatusBadge list={LEAD_STAGES} value={e.lead.stage} />}</div> },
    { key: 'assignee', header: 'Assigned to', render: (e) => (e.lead?.assigneeId ? <span className="text-sm">{e.lead.assigneeName}</span> : <Badge color="amber">Unassigned</Badge>) },
    { key: 'receivedAt', header: 'Received', sortable: true, render: (e) => <span className="text-xs text-slate-500" title={fmtDateTime(e.receivedAt)}>{fmtRelative(e.receivedAt)}</span> },
  ];
  return (
    <div>
      <PageHeader title="Website enquiries" subtitle="Every form submission becomes a lead. Assign unassigned enquiries to a sales employee." actions={<>{can('integrations') && <Link href="/settings/integrations"><Button variant="secondary" icon={Globe}>Integrations</Button></Link>}{can('enquiries', 'create') && <Button icon={Plus} onClick={() => setModal({ type: 'manual' })}>Manual entry</Button>}</>} />
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[!isEmployee && { key: 'unassigned', label: 'Unassigned inbox', icon: Inbox, count: unassignedCount.data ?? undefined }, { key: 'all', label: 'All enquiries' }].filter(Boolean)} />
      <div className="mb-4 grid gap-2 sm:grid-cols-3"><SearchInput value={list.params.q} onChange={list.setQ} placeholder="Search name, phone, message…" className="sm:col-span-2" />{websites.data?.length > 0 && <Select value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="All websites" options={websites.data.map((w) => ({ value: w.id, label: w.label }))} />}</div>
      <DataTable columns={cols} rows={list.rows} loading={list.loading} error={list.error} onRetry={list.refetch} page={list.params.page} pageSize={list.params.pageSize} total={list.total} totalPages={list.data?.totalPages} onPageChange={list.setPage} sort={list.params.sort} order={list.params.order} onSort={list.setSort}
        selectable={can('enquiries', 'assign')} selected={list.selected} onSelect={list.setSelected} onRowClick={(e) => setOpen(e)} bulkActions={[{ label: 'Assign selected', icon: UserPlus, variant: 'primary', onClick: (ids) => setModal({ type: 'bulkAssign', ids }) }]}
        emptyIcon={Inbox} emptyTitle={tab === 'unassigned' ? 'Inbox zero' : 'No enquiries yet'} emptyDescription={tab === 'unassigned' ? 'All website enquiries have an owner.' : 'Connect your website in Integrations and submissions will appear here.'} />
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.name} subtitle={open && <span className="flex items-center gap-2"><StatusBadge list={ENQUIRY_STATUSES} value={open.status} />{open.lead && <StatusBadge list={LEAD_STAGES} value={open.lead.stage} />}</span>} footer={open && <>{open.lead && <Link href={`/leads/${open.leadId}`}><Button variant="secondary" icon={ExternalLink}>Open lead</Button></Link>}</>}>
        {open && <div className="space-y-5">
          {open.status === 'attached_duplicate' && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">This phone/email already existed, so the submission was attached to the existing lead as a new interaction instead of creating a duplicate.</p>}
          <DescriptionList items={[['Phone', <a key="p" href={`tel:${open.phone}`} className="text-indigo-600">{open.phone || '—'}</a>], ['Email', open.email || '—'], ['Website', open.websiteLabel], ['Campaign', open.campaign || '—'], ['Page', open.pageUrl || '—'], ['Received', fmtDateTime(open.receivedAt)], ['Tags', (open.tags || []).join(', ') || '—']]} />
          <div><p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">Message</p><p className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-900">{open.message || '—'}</p></div>
          {can('enquiries', 'assign') && open.lead && open.status !== 'attached_duplicate' && <div><p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">Assign to sales employee</p><UserSelect value={open.lead.assigneeId} onChange={async (v) => { try { await leadsService.assign(open.leadId, v); toast.success('Assigned'); setOpen(null); list.refetch(true); } catch (e) { toast.error(e); } }} roles={['employee', 'manager']} placeholder="Choose employee" /></div>}
          <details><summary className="cursor-pointer text-sm font-medium text-indigo-600">Raw submission</summary><pre className="mt-2 overflow-auto rounded-lg bg-slate-900 p-3 text-[11px] text-slate-100">{JSON.stringify(open.raw, null, 2)}</pre></details>
        </div>}
      </Drawer>
      <AssignModal open={modal?.type === 'bulkAssign'} onClose={() => setModal(null)} count={modal?.ids?.length} title="Assign enquiries" onAssign={async (uid) => { await enquiriesService.bulkAssign(modal.ids, uid); list.refetch(true); }} />
      <ManualEnquiryModal open={modal?.type === 'manual'} onClose={() => setModal(null)} websites={websites.data || []} onDone={() => list.refetch(true)} />
    </div>
  );
}

function ManualEnquiryModal({ open, onClose, websites, onDone }) {
  const toast = useToast(); const [busy, setBusy] = useState(false); const [f, setF] = useState({ name: '', phone: '', email: '', message: '', source: 'website', websiteId: '', campaign: '' });
  useEffect(() => { if (open) setF({ name: '', phone: '', email: '', message: '', source: 'website', websiteId: '', campaign: '' }); }, [open]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return <Modal open={open} onClose={onClose} title="Manual enquiry entry" description="For enquiries received by phone, WhatsApp or walk-in. Duplicate detection applies." footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.name.trim()} onClick={async () => { setBusy(true); try { const r = await enquiriesService.create(f); toast.success(r.duplicate ? 'Attached to existing lead (duplicate)' : 'Enquiry recorded as new lead'); onDone(); onClose(); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>Save</Button></>}>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Name" required><Input value={f.name} onChange={set('name')} /></Field><Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field><Field label="Email"><Input value={f.email} onChange={set('email')} /></Field><Field label="Source"><Select value={f.source} onChange={set('source')} options={LEAD_SOURCES} /></Field>{websites.length > 0 && <Field label="Website (optional)"><Select value={f.websiteId} onChange={set('websiteId')} placeholder="None" options={websites.map((w) => ({ value: w.id, label: w.label }))} /></Field>}<Field label="Campaign tag"><Input value={f.campaign} onChange={set('campaign')} placeholder="e.g. diwali_offer" /></Field><Field label="Message" className="sm:col-span-2"><Textarea value={f.message} onChange={set('message')} /></Field></div>
  </Modal>;
}
