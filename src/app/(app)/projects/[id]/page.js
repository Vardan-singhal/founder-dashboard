'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Pencil, Trash2, Plus, GitPullRequest, LayoutGrid, List, CalendarPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useQuery } from '@/hooks/useQuery';
import { projectsService, tasksService } from '@/services';
import { PROJECT_STATUSES, PRIORITIES, TASK_STATUSES } from '@/lib/constants';
import { isTaskDelayed } from '@/lib/rules';
import { fmtDate, cn } from '@/lib/utils';
import { Avatar, Badge, Button, Card, ConfirmDialog, DescriptionList, ErrorState, PageHeader, Progress, Segmented, Select, Skeleton, StatusBadge, EmptyState } from '@/components/ui';
import { KanbanBoard } from '@/components/KanbanBoard';
import { ProjectFormModal } from '@/components/projects/ProjectFormModal';
import { TaskFormModal, TaskDrawer, TaskCard } from '@/components/tasks/TaskDialogs';

export default function ProjectDetailPage() {
  const { id } = useParams(); const router = useRouter(); const toast = useToast(); const { can, isEmployee, userById } = useAuth();
  const { data: p, loading, error, refetch, setData } = useQuery(() => projectsService.get(id), [id]);
  const [modal, setModal] = useState(null); const [openTask, setOpenTask] = useState(null); const [view, setView] = useState('board');
  const columns = useMemo(() => TASK_STATUSES.map((s) => ({ key: s.value, label: s.label, color: s.color, items: (p?.tasks || []).filter((t) => t.status === s.value) })), [p]);
  const onMove = async ({ id: tid, to, from }) => { if (to === from) return; if (to === 'done' && isEmployee) return toast.info('Submit work for review; your manager confirms completion.'); setData((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === tid ? { ...t, status: to } : t)) })); try { await tasksService.setStatus(tid, to); refetch(true); } catch (e) { toast.error(e); refetch(true); } };
  if (loading && !p) return <div className="space-y-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-40" /><Skeleton className="h-72" /></div>;
  if (error && !p) return <ErrorState error={error} onRetry={refetch} />;
  const delayed = p.tasks.filter((t) => isTaskDelayed(t)).length;
  return <div className="space-y-6">
    <PageHeader back="/projects" title={p.name} badge={<><StatusBadge list={PROJECT_STATUSES} value={p.status} /><StatusBadge list={PRIORITIES} value={p.priority} /></>} subtitle={<span>Client: {p.client ? <Link href={`/clients/${p.client.id}`} className="font-medium text-indigo-600 hover:underline">{p.client.company || p.client.name}</Link> : '—'} · Manager: {p.manager?.name || '—'} · Deadline {fmtDate(p.deadline)}</span>}
      actions={<>
        {can('tasks', 'create') && <Button icon={Plus} onClick={() => setModal('task')}>Add task</Button>}
        {can('tasks', 'create') && <Button variant="secondary" icon={GitPullRequest} onClick={() => setModal('cr')}>Client change request</Button>}
        {can('meetings', 'create') && <Link href={`/meetings?new=1&projectId=${p.id}&clientId=${p.clientId}`}><Button variant="secondary" icon={CalendarPlus}>Meeting</Button></Link>}
        {can('projects', 'edit') && <Button variant="ghost" icon={Pencil} onClick={() => setModal('edit')}>Edit</Button>}
        {can('projects', 'delete') && <Button variant="ghost" icon={Trash2} className="text-rose-600" onClick={() => setModal('delete')}>Delete</Button>}
      </>} />
    <div className="grid gap-4 md:grid-cols-4">
      <Card className="md:col-span-2"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Progress</p><div className="mt-2 flex items-center gap-3"><Progress value={p.progress} className="flex-1" /><span className="text-xl font-bold">{p.progress}%</span></div><p className="mt-1 text-xs text-slate-500">{p.doneCount} of {p.taskCount} tasks done{delayed ? <span className="font-medium text-rose-600"> · {delayed} delayed</span> : ''}</p></Card>
      <Card><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Team</p><div className="mt-2 flex flex-wrap gap-2">{p.members.map((m) => <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-1 pr-3 text-xs dark:bg-slate-700"><Avatar name={m.name} color={m.avatarColor} size="xs" />{m.name}</span>)}{!p.members.length && <span className="text-sm text-slate-500">No members</span>}</div></Card>
      <Card>{can('projects', 'edit') ? <><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Status</p><Select className="mt-2" value={p.status} onChange={async (e) => { try { setData(await projectsService.update(p.id, { status: e.target.value })); toast.success('Status updated'); } catch (err) { toast.error(err); } }} options={PROJECT_STATUSES} /></> : <DescriptionList className="sm:grid-cols-1" items={[['Started', fmtDate(p.startDate)], ['Deadline', fmtDate(p.deadline)]]} />}</Card>
    </div>
    {p.description && <Card><p className="text-sm text-slate-700 dark:text-slate-200">{p.description}</p></Card>}
    <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Tasks</h2><Segmented value={view} onChange={setView} options={[{ value: 'board', label: 'Board', icon: LayoutGrid }, { value: 'list', label: 'List', icon: List }]} /></div>
    {!p.tasks.length ? <EmptyState title="No tasks yet" description="Break the project down into tasks and assign them to the team." action={can('tasks', 'create') && <Button icon={Plus} onClick={() => setModal('task')}>Add task</Button>} />
      : view === 'board' ? <KanbanBoard columns={columns} onMove={onMove} canDrag={() => can('tasks', 'edit')} onCardClick={(t) => setOpenTask(t.id)} renderCard={(t) => <TaskCard t={t} compact />} />
      : <Card dense padded={false}><ul className="divide-y divide-slate-100 dark:divide-slate-700">{p.tasks.map((t) => <li key={t.id} onClick={() => setOpenTask(t.id)} className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700/50"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{t.title}{t.isChangeRequest && <Badge color="violet" className="ml-2">CR</Badge>}</p><p className="text-xs text-slate-500">{t.assigneeName} · due <span className={cn(isTaskDelayed(t) && 'font-medium text-rose-600')}>{fmtDate(t.deadline)}</span></p></div><StatusBadge list={PRIORITIES} value={t.priority} /><StatusBadge list={TASK_STATUSES} value={t.status} /></li>)}</ul></Card>}
    <TaskDrawer taskId={openTask} onClose={() => setOpenTask(null)} onChanged={() => refetch(true)} />
    <TaskFormModal open={modal === 'task'} defaults={{ projectId: p.id }} onClose={() => setModal(null)} onSaved={() => refetch(true)} />
    <TaskFormModal open={modal === 'cr'} changeRequest defaults={{ projectId: p.id, assigneeId: p.members[0]?.id || '' }} onClose={() => setModal(null)} onSaved={() => refetch(true)} />
    <ProjectFormModal open={modal === 'edit'} project={p} onClose={() => setModal(null)} onSaved={() => refetch(true)} />
    <ConfirmDialog open={modal === 'delete'} onClose={() => setModal(null)} title="Delete project?" message="All tasks in this project will be deleted too." confirmLabel="Delete" onConfirm={async () => { try { await projectsService.remove(p.id); toast.success('Project deleted'); router.push('/projects'); } catch (e) { toast.error(e); } }} />
  </div>;
}
