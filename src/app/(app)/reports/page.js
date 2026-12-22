'use client';
import { useState } from 'react';
import { subDays } from 'date-fns';
import { Download, TrendingUp, Users, FolderKanban, MapPin } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell, AreaChart, Area, CartesianGrid } from 'recharts';
import { useQuery } from '@/hooks/useQuery';
import { reportsService } from '@/services';
import { LEAD_STAGES, PROJECT_STATUSES, VISIT_STATUSES } from '@/lib/constants';
import { downloadCSV, fmtDate, toInputDate, titleCase, pct } from '@/lib/utils';
import { Button, Card, ChartTooltip, ErrorState, Field, Input, PageHeader, Skeleton, StatCard, Tabs, StatusBadge, EmptyState } from '@/components/ui';
import { RequireModule } from '@/components/layout/AppShell';

const COLORS = ['#7F9FD6', '#F6B79E', '#A9C4EC', '#E8935A', '#4E9B7E', '#5B7FC0', '#C9DAF3', '#E8A98B'];
export default function ReportsPage() { return <RequireModule module="reports"><Reports /></RequireModule>; }
function Reports() {
  const [tab, setTab] = useState('sales'); const [range, setRange] = useState({ from: toInputDate(subDays(new Date(), 89)), to: toInputDate(new Date()) });
  const params = { from: range.from, to: range.to };
  return <div>
    <PageHeader title="Reports & Analytics" subtitle="Charts plus tables, filtered by date range. Export any table as CSV." actions={<div className="grid w-full min-w-0 grid-cols-1 items-end gap-2 sm:w-auto sm:grid-cols-2"><Field label="From"><Input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field><Field label="To"><Input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field></div>} />
    <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ key: 'sales', label: 'Sales', icon: TrendingUp }, { key: 'team', label: 'Team', icon: Users }, { key: 'projects', label: 'Projects', icon: FolderKanban }, { key: 'visits', label: 'Visits', icon: MapPin }]} />
    {tab === 'sales' && <SalesReport params={params} />}{tab === 'team' && <TeamReport params={params} />}{tab === 'projects' && <ProjectsReport params={params} />}{tab === 'visits' && <VisitsReport params={params} />}
  </div>;
}
function Table({ columns, rows, filename }) {
  if (!rows?.length) return <EmptyState title="No data in this range" />;
  return <div><div className="mb-2 flex justify-end"><Button size="sm" variant="secondary" icon={Download} onClick={() => downloadCSV(filename, rows, columns)}>Export CSV</Button></div><div className="overflow-x-auto rounded-[16px] border border-[var(--divider)]"><table className="fo-table"><thead><tr>{columns.map((c) => <th key={c.key} className="px-4 py-3 text-left">{c.header}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={r.id || i}>{columns.map((c) => <td key={c.key} className="px-4 py-3">{c.render ? c.render(r) : c.value ? c.value(r) : r[c.key] ?? '—'}</td>)}</tr>)}</tbody></table></div></div>;
}
const Loading = () => <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-72" /></div>;
function SalesReport({ params }) {
  const { data, loading, error, refetch } = useQuery(() => reportsService.sales(params), [params.from, params.to]);
  if (error && !data) return <ErrorState error={error} onRetry={refetch} />; if (!data) return <Loading />;
  const grpCols = [{ key: 'label', header: 'Name' }, { key: 'total', header: 'Leads' }, { key: 'active', header: 'Active' }, { key: 'won', header: 'Won' }, { key: 'lost', header: 'Lost' }, { key: 'conversionRate', header: 'Conversion %', value: (r) => `${r.conversionRate}%` }];
  return <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-4"><StatCard label="Leads" value={data.totals.leads} tone="indigo" /><StatCard label="Won" value={data.totals.won} tone="emerald" /><StatCard label="Lost" value={data.totals.lost} tone="rose" /><StatCard label="Conversion" value={`${data.totals.conversionRate}%`} tone="violet" hint="won / (won + lost)" /></div>
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Conversion by stage" subtitle="Leads that reached each stage"><div className="h-64"><ResponsiveContainer><BarChart data={data.funnel}><XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><Tooltip content={<ChartTooltip />} /><Bar dataKey="reached" name="Reached" fill="#7F9FD6" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div><Table filename="conversion-by-stage" columns={[{ key: 'label', header: 'Stage' }, { key: 'reached', header: 'Leads reached' }, { key: 'conversionFromPrev', header: 'From previous %', value: (r) => `${r.conversionFromPrev}%` }]} rows={data.funnel} /></Card>
      <Card title="Lead source performance"><div className="h-64"><ResponsiveContainer><PieChart><Pie data={data.bySource} dataKey="total" nameKey="label" outerRadius={90} label={(e) => e.label}>{data.bySource.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip content={<ChartTooltip />} /></PieChart></ResponsiveContainer></div><Table filename="lead-sources" columns={grpCols} rows={data.bySource} /></Card>
      <Card dense title="Per website"><Table filename="leads-by-website" columns={grpCols} rows={data.byWebsite} /></Card>
      <Card dense title="Per campaign"><Table filename="leads-by-campaign" columns={grpCols} rows={data.byCampaign} /></Card>
      <Card title="Lead ageing (active leads)"><div className="h-56"><ResponsiveContainer><BarChart data={data.ageing}><XAxis dataKey="bucket" tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><Tooltip content={<ChartTooltip />} /><Bar dataKey="count" fill="#F6B79E" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
      <Card dense title="Lost reasons"><Table filename="lost-reasons" columns={[{ key: 'reason', header: 'Reason' }, { key: 'count', header: 'Leads' }]} rows={data.lostReasons} /></Card>
    </div>
    <Card dense title="All leads in range"><Table filename="leads" columns={[{ key: 'name', header: 'Lead' }, { key: 'company', header: 'Company' }, { key: 'stage', header: 'Stage', render: (r) => <StatusBadge list={LEAD_STAGES} value={r.stage} /> }, { key: 'source', header: 'Source' }, { key: 'assignee', header: 'Assignee' }, { key: 'ageDays', header: 'Age (days)' }, { key: 'createdAt', header: 'Created', value: (r) => fmtDate(r.createdAt) }]} rows={data.rows} /></Card>
  </div>;
}
function TeamReport({ params }) {
  const { data, loading, error, refetch } = useQuery(() => reportsService.team(params), [params.from, params.to]);
  if (error && !data) return <ErrorState error={error} onRetry={refetch} />; if (!data) return <Loading />;
  const tc = data.taskCompletion;
  return <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-4"><StatCard label="Tasks created" value={tc.total} tone="indigo" /><StatCard label="Completed" value={tc.done} tone="emerald" hint={`${pct(tc.done, tc.total)}% completion rate`} /><StatCard label="On time" value={tc.onTime} tone="violet" hint={`${pct(tc.onTime, tc.done)}% of completed`} /><StatCard label="Currently delayed" value={tc.delayed} tone="rose" /></div>
    <Card title="Team workload" subtitle="Open items per person right now"><div className="h-72"><ResponsiveContainer><BarChart data={data.members}><XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><Tooltip content={<ChartTooltip />} /><Legend /><Bar dataKey="openTasks" name="Open tasks" fill="#7F9FD6" stackId="a" /><Bar dataKey="activeLeads" name="Active leads" fill="#4E9B7E" stackId="a" /><Bar dataKey="upcomingVisits" name="Upcoming visits" fill="#F6B79E" stackId="a" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
    <Card dense title="Employee performance" subtitle="Within the selected date range"><Table filename="employee-performance" columns={[{ key: 'name', header: 'Employee' }, { key: 'role', header: 'Role', value: (r) => titleCase(r.role) }, { key: 'tasksDone', header: 'Tasks done', value: (r) => `${r.tasksDone}/${r.tasksTotal}` }, { key: 'tasksOnTime', header: 'On time' }, { key: 'tasksDelayed', header: 'Delayed' }, { key: 'leadsWon', header: 'Leads won', value: (r) => `${r.leadsWon}/${r.leadsTotal}` }, { key: 'conversionRate', header: 'Conversion', value: (r) => `${r.conversionRate}%` }, { key: 'visitsCompleted', header: 'Visits', value: (r) => `${r.visitsCompleted}/${r.visitsPlanned}` }, { key: 'avgTimeOnSiteMin', header: 'Avg on site (min)' }]} rows={data.members} /></Card>
  </div>;
}
function ProjectsReport({ params }) {
  const { data, loading, error, refetch } = useQuery(() => reportsService.projects(params), [params.from, params.to]);
  if (error && !data) return <ErrorState error={error} onRetry={refetch} />; if (!data) return <Loading />;
  return <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-4"><StatCard label="Projects" value={data.rows.length} tone="indigo" /><StatCard label="Task completion" value={`${data.taskCompletion.rate}%`} tone="emerald" hint={`${data.taskCompletion.done}/${data.taskCompletion.total} done`} /><StatCard label="In review" value={data.taskCompletion.inReview} tone="violet" /><StatCard label="Delayed tasks" value={data.taskCompletion.delayed} tone="rose" /></div>
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Project status"><div className="h-64"><ResponsiveContainer><PieChart><Pie data={data.byStatus.filter((s) => s.count)} dataKey="count" nameKey="label" innerRadius={50} outerRadius={90} label={(e) => `${e.label} (${e.count})`}>{data.byStatus.filter((s) => s.count).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip content={<ChartTooltip />} /></PieChart></ResponsiveContainer></div></Card>
      <Card title="Progress per project"><div className="h-64"><ResponsiveContainer><BarChart data={data.rows} layout="vertical" margin={{ left: 10 }}><XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><Tooltip content={<ChartTooltip />} /><Bar dataKey="progress" name="Progress %" fill="#7F9FD6" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div></Card>
    </div>
    <Card dense title="Projects"><Table filename="projects" columns={[{ key: 'name', header: 'Project' }, { key: 'client', header: 'Client' }, { key: 'manager', header: 'Manager' }, { key: 'status', header: 'Status', render: (r) => <StatusBadge list={PROJECT_STATUSES} value={r.status} /> }, { key: 'progress', header: 'Progress', value: (r) => `${r.progress}%` }, { key: 'tasksDone', header: 'Tasks', value: (r) => `${r.tasksDone}/${r.tasksTotal}` }, { key: 'delayed', header: 'Delayed' }, { key: 'deadline', header: 'Deadline', render: (r) => <span className={r.overdue ? 'font-medium text-rose-600' : ''}>{fmtDate(r.deadline)}</span> }]} rows={data.rows} /></Card>
  </div>;
}
function VisitsReport({ params }) {
  const { data, loading, error, refetch } = useQuery(() => reportsService.visits(params), [params.from, params.to]);
  if (error && !data) return <ErrorState error={error} onRetry={refetch} />; if (!data) return <Loading />;
  const t = data.totals;
  return <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6"><StatCard label="Planned" value={t.planned} tone="indigo" /><StatCard label="Completed" value={t.completed} tone="emerald" hint={`${pct(t.completed, t.planned)}%`} /><StatCard label="Missed" value={t.missed} tone="rose" /><StatCard label="Outside radius" value={t.outsideRadius} tone="amber" hint={`${t.verified} verified`} /><StatCard label="Avg time on site" value={`${t.avgTimeOnSiteMin} min`} tone="violet" /><StatCard label="Visits per lead won" value={t.visitsPerLeadWon} tone="slate" /></div>
    <Card title="Planned vs completed"><div className="h-72"><ResponsiveContainer><AreaChart data={data.byDay}><defs><linearGradient id="plannedFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7F9FD6" stopOpacity={0.28}/><stop offset="100%" stopColor="#7F9FD6" stopOpacity={0}/></linearGradient><linearGradient id="completedFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#F6B79E" stopOpacity={0.30}/><stop offset="100%" stopColor="#F6B79E" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke="var(--divider)" vertical={false} /><XAxis dataKey="day" tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} /><Tooltip content={<ChartTooltip />} /><Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} /><Area type="monotone" dataKey="planned" stroke="#7F9FD6" strokeWidth={2} fill="url(#plannedFill)" /><Area type="monotone" dataKey="completed" stroke="#E8935A" strokeWidth={2} fill="url(#completedFill)" /><Area type="monotone" dataKey="missed" stroke="#C95B5B" strokeWidth={2} fill="transparent" /></AreaChart></ResponsiveContainer></div></Card>
    <div className="grid gap-6 lg:grid-cols-2">
      <Card dense title="By employee"><Table filename="visits-by-employee" columns={[{ key: 'name', header: 'Employee' }, { key: 'planned', header: 'Planned' }, { key: 'completed', header: 'Completed' }, { key: 'missed', header: 'Missed' }, { key: 'outsideRadius', header: 'Outside radius' }, { key: 'avgTimeOnSiteMin', header: 'Avg on site (min)' }]} rows={data.byEmployee} /></Card>
      <Card dense title="All visits"><Table filename="visits" columns={[{ key: 'date', header: 'Date', value: (r) => fmtDate(r.date, 'dd MMM, h:mm a') }, { key: 'employee', header: 'Employee' }, { key: 'purpose', header: 'Purpose' }, { key: 'status', header: 'Status', render: (r) => <StatusBadge list={VISIT_STATUSES} value={r.status} /> }, { key: 'verified', header: 'Verified' }, { key: 'timeOnSiteMin', header: 'On site (min)' }]} rows={data.rows} /></Card>
    </div>
  </div>;
}
