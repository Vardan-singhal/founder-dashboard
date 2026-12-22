'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek, eachDayOfInterval, setHours, addMinutes } from 'date-fns';
import { Plus, ChevronLeft, ChevronRight, CheckCircle2, Trash2, Pencil, ListTodo, ArrowRight } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useQuery } from '@/hooks/useQuery';
import { meetingsService } from '@/services';
import { MEETING_STATUSES, MEETING_MODES } from '@/lib/constants';
import { cn, fmtTime, fmtDateTime, toInputDateTime, labelOf } from '@/lib/utils';
import { Avatar, Badge, Button, Card, ConfirmDialog, DescriptionList, Drawer, ErrorState, Field, Input, Modal, PageHeader, Segmented, Select, Skeleton, StatusBadge, Textarea, EmptyState } from '@/components/ui';
import { RequireModule } from '@/components/layout/AppShell';
import { ClientSelect, LeadSelect, ProjectSelect, UserMultiSelect, UserSelect } from '@/components/pickers';

export default function MeetingsPage() { return <RequireModule module="meetings"><Suspense fallback={null}><Meetings /></Suspense></RequireModule>; }
function Meetings() {
  const { can } = useAuth(); const router = useRouter(); const sp = useSearchParams();
  const [view, setView] = useState('month'); const [cursor, setCursor] = useState(new Date()); const [selectedDay, setSelectedDay] = useState(new Date());
  const [modal, setModal] = useState(sp.get('new') ? { type: 'form', defaults: { leadId: sp.get('leadId'), clientId: sp.get('clientId'), projectId: sp.get('projectId') } } : null);
  const openId = sp.get('open'); const setOpen = (id) => router.replace(id ? `/meetings?open=${id}` : '/meetings');
  const range = useMemo(() => view === 'month' ? { from: startOfWeek(startOfMonth(cursor)), to: endOfWeek(endOfMonth(cursor)) } : view === 'week' ? { from: startOfWeek(cursor), to: endOfWeek(cursor) } : { from: cursor, to: cursor }, [view, cursor]);
  const q = useQuery(() => meetingsService.list({ from: range.from.toISOString(), to: range.to.toISOString(), pageSize: 500 }), [range.from.toISOString(), range.to.toISOString()]);
  const meetings = q.data?.items || [];
  const forDay = (d) => meetings.filter((m) => isSameDay(new Date(m.start), d));
  const selectedMeetings = forDay(selectedDay);
  const move = (dir) => setCursor((c) => (view === 'month' ? addMonths(c, dir) : view === 'week' ? addWeeks(c, dir) : addDays(c, dir)));
  const title = view === 'month' ? format(cursor, 'MMMM yyyy') : view === 'week' ? `${format(range.from, 'dd MMM')} – ${format(range.to, 'dd MMM yyyy')}` : format(cursor, 'EEEE, dd MMMM yyyy');
  const days = eachDayOfInterval({ start: range.from, end: range.to });
  const hours = Array.from({ length: 13 }, (_, i) => 8 + i);
  const chip = (m) => <button key={m.id} onClick={() => setOpen(m.id)} className={cn('block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium', m.status === 'completed' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : m.status === 'cancelled' ? 'bg-[var(--hover)] text-[var(--muted)] line-through' : 'bg-[var(--header-tint)] text-[var(--text)]')}>{fmtTime(m.start)} {m.title}</button>;
  return <div>
    <PageHeader title="Meetings & Calendar" subtitle="Schedule meetings linked to leads, clients and projects." actions={can('meetings', 'create') && <Button icon={Plus} onClick={() => setModal({ type: 'form', defaults: { start: setHours(selectedDay, 10) } })}>Schedule meeting</Button>} />
    <Card dense padded={false}>
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--divider)] p-3 sm:p-4"><Button variant="ghost" size="sm" onClick={() => move(-1)}><ChevronLeft className="h-4 w-4" /></Button><Button variant="ghost" size="sm" onClick={() => move(1)}><ChevronRight className="h-4 w-4" /></Button><Button variant="secondary" size="sm" onClick={() => { setCursor(new Date()); setSelectedDay(new Date()); }}>Today</Button><h2 className="ml-2 text-base font-semibold">{title}</h2><Segmented className="ml-auto" value={view} onChange={setView} options={[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }, { value: 'day', label: 'Day' }]} /></div>
      {q.error && !q.data ? <ErrorState error={q.error} onRetry={q.refetch} className="m-4" /> : q.loading && !q.data ? <Skeleton className="m-4 h-96" /> : view === 'month' ? (
        <div className="grid grid-cols-7 text-xs">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="border-b border-[var(--divider)] bg-[var(--header-tint)] px-0.5 py-3 text-center text-[10px] sm:px-2 sm:text-[11px] font-bold uppercase tracking-[.06em] text-[var(--muted)]">{d}</div>)}
          {days.map((d) => { const list = forDay(d); const sel = isSameDay(d, selectedDay); return <div key={d.toISOString()} onClick={() => { setSelectedDay(d); if (window.innerWidth < 1024) { setCursor(d); setView('day'); } }} className={cn('fo-calendar-cell cursor-pointer border-b border-r border-[var(--divider)] p-1.5 align-top sm:min-h-[112px]', !isSameMonth(d, cursor) && 'bg-[var(--glass-soft)] text-[var(--muted)]', sel && 'ring-2 ring-inset ring-indigo-400')}><div className={cn('mb-1 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold', isSameDay(d, new Date()) && 'bg-[var(--primary)] text-[var(--on-primary)]')}>{format(d, 'd')}</div><div className="hidden space-y-0.5 lg:block">{list.slice(0, 3).map(chip)}{list.length > 3 && <p className="px-1 text-[10px] text-slate-500">+{list.length - 3} more</p>}</div>{list.length > 0 && <div className="flex flex-wrap gap-0.5 lg:hidden">{list.slice(0, 4).map((m) => <span key={m.id} className="h-1.5 w-1.5 rounded-full bg-indigo-500" />)}</div>}</div>; })}
        </div>
      ) : view === 'week' ? (
        <><div className="hidden lg:grid lg:grid-cols-7 divide-x divide-[var(--divider)]">{days.map((d) => <div key={d.toISOString()} className="min-h-[340px] min-w-0 p-2.5"><div className={cn('mb-2 text-center text-xs font-semibold', isSameDay(d, new Date()) && 'text-[var(--link)]')}>{format(d, 'EEE d')}</div><div className="space-y-1">{forDay(d).map(chip)}</div></div>)}</div>
          <div className="divide-y divide-[var(--divider)] lg:hidden">{days.map((d) => <div key={d.toISOString()} className="min-w-0 p-3">
            <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{format(d, 'EEE, dd MMM')}</h3><Button size="sm" variant="ghost" onClick={() => { setSelectedDay(d); setCursor(d); setView('day'); }}>View day</Button></div>
            <div className="space-y-2">{forDay(d).length ? forDay(d).map(chip) : <p className="text-xs text-[var(--muted)]">No meetings</p>}</div>
          </div>)}</div></>
      ) : (
        <div className="divide-y divide-[var(--divider)]">{hours.map((h) => { const list = meetings.filter((m) => isSameDay(new Date(m.start), cursor) && new Date(m.start).getHours() === h); return <div key={h} className="flex min-h-[56px]"><div className="w-16 shrink-0 border-r border-[var(--divider)] p-3 text-xs text-[var(--muted)]">{format(setHours(cursor, h), 'h a')}</div><div className="flex-1 space-y-1 p-1.5">{list.map((m) => <button key={m.id} onClick={() => setOpen(m.id)} className="block w-full rounded-lg rounded-[12px] border-l-4 border-[var(--blue)] bg-[var(--header-tint)] px-3 py-2.5 text-left text-sm"><p className="font-medium">{m.title}</p><p className="text-xs text-slate-500">{fmtTime(m.start)} – {fmtTime(m.end)} · {m.organizerName} · {labelOf(MEETING_MODES, m.mode)}</p></button>)}</div></div>; })}</div>
      )}
    </Card>
    {view === 'month' && <Card dense className="mt-4" title={format(selectedDay, 'EEEE, dd MMMM')} subtitle={`${selectedMeetings.length} meeting(s)`}>{!selectedMeetings.length ? <p className="text-sm text-slate-500">No meetings. {can('meetings', 'create') && <button className="text-[var(--link)] hover:underline" onClick={() => setModal({ type: 'form', defaults: { start: setHours(selectedDay, 10) } })}>Schedule one</button>}</p> : <ul className="divide-y divide-[var(--divider)]">{selectedMeetings.map((m) => <li key={m.id} className="flex cursor-pointer items-center gap-3 py-2" onClick={() => setOpen(m.id)}><div className="w-20 text-sm font-medium">{fmtTime(m.start)}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{m.title}</p><p className="truncate text-xs text-slate-500">{m.leadName || m.clientName || m.projectName || 'Internal'} · {m.attendees.map((a) => a.name.split(' ')[0]).join(', ')}</p></div><StatusBadge list={MEETING_STATUSES} value={m.status} /></li>)}</ul>}</Card>}
    <MeetingFormModal open={modal?.type === 'form'} defaults={modal?.defaults} meeting={modal?.meeting} onClose={() => setModal(null)} onSaved={() => q.refetch(true)} />
    <MeetingDrawer meetingId={openId} onClose={() => setOpen(null)} onChanged={() => q.refetch(true)} onEdit={(m) => setModal({ type: 'form', meeting: m })} />
  </div>;
}

