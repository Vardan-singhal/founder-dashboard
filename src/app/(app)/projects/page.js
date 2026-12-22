'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, LayoutGrid, List, Trash2, FolderKanban, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useListQuery, useQuery } from '@/hooks/useQuery';
import { projectsService } from '@/services';
import { PROJECT_STATUSES, PRIORITIES } from '@/lib/constants';
import { fmtDate, cn } from '@/lib/utils';
import { Button, ConfirmDialog, ErrorState, PageHeader, Progress, SearchInput, Segmented, Select, Skeleton, StatusBadge, Badge } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { KanbanBoard } from '@/components/KanbanBoard';
import { RequireModule } from '@/components/layout/AppShell';
import { ProjectFormModal } from '@/components/projects/ProjectFormModal';

export default function ProjectsPage() { return <RequireModule module="projects"><Suspense fallback={null}><Projects /></Suspense></RequireModule>; }
function Projects() {
  const { can, assignableUsers } = useAuth(); const toast = useToast(); const router = useRouter(); const sp = useSearchParams();
  const [view, setView] = useState('list'); const [filters, setFilters] = useState({ status: '', managerId: '', q: '' }); const [modal, setModal] = useState(sp.get('new') ? { type: 'form', defaults: { clientId: sp.get('clientId') || '' } } : null);
  const board = useQuery(() => projectsService.list({ ...filters, pageSize: 300 }), [JSON.stringify(filters), view], { enabled: view === 'board' });
  const list = useListQuery((p) => projectsService.list(p), { sort: 'createdAt' });
  useEffect(() => { list.setFilters(filters); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(filters)]);
  const refresh = () => { board.refetch(true); list.refetch(true); };
  const columns = useMemo(() => PROJECT_STATUSES.map((s) => ({ key: s.value, label: s.label, color: s.color, items: (board.data?.items || []).filter((p) => p.status === s.value) })), [board.data]);
  const onMove = async ({ id, to }) => { board.setData((d) => ({ ...d, items: d.items.map((p) => (p.id === id ? { ...p, status: to } : p)) })); try { await projectsService.update(id, { status: to }); toast.success('Project status updated'); } catch (e) { toast.error(e); board.refetch(true); } };
  const cols = [
    { key: 'name', header: 'Project', sortable: true, mobile: 'title', render: (p) => <div><Link href={`/projects/${p.id}`} className="font-medium text-slate-900 hover:text-indigo-600 dark:text-white">{p.name}</Link><p className="text-xs text-slate-500">{p.clientName}</p></div> },
    { key: 'status', header: 'Status', sortable: true, render: (p) => <StatusBadge list={PROJECT_STATUSES} value={p.status} /> },
    { key: 'priority', header: 'Priority', sortable: true, render: (p) => <StatusBadge list={PRIORITIES} value={p.priority} /> },
    { key: 'progress', header: 'Progress', render: (p) => <div className="flex items-center gap-2"><Progress value={p.progress} className="w-24" /><span className="text-xs">{p.progress}%</span></div> },
    { key: 'managerName', header: 'Manager' },
    { key: 'deadline', header: 'Deadline', sortable: true, render: (p) => <span className={cn('text-sm', p.deadline && new Date(p.deadline) < new Date() && !['completed', 'cancelled'].includes(p.status) && 'font-medium text-rose-600')}>{fmtDate(p.deadline)}</span> },
    { key: 'taskCount', header: 'Tasks', mobile: 'hide', render: (p) => <span className="text-sm">{p.doneCount}/{p.taskCount}</span> },
  ];
  return <div>
    <PageHeader title="Projects" subtitle="Delivery work linked to clients, with team, deadline and progress." actions={<><Segmented value={view} onChange={setView} options={[{ value: 'list', label: 'List', icon: List }, { value: 'board', label: 'Board', icon: LayoutGrid }]} />{can('projects', 'create') && <Button icon={Plus} onClick={() => setModal({ type: 'form' })}>New project</Button>}</>} />
    <div className="mb-4 grid gap-2 sm:grid-cols-4"><SearchInput value={filters.q} onChange={(q) => setFilters({ ...filters, q })} className="sm:col-span-2" placeholder="Search projects…" /><Select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} placeholder="All statuses" options={PROJECT_STATUSES} /><Select value={filters.managerId} onChange={(e) => setFilters({ ...filters, managerId: e.target.value })} placeholder="All managers" options={assignableUsers().filter((u) => u.role === 'manager').map((u) => ({ value: u.id, label: u.name }))} /></div>
    {view === 'board' ? (board.error && !board.data ? <ErrorState error={board.error} onRetry={board.refetch} /> : board.loading && !board.data ? <div className="fo-board-loading flex gap-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-72 w-72 shrink-0" />)}</div> : <KanbanBoard columns={columns} onMove={onMove} canDrag={() => can('projects', 'edit')} onCardClick={(p) => router.push(`/projects/${p.id}`)} renderCard={(p) => <div className="space-y-2"><p className="text-sm font-semibold">{p.name}</p><p className="text-xs text-slate-500">{p.clientName}</p><Progress value={p.progress} /><div className="flex items-center justify-between text-[11px] text-slate-500"><StatusBadge list={PRIORITIES} value={p.priority} /><span className="inline-flex items-center gap-1"><Users className="h-3 w-3" />{p.memberIds.length}</span><span>{fmtDate(p.deadline, 'dd MMM')}</span></div></div>} />)
      : <DataTable columns={cols} rows={list.rows} loading={list.loading} error={list.error} onRetry={list.refetch} page={list.params.page} pageSize={list.params.pageSize} total={list.total} totalPages={list.data?.totalPages} onPageChange={list.setPage} sort={list.params.sort} order={list.params.order} onSort={list.setSort} selectable={can('projects', 'delete')} selected={list.selected} onSelect={list.setSelected} onRowClick={(p) => router.push(`/projects/${p.id}`)} bulkActions={[{ label: 'Delete', icon: Trash2, variant: 'danger', onClick: (ids) => setModal({ type: 'bulkDelete', ids }) }]} emptyIcon={FolderKanban} emptyTitle="No projects" emptyDescription="Projects are created when a lead is won, or manually here." />}
    <ProjectFormModal open={modal?.type === 'form'} defaults={modal?.defaults} onClose={() => setModal(null)} onSaved={(p) => { refresh(); router.push(`/projects/${p.id}`); }} />
    <ConfirmDialog open={modal?.type === 'bulkDelete'} onClose={() => setModal(null)} title={`Delete ${modal?.ids?.length} projects?`} message="All tasks inside these projects will also be deleted." confirmLabel="Delete" onConfirm={async () => { try { await projectsService.bulkDelete(modal.ids); toast.success('Deleted'); setModal(null); refresh(); } catch (e) { toast.error(e); } }} />
  </div>;
}
