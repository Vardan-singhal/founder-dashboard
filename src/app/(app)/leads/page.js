'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, LayoutGrid, List, Phone, Bell, AlertCircle, Trash2, UserPlus, Globe } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useQuery, useListQuery } from '@/hooks/useQuery';
import { leadsService } from '@/services';
import { LEAD_STAGES, LEAD_SOURCES } from '@/lib/constants';
import { isFollowUpMissed, isLeadStalled } from '@/lib/rules';
import { fmtRelative, labelOf, fmtDate } from '@/lib/utils';
import { Avatar, Badge, Button, ConfirmDialog, ErrorState, PageHeader, SearchInput, Segmented, Select, Skeleton, StatusBadge, Checkbox } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { KanbanBoard } from '@/components/KanbanBoard';
import { RequireModule } from '@/components/layout/AppShell';
import { LeadFormModal, AssignModal, MarkWonModal, MarkLostModal } from '@/components/leads/LeadDialogs';

export default function LeadsPage() { return <RequireModule module="leads"><Leads /></RequireModule>; }

function Leads() {
  const { can, isEmployee, assignableUsers, settings } = useAuth(); const toast = useToast(); const router = useRouter();
  const [view, setView] = useState('board'); const [filters, setFilters] = useState({ assigneeId: '', source: '', unassigned: false, q: '' });
  const [modal, setModal] = useState(null); // {type, lead?, ids?}
  const people = assignableUsers();
  const params = { assigneeId: filters.assigneeId, source: filters.source, unassigned: filters.unassigned ? 'true' : '', q: filters.q };

  // Board data
  const board = useQuery(() => leadsService.list({ ...params, pageSize: 500, sort: 'updatedAt' }), [JSON.stringify(params), view], { enabled: view === 'board' });
  const columns = useMemo(() => LEAD_STAGES.map((s) => ({ key: s.value, label: s.label, color: s.color, items: (board.data?.items || []).filter((l) => l.stage === s.value) })), [board.data]);
  const onMove = async ({ id, to, from }) => {
    const lead = board.data.items.find((l) => l.id === id); if (!lead || to === from) return;
    if (to === 'won') return setModal({ type: 'won', lead }); if (to === 'lost') return setModal({ type: 'lost', lead });
    if (lead.stage === 'won' || lead.stage === 'lost') { toast.info('Use "Reopen" on the lead page to move a closed lead.'); return; }
    board.setData((d) => ({ ...d, items: d.items.map((l) => (l.id === id ? { ...l, stage: to } : l)) }));
    try { await leadsService.changeStage(id, to); toast.success(`Moved to ${labelOf(LEAD_STAGES, to)}`); } catch (e) { toast.error(e); board.refetch(true); }
  };
  // List data
  const list = useListQuery((p) => leadsService.list(p), { sort: 'createdAt', filters: {} });
  const listParams = JSON.stringify(params);
  useEffect(() => { list.setFilters(params); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listParams]);
  const refreshAll = () => { board.refetch(true); list.refetch(true); };
  const bulkDelete = async () => { try { const r = await leadsService.bulkDelete(modal.ids); toast.success(`Deleted ${r.deleted} leads`); setModal(null); refreshAll(); } catch (e) { toast.error(e); } };
  const now = new Date();
  const columnsDef = [
    { key: 'name', header: 'Lead', sortable: true, mobile: 'title', render: (l) => <div className="flex items-center gap-2"><div><Link href={`/leads/${l.id}`} className="font-medium text-slate-900 hover:text-indigo-600 dark:text-white">{l.name}</Link><p className="text-xs text-slate-500">{l.company || '—'}</p></div>{l.duplicateFlag && <Badge color="amber">dup</Badge>}</div> },
    { key: 'stage', header: 'Stage', sortable: true, render: (l) => <StatusBadge list={LEAD_STAGES} value={l.stage} /> },
    { key: 'source', header: 'Source', sortable: true, render: (l) => <span className="inline-flex items-center gap-1 text-sm">{l.source === 'website' && <Globe className="h-3.5 w-3.5 text-indigo-500" />}{labelOf(LEAD_SOURCES, l.source)}</span> },
    { key: 'assigneeId', header: 'Assignee', render: (l) => (l.assigneeId ? <span className="text-sm">{l.assigneeName}</span> : <Badge color="amber">Unassigned</Badge>) },
    { key: 'phone', header: 'Phone', mobile: 'hide', render: (l) => <a href={`tel:${l.phone}`} className="text-sm hover:text-indigo-600">{l.phone || '—'}</a> },
    { key: 'lastActivityAt', header: 'Last activity', sortable: true, render: (l) => <span className="text-xs text-slate-500">{fmtRelative(l.lastActivityAt)}</span> },
    { key: 'createdAt', header: 'Created', sortable: true, mobile: 'hide', render: (l) => <span className="text-xs text-slate-500">{fmtDate(l.createdAt)}</span> },
  ];
  return (
    <div>
      <PageHeader title="Leads & Sales" subtitle="Pipeline from first enquiry to won client." actions={<>
        <Segmented value={view} onChange={setView} options={[{ value: 'board', label: 'Board', icon: LayoutGrid }, { value: 'list', label: 'List', icon: List }]} />
        {can('leads', 'create') && <Button icon={Plus} onClick={() => setModal({ type: 'form' })}>New lead</Button>}
      </>} />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <SearchInput value={filters.q} onChange={(q) => setFilters({ ...filters, q })} placeholder="Search name, company, phone…" className="lg:col-span-2" />
        {!isEmployee && <Select value={filters.assigneeId} onChange={(e) => setFilters({ ...filters, assigneeId: e.target.value })} placeholder="All assignees" options={people.map((u) => ({ value: u.id, label: u.name }))} />}
        <Select value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value })} placeholder="All sources" options={LEAD_SOURCES} />
        {!isEmployee && <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-600"><Checkbox checked={filters.unassigned} onChange={(e) => setFilters({ ...filters, unassigned: e.target.checked })} label="Unassigned only" /></label>}
      </div>
      {view === 'board' ? (
        board.error && !board.data ? <ErrorState error={board.error} onRetry={board.refetch} /> : board.loading && !board.data ? <div className="fo-board-loading flex gap-4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-80 w-72 shrink-0" />)}</div> : (
          <KanbanBoard columns={columns} onMove={onMove} canDrag={() => can('leads', 'edit')} onCardClick={(l) => router.push(`/leads/${l.id}`)} renderCard={(l) => {
            const missed = l.followUps?.some((f) => isFollowUpMissed(f, now)); const stalled = isLeadStalled(l, settings?.stalledLeadDays, now);
            return <div className="space-y-2"><div className="flex items-start justify-between gap-2"><p className="text-sm font-semibold text-slate-900 dark:text-white">{l.name}</p>{l.assigneeId ? <Avatar name={l.assigneeName} size="xs" color={people.find((u) => u.id === l.assigneeId)?.avatarColor} /> : <Badge color="amber">Unassigned</Badge>}</div><p className="text-xs text-slate-500">{l.company || labelOf(LEAD_SOURCES, l.source)}</p>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">{l.source === 'website' && <Badge color="indigo"><Globe className="h-3 w-3" /> web</Badge>}{l.proposalApproval?.status === 'pending' && <Badge color="violet">approval</Badge>}{missed && <Badge color="rose"><Bell className="h-3 w-3" /> missed</Badge>}{stalled && <Badge color="amber"><AlertCircle className="h-3 w-3" /> stalled</Badge>}{l.pendingFollowUps > 0 && !missed && <Badge><Bell className="h-3 w-3" /> {l.pendingFollowUps}</Badge>}<span className="ml-auto">{fmtRelative(l.lastActivityAt)}</span></div>
              {l.phone && <a href={`tel:${l.phone}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-xs text-indigo-600"><Phone className="h-3 w-3" />{l.phone}</a>}</div>; }} />
        )
      ) : (
        <DataTable columns={columnsDef} rows={list.rows} loading={list.loading} error={list.error} onRetry={list.refetch} page={list.params.page} pageSize={list.params.pageSize} total={list.total} totalPages={list.data?.totalPages} onPageChange={list.setPage} sort={list.params.sort} order={list.params.order} onSort={list.setSort}
          selectable={can('leads', 'delete') || can('leads', 'assign')} selected={list.selected} onSelect={list.setSelected} onRowClick={(l) => router.push(`/leads/${l.id}`)}
          bulkActions={[can('leads', 'assign') && { label: 'Assign', icon: UserPlus, onClick: (ids) => setModal({ type: 'assign', ids }) }, can('leads', 'delete') && { label: 'Delete', icon: Trash2, variant: 'danger', onClick: (ids) => setModal({ type: 'bulkDelete', ids }) }].filter(Boolean)}
          emptyTitle="No leads match" emptyDescription="Try clearing filters or create a new lead." emptyAction={can('leads', 'create') && <Button icon={Plus} onClick={() => setModal({ type: 'form' })}>New lead</Button>} />
      )}
      <LeadFormModal open={modal?.type === 'form'} onClose={() => setModal(null)} onSaved={refreshAll} />
      <AssignModal open={modal?.type === 'assign'} onClose={() => setModal(null)} count={modal?.ids?.length} onAssign={async (uid) => { await leadsService.bulkAssign(modal.ids, uid); refreshAll(); }} />
      <MarkWonModal open={modal?.type === 'won'} lead={modal?.lead} onClose={() => setModal(null)} onDone={(r) => { refreshAll(); if (r.project) toast.success(`Project "${r.project.name}" created`, { action: { label: 'Open', onClick: () => router.push(`/projects/${r.project.id}`) } }); }} />
      <MarkLostModal open={modal?.type === 'lost'} lead={modal?.lead} onClose={() => setModal(null)} onDone={refreshAll} />
      <ConfirmDialog open={modal?.type === 'bulkDelete'} onClose={() => setModal(null)} onConfirm={bulkDelete} title={`Delete ${modal?.ids?.length} leads?`} message="This permanently removes the selected leads and their history." confirmLabel="Delete" />
    </div>
  );
}
