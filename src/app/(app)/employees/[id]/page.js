'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Pencil, UserCheck, UserX, Mail, Phone, CheckSquare, MapPin, Target, Trash2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useQuery } from '@/hooks/useQuery';
import { usersService } from '@/services';
import { ROLES, USER_STATUSES, LEAD_STAGES, TASK_STATUSES, VISIT_STATUSES } from '@/lib/constants';
import { isTaskDelayed } from '@/lib/rules';
import { USE_COOKIE_SESSION } from '@/lib/config';
import { fmtDate, fmtDateTime, labelOf, pct, cn } from '@/lib/utils';
import { Avatar, Badge, Button, Card, ConfirmDialog, DescriptionList, ErrorState, PageHeader, Skeleton, StatCard, StatusBadge, Tabs, ChartTooltip } from '@/components/ui';
import { UserFormModal } from '@/components/employees/UserFormModal';

export default function EmployeeDetailPage() {
  const { id } = useParams(); const router = useRouter(); const toast = useToast(); const { can, isOwner, isManager, user, departmentName, refresh } = useAuth();
  const { data: u, loading, error, refetch } = useQuery(() => usersService.get(id), [id]);
  const [edit, setEdit] = useState(false); const [tab, setTab] = useState('leads');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sendingInvitation, setSendingInvitation] = useState(false);
  if (loading && !u) return <div className="space-y-4"><Skeleton className="h-16" /><Skeleton className="h-64" /></div>;
  if (error && (!u || [403, 404].includes(error.status))) return <ErrorState error={error} onRetry={refetch} />;
  if (u.profileOnly) return <div className="space-y-4">
    <PageHeader back="/employees" title={u.name} subtitle={u.designation} />
    <Card title="Profile"><DescriptionList items={[
      ['Department', u.role === 'owner' ? 'All departments' : departmentName(u.departmentId)],
      ['Role', labelOf(ROLES, u.role)], ['Email', u.email], ['Phone', u.phone || '—'],
    ]} /></Card>
  </div>;
  const p = u.performance;
  const canDelete = u.id !== user?.id && u.role !== 'owner' && can('employees', 'delete') &&
    (isOwner || (isManager && u.role === 'employee' && u.reportingManagerId === user.id));
  const canResend = USE_COOKIE_SESSION && u.status === 'active' && u.mustChangePassword &&
    (isOwner || (isManager && can('employees', 'create') && u.role === 'employee' && u.reportingManagerId === user.id));
  const chart = [{ name: 'Tasks on time', value: p.tasksOnTime }, { name: 'Tasks delayed', value: p.tasksDelayed }, { name: 'Leads won', value: p.leadsWon }, { name: 'Leads lost', value: p.leadsLost }, { name: 'Visits done', value: p.visitsCompleted }, { name: 'Visits missed', value: p.visitsMissed }];
  const toggle = async () => { try { await usersService.setStatus(u.id, u.status === 'active' ? 'inactive' : 'active'); toast.success(u.status === 'active' ? 'User deactivated' : 'User activated'); refetch(true); refresh(); } catch (e) { toast.error(e); } };
  async function remove() {
    if (!canDelete || deleting) return;
    setDeleting(true);
    try {
      await usersService.remove(u.id);
      toast.success('Employee deleted');
      router.replace('/employees');
      await refresh();
    } catch (error) {
      toast.error(error);
    } finally {
      setDeleting(false);
    }
  }
  async function resendInvitation() {
    setSendingInvitation(true);
    try {
      const result = await usersService.resendInvitation(u.id);
      if (result.invitationStatus === 'accepted') toast.success('Welcome email sent with a new temporary password.');
      else toast.error('The welcome email failed. Check the SMTP setup and try again in one minute.');
      refetch(true);
    } catch (error) {
      toast.error(error);
    } finally {
      setSendingInvitation(false);
    }
  }
  return <div className="space-y-6">
    <PageHeader back="/employees" title={<span className="flex items-center gap-3"><Avatar name={u.name} color={u.avatarColor} size="lg" />{u.name}</span>} badge={<><Badge color={{ owner: 'violet', manager: 'blue', employee: 'slate' }[u.role]}>{labelOf(ROLES, u.role)}</Badge><StatusBadge list={USER_STATUSES} value={u.status} />{u.mustChangePassword && <Badge color="amber">First sign-in pending</Badge>}</>} subtitle={<span className="flex flex-wrap gap-x-3">{u.designation}<a href={`mailto:${u.email}`} className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" />{u.email}</a>{u.phone && <a href={`tel:${u.phone}`} className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{u.phone}</a>}</span>}
      actions={<>{can('employees', 'edit') && u.role !== 'owner' && (isOwner || (u.role === 'employee' && u.reportingManagerId === user.id)) && <><Button variant="secondary" icon={Pencil} onClick={() => setEdit(true)}>Edit</Button><Button variant={u.status === 'active' ? 'danger' : 'success'} icon={u.status === 'active' ? UserX : UserCheck} onClick={toggle}>{u.status === 'active' ? 'Deactivate' : 'Activate'}</Button></>}{canResend && <Button variant="secondary" icon={Mail} loading={sendingInvitation} onClick={resendInvitation}>Resend invitation</Button>}{canDelete && <Button variant="danger" icon={Trash2} onClick={() => setConfirmDelete(true)}>Delete employee</Button>}</>} />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Tasks completed on time" value={`${p.tasksOnTime}/${p.tasksDone}`} hint={`${pct(p.tasksOnTime, p.tasksDone)}% on time`} icon={CheckSquare} tone="emerald" />
      <StatCard label="Delayed tasks" value={p.tasksDelayed} icon={CheckSquare} tone={p.tasksDelayed ? 'rose' : 'slate'} hint={`${p.tasksTotal} total tasks`} />
      <StatCard label="Leads won" value={p.leadsWon} icon={Target} tone="indigo" hint={`${p.conversionRate}% conversion · ${p.leadsTotal} leads`} />
      <StatCard label="Visits completed" value={`${p.visitsCompleted}/${p.visitsPlanned}`} icon={MapPin} tone="amber" hint={`avg ${p.avgTimeOnSiteMin} min on site`} />
    </div>
    <div className="grid gap-6 lg:grid-cols-3">
      <Card title="Performance overview" className="lg:col-span-2"><div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart} margin={{ left: -10 }}><XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--muted)" }} interval={0} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--hover)" }} /><Bar dataKey="value" name="Count" fill="#7F9FD6" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
      <Card title="Profile"><DescriptionList className="sm:grid-cols-1" items={[['Department', u.role === 'owner' ? 'All departments' : departmentName(u.departmentId)], ['Reports to', u.manager ? <Link key="m" href={`/employees/${u.manager.id}`} className="text-indigo-600 hover:underline">{u.manager.name}</Link> : '—'], u.reports?.length > 0 && ['Direct reports', u.reports.map((r) => r.name).join(', ')], ['Joined', fmtDate(u.createdAt)], ['Tracking consent', u.consentAcceptedAt ? fmtDateTime(u.consentAcceptedAt) : 'Not accepted']]} /></Card>
    </div>
    <Card dense padded={false}>
      <Tabs className="px-4" value={tab} onChange={setTab} tabs={[{ key: 'leads', label: 'Assigned leads', count: u.leads.length }, { key: 'tasks', label: 'Tasks', count: u.tasks.length }, { key: 'visits', label: 'Visits', count: u.visits.length }]} />
      <div className="p-5 sm:p-6">
        {tab === 'leads' && (!u.leads.length ? <p className="text-sm text-slate-500">No leads assigned.</p> : <ul className="divide-y divide-slate-100 dark:divide-slate-700">{u.leads.map((l) => <li key={l.id} className="flex items-center gap-3 py-2"><div className="flex-1"><Link href={`/leads/${l.id}`} className="text-sm font-medium hover:text-indigo-600">{l.name}</Link><p className="text-xs text-slate-500">{l.company}</p></div><StatusBadge list={LEAD_STAGES} value={l.stage} /></li>)}</ul>)}
        {tab === 'tasks' && (!u.tasks.length ? <p className="text-sm text-slate-500">No tasks.</p> : <ul className="divide-y divide-slate-100 dark:divide-slate-700">{u.tasks.map((t) => <li key={t.id} className="flex items-center gap-3 py-2"><div className="flex-1"><Link href={`/tasks?open=${t.id}`} className="text-sm font-medium hover:text-indigo-600">{t.title}</Link><p className={cn('text-xs', isTaskDelayed(t) ? 'text-rose-600' : 'text-slate-500')}>Due {fmtDate(t.deadline)}</p></div><StatusBadge list={TASK_STATUSES} value={t.status} /></li>)}</ul>)}
        {tab === 'visits' && (!u.visits.length ? <p className="text-sm text-slate-500">No visits.</p> : <ul className="divide-y divide-slate-100 dark:divide-slate-700">{u.visits.map((v) => <li key={v.id} className="flex items-center gap-3 py-2"><div className="flex-1"><Link href={`/visits/${v.id}`} className="text-sm font-medium hover:text-indigo-600">{v.purpose}</Link><p className="text-xs text-slate-500">{fmtDateTime(v.scheduledAt)} · {v.placeName}</p></div><StatusBadge list={VISIT_STATUSES} value={v.status} /></li>)}</ul>)}
      </div>
    </Card>
    <UserFormModal open={edit} user={u} onClose={() => setEdit(false)} onSaved={() => { refetch(true); refresh(); }} />
    <ConfirmDialog open={confirmDelete} onClose={() => { if (!deleting) setConfirmDelete(false); }} title={`Delete ${u.name}?`}
      message="This permanently removes their account and access. Open assignments are handed over and existing CRM records are kept."
      confirmLabel="Delete employee" loading={deleting} onConfirm={remove} />
  </div>;
}
