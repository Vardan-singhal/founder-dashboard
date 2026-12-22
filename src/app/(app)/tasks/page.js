'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, LayoutGrid, List, Trash2, UserPlus, CheckSquare, ClipboardCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useListQuery, useQuery } from '@/hooks/useQuery';
import { tasksService } from '@/services';
import { TASK_STATUSES, PRIORITIES, REVIEW_STATUSES } from '@/lib/constants';
import { isTaskDelayed } from '@/lib/rules';
import { fmtDate, cn } from '@/lib/utils';
import { Avatar, Badge, Button, ConfirmDialog, ErrorState, PageHeader, SearchInput, Segmented, Select, Skeleton, StatusBadge, Tabs } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { KanbanBoard } from '@/components/KanbanBoard';
import { RequireModule } from '@/components/layout/AppShell';
import { AssignModal } from '@/components/leads/LeadDialogs';
import { TaskFormModal, TaskDrawer, TaskCard } from '@/components/tasks/TaskDialogs';

export default function TasksPage() { return <RequireModule module="tasks"><Suspense fallback={null}><Tasks /></Suspense></RequireModule>; }
function Tasks() {
  const { can, isEmployee, user, assignableUsers, userById } = useAuth(); const toast = useToast(); const router = useRouter(); const sp = useSearchParams();
  const [view, setView] = useState('board'); const [tab, setTab] = useState('all'); const [filters, setFilters] = useState({ assigneeId: '', priority: '', due: sp.get('due') || '', q: '' }); const [modal, setModal] = useState(null);
  const openId = sp.get('open'); const setOpen = (id) => router.replace(id ? `/tasks?open=${id}` : '/tasks');
  const base = { ...filters, ...(tab === 'review' ? { status: 'in_review', reviewStatus: 'pending' } : tab === 'mine' ? { assigneeId: user.id } : {}) };
  const board = useQuery(() => tasksService.list({ ...base, pageSize: 500, sort: 'deadline', order: 'asc' }), [JSON.stringify(base), view], { enabled: view === 'board' });
  const list = useListQuery((p) => tasksService.list(p), { sort: 'deadline', order: 'asc' });
  useEffect(() => { list.setFilters({ status: '', reviewStatus: '', assigneeId: '', ...base }); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(base)]);
  const reviewCount = useQuery(() => (isEmployee ? Promise.resolve(0) : tasksService.list({ status: 'in_review', reviewStatus: 'pending', pageSize: 1 }).then((r) => r.total)), [board.data, list.data]);
  const refresh = () => { board.refetch(true); list.refetch(true); reviewCount.refetch(true); };
  const columns = useMemo(() => TASK_STATUSES.map((s) => ({ key: s.value, label: s.label, color: s.color, items: (board.data?.items || []).filter((t) => t.status === s.value) })), [board.data]);
  const onMove = async ({ id, to, from }) => { if (to === from) return; if (to === 'done' && isEmployee) return toast.info('Submit work for review; your manager confirms completion.'); board.setData((d) => ({ ...d, items: d.items.map((t) => (t.id === id ? { ...t, status: to } : t)) })); try { await tasksService.setStatus(id, to); toast.success(to === 'in_review' ? 'Submitted for review' : 'Status updated'); refresh(); } catch (e) { toast.error(e); board.refetch(true); } };
  const cols = [
    { key: 'title', header: 'Task', sortable: true, mobile: 'title', render: (t) => <div><p className="font-medium text-slate-900 dark:text-white">{t.title}{t.isChangeRequest && <Badge color="violet" className="ml-2">CR</Badge>}</p><p className="text-xs text-slate-500">{t.projectName}</p></div> },
    { key: 'status', header: 'Status', sortable: true, render: (t) => <div className="flex flex-col gap-1"><StatusBadge list={TASK_STATUSES} value={t.status} />{t.reviewStatus !== 'none' && t.status !== 'done' && <StatusBadge list={REVIEW_STATUSES} value={t.reviewStatus} />}</div> },
    { key: 'priority', header: 'Priority', sortable: true, render: (t) => <StatusBadge list={PRIORITIES} value={t.priority} /> },
    { key: 'assigneeId', header: 'Assignee', render: (t) => <span className="inline-flex items-center gap-2 text-sm"><Avatar name={t.assigneeName} size="xs" color={userById(t.assigneeId)?.avatarColor} />{t.assigneeName}</span> },
    { key: 'deadline', header: 'Deadline', sortable: true, render: (t) => <span className={cn('text-sm', isTaskDelayed(t) && 'font-semibold text-rose-600')}>{fmtDate(t.deadline, 'dd MMM, h:mm a')}{isTaskDelayed(t) && ' · overdue'}</span> },
  ];
  return <div>
    <PageHeader title="Tasks" subtitle="Work items with updates, reviews and deadlines." actions={<><Segmented value={view} onChange={setView} options={[{ value: 'board', label: 'Board', icon: LayoutGrid }, { value: 'list', label: 'List', icon: List }]} />{can('tasks', 'create') && <Button icon={Plus} onClick={() => setModal({ type: 'form' })}>New task</Button>}</>} />
    <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: 'all', label: isEmployee ? 'My tasks' : 'All tasks' }, !isEmployee && { key: 'mine', label: 'Assigned to me' }, !isEmployee && { key: 'review', label: 'Awaiting my review', icon: ClipboardCheck, count: reviewCount.data ?? undefined }].filter(Boolean)} />
    <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5"><SearchInput value={filters.q} onChange={(q) => setFilters({ ...filters, q })} placeholder="Search tasks…" className="lg:col-span-2" />{!isEmployee && <Select value={filters.assigneeId} onChange={(e) => setFilters({ ...filters, assigneeId: e.target.value })} placeholder="All assignees" options={assignableUsers().map((u) => ({ value: u.id, label: u.name }))} />}<Select value={filters.priority} onChange={(e) => setFilters({ ...filters, priority: e.target.value })} placeholder="All priorities" options={PRIORITIES} /><Select value={filters.due} onChange={(e) => setFilters({ ...filters, due: e.target.value })} placeholder="Any deadline" options={[{ value: 'today', label: 'Due today' }, { value: 'overdue', label: 'Overdue' }]} /></div>
    {view === 'board' ? (board.error && !board.data ? <ErrorState error={board.error} onRetry={board.refetch} /> : board.loading && !board.data ? <div className="fo-board-loading flex gap-4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-80 w-72 shrink-0" />)}</div> : <KanbanBoard columns={columns} onMove={onMove} canDrag={() => can('tasks', 'edit')} onCardClick={(t) => setOpen(t.id)} renderCard={(t) => <TaskCard t={t} compact />} />)
      : <DataTable columns={cols} rows={list.rows} loading={list.loading} error={list.error} onRetry={list.refetch} page={list.params.page} pageSize={list.params.pageSize} total={list.total} totalPages={list.data?.totalPages} onPageChange={list.setPage} sort={list.params.sort} order={list.params.order} onSort={list.setSort} selectable={can('tasks', 'delete') || can('tasks', 'assign')} selected={list.selected} onSelect={list.setSelected} onRowClick={(t) => setOpen(t.id)} bulkActions={[can('tasks', 'assign') && { label: 'Assign', icon: UserPlus, onClick: (ids) => setModal({ type: 'assign', ids }) }, can('tasks', 'delete') && { label: 'Delete', icon: Trash2, variant: 'danger', onClick: (ids) => setModal({ type: 'bulkDelete', ids }) }].filter(Boolean)} emptyIcon={CheckSquare} emptyTitle="No tasks" emptyDescription="Nothing matches the current filters." />}
    <TaskDrawer taskId={openId} onClose={() => setOpen(null)} onChanged={refresh} />
    <TaskFormModal open={modal?.type === 'form'} onClose={() => setModal(null)} onSaved={refresh} />
    <AssignModal open={modal?.type === 'assign'} onClose={() => setModal(null)} count={modal?.ids?.length} title="Assign tasks" onAssign={async (uid) => { await tasksService.bulkAssign(modal.ids, uid); refresh(); }} />
    <ConfirmDialog open={modal?.type === 'bulkDelete'} onClose={() => setModal(null)} title={`Delete ${modal?.ids?.length} tasks?`} message="This cannot be undone." confirmLabel="Delete" onConfirm={async () => { try { await tasksService.bulkDelete(modal.ids); toast.success('Deleted'); setModal(null); refresh(); } catch (e) { toast.error(e); } }} />
  </div>;
}
