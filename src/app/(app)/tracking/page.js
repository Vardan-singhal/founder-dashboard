'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Radar, ShieldCheck, Play, Square, Smartphone, Eye, Clock, MapPin, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAppState } from '@/context/AppStateContext';
import { useQuery } from '@/hooks/useQuery';
import { locationsService } from '@/services';
import { VISIT_STATUSES } from '@/lib/constants';
import { routeDistanceMeters } from '@/lib/rules';
import { cn, fmtTime, fmtRelative, fmtDateTime, toInputDate, fmtDistance, fmtMinutes } from '@/lib/utils';
import { Avatar, Badge, Button, Card, Checkbox, EmptyState, ErrorState, Input, PageHeader, Skeleton, StatCard, Tabs, StatusBadge } from '@/components/ui';
import { LocationCheckIn, VerificationBadge } from '@/components/LocationCheckIn';
import { LocationReview } from '@/components/LocationReview';
import { USE_MOCK_DATA } from '@/lib/config';
import { MapView } from '@/components/MapView';
import { RequireModule } from '@/components/layout/AppShell';

export default function TrackingPage() { return <RequireModule module="tracking"><Tracking /></RequireModule>; }
function Tracking() {
  const { user, isEmployee, settings } = useAuth();
  const [tab, setTab] = useState(() => isEmployee ? 'me' : typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('review') ? 'review' : 'team');
  return <div>
    <PageHeader title={user.role === 'owner' ? 'Team locations' : 'Shift tracking'} subtitle="Opt-in live location during a started shift. Browser tracking runs while this app is visible, during a checked-in shift and within configured working hours." />
    {!isEmployee && <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[
      { key: 'team', label: 'Team live view', icon: Radar },
      ...(user.role === 'manager' ? [{ key: 'me', label: 'My shift', icon: Smartphone }] : []),
      ...(!USE_MOCK_DATA ? [{ key: 'review', label: 'Verification review', icon: ShieldCheck }] : []),
    ]} />}
    {tab === 'review' && !isEmployee && !USE_MOCK_DATA ? <LocationReview owner={user.role === 'owner'} /> : user.role !== 'owner' && tab === 'me' ? <MyShift /> : <TeamView />}
    <p className="mt-6 text-xs text-slate-500">Interval: every {settings?.trackingIntervalMin || 5} min · Retention: {settings?.retentionDays || 60} days · Visit radius: {settings?.visitRadiusM || 150} m{user.role === 'owner' && <> · <Link href="/settings?tab=automation" className="text-indigo-600 hover:underline">Change settings</Link></>}</p>
  </div>;
}

