'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Send, CheckCircle2, Undo2, Trash2, Pencil, MessageSquare, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useQuery } from '@/hooks/useQuery';
import { tasksService } from '@/services';
import { TASK_STATUSES, PRIORITIES, REVIEW_STATUSES } from '@/lib/constants';
import { isTaskDelayed } from '@/lib/rules';
import { cn, fmtDateTime, fmtRelative, toInputDateTime, fmtDate } from '@/lib/utils';
import { Avatar, Badge, Button, ConfirmDialog, DescriptionList, Drawer, ErrorState, Field, Input, Modal, Select, Skeleton, StatusBadge, Textarea, Checkbox } from '@/components/ui';
import { ProjectSelect, UserSelect } from '@/components/pickers';

export function TaskFormModal({ open, onClose, task, defaults = {}, onSaved, changeRequest = false }) {
  const toast = useToast(); const { user, isEmployee } = useAuth(); const [busy, setBusy] = useState(false);
  const empty = { title: '', description: '', projectId: defaults.projectId || '', assigneeId: defaults.assigneeId || (isEmployee ? user.id : ''), deadline: '', priority: 'medium' };
  const [f, setF] = useState(empty);
  useEffect(() => { if (open) setF(task ? { title: task.title, description: task.description || '', projectId: task.projectId || '', assigneeId: task.assigneeId || '', deadline: toInputDateTime(task.deadline), priority: task.priority } : { ...empty, ...defaults, deadline: defaults.deadline ? toInputDateTime(defaults.deadline) : '' }); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async () => { setBusy(true); try { const payload = { ...f, deadline: f.deadline ? new Date(f.deadline).toISOString() : null, projectId: f.projectId || null, assigneeId: f.assigneeId || undefined, isChangeRequest: changeRequest }; const r = task ? await tasksService.update(task.id, payload) : await tasksService.create(payload); toast.success(task ? 'Task updated' : changeRequest ? 'Change request created as task' : 'Task created'); onSaved?.(r); onClose(); } catch (e) { toast.error(e); } finally { setBusy(false); } };
  return <Modal open={open} onClose={onClose} title={task ? 'Edit task' : changeRequest ? 'Client change request' : 'New task'} description={changeRequest ? 'Client changes loop back as new tasks on the project.' : undefined} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.title.trim()} onClick={submit}>{task ? 'Save' : 'Create'}</Button></>}>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Title" required className="sm:col-span-2"><Input autoFocus value={f.title} onChange={set('title')} /></Field>
      <Field label="Description" className="sm:col-span-2"><Textarea value={f.description} onChange={set('description')} /></Field>
      <Field label="Project"><ProjectSelect value={f.projectId} onChange={(v) => setF({ ...f, projectId: v || '' })} placeholder="No project" disabled={!!defaults.projectId && !task} /></Field>
      <Field label="Assignee"><UserSelect value={f.assigneeId} onChange={(v) => setF({ ...f, assigneeId: v || '' })} placeholder="Me" /></Field>
      <Field label="Deadline"><Input type="datetime-local" value={f.deadline} onChange={set('deadline')} /></Field>
      <Field label="Priority"><Select value={f.priority} onChange={set('priority')} options={PRIORITIES} /></Field>
    </div>
  </Modal>;
}