function MeetingFormModal({ open, onClose, meeting, defaults = {}, onSaved }) {
  const { meetingAttendees, departments, isOwner, user } = useAuth();
  const toast = useToast(); const [busy, setBusy] = useState(false);
  const empty = { title: '', departmentId: isOwner ? '' : user.departmentId || '', leadId: '', clientId: '', projectId: '', start: '', end: '', mode: 'in_person', location: '', attendeeIds: [], reminderMinutes: 30, notes: '' };
  const [f, setF] = useState(empty);
  useEffect(() => { if (!open) return; const start = defaults.start ? new Date(defaults.start) : addMinutes(new Date(), 60 - (new Date().getMinutes() % 30)); setF(meeting ? { ...empty, ...Object.fromEntries(Object.keys(empty).map((k) => [k, meeting[k] ?? empty[k]])), start: toInputDateTime(meeting.start), end: toInputDateTime(meeting.end) } : { ...empty, leadId: defaults.leadId || '', clientId: defaults.clientId || '', projectId: defaults.projectId || '', start: toInputDateTime(start), end: toInputDateTime(addMinutes(start, 45)) }); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, meeting]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const selectedDepartment = meeting && !isOwner ? meeting.departmentId || '' : f.departmentId;
  const departmentOptions = [
    ...(isOwner || (meeting && !selectedDepartment) ? [{ value: '', label: 'All departments' }] : []),
    ...departments.map((department) => ({ value: department.id, label: department.name })),
  ];
  if (selectedDepartment && !departmentOptions.some((option) => option.value === selectedDepartment)) {
    departmentOptions.push({ value: selectedDepartment, label: meeting?.departmentName || 'Assigned department' });
  }
  function changeDepartment(event) {
    const departmentId = event.target.value;
    const allowed = new Set(meetingAttendees(departmentId).map((person) => person.id));
    setF((current) => ({ ...current, departmentId, attendeeIds: current.attendeeIds.filter((id) => allowed.has(id)) }));
  }
  return <Modal open={open} onClose={onClose} title={meeting ? 'Edit meeting' : 'Schedule meeting'} size="lg" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.title.trim() || !f.start || !f.end} onClick={async () => { setBusy(true); try { const allowed = new Set(meetingAttendees(selectedDepartment).map((person) => person.id)); const payload = { ...f, departmentId: selectedDepartment || null, attendeeIds: f.attendeeIds.filter((id) => allowed.has(id)), start: new Date(f.start).toISOString(), end: new Date(f.end).toISOString(), leadId: f.leadId || null, clientId: f.clientId || null, projectId: f.projectId || null, reminderMinutes: Number(f.reminderMinutes) }; meeting ? await meetingsService.update(meeting.id, payload) : await meetingsService.create(payload); toast.success(meeting ? 'Meeting updated' : 'Meeting scheduled'); onSaved?.(); onClose(); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>{meeting ? 'Save' : 'Schedule'}</Button></>}>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Title" required className="sm:col-span-2"><Input autoFocus value={f.title} onChange={set('title')} /></Field>
      <Field label="Starts" required><Input type="datetime-local" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value, end: f.end && new Date(f.end) > new Date(e.target.value) ? f.end : toInputDateTime(addMinutes(new Date(e.target.value), 45)) })} /></Field>
      <Field label="Ends" required><Input type="datetime-local" value={f.end} onChange={set('end')} /></Field>
      <Field label="Mode"><Select value={f.mode} onChange={set('mode')} options={MEETING_MODES} /></Field>
      <Field label="Location / link"><Input value={f.location} onChange={set('location')} /></Field>
      <Field label="Department" className="sm:col-span-2"><Select value={selectedDepartment} onChange={changeDepartment} options={departmentOptions} disabled={!isOwner} /></Field>
      <Field label="Linked lead"><LeadSelect value={f.leadId} onChange={(v) => setF({ ...f, leadId: v || '' })} placeholder="None" /></Field>
      <Field label="Linked client"><ClientSelect value={f.clientId} onChange={(v) => setF({ ...f, clientId: v || '' })} placeholder="None" /></Field>
      <Field label="Linked project"><ProjectSelect value={f.projectId} onChange={(v) => setF({ ...f, projectId: v || '' })} placeholder="None" /></Field>
      <Field label="Reminder"><Select value={f.reminderMinutes} onChange={set('reminderMinutes')} options={[{ value: 10, label: '10 minutes before' }, { value: 30, label: '30 minutes before' }, { value: 60, label: '1 hour before' }, { value: 1440, label: '1 day before' }]} /></Field>
      <Field label="Attendees" hint="Select the owner or active members of the selected department." className="sm:col-span-2"><UserMultiSelect meeting departmentId={selectedDepartment} value={f.attendeeIds} onChange={(v) => setF({ ...f, attendeeIds: v })} /></Field>
      <Field label="Agenda / notes" className="sm:col-span-2"><Textarea value={f.notes} onChange={set('notes')} /></Field>
    </div>
  </Modal>;
}

