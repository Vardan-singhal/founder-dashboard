'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Pencil, Trash2, Phone, Mail, PlusCircle, Bell, CheckCircle2, XCircle, Send, ShieldCheck, RotateCcw, CalendarPlus, MapPin, Building2, Globe, Check } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useQuery } from '@/hooks/useQuery';
import { leadsService, activityService } from '@/services';
import { LEAD_STAGES, LEAD_SOURCES, ACTIVE_STAGES } from '@/lib/constants';
import { isFollowUpMissed, isLeadStalled, leadAgeDays } from '@/lib/rules';
import { cn, fmtDateTime, fmtDate, fmtRelative, labelOf, titleCase } from '@/lib/utils';
import { Badge, Button, Card, ConfirmDialog, DescriptionList, ErrorState, PageHeader, Skeleton, StatusBadge, Tabs, Timeline, UserChip } from '@/components/ui';
import { UserSelect } from '@/components/pickers';
import { LeadFormModal, MarkWonModal, MarkLostModal, FollowUpModal, InteractionModal, ProposalRequestModal, ProposalReviewModal } from '@/components/leads/LeadDialogs';

export default function LeadDetailPage() {
  const { id } = useParams(); const router = useRouter(); const toast = useToast(); const { can, isEmployee, userName, userById, settings } = useAuth();
  const { data: lead, loading, error, refetch, setData } = useQuery(() => leadsService.get(id), [id]);
  const activity = useQuery(() => activityService.list({ entityType: 'lead', entityId: id, pageSize: 50 }), [id]);
  const [modal, setModal] = useState(null); const [tab, setTab] = useState('timeline'); const [busy, setBusy] = useState(false);
  const act = async (fn, ok) => { setBusy(true); try { const r = await fn(); if (ok) toast.success(ok); if (r && r.id) setData(r); else refetch(true); activity.refetch(true); return r; } catch (e) { toast.error(e); } finally { setBusy(false); } };
  if (loading && !lead) return <div className="space-y-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-40" /><Skeleton className="h-64" /></div>;
  if (error && !lead) return <ErrorState error={error} onRetry={refetch} />;
  const now = new Date(); const active = ACTIVE_STAGES.includes(lead.stage); const pa = lead.proposalApproval || { status: 'none' };
  const stageIdx = LEAD_STAGES.findIndex((s) => s.value === lead.stage);
  const canEdit = can('leads', 'edit'); const canAssign = can('leads', 'assign') && !isEmployee;
  const moveStage = (stage) => { if (!active || stage === lead.stage) return; if (stage === 'won') return setModal('won'); if (stage === 'lost') return setModal('lost'); act(() => leadsService.changeStage(lead.id, stage), `Moved to ${labelOf(LEAD_STAGES, stage)}`); };
  const pendingFollowUps = lead.followUps.filter((f) => f.status === 'pending').sort((a, b) => new Date(a.date) - new Date(b.date));
  return (
    <div className="space-y-6">
      <PageHeader back="/leads" title={lead.name} badge={<><StatusBadge list={LEAD_STAGES} value={lead.stage} />{lead.duplicateFlag && <Badge color="amber">Duplicate enquiry attached</Badge>}{isLeadStalled(lead, settings?.stalledLeadDays, now) && <Badge color="amber">Stalled</Badge>}</>} subtitle={<span className="flex flex-wrap items-center gap-x-3 gap-y-1">{lead.company && <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5" />{lead.company}</span>}{lead.phone && <a href={`tel:${lead.phone}`} className="inline-flex items-center gap-1 hover:text-indigo-600"><Phone className="h-3.5 w-3.5" />{lead.phone}</a>}{lead.email && <a href={`mailto:${lead.email}`} className="inline-flex items-center gap-1 hover:text-indigo-600"><Mail className="h-3.5 w-3.5" />{lead.email}</a>}<span>· {leadAgeDays(lead)} days old</span></span>}
        actions={<>
          {canEdit && active && <Button variant="secondary" icon={PlusCircle} onClick={() => setModal('interaction')}>Log interaction</Button>}
          {canEdit && active && <Button variant="secondary" icon={Bell} onClick={() => setModal('followup')}>Follow-up</Button>}
          {can('meetings', 'create') && <Link href={`/meetings?new=1&leadId=${lead.id}`}><Button variant="secondary" icon={CalendarPlus}>Meeting</Button></Link>}
          {can('visits', 'create') && <Link href={`/visits?new=1&leadId=${lead.id}`}><Button variant="secondary" icon={MapPin}>Plan visit</Button></Link>}
          {canEdit && <Button variant="ghost" icon={Pencil} onClick={() => setModal('edit')}>Edit</Button>}
          {can('leads', 'delete') && <Button variant="ghost" icon={Trash2} className="text-rose-600" onClick={() => setModal('delete')}>Delete</Button>}
        </>} />
      {/* Stage stepper */}
      <Card dense padded={false} bodyClassName="p-3 sm:p-4">
        <ol className="flex flex-wrap items-center gap-2">{LEAD_STAGES.map((s, i) => { const done = i < stageIdx && lead.stage !== 'lost'; const cur = s.value === lead.stage; return <li key={s.value}><button type="button" disabled={!canEdit || !active || busy} onClick={() => moveStage(s.value)} className={cn('flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition disabled:cursor-default', cur ? (s.value === 'lost' ? 'border-rose-500 bg-rose-500 text-white' : s.value === 'won' ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-indigo-600 bg-indigo-600 text-white') : done ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300' : 'border-slate-200 text-slate-500 hover:border-indigo-300 dark:border-slate-600')}>{done ? <Check className="h-3 w-3" /> : <span className="h-3 w-3 rounded-full border border-current" />}{s.label}</button></li>; })}
          {active && canEdit && <li className="ml-auto flex gap-2"><Button size="sm" variant="success" icon={CheckCircle2} onClick={() => setModal('won')}>Mark won</Button><Button size="sm" variant="danger" icon={XCircle} onClick={() => setModal('lost')}>Mark lost</Button></li>}
          {lead.stage === 'lost' && canEdit && <li className="ml-auto"><Button size="sm" variant="secondary" icon={RotateCcw} loading={busy} onClick={() => act(() => leadsService.reopen(lead.id), 'Lead reopened')}>Reopen</Button></li>}
        </ol>
        {lead.stage === 'lost' && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950 dark:text-rose-200">Lost — {lead.lostReason}. {lead.revisit?.flag ? `Flagged to revisit on ${fmtDate(lead.revisit.date)}.` : 'Closed.'}</p>}
        {lead.stage === 'won' && lead.client && <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Won 🎉 Client record: <Link href={`/clients/${lead.client.id}`} className="font-semibold underline">{lead.client.company || lead.client.name}</Link></p>}
      </Card>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Proposal approval */}
          {(pa.status !== 'none' || (active && canEdit)) && <Card title="Proposal approval" subtitle="Employees request, managers approve or send back" actions={<>
            {active && canEdit && pa.status !== 'pending' && <Button size="sm" icon={Send} onClick={() => setModal('proposalRequest')}>{pa.status === 'sent_back' ? 'Re-submit' : 'Request approval'}</Button>}
            {pa.status === 'pending' && canAssign && <Button size="sm" icon={ShieldCheck} onClick={() => setModal('proposalReview')}>Review</Button>}
          </>}>
            {pa.status === 'none' ? <p className="text-sm text-slate-500">No proposal submitted yet.</p> : <div className="space-y-2 text-sm"><div className="flex flex-wrap items-center gap-2"><Badge color={{ pending: 'amber', approved: 'emerald', sent_back: 'rose' }[pa.status]}>{titleCase(pa.status)}</Badge><span className="text-slate-500">requested by {userName(pa.requestedBy)} {fmtRelative(pa.requestedAt)}</span>{pa.reviewedAt && <span className="text-slate-500">· reviewed by {userName(pa.reviewedBy)} {fmtRelative(pa.reviewedAt)}</span>}</div>{pa.note && <p className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900">{pa.note}</p>}{pa.comment && <p className="rounded-lg border-l-4 border-rose-400 bg-rose-50 p-3 text-rose-800 dark:bg-rose-950 dark:text-rose-200">Manager: {pa.comment}</p>}</div>}
          </Card>}
          <Card dense padded={false}>
            <Tabs className="px-4" value={tab} onChange={setTab} tabs={[{ key: 'timeline', label: 'Timeline', count: lead.timeline.length }, { key: 'stages', label: 'Stage history', count: lead.stageHistory.length }, { key: 'enquiries', label: 'Enquiries', count: lead.enquiries.length }, { key: 'activity', label: 'Audit log' }]} />
            <div className="p-4 sm:p-5">
              {tab === 'timeline' && <Timeline items={lead.timeline} userName={userName} />}
              {tab === 'stages' && <ol className="space-y-3">{[...lead.stageHistory].reverse().map((h, i) => <li key={i} className="flex items-center gap-3 text-sm"><StatusBadge list={LEAD_STAGES} value={h.to} /><span className="text-slate-500">{h.from ? `from ${labelOf(LEAD_STAGES, h.from)}` : 'created'} · {userName(h.by) || 'System'} · {fmtDateTime(h.at)}</span>{h.note && <span className="text-slate-400">— {h.note}</span>}</li>)}</ol>}
              {tab === 'enquiries' && (!lead.enquiries.length ? <p className="text-sm text-slate-500">No website enquiries linked.</p> : <ul className="space-y-3">{lead.enquiries.map((e) => <li key={e.id} className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700"><div className="flex flex-wrap items-center gap-2"><Globe className="h-4 w-4 text-indigo-500" /><span className="font-medium">{fmtDateTime(e.receivedAt)}</span>{e.status === 'attached_duplicate' && <Badge color="amber">Duplicate — attached</Badge>}{e.campaign && <Badge>{e.campaign}</Badge>}</div><p className="mt-1 text-slate-700 dark:text-slate-200">{e.message}</p><p className="mt-1 text-xs text-slate-500">{e.pageUrl}</p><details className="mt-2 text-xs"><summary className="cursor-pointer text-indigo-600">Raw submission</summary><pre className="mt-1 overflow-auto rounded-lg bg-slate-900 p-2 text-[11px] text-slate-100">{JSON.stringify(e.raw, null, 2)}</pre></details></li>)}</ul>)}
              {tab === 'activity' && (activity.loading ? <Skeleton className="h-24" /> : <Timeline items={(activity.data?.items || []).map((a) => ({ id: a.id, kind: 'note', title: `${a.actorName} · ${titleCase(a.action.split('.')[1] || a.action)}`, detail: a.meta && Object.keys(a.meta).length ? JSON.stringify(a.meta) : '', at: a.at, by: a.actorId }))} userName={userName} emptyText="No audit entries" />)}
            </div>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Assignment">
            {canAssign ? <UserSelect value={lead.assigneeId} onChange={(v) => act(() => leadsService.assign(lead.id, v), v ? 'Lead assigned' : 'Lead unassigned')} roles={['employee', 'manager']} placeholder="Unassigned" /> : <UserChip user={lead.assignee} />}
            {!lead.assigneeId && <p className="mt-2 text-xs text-amber-600">This lead is unassigned. Managers see it in the enquiries inbox.</p>}
          </Card>
          <Card title="Follow-ups" actions={canEdit && active && <Button size="xs" variant="secondary" icon={Bell} onClick={() => setModal('followup')}>Add</Button>}>
            {!pendingFollowUps.length ? <p className="text-sm text-slate-500">No pending follow-ups.</p> : <ul className="space-y-2">{pendingFollowUps.map((f) => { const missed = isFollowUpMissed(f, now); return <li key={f.id} className={cn('flex items-start gap-2 rounded-lg border p-2 text-sm', missed ? 'border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40' : 'border-slate-200 dark:border-slate-700')}><div className="min-w-0 flex-1"><p className="font-medium">{f.note || 'Follow-up'}</p><p className={cn('text-xs', missed ? 'text-rose-600' : 'text-slate-500')}>{missed ? 'Missed · ' : ''}{fmtDateTime(f.date)}</p></div>{canEdit && <><Button size="xs" variant="success" onClick={() => act(() => leadsService.updateFollowUp(lead.id, f.id, { status: 'done' }), 'Marked done')}>Done</Button>{missed && <Button size="xs" variant="ghost" onClick={() => act(() => leadsService.updateFollowUp(lead.id, f.id, { status: 'missed' }), 'Marked missed')}>Skip</Button>}</>}</li>; })}</ul>}
          </Card>
          <Card title="Details"><DescriptionList items={[['Source', <span key="s">{labelOf(LEAD_SOURCES, lead.source)}{lead.sourceMeta?.campaign ? ` · ${lead.sourceMeta.campaign}` : ''}</span>], ['Created', fmtDateTime(lead.createdAt)], ['Last activity', fmtRelative(lead.lastActivityAt)], ['Created by', lead.createdBy ? userName(lead.createdBy) : 'Website'], lead.sourceMeta?.pageUrl && ['Landing page', lead.sourceMeta.pageUrl], ['Notes', lead.notes || '—']]} className="sm:grid-cols-1" /></Card>
          {(lead.visits.length > 0 || lead.meetings.length > 0) && <Card title="Linked"><ul className="space-y-2 text-sm">{lead.meetings.map((m) => <li key={m.id}><Link href={`/meetings?open=${m.id}`} className="hover:text-indigo-600">📅 {m.title} · {fmtDate(m.start, 'dd MMM, h:mm a')}</Link></li>)}{lead.visits.map((v) => <li key={v.id}><Link href={`/visits/${v.id}`} className="hover:text-indigo-600">📍 {v.purpose} · {fmtDate(v.scheduledAt, 'dd MMM')} · {titleCase(v.status)}</Link></li>)}</ul></Card>}
        </div>
      </div>
      <LeadFormModal open={modal === 'edit'} lead={lead} onClose={() => setModal(null)} onSaved={(r) => setData(r)} />
      <MarkWonModal open={modal === 'won'} lead={lead} onClose={() => setModal(null)} onDone={(r) => { setData(r.lead); if (r.project) toast.success(`Project "${r.project.name}" created`, { action: { label: 'Open', onClick: () => router.push(`/projects/${r.project.id}`) } }); }} />
      <MarkLostModal open={modal === 'lost'} lead={lead} onClose={() => setModal(null)} onDone={(r) => setData(r)} />
      <FollowUpModal open={modal === 'followup'} lead={lead} onClose={() => setModal(null)} onDone={(r) => setData(r)} />
      <InteractionModal open={modal === 'interaction'} onClose={() => setModal(null)} onSubmit={async (f) => { const r = await leadsService.addInteraction(lead.id, f); setData(r); }} />
      <ProposalRequestModal open={modal === 'proposalRequest'} lead={lead} onClose={() => setModal(null)} onDone={(r) => setData(r)} />
      <ProposalReviewModal open={modal === 'proposalReview'} lead={lead} onClose={() => setModal(null)} onDone={(r) => setData(r)} />
      <ConfirmDialog open={modal === 'delete'} onClose={() => setModal(null)} title="Delete this lead?" message="All interactions, follow-ups and history will be removed." confirmLabel="Delete" onConfirm={async () => { try { await leadsService.remove(lead.id); toast.success('Lead deleted'); router.push('/leads'); } catch (e) { toast.error(e); } }} />
    </div>
  );
}