export function TaskDrawer({ taskId, onClose, onChanged }) {
  const { user, can, isEmployee, userName, userById } = useAuth(); const toast = useToast();
  const { data: t, loading, error, refetch, setData } = useQuery(() => (taskId ? tasksService.get(taskId) : Promise.resolve(null)), [taskId], { enabled: !!taskId, keepPrevious: false });
  const [text, setText] = useState(''); const [type, setType] = useState('update'); const [modal, setModal] = useState(null); const [comment, setComment] = useState(''); const [busy, setBusy] = useState(false);
  const act = async (fn, ok) => { setBusy(true); try { const r = await fn(); if (ok) toast.success(ok); if (r?.id) { setData((d) => ({ ...d, ...r, updates: r.updates ? r.updates.map((u) => ({ ...u, byName: userName(u.by) })) : d.updates })); } refetch(true); onChanged?.(); return r; } catch (e) { toast.error(e); } finally { setBusy(false); } };
  const isAssignee = t && t.assigneeId === user.id; const isReviewer = t && !isEmployee && (t.reviewerId === user.id || t.reporterId === user.id || can('tasks', 'assign')); const canEdit = can('tasks', 'edit');
  return (
    <Drawer open={!!taskId} onClose={onClose} title={t?.title || 'Task'} subtitle={t && <span className="flex flex-wrap items-center gap-2"><StatusBadge list={TASK_STATUSES} value={t.status} /><StatusBadge list={PRIORITIES} value={t.priority} />{t.reviewStatus !== 'none' && <StatusBadge list={REVIEW_STATUSES} value={t.reviewStatus} />}{t.isChangeRequest && <Badge color="violet">Change request</Badge>}{isTaskDelayed(t) && <Badge color="rose"><AlertTriangle className="h-3 w-3" /> Delayed</Badge>}</span>}
      footer={t && <>
        {canEdit && <Button variant="ghost" icon={Pencil} onClick={() => setModal('edit')}>Edit</Button>}
        {can('tasks', 'delete') && <Button variant="ghost" icon={Trash2} className="text-rose-600" onClick={() => setModal('delete')}>Delete</Button>}
        <span className="flex-1" />
        {t.status !== 'done' && t.status !== 'in_review' && (isAssignee || canEdit) && <Button variant="success" icon={Send} loading={busy} onClick={() => setModal('complete')}>Mark complete</Button>}
        {t.status === 'in_review' && isReviewer && <><Button variant="danger" icon={Undo2} loading={busy} onClick={() => setModal('sendback')}>Send back</Button><Button variant="success" icon={CheckCircle2} loading={busy} onClick={() => act(() => tasksService.review(t.id, 'approved', ''), 'Delivery confirmed')}>Confirm delivery</Button></>}
      </>}>
      {loading && !t ? <div className="space-y-3"><Skeleton className="h-6 w-2/3" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div> : error && !t ? <ErrorState error={error} onRetry={refetch} /> : t && (
        <div className="space-y-6">
          {t.description && <p className="text-sm text-slate-700 dark:text-slate-200">{t.description}</p>}
          <DescriptionList items={[['Project', t.project ? <Link key="p" href={`/projects/${t.project.id}`} className="text-indigo-600 hover:underline">{t.project.name}</Link> : '—'], ['Assignee', <span key="a" className="inline-flex items-center gap-2"><Avatar name={t.assigneeName} size="xs" color={userById(t.assigneeId)?.avatarColor} />{t.assigneeName}</span>], ['Deadline', <span key="d" className={cn(isTaskDelayed(t) && 'font-medium text-rose-600')}>{fmtDateTime(t.deadline)}</span>], ['Reviewer', userName(t.reviewerId)], ['Created', `${fmtDate(t.createdAt)} by ${userName(t.createdBy)}`], t.completedAt && ['Completed', fmtDateTime(t.completedAt)]]} />
          {canEdit && t.status !== 'done' && <Field label="Status"><Select value={t.status} onChange={(e) => act(() => tasksService.setStatus(t.id, e.target.value), 'Status updated')} options={TASK_STATUSES.filter((s) => s.value !== 'done' || !isEmployee)} /></Field>}
          <div>
            <h4 className="mb-3 text-sm font-semibold">Work updates & comments</h4>
            <ol className="space-y-3">{(t.updates || []).map((u) => <li key={u.id} className={cn('rounded-xl border p-3 text-sm', u.type === 'review' ? 'border-violet-200 bg-violet-50 dark:border-violet-900 dark:bg-violet-950/40' : u.type === 'comment' ? 'border-slate-200 dark:border-slate-700' : 'border-indigo-100 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/30')}><div className="mb-1 flex items-center justify-between gap-2 text-xs text-slate-500"><span className="font-medium text-slate-700 dark:text-slate-200">{u.byName || userName(u.by)}</span><span>{u.type === 'review' ? 'Review' : u.type === 'comment' ? 'Comment' : 'Update'} · {fmtRelative(u.at)}</span></div><p>{u.text}</p></li>)}{!t.updates?.length && <p className="text-sm text-slate-500">No updates yet.</p>}</ol>
            <div className="mt-3 space-y-2"><Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={type === 'comment' ? 'Write a comment…' : 'Post a work update…'} /><div className="flex items-center gap-2"><Select value={type} onChange={(e) => setType(e.target.value)} className="w-36" options={[{ value: 'update', label: 'Work update' }, { value: 'comment', label: 'Comment' }]} /><Button size="sm" icon={MessageSquare} loading={busy} disabled={!text.trim()} onClick={async () => { await act(() => tasksService.addUpdate(t.id, text, type), 'Posted'); setText(''); }}>Post</Button></div></div>
          </div>
        </div>
      )}
      <TaskFormModal open={modal === 'edit'} task={t} onClose={() => setModal(null)} onSaved={() => { refetch(true); onChanged?.(); }} />
      <Modal open={modal === 'complete'} onClose={() => setModal(null)} title="Submit work for review" size="sm" footer={<><Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button><Button variant="success" loading={busy} onClick={async () => { await act(() => tasksService.complete(t.id, comment), 'Submitted for manager review'); setComment(''); setModal(null); }}>Submit</Button></>}><Field label="Completion note"><Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="What was delivered" /></Field></Modal>
      <Modal open={modal === 'sendback'} onClose={() => setModal(null)} title="Send back to employee" size="sm" footer={<><Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button><Button variant="danger" loading={busy} disabled={!comment.trim()} onClick={async () => { await act(() => tasksService.review(t.id, 'sent_back', comment), 'Sent back'); setComment(''); setModal(null); }}>Send back</Button></>}><Field label="What needs to change?" required><Textarea value={comment} onChange={(e) => setComment(e.target.value)} /></Field></Modal>
      <ConfirmDialog open={modal === 'delete'} onClose={() => setModal(null)} title="Delete task?" message="This cannot be undone." confirmLabel="Delete" onConfirm={async () => { try { await tasksService.remove(t.id); toast.success('Task deleted'); setModal(null); onClose(); onChanged?.(); } catch (e) { toast.error(e); } }} />
    </Drawer>
  );
}
export function TaskCard({ t, onClick, compact }) {
  const { userById } = useAuth(); const delayed = isTaskDelayed(t);
  return <div onClick={onClick} className={cn('cursor-pointer', !compact && 'fo-glass fo-card fo-lift p-4')}><div className="flex items-start justify-between gap-2"><p className="text-sm font-medium text-slate-900 dark:text-white">{t.title}</p><Avatar name={t.assigneeName} size="xs" color={userById(t.assigneeId)?.avatarColor} /></div>{t.projectName && t.projectName !== '—' && <p className="mt-0.5 truncate text-xs text-slate-500">{t.projectName}</p>}<div className="mt-2 flex flex-wrap items-center gap-1.5"><StatusBadge list={PRIORITIES} value={t.priority} />{t.reviewStatus === 'pending' && <Badge color="violet">review</Badge>}{t.reviewStatus === 'sent_back' && t.status !== 'done' && <Badge color="rose">sent back</Badge>}{t.isChangeRequest && <Badge color="violet">CR</Badge>}{t.deadline && <span className={cn('ml-auto text-[11px]', delayed ? 'font-semibold text-rose-600' : 'text-slate-500')}>{delayed ? 'Overdue · ' : ''}{fmtDate(t.deadline, 'dd MMM')}</span>}</div></div>;
}
export { Checkbox };
