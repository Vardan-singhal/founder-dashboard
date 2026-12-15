'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { History } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useListQuery } from '@/hooks/useQuery';
import { activityService } from '@/services';
import { fmtDateTime, titleCase, downloadCSV } from '@/lib/utils';
import { Badge, Button, PageHeader, SearchInput, Select } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { RequireModule } from '@/components/layout/AppShell';

const LINKS = { lead: (id) => `/leads/${id}`, client: (id) => `/clients/${id}`, project: (id) => `/projects/${id}`, task: (id) => `/tasks?open=${id}`, visit: (id) => `/visits/${id}`, meeting: (id) => `/meetings?open=${id}`, user: (id) => `/employees/${id}` };
export default function ActivityPage() { return <RequireModule module="activity"><Activity /></RequireModule>; }
function Activity() {
  const { directory, isOwner } = useAuth(); const [f, setF] = useState({ actorId: '', entityType: '' });
  const list = useListQuery((p) => activityService.list(p), { sort: 'at', pageSize: 30 });
  useEffect(() => { list.setFilters(f); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.actorId, f.entityType]);
  const cols = [
    { key: 'at', header: 'When', sortable: true, render: (a) => <span className="text-xs text-slate-500">{fmtDateTime(a.at)}</span> },
    { key: 'actorName', header: 'Who', mobile: 'title', render: (a) => <span className="font-medium">{a.actorName}</span> },
    { key: 'action', header: 'Did what', render: (a) => <Badge color={a.action.includes('deleted') || a.action.includes('missed') || a.action.includes('sent_back') ? 'rose' : a.action.includes('created') || a.action.includes('won') || a.action.includes('approved') ? 'emerald' : 'slate'}>{titleCase(a.action.replace('.', ' · '))}</Badge> },
    { key: 'entityName', header: 'Record', render: (a) => (a.entityId && LINKS[a.entityType] ? <Link href={LINKS[a.entityType](a.entityId)} className="text-indigo-600 hover:underline">{a.entityName}</Link> : a.entityName) },
    { key: 'meta', header: 'Details', mobile: 'hide', render: (a) => <span className="text-xs text-slate-500">{a.meta && Object.keys(a.meta).length ? Object.entries(a.meta).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ') : '—'}</span> },
  ];
  return <div>
    <PageHeader title="Activity history" subtitle={isOwner ? 'Company-wide audit trail: who did what and when.' : "Your team's activity trail."} actions={<Button variant="secondary" onClick={() => downloadCSV('activity', list.rows, [{ key: 'at', header: 'When' }, { key: 'actorName', header: 'Who' }, { key: 'action', header: 'Action' }, { key: 'entityType', header: 'Type' }, { key: 'entityName', header: 'Record' }])}>Export page CSV</Button>} />
    <div className="mb-4 grid gap-2 sm:grid-cols-4"><SearchInput value={list.params.q} onChange={list.setQ} placeholder="Search record or action…" className="sm:col-span-2" /><Select value={f.actorId} onChange={(e) => setF({ ...f, actorId: e.target.value })} placeholder="Anyone" options={directory.map((u) => ({ value: u.id, label: u.name }))} /><Select value={f.entityType} onChange={(e) => setF({ ...f, entityType: e.target.value })} placeholder="All record types" options={['lead', 'client', 'project', 'task', 'meeting', 'visit', 'user', 'website', 'settings', 'shift'].map((t) => ({ value: t, label: titleCase(t) }))} /></div>
    <DataTable columns={cols} rows={list.rows} loading={list.loading} error={list.error} onRetry={list.refetch} page={list.params.page} pageSize={list.params.pageSize} total={list.total} totalPages={list.data?.totalPages} onPageChange={list.setPage} sort={list.params.sort} order={list.params.order} onSort={list.setSort} emptyIcon={History} emptyTitle="No activity yet" />
  </div>;
}