function MeetingDrawer({ meetingId, onClose, onChanged, onEdit }) {
  const { can, user } = useAuth(); const toast = useToast();
  const { data: m, loading, error, refetch, setData } = useQuery(() => (meetingId ? meetingsService.get(meetingId) : Promise.resolve(null)), [meetingId], { enabled: !!meetingId, keepPrevious: false });
  const [notes, setNotes] = useState(''); const [item, setItem] = useState(''); const [convert, setConvert] = useState(null); const [del, setDel] = useState(false); const [busy, setBusy] = useState(false);
  useEffect(() => { if (m) setNotes(m.notes || ''); }, [m]);
  const act = async (fn, ok) => { setBusy(true); try { const r = await fn(); if (ok) toast.success(ok); if (r?.id) setData(r); else refetch(true); onChanged?.(); } catch (e) { toast.error(e); } finally { setBusy(false); } };
  const canEdit = can('meetings', 'edit') && m && (m.organizerId === user.id || m.attendeeIds.includes(user.id) || user.role !== 'employee');
  return <Drawer open={!!meetingId} onClose={onClose} title={m?.title || 'Meeting'} subtitle={m && <span className="flex items-center gap-2"><StatusBadge list={MEETING_STATUSES} value={m.status} /><span className="text-xs">{fmtDateTime(m.start)} – {fmtTime(m.end)}</span></span>} footer={m && <>{canEdit && <Button variant="ghost" icon={Pencil} onClick={() => onEdit(m)}>Edit</Button>}{can('meetings', 'delete') && <Button variant="ghost" icon={Trash2} className="text-rose-600" onClick={() => setDel(true)}>Delete</Button>}<span className="flex-1" />{canEdit && m.status === 'scheduled' && <><Button variant="secondary" loading={busy} onClick={() => act(() => meetingsService.setStatus(m.id, 'cancelled', notes), 'Meeting cancelled')}>Cancel meeting</Button><Button variant="success" icon={CheckCircle2} loading={busy} onClick={() => act(() => meetingsService.setStatus(m.id, 'completed', notes), 'Marked completed')}>Mark completed</Button></>}</>}>
    {loading && !m ? <Skeleton className="h-64" /> : error && !m ? <ErrorState error={error} onRetry={refetch} /> : m && <div className="space-y-6">
      <DescriptionList items={[['Department', m.departmentName || 'All departments'], ['Mode', labelOf(MEETING_MODES, m.mode)], ['Location', m.location || '—'], ['Organizer', m.organizerName], ['Reminder', `${m.reminderMinutes} min before`], m.leadName && ['Lead', <Link key="l" href={`/leads/${m.leadId}`} className="text-[var(--link)] hover:underline">{m.leadName}</Link>], m.clientName && ['Client', <Link key="c" href={`/clients/${m.clientId}`} className="text-[var(--link)] hover:underline">{m.clientName}</Link>], m.projectName && ['Project', <Link key="p" href={`/projects/${m.projectId}`} className="text-[var(--link)] hover:underline">{m.projectName}</Link>]]} />
      <div><p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Attendees</p><div className="flex flex-wrap gap-2">{m.attendees.map((a) => <span key={a.id} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-1 pr-3 text-xs dark:bg-slate-700"><Avatar name={a.name} color={a.avatarColor} size="xs" />{a.name}</span>)}</div></div>
      <Field label="Notes / minutes"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!canEdit} />{canEdit && notes !== (m.notes || '') && <Button size="sm" className="mt-2" loading={busy} onClick={() => act(() => meetingsService.update(m.id, { notes }), 'Notes saved')}>Save notes</Button>}</Field>
      <div><p className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500"><ListTodo className="h-3.5 w-3.5" /> Action items</p>
        <ul className="space-y-2">{m.actionItems.map((a) => <li key={a.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-sm dark:border-slate-700"><input type="checkbox" checked={a.done} disabled={!canEdit} onChange={(e) => act(() => meetingsService.updateActionItem(m.id, a.id, { done: e.target.checked }))} className="h-4 w-4 rounded" /><span className={cn('flex-1', a.done && 'text-slate-400 line-through')}>{a.text}</span>{a.taskId ? <Link href={`/tasks?open=${a.taskId}`} className="text-xs text-[var(--link)] hover:underline">Task <ArrowRight className="inline h-3 w-3" /></Link> : can('tasks', 'create') && <Button size="xs" variant="outline" onClick={() => setConvert(a)}>Convert to task</Button>}</li>)}{!m.actionItems.length && <p className="text-sm text-slate-500">No action items yet.</p>}</ul>
        {canEdit && <div className="mt-2 flex gap-2"><Input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Add an action item" onKeyDown={async (e) => { if (e.key === 'Enter' && item.trim()) { await act(() => meetingsService.addActionItem(m.id, item.trim())); setItem(''); } }} /><Button size="md" disabled={!item.trim()} loading={busy} onClick={async () => { await act(() => meetingsService.addActionItem(m.id, item.trim())); setItem(''); }}>Add</Button></div>}
      </div>
    </div>}
    <ConvertModal open={!!convert} item={convert} meeting={m} onClose={() => setConvert(null)} onDone={(r) => { setData(r.meeting); onChanged?.(); toast.success('Task created from action item'); }} />
    <ConfirmDialog open={del} onClose={() => setDel(false)} title="Delete meeting?" confirmLabel="Delete" message="Attendees will no longer see this meeting." onConfirm={async () => { try { await meetingsService.remove(m.id); toast.success('Meeting deleted'); setDel(false); onClose(); onChanged?.(); } catch (e) { toast.error(e); } }} />
  </Drawer>;
}
function ConvertModal({ open, item, meeting, onClose, onDone }) {
  const toast = useToast(); const { user } = useAuth(); const [f, setF] = useState({ assigneeId: '', deadline: '', priority: 'medium', projectId: '' }); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setF({ assigneeId: user.id, deadline: toInputDateTime(addDays(new Date(), 3)), priority: 'medium', projectId: meeting?.projectId || '' }); }, [open, meeting, user.id]);
  return <Modal open={open} onClose={onClose} title="Convert action item to task" size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={async () => { setBusy(true); try { const r = await meetingsService.convertActionItem(meeting.id, item.id, { ...f, deadline: f.deadline ? new Date(f.deadline).toISOString() : null, projectId: f.projectId || null }); onDone(r); onClose(); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>Create task</Button></>}><div className="space-y-3"><p className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-900">{item?.text}</p><Field label="Assignee"><UserSelect value={f.assigneeId} onChange={(v) => setF({ ...f, assigneeId: v || '' })} /></Field><Field label="Project"><ProjectSelect value={f.projectId} onChange={(v) => setF({ ...f, projectId: v || '' })} placeholder="None" /></Field><Field label="Deadline"><Input type="datetime-local" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} /></Field></div></Modal>;
}
