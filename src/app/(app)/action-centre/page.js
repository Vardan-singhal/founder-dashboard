'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Zap, ArrowRight, Filter } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useQuery } from '@/hooks/useQuery';
import { reportsService } from '@/services';
import { ALERT_TYPES } from '@/lib/constants';
import { cn, fmtRelative } from '@/lib/utils';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Select, SkeletonList } from '@/components/ui';
import { RequireModule } from '@/components/layout/AppShell';

export default function ActionCentrePage() { return <RequireModule module="action_centre"><ActionCentre /></RequireModule>; }
function ActionCentre() {
  const { isEmployee, directory } = useAuth(); const { data, loading, error, refetch } = useQuery(() => reportsService.actionCentre(), []);
  const [type, setType] = useState(''); const [person, setPerson] = useState(''); const [sev, setSev] = useState('');
  const items = useMemo(() => (data?.items || []).filter((a) => (!type || a.type === type) && (!person || a.forUserId === person || (a.alsoFor || []).includes(person)) && (!sev || a.severity === sev)), [data, type, person, sev]);
  const grouped = useMemo(() => items.reduce((m, a) => { (m[a.type] ||= []).push(a); return m; }, {}), [items]);
  const sevColor = { high: 'rose', medium: 'amber', low: 'blue' };
  return <div>
    <PageHeader title="Smart Action Centre" subtitle="One rule-based queue: delayed tasks, missed follow-ups, unassigned enquiries, approvals, reviews, stalled leads and visit exceptions. No AI, just rules." actions={<Button variant="secondary" onClick={() => refetch()}>Refresh</Button>} />
    <div className="mb-4 flex flex-wrap items-center gap-2"><Filter className="h-4 w-4 text-slate-400" /><Select value={type} onChange={(e) => setType(e.target.value)} placeholder="All alert types" className="w-56" options={Object.entries(ALERT_TYPES).map(([k, v]) => ({ value: k, label: `${v.label}${data?.counts?.[k] ? ` (${data.counts[k]})` : ''}` }))} /><Select value={sev} onChange={(e) => setSev(e.target.value)} placeholder="Any severity" className="w-40" options={[{ value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]} />{!isEmployee && <Select value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Anyone" className="w-48" options={directory.map((u) => ({ value: u.id, label: u.name }))} />}<span className="ml-auto text-sm text-slate-500">{items.length} item(s)</span></div>
    {error && !data ? <ErrorState error={error} onRetry={refetch} /> : loading && !data ? <SkeletonList rows={6} /> : !items.length ? <EmptyState icon={Zap} title="All clear" description="No alerts match. Nice work." /> : (
      <div className="space-y-6">{Object.entries(grouped).map(([t, list]) => <Card key={t} dense padded={false} title={<span className="flex items-center gap-2"><Badge color={ALERT_TYPES[t]?.color}>{ALERT_TYPES[t]?.label}</Badge><span className="text-slate-500">{list.length}</span></span>}>
        <ul className="divide-y divide-slate-100 dark:divide-slate-700">{list.map((a) => <li key={a.id}><Link href={a.link} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700/50"><span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', { high: 'bg-rose-500', medium: 'bg-amber-500', low: 'bg-blue-500' }[a.severity])} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{a.title}</p><p className="truncate text-xs text-slate-500">{a.detail}</p></div><div className="hidden text-right text-xs text-slate-500 sm:block"><p>For: <span className="font-medium text-slate-700 dark:text-slate-200">{a.forUserName}</span></p><p>{fmtRelative(a.at)}</p></div><Badge color={sevColor[a.severity]} className="hidden sm:inline-flex">{a.severity}</Badge><ArrowRight className="h-4 w-4 text-slate-300" /></Link></li>)}</ul>
      </Card>)}</div>
    )}
  </div>;
}