function ConsentScreen({ onAccepted }) {
  const { settings, setUser } = useAuth(); const toast = useToast(); const [ok, setOk] = useState(false); const [busy, setBusy] = useState(false);
  return <Card className="mx-auto max-w-2xl" title="Location tracking consent" subtitle="Please read before starting your first shift">
    <div className="space-y-4 text-sm text-slate-700 dark:text-slate-200">
      <ul className="space-y-2">{[
        ['Only during a shift you start', 'The app collects your location and accuracy during an active shift. Tracking stops at checkout or at the end of configured working hours.'],
        ['Only while the app is open', 'The web app collects a position every ' + (settings?.trackingIntervalMin || 5) + ' minutes while Founder OS is visible. Android companion tracking shows a visible Android notification.'],
        ['You see what your manager sees', 'The exact same map, path and timestamps are visible to you in "My shift".'],
        ['Limited retention', `Location history is kept for ${settings?.retentionDays || 60} days and then deleted automatically.`],
        ['Check-in evidence', 'Check-in records the server time and a camera selfie for private review. Office visits can also use a rotating QR and network match, and field visits can use a code sent to the registered client.'],
        ['Purpose', 'Route planning, visit verification and safety of field staff — not surveillance of personal time.'],
      ].map(([t, d]) => <li key={t} className="flex gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /><div><p className="font-medium">{t}</p><p className="text-slate-500">{d}</p></div></li>)}</ul>
      <Checkbox label="I understand and agree to shift-based location tracking as described above." checked={ok} onChange={(e) => setOk(e.target.checked)} />
      <Button size="lg" disabled={!ok} loading={busy} onClick={async () => { setBusy(true); try { const u = await locationsService.acceptConsent(); setUser(u); toast.success('Consent recorded'); onAccepted?.(); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>Accept and continue</Button>
    </div>
  </Card>;
}

function MyShift() {
  const { user, settings, userName } = useAuth(); const { tracking } = useAppState(); const toast = useToast(); const [busy, setBusy] = useState(false); const [date, setDate] = useState(new Date()); const [checkIn, setCheckIn] = useState(false);
  const hist = useQuery(() => locationsService.history(user.id, date.toISOString()), [user.id, toInputDate(date), tracking.lastPing?.at]);
  if (!user.consentAcceptedAt || !USE_MOCK_DATA && user.locationConsentVersion !== 1) return <ConsentScreen onAccepted={() => tracking.refresh()} />;
  const pings = hist.data?.pings || []; const visits = hist.data?.visits || [];
  const start = async (proof) => { setBusy(true); try { await tracking.startShift(proof); toast.success('Shift started. Tracking is on while the app stays open.'); return true; } catch (e) { toast.error(e); return false; } finally { setBusy(false); } };
  const end = async () => { setBusy(true); try { await tracking.endShift(); toast.success('Shift ended. Tracking stopped.'); hist.refetch(true); } catch (e) { toast.error(e); } finally { setBusy(false); } };
  return <div className="grid gap-5 lg:grid-cols-3">
    <div className="space-y-4">
      <Card>
        <div className="flex items-center gap-3"><span className={cn('flex h-12 w-12 items-center justify-center rounded-2xl', tracking.active ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950' : 'bg-slate-100 text-slate-500 dark:bg-slate-700')}><Radar className={cn('h-6 w-6', tracking.active && 'animate-pulse')} /></span><div><p className="text-sm font-semibold">{tracking.active ? 'Tracking on' : 'Tracking off'}</p><p className="text-xs text-slate-500">{tracking.active ? `Shift started ${fmtTime(tracking.shift.startedAt)} · ${tracking.shift.pingCount || 0} positions` : 'Start a shift to begin recording'}</p></div></div>
        <div className="mt-4">{tracking.active ? <Button size="xl" variant="danger" className="w-full" icon={Square} loading={busy} onClick={end}>End shift</Button> : <Button size="xl" variant="success" className="w-full" icon={Play} loading={busy} onClick={() => USE_MOCK_DATA ? start() : setCheckIn(true)}>Start shift</Button>}</div>
        {checkIn && <LocationCheckIn kind="office" onClose={() => setCheckIn(false)} onSubmit={start} />}
        {tracking.active && <VerificationBadge verification={tracking.shift.verification} />}
        {tracking.active && <Button variant="secondary" size="sm" className="mt-2 w-full" onClick={() => tracking.recordPing()}>Send position now</Button>}
        {tracking.pingError && <p className="mt-2 flex items-center gap-1 text-xs text-rose-600"><AlertTriangle className="h-3.5 w-3.5" />{tracking.pingError}</p>}
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200"><Smartphone className="mt-0.5 h-4 w-4 shrink-0" />Tracking works only while Founder OS is open on your phone. Keep the app on screen during your shift.</p>
      </Card>
      <Card title="What my manager sees" subtitle="Identical data, no hidden fields"><ul className="space-y-1 text-sm"><li className="flex items-center gap-2"><Eye className="h-4 w-4 text-slate-400" /> Last position: {tracking.lastPing ? `${fmtRelative(tracking.lastPing.at)} (±${tracking.lastPing.accuracy || '?'} m)` : '—'}</li><li className="flex items-center gap-2"><Clock className="h-4 w-4 text-slate-400" /> Positions recorded today: {pings.length}</li><li className="flex items-center gap-2"><MapPin className="h-4 w-4 text-slate-400" /> Distance travelled: {fmtDistance(routeDistanceMeters(pings))}</li><li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-slate-400" /> Consent accepted {fmtDateTime(user.consentAcceptedAt)}</li></ul></Card>
    </div>
    <div className="space-y-3 lg:col-span-2">
      <div className="flex items-center gap-2"><Input type="date" value={toInputDate(date)} onChange={(e) => e.target.value && setDate(new Date(e.target.value + 'T00:00'))} className="w-44" /><span className="text-xs text-slate-500">Path and visits for the selected day</span></div>
      {hist.error && !hist.data ? <ErrorState error={hist.error} onRetry={hist.refetch} /> : hist.loading && !hist.data ? <Skeleton className="h-96" /> : <PathMap pings={pings} visits={visits} shifts={hist.data?.shifts || []} userName={userName} />}
    </div>
  </div>;
}

function PathMap({ pings, visits, shifts, userName }) {
  const markers = useMemo(() => [
    ...visits.filter((v) => v.lat != null).map((v, i) => ({ id: v.id, lat: v.lat, lng: v.lng, color: VISIT_STATUSES.find((s) => s.value === v.status)?.hex, label: String(i + 1), popup: <span><b>{v.purpose}</b><br />{fmtTime(v.scheduledAt)} · {v.status}</span> })),
    ...(pings.length ? [{ id: 'last', lat: pings[pings.length - 1].lat, lng: pings[pings.length - 1].lng, type: 'dot', color: '#7F9FD6', popup: <span>Last position · {fmtTime(pings[pings.length - 1].at)}</span> }, { id: 'first', lat: pings[0].lat, lng: pings[0].lng, type: 'dot', color: '#9AA6C4', popup: <span>Start · {fmtTime(pings[0].at)}</span> }] : []),
  ], [pings, visits]);
  if (!pings.length && !visits.length) return <EmptyState icon={Radar} title="No location data for this day" description="Positions appear here while a shift is active." />;
  return <div className="space-y-3">
    <MapView className="h-96" markers={markers} polylines={pings.length > 1 ? [{ points: pings, color: '#7F9FD6', weight: 3 }] : []} fitKey={`${pings.length}-${visits.length}`} />
    <div className="grid gap-3 sm:grid-cols-3"><StatCard label="Positions" value={pings.length} icon={Radar} tone="slate" /><StatCard label="Distance" value={fmtDistance(routeDistanceMeters(pings))} icon={MapPin} tone="indigo" /><StatCard label="Shift time" value={shifts.length ? fmtMinutes(shifts.reduce((a, s) => a + Math.round(((s.endedAt ? new Date(s.endedAt) : new Date()) - new Date(s.startedAt)) / 60000), 0)) : '—'} icon={Clock} tone="emerald" /></div>
    {shifts.length > 0 && <p className="text-xs text-slate-500">{shifts.map((s) => `${fmtTime(s.startedAt)} – ${s.endedAt ? fmtTime(s.endedAt) : 'ongoing'}`).join(' · ')}</p>}
  </div>;
}

function TeamView() {
  const { userName } = useAuth(); const team = useQuery(() => locationsService.team(), []);
  const [sel, setSel] = useState(null); const [date, setDate] = useState(new Date());
  useEffect(() => { const id = setInterval(() => team.refetch(true), 60000); return () => clearInterval(id); }, [team.refetch]);
  const hist = useQuery(() => (sel ? locationsService.history(sel, date.toISOString()) : Promise.resolve(null)), [sel, toInputDate(date)], { enabled: !!sel });
  const members = team.data || []; const withPos = members.filter((m) => m.lastPing);
  const markers = withPos.map((m) => ({ id: m.user.id, lat: m.lastPing.lat, lng: m.lastPing.lng, color: m.shift?.status === 'active' ? '#4E9B7E' : '#9AA6C4', label: m.user.name[0], onClick: () => setSel(m.user.id), popup: <span><b>{m.user.name}</b><br />{m.shift?.status === 'active' ? 'On shift' : 'Off shift'} · {fmtRelative(m.lastPing.at)}</span> }));
  if (team.error && !team.data) return <ErrorState error={team.error} onRetry={team.refetch} />;
  if (team.loading && !team.data) return <Skeleton className="h-96" />;
  return <div className="grid gap-5 lg:grid-cols-3">
    <Card dense padded={false} title="Team" subtitle={`${members.filter((m) => m.shift?.status === 'active').length} on shift now`}>
      {!members.length ? <EmptyState title="No team members" className="m-4" /> : <ul className="divide-y divide-slate-100 dark:divide-slate-700">{members.map((m) => <li key={m.user.id}><button onClick={() => setSel(m.user.id)} className={cn('flex w-full items-center gap-3 px-4 py-3 text-left', sel === m.user.id && 'bg-indigo-50 dark:bg-indigo-950/40')}><Avatar name={m.user.name} color={m.user.avatarColor} size="sm" /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{m.user.name}</p><p className="truncate text-xs text-slate-500">{m.lastPing ? `Seen ${fmtRelative(m.lastPing.at)}` : 'No position yet'} · {m.visitsToday} visit(s) today</p></div>{m.shift?.status === 'active' ? <Badge color="emerald" dot>On shift</Badge> : m.user.consentAcceptedAt ? <Badge>Off</Badge> : <Badge color="amber">No consent</Badge>}</button></li>)}</ul>}
    </Card>
    <div className="space-y-3 lg:col-span-2">
      {!sel ? <><MapView className="h-96" markers={markers} fitKey={markers.length} /><p className="text-xs text-slate-500">Last known positions. Green = currently on shift. Select a member to see their travelled path.</p></> : <>
        <div className="flex flex-wrap items-center gap-2"><Button variant="ghost" size="sm" onClick={() => setSel(null)}>← All members</Button><h3 className="text-sm font-semibold">{userName(sel)}</h3><Input type="date" value={toInputDate(date)} onChange={(e) => e.target.value && setDate(new Date(e.target.value + 'T00:00'))} className="ml-auto w-44" /></div>
        {hist.error && !hist.data ? <ErrorState error={hist.error} onRetry={hist.refetch} /> : hist.loading && !hist.data ? <Skeleton className="h-96" /> : hist.data && <PathMap pings={hist.data.pings} visits={hist.data.visits} shifts={hist.data.shifts} userName={userName} />}
        {hist.data?.visits?.length > 0 && <Card title="Visits that day" padded={false}><ul className="divide-y divide-slate-100 dark:divide-slate-700">{hist.data.visits.map((v) => <li key={v.id} className="flex items-center gap-3 px-4 py-2 text-sm"><span className="w-16 text-xs text-slate-500">{fmtTime(v.scheduledAt)}</span><Link href={`/visits/${v.id}`} className="flex-1 truncate hover:text-indigo-600">{v.purpose}</Link><StatusBadge list={VISIT_STATUSES} value={v.status} /></li>)}</ul></Card>}
      </>}
    </div>
  </div>;
}
