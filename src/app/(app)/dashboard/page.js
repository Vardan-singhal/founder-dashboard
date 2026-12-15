'use client';
import Link from 'next/link';
import { Users, FolderKanban, Globe, CheckSquare, AlertTriangle, MapPin, CalendarDays, Bell, Zap, ArrowRight, BarChart3, CalendarClock } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';
import { useAuth } from '@/context/AuthContext';
import { useQuery } from '@/hooks/useQuery';
import { reportsService } from '@/services';
import { LEAD_STAGES, ALERT_TYPES, VISIT_STATUSES, TASK_STATUSES } from '@/lib/constants';
import { fmtTime, fmtRelative, fmtDate, titleCase } from '@/lib/utils';
import { Badge, Button, Card, ChartTooltip, EmptyState, ErrorState, HeroPanel, IconChip, PageHeader, SkeletonCards, SkeletonList, StatCard, StatusBadge } from '@/components/ui';

const STAGE_HEX = { new: '#9AA6C4', contacted: '#7F9FD6', proposal: '#E8A98B', negotiation: '#E8935A', won: '#4E9B7E', lost: '#C95B5B' };

export default function DashboardPage() {
  const { user, isOwner, isManager, isEmployee, can } = useAuth();
  const { data, loading, error, refetch } = useQuery(() => reportsService.dashboard(), []);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  if (error && !data) return <ErrorState error={error} onRetry={refetch} />;
  const s = data?.stats || {};

  return (
    <div className="space-y-6">
      <HeroPanel
        eyebrow={`${isOwner ? 'Company overview' : isManager ? 'Team overview' : 'My workspace'} · ${fmtDate(new Date(), 'dd MMMM yyyy')}`}
        title={`${greet}, ${user.name.split(' ')[0]}.`}
        description={isOwner ? 'A clear view of your pipeline, your people and everything that needs a decision today.' : isManager ? 'Your team’s priorities, field movement and customer work — all in one calm view.' : 'Your leads, tasks and visits for today, with nothing important buried.'}
        actions={<>
          {can('action_centre') && <Link href="/action-centre"><Button icon={Zap}>{s.alerts || 0} action items</Button></Link>}
          {can('reports') && <Link href="/reports"><Button variant="secondary" icon={BarChart3}>View reports</Button></Link>}
        </>}
      >
        <div className="fo-glass-strong rounded-[20px] p-4 sm:p-5">
          <div className="flex items-center gap-2 text-[var(--muted)]"><CalendarClock className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.8} /><span className="text-[11px] font-bold uppercase tracking-[.08em]">Today’s agenda</span></div>
          <p className="tabular mt-3 text-3xl font-bold text-[var(--heading)] dark:text-[var(--slate-600)]">{data ? data.agenda.meetings.length + data.agenda.visits.length : '—'}</p>
          <p className="mt-1 text-xs text-[var(--muted)]">meetings & field visits</p>
        </div>
        <div className="fo-glass-strong rounded-[20px] p-4 sm:p-5">
          <div className="flex items-center gap-2 text-[var(--muted)]"><Zap className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.8} /><span className="text-[11px] font-bold uppercase tracking-[.08em]">Needs attention</span></div>
          <p className="tabular mt-3 text-3xl font-bold text-[var(--heading)] dark:text-[var(--slate-600)]">{s.alerts ?? '—'}</p>
          <p className="mt-1 text-xs text-[var(--muted)]">rule-based alerts</p>
        </div>
      </HeroPanel>

      {loading && !data ? <SkeletonCards /> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label={isEmployee ? 'My active leads' : 'Active leads'} value={s.activeLeads} icon={Users} hint={`${s.wonLeads || 0} won`} href="/leads" />
          {isEmployee
            ? <StatCard label="My open tasks" value={s.openTasks} icon={CheckSquare} hint={`${s.delayedTasks || 0} delayed`} tone={s.delayedTasks ? 'peach' : 'indigo'} href="/tasks" />
            : <StatCard label="Active projects" value={s.activeProjects} icon={FolderKanban} hint={`${s.openTasks || 0} open tasks`} href="/projects" />}
          {isEmployee
            ? <StatCard label="Visits today" value={s.todayVisits} icon={MapPin} hint={`${s.completedVisits || 0} completed`} tone="peach" href="/visits" />
            : <StatCard label="Enquiries to assign" value={s.unassignedEnquiries} icon={Globe} tone={s.unassignedEnquiries ? 'peach' : 'indigo'} hint="Website leads without an owner" href="/enquiries" />}
          <StatCard label={isEmployee ? 'Missed follow-ups' : 'Delayed tasks'} value={isEmployee ? s.missedFollowUps : s.delayedTasks} icon={AlertTriangle} tone={(isEmployee ? s.missedFollowUps : s.delayedTasks) ? 'peach' : 'indigo'} hint={isEmployee ? 'Need a call today' : `${s.reviewsPending || 0} awaiting review`} href={isEmployee ? '/leads' : '/tasks?due=overdue'} />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {!isEmployee && (
            <Card title="Pipeline at a glance" subtitle="Every lead, by stage" icon={BarChart3} actions={<Link href="/leads" className="text-xs font-bold text-[var(--link)] hover:underline">Open pipeline</Link>}>
              {loading && !data ? <SkeletonList rows={3} /> : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.funnel} layout="vertical" margin={{ left: 4, right: 28, top: 4, bottom: 4 }}>
                      <XAxis type="number" hide />
                      <YAxis type="category" dataKey="label" width={92} tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                      <Tooltip cursor={{ fill: 'var(--hover)' }} content={<ChartTooltip />} />
                      <Bar dataKey="count" name="Leads" radius={[0, 10, 10, 0]} barSize={22} label={{ position: 'right', fontSize: 12, fill: 'var(--muted)', fontWeight: 700 }}>
                        {data.funnel.map((f) => <Cell key={f.stage} fill={STAGE_HEX[f.stage]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          )}

          <Card title="Today’s agenda" subtitle={fmtDate(new Date(), 'EEEE, dd MMMM')} icon={CalendarDays} padded={false} dense>
            {loading && !data ? <SkeletonList className="p-6" /> : <Agenda agenda={data.agenda} isEmployee={isEmployee} />}
          </Card>

          {!isEmployee && (
            <Card title="Team workload" subtitle="Open work per person" icon={Users} padded={false} dense>
              {loading && !data ? <SkeletonList className="p-6" /> : !data.workload.length ? <EmptyState title="No team members yet" className="m-4" /> : (
                <div className="overflow-x-auto">
                  <table className="fo-table min-w-[620px]">
                    <thead><tr><th>Member</th><th className="text-right">Active leads</th><th className="text-right">Open tasks</th><th className="text-right">Delayed</th><th className="text-right">Visits today</th></tr></thead>
                    <tbody>{data.workload.map((w) => <tr key={w.userId}><td><Link href={`/employees/${w.userId}`} className="font-bold hover:text-[var(--link)]">{w.name}</Link><span className="ml-2 text-[11px] capitalize text-[var(--muted)]">{w.role}</span></td><td className="tabular text-right">{w.activeLeads}</td><td className="tabular text-right">{w.openTasks}</td><td className="text-right">{w.delayedTasks ? <Badge color="danger">{w.delayedTasks}</Badge> : '0'}</td><td className="tabular text-right">{w.visitsToday}</td></tr>)}</tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {isEmployee && (
            <Card title="My active leads" icon={Users} actions={<Link href="/leads" className="text-xs font-bold text-[var(--link)] hover:underline">All leads</Link>}>
              {loading && !data ? <SkeletonList rows={3} /> : !data.myLeads.length ? <EmptyState title="No leads assigned" description="Your manager will assign leads to you." /> : <ul className="divide-y divide-[var(--divider)]">{data.myLeads.map((l) => <li key={l.id} className="flex items-center justify-between gap-3 py-3"><div><Link href={`/leads/${l.id}`} className="text-sm font-bold hover:text-[var(--link)]">{l.name}</Link><p className="text-xs text-[var(--muted)]">{l.company}</p></div><StatusBadge list={LEAD_STAGES} value={l.stage} /></li>)}</ul>}
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card title="Needs attention" subtitle="Top items from the Action Centre" icon={Zap} actions={<Link href="/action-centre" className="text-xs font-bold text-[var(--link)] hover:underline">View all</Link>}>
            {loading && !data ? <SkeletonList rows={4} /> : !data.alerts.length ? <EmptyState icon={Zap} title="All clear" description="No rule-based alerts right now." /> : <ul className="space-y-3">{data.alerts.map((a) => <li key={a.id}><Link href={a.link} className="fo-lift block rounded-[16px] border border-[var(--divider)] bg-[var(--glass-soft)] p-3.5 hover:border-[var(--blue)]"><div className="flex items-center justify-between gap-2"><Badge color={ALERT_TYPES[a.type]?.color}>{ALERT_TYPES[a.type]?.label}</Badge><span className="text-[10px] text-[var(--muted)]">{fmtRelative(a.at)}</span></div><p className="mt-2 truncate text-[13px] font-bold text-[var(--heading)] dark:text-[var(--slate-600)]">{a.title}</p><p className="truncate text-xs text-[var(--muted)]">{a.detail}</p></Link></li>)}</ul>}
          </Card>

          {!isEmployee && data?.unassignedPreview?.length > 0 && (
            <Card title="Unassigned enquiries" icon={Globe} actions={<Link href="/enquiries" className="text-xs font-bold text-[var(--link)] hover:underline">Assign</Link>}>
              <ul className="divide-y divide-[var(--divider)]">{data.unassignedPreview.map((l) => <li key={l.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="truncate font-medium">{l.name} <span className="font-normal text-[var(--muted)]">· {l.company || l.source}</span></span><span className="shrink-0 text-[11px] text-[var(--muted)]">{fmtRelative(l.createdAt)}</span></li>)}</ul>
            </Card>
          )}

          <Card title="Recent activity" icon={CalendarClock} actions={can('activity') && <Link href="/activity" className="text-xs font-bold text-[var(--link)] hover:underline">History</Link>}>
            {loading && !data ? <SkeletonList rows={4} /> : !data.recentActivity.length ? <EmptyState title="No activity yet" /> : <ul className="space-y-4">{data.recentActivity.map((a) => <li key={a.id} className="flex gap-3 text-sm"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" /><div className="min-w-0"><p className="leading-relaxed"><span className="font-bold">{a.actorName}</span> <span className="text-[var(--muted)]">{titleCase(a.action.split('.')[1] || a.action)}</span> <span className="font-bold">{a.entityName}</span></p><p className="mt-0.5 text-[11px] text-[var(--muted)]">{fmtRelative(a.at)}</p></div></li>)}</ul>}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Agenda({ agenda, isEmployee }) {
  const sections = [
    { key: 'meetings', label: 'Meetings', icon: CalendarDays, items: agenda.meetings.map((m) => ({ id: m.id, title: m.title, sub: `${fmtTime(m.start)} · ${m.organizerName}`, link: `/meetings?open=${m.id}` })) },
    { key: 'visits', label: 'Field visits', icon: MapPin, items: agenda.visits.map((v) => ({ id: v.id, title: v.purpose, sub: `${fmtTime(v.scheduledAt)} · ${v.employeeName} · ${v.placeName || v.address}`, link: `/visits/${v.id}`, badge: <StatusBadge list={VISIT_STATUSES} value={v.status} /> })) },
    { key: 'tasks', label: 'Tasks due', icon: CheckSquare, items: agenda.tasks.map((t) => ({ id: t.id, title: t.title, sub: `${t.assigneeName} · due ${fmtDate(t.deadline, 'dd MMM')}`, link: `/tasks?open=${t.id}`, badge: <StatusBadge list={TASK_STATUSES} value={t.status} /> })) },
    { key: 'followUps', label: 'Follow-ups', icon: Bell, items: agenda.followUps.map((f) => ({ id: f.id, title: f.leadName, sub: `${f.note} · ${f.assigneeName}`, link: `/leads/${f.leadId}`, badge: f.missed ? <Badge color="danger">Missed</Badge> : <Badge color="info">Today</Badge> })) },
  ];
  const total = sections.reduce((n, sec) => n + sec.items.length, 0);
  if (!total) return <EmptyState icon={CalendarDays} title="Nothing scheduled for today" description={isEmployee ? 'A little breathing room. Log a few calls or plan tomorrow.' : 'No meetings, visits, due tasks or follow-ups today.'} className="m-5" />;
  return <div className="divide-y divide-[var(--divider)]">{sections.filter((sec) => sec.items.length).map((sec) => <div key={sec.key} className="px-5 py-4 sm:px-6"><p className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.08em] text-[var(--muted)]"><sec.icon className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.8} />{sec.label}<Badge>{sec.items.length}</Badge></p><ul className="space-y-1.5">{sec.items.slice(0, 5).map((it) => <li key={it.id}><Link href={it.link} className="flex items-center gap-3 rounded-[14px] px-2 py-2 transition-colors hover:bg-[var(--hover)]"><div className="min-w-0 flex-1"><p className="truncate text-[13px] font-bold text-[var(--heading)] dark:text-[var(--slate-600)]">{it.title}</p><p className="truncate text-xs text-[var(--muted)]">{it.sub}</p></div>{it.badge}<ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent)]" /></Link></li>)}</ul></div>)}</div>;
}
