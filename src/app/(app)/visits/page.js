'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { addDays, format, addMinutes } from 'date-fns';
import { Plus, Map as MapIcon, List, Route, Trash2, MapPin, ChevronLeft, ChevronRight, Navigation, Clock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useListQuery, useQuery } from '@/hooks/useQuery';
import { visitsService } from '@/services';
import { VISIT_STATUSES } from '@/lib/constants';
import { routeDistanceMeters, isVisitNotStarted, isLateArrival, isOutsideRadius } from '@/lib/rules';
import { cn, fmtTime, fmtDate, fmtDay, toInputDate, toInputDateTime, fmtDistance, fmtMinutes } from '@/lib/utils';
import { Avatar, Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Segmented, Select, Skeleton, StatusBadge, Textarea } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { MapView } from '@/components/MapView';
import { RequireModule } from '@/components/layout/AppShell';
import { VisitFormModal } from '@/components/visits/VisitFormModal';

export default function VisitsPage() { return <RequireModule module="visits"><Suspense fallback={null}><Visits /></Suspense></RequireModule>; }
const hexOf = (status) => VISIT_STATUSES.find((s) => s.value === status)?.hex || '#9AA6C4';

function Visits() {
  const { can, isEmployee, userById, settings } = useAuth(); const toast = useToast(); const router = useRouter(); const sp = useSearchParams();
  const [date, setDate] = useState(new Date()); const [view, setView] = useState(isEmployee ? 'day' : 'map'); const [modal, setModal] = useState(sp.get('new') ? { type: 'form', defaults: { leadId: sp.get('leadId'), clientId: sp.get('clientId') } } : null);
  const live = useQuery(() => visitsService.live(date.toISOString()), [toInputDate(date)]);
  const list = useListQuery((p) => visitsService.list(p), { sort: 'scheduledAt', order: 'asc', filters: { date: date.toISOString(), status: '', employeeId: '' }, enabled: view === 'list' });
  useEffect(() => { list.setFilter('date', date.toISOString()); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toInputDate(date)]);
  const refresh = () => { live.refetch(true); list.refetch(true); };
  const visits = live.data?.visits || []; const routes = live.data?.routes || [];
  const [routeEmp, setRouteEmp] = useState(''); useEffect(() => { if (routes.length && !routes.some((r) => r.employeeId === routeEmp)) setRouteEmp(routes[0].employeeId); }, [routes, routeEmp]);
  const markers = useMemo(() => visits.filter((v) => v.lat != null).map((v, i) => ({ id: v.id, lat: v.lat, lng: v.lng, color: hexOf(v.status), label: String(i + 1), onClick: () => router.push(`/visits/${v.id}`), popup: <div className="text-xs"><b>{v.purpose}</b><br />{v.employeeName} · {fmtTime(v.scheduledAt)}<br />{v.status.replace('_', ' ')}</div> })), [visits, router]);
  const summary = { total: visits.length, completed: visits.filter((v) => v.status === 'completed').length, missed: visits.filter((v) => v.status === 'missed').length, pending: visits.filter((v) => ['planned', 'on_the_way', 'arrived'].includes(v.status)).length, flagged: visits.filter((v) => isOutsideRadius(v) || isLateArrival(v, settings) || isVisitNotStarted(v, new Date(), settings)).length };
  const cols = [
    { key: 'scheduledAt', header: 'Time', sortable: true, render: (v) => <span className="font-medium">{fmtTime(v.scheduledAt)}</span> },
    { key: 'purpose', header: 'Visit', mobile: 'title', render: (v) => <div><Link href={`/visits/${v.id}`} className="font-medium text-slate-900 hover:text-indigo-600 dark:text-white">{v.purpose}</Link><p className="text-xs text-slate-500">{v.leadName || v.clientName || '—'} · {v.placeName || v.address}</p></div> },
    { key: 'employeeName', header: 'Employee', render: (v) => <span className="inline-flex items-center gap-2 text-sm"><Avatar name={v.employeeName} size="xs" color={userById(v.employeeId)?.avatarColor} />{v.employeeName}</span> },
    { key: 'status', header: 'Status', render: (v) => <div className="flex flex-wrap gap-1"><StatusBadge list={VISIT_STATUSES} value={v.status} />{isOutsideRadius(v) && <Badge color="rose">outside radius</Badge>}{isLateArrival(v, settings) && <Badge color="amber">late</Badge>}{v.syncStatus === 'pending' && <Badge color="amber">pending sync</Badge>}</div> },
    { key: 'checkIn', header: 'Check-in', mobile: 'hide', render: (v) => (v.checkIn ? <span className="text-xs">{fmtTime(v.checkIn.at)} · {fmtDistance(v.checkIn.distanceM)}</span> : '—') },
    { key: 'timeOnSiteMin', header: 'On site', mobile: 'hide', render: (v) => <span className="text-xs">{fmtMinutes(v.timeOnSiteMin)}</span> },
  ];
  const DateNav = <div className="flex w-full min-w-0 flex-wrap items-center gap-1 sm:w-auto sm:flex-nowrap"><Button variant="ghost" size="sm" onClick={() => setDate(addDays(date, -1))}><ChevronLeft className="h-4 w-4" /></Button><Input type="date" value={toInputDate(date)} onChange={(e) => e.target.value && setDate(new Date(e.target.value + 'T00:00'))} className="min-w-0 flex-1 sm:w-40" /><Button variant="ghost" size="sm" onClick={() => setDate(addDays(date, 1))}><ChevronRight className="h-4 w-4" /></Button><Button variant="secondary" size="sm" onClick={() => setDate(new Date())}>Today</Button></div>;
  return <div>
    <PageHeader title={isEmployee ? 'My day plan' : 'Field visits'} subtitle={isEmployee ? 'Your visits in order. Tap a visit to check in when you arrive.' : 'Assign visits, follow the team live and review routes.'} actions={<>{!isEmployee && <Segmented value={view} onChange={setView} options={[{ value: 'map', label: 'Live map', icon: MapIcon }, { value: 'list', label: 'List', icon: List }, { value: 'routes', label: 'Routes', icon: Route }]} />}{can('visits', 'create') && <Button icon={Plus} onClick={() => setModal({ type: 'form' })}>Assign visit</Button>}</>} />
    <div className="mb-4 flex flex-wrap items-center gap-3">{DateNav}<div className="ml-auto flex flex-wrap gap-2 text-xs"><Badge>{summary.total} total</Badge><Badge color="emerald">{summary.completed} completed</Badge><Badge color="blue">{summary.pending} pending</Badge>{summary.missed > 0 && <Badge color="rose">{summary.missed} missed</Badge>}{summary.flagged > 0 && <Badge color="amber"><AlertTriangle className="h-3 w-3" /> {summary.flagged} flagged</Badge>}</div></div>
    {live.error && !live.data ? <ErrorState error={live.error} onRetry={live.refetch} /> : live.loading && !live.data ? <Skeleton className="h-96" /> : (
      <>
        {(view === 'map' || view === 'day') && <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">{visits.length ? <><MapView className="h-[420px]" markers={markers} polylines={isEmployee && markers.length > 1 ? [{ points: markers, color: '#7F9FD6', dashed: true }] : []} fitKey={`${toInputDate(date)}-${markers.length}`} /><div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">{VISIT_STATUSES.map((s) => <span key={s.value} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: s.hex }} />{s.label}</span>)}</div></> : <EmptyState icon={MapPin} title={`No visits ${fmtDay(date).toLowerCase()}`} description={isEmployee ? 'Your manager has not assigned visits for this day.' : 'Assign a visit to get started.'} className="h-[420px]" />}</div>
          <div className="space-y-3">
            {!visits.length ? <EmptyState icon={MapPin} title={`No visits ${fmtDay(date).toLowerCase()}`} description={isEmployee ? 'Your manager has not assigned visits for this day.' : 'Assign a visit to get started.'} /> : visits.map((v, i) => <Link key={v.id} href={`/visits/${v.id}`} className={cn('fo-glass fo-card fo-lift block p-4', isOutsideRadius(v) ? 'border-rose-200 dark:border-rose-900' : 'border-slate-200 dark:border-slate-700')}>
              <div className="flex items-start gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: hexOf(v.status) }}>{i + 1}</span><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-semibold">{v.purpose}</p><span className="text-xs font-medium text-slate-500">{fmtTime(v.scheduledAt)}</span></div><p className="truncate text-xs text-slate-500">{v.leadName || v.clientName || ''}{(v.leadName || v.clientName) && ' · '}{v.placeName || v.address}</p>{!isEmployee && <p className="text-xs text-slate-500">{v.employeeName}</p>}<div className="mt-1.5 flex flex-wrap gap-1"><StatusBadge list={VISIT_STATUSES} value={v.status} />{v.checkIn && (v.checkIn.verified ? <Badge color="emerald"><CheckCircle2 className="h-3 w-3" /> verified</Badge> : <Badge color="rose">outside radius</Badge>)}{isLateArrival(v, settings) && <Badge color="amber">late</Badge>}{isVisitNotStarted(v, new Date(), settings) && <Badge color="amber"><Clock className="h-3 w-3" /> not started</Badge>}</div></div></div></Link>)}
            {isEmployee && visits.length > 1 && <p className="text-xs text-slate-500">Route length ≈ {fmtDistance(routeDistanceMeters(visits.filter((v) => v.lat != null)))}</p>}
          </div>
        </div>}
        {view === 'list' && <DataTable columns={cols} rows={list.rows} loading={list.loading} error={list.error} onRetry={list.refetch} page={list.params.page} pageSize={list.params.pageSize} total={list.total} totalPages={list.data?.totalPages} onPageChange={list.setPage} sort={list.params.sort} order={list.params.order} onSort={list.setSort} selectable={can('visits', 'delete')} selected={list.selected} onSelect={list.setSelected} onRowClick={(v) => router.push(`/visits/${v.id}`)} bulkActions={[{ label: 'Delete', icon: Trash2, variant: 'danger', onClick: (ids) => setModal({ type: 'bulkDelete', ids }) }]} emptyIcon={MapPin} emptyTitle="No visits on this day" />}
        {view === 'routes' && (!routes.length ? <EmptyState icon={Route} title="No routes" description="No visits are scheduled for this day." /> : <div className="grid gap-4 lg:grid-cols-3">
          <Card dense padded={false} className="lg:col-span-1"><ul className="divide-y divide-slate-100 dark:divide-slate-700">{routes.map((r) => <li key={r.employeeId}><button onClick={() => setRouteEmp(r.employeeId)} className={cn('flex w-full items-center gap-3 px-4 py-3 text-left', routeEmp === r.employeeId && 'bg-indigo-50 dark:bg-indigo-950/40')}><Avatar name={r.employeeName} size="sm" color={userById(r.employeeId)?.avatarColor} /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{r.employeeName}</p><p className="text-xs text-slate-500">{r.completed}/{r.visits.length} completed · {fmtDistance(routeDistanceMeters(r.visits.filter((v) => v.lat != null)))}</p></div></button></li>)}</ul></Card>
          <div className="space-y-3 lg:col-span-2">{(() => { const r = routes.find((x) => x.employeeId === routeEmp); if (!r) return null; const pts = r.visits.filter((v) => v.lat != null); return <><MapView className="h-80" markers={pts.map((v, i) => ({ id: v.id, lat: v.lat, lng: v.lng, color: hexOf(v.status), label: String(i + 1), onClick: () => router.push(`/visits/${v.id}`) }))} polylines={[{ points: pts, color: '#7F9FD6' }]} fitKey={`${r.employeeId}-${pts.length}`} /><ol className="space-y-2">{r.visits.map((v, i) => <li key={v.id} className="fo-glass flex items-center gap-3 rounded-[16px] px-4 py-3 text-sm"><span className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-[#231D45]" style={{ background: hexOf(v.status) }}>{i + 1}</span><div className="min-w-0 flex-1"><Link href={`/visits/${v.id}`} className="font-medium hover:text-indigo-600">{v.purpose}</Link><p className="truncate text-xs text-slate-500">{fmtTime(v.scheduledAt)} · {v.placeName || v.address}{v.checkIn ? ` · arrived ${fmtTime(v.checkIn.at)}` : ''}{v.timeOnSiteMin != null ? ` · ${fmtMinutes(v.timeOnSiteMin)} on site` : ''}</p></div><StatusBadge list={VISIT_STATUSES} value={v.status} /></li>)}</ol></>; })()}</div>
        </div>)}
      </>
    )}
    <VisitFormModal open={modal?.type === 'form'} defaults={modal?.defaults} onClose={() => setModal(null)} onSaved={(v) => { refresh(); setDate(new Date(v.scheduledAt)); }} />
    <ConfirmDialog open={modal?.type === 'bulkDelete'} onClose={() => setModal(null)} title={`Delete ${modal?.ids?.length} visits?`} confirmLabel="Delete" message="Check-in records for these visits will be removed." onConfirm={async () => { try { await visitsService.bulkDelete(modal.ids); toast.success('Deleted'); setModal(null); refresh(); } catch (e) { toast.error(e); } }} />
  </div>;
}

