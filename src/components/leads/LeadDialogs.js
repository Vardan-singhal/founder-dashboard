'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { leadsService } from '@/services';
import { LEAD_SOURCES, LOST_REASONS, INTERACTION_TYPES } from '@/lib/constants';
import { toInputDateTime, toInputDate } from '@/lib/utils';
import { Button, Checkbox, Field, Input, Modal, Select, Textarea } from '@/components/ui';
import { UserSelect } from '@/components/pickers';

const useBusy = () => { const [busy, setBusy] = useState(false); const toast = useToast(); const run = async (fn, ok) => { setBusy(true); try { const r = await fn(); if (ok) toast.success(ok); return r; } catch (e) { toast.error(e); throw e; } finally { setBusy(false); } }; return { busy, run }; };

export function LeadFormModal({ open, onClose, lead, onSaved }) {
  const { isEmployee } = useAuth(); const { busy, run } = useBusy(); const toast = useToast();
  const empty = { name: '', company: '', phone: '', email: '', source: 'referral', notes: '', assigneeId: '' };
  const [f, setF] = useState(empty); const [dup, setDup] = useState(null);
  useEffect(() => { if (open) { setF(lead ? { name: lead.name, company: lead.company || '', phone: lead.phone || '', email: lead.email || '', source: lead.source, notes: lead.notes || '', assigneeId: lead.assigneeId || '' } : empty); setDup(null); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (force = false) => { try { const r = lead ? await run(() => leadsService.update(lead.id, f), 'Lead updated') : await run(() => leadsService.create({ ...f, assigneeId: f.assigneeId || undefined, force }), 'Lead created'); onSaved?.(r); onClose(); } catch (e) { if (e.code === 'DUPLICATE') { setDup(e.message); toast.dismiss(); } } };
  return (
    <Modal open={open} onClose={onClose} title={lead ? 'Edit lead' : 'New lead'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button>{dup ? <Button variant="danger" loading={busy} onClick={() => submit(true)}>Create anyway</Button> : <Button loading={busy} onClick={() => submit(false)} disabled={!f.name.trim()}>{lead ? 'Save changes' : 'Create lead'}</Button>}</>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact name" required><Input value={f.name} onChange={set('name')} autoFocus /></Field>
        <Field label="Company"><Input value={f.company} onChange={set('company')} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={set('phone')} placeholder="+91 98xxxxxxx" /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Source"><Select value={f.source} onChange={set('source')} options={LEAD_SOURCES} /></Field>
        {!isEmployee && !lead && <Field label="Assign to" hint="Leave empty to keep unassigned"><UserSelect value={f.assigneeId} onChange={(v) => setF({ ...f, assigneeId: v || '' })} roles={['employee', 'manager']} placeholder="Unassigned" /></Field>}
        <Field label="Notes" className="sm:col-span-2"><Textarea value={f.notes} onChange={set('notes')} /></Field>
      </div>
      {dup && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">{dup}. Review the existing lead or create a separate record anyway.</p>}
    </Modal>
  );
}
export function AssignModal({ open, onClose, count = 1, onAssign, title = 'Assign to sales employee' }) {
  const [assigneeId, setA] = useState(''); const { busy, run } = useBusy();
  return <Modal open={open} onClose={onClose} title={title} size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!assigneeId} onClick={async () => { await run(() => onAssign(assigneeId), `Assigned ${count} lead${count > 1 ? 's' : ''}`); onClose(); }}>Assign</Button></>}><Field label={`Assign ${count} lead${count > 1 ? 's' : ''} to`}><UserSelect value={assigneeId} onChange={(v) => setA(v || '')} roles={['employee', 'manager']} /></Field></Modal>;
}
export function MarkWonModal({ open, onClose, lead, onDone }) {
  const { busy, run } = useBusy(); const [f, setF] = useState({ createProject: true, projectName: '', deadline: '', note: '' });
  useEffect(() => { if (open && lead) setF({ createProject: true, projectName: `${lead.company || lead.name} – Project`, deadline: '', note: '' }); }, [open, lead]);
  return <Modal open={open} onClose={onClose} title="Mark lead as won" description="A client record will be created from this lead." footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="success" loading={busy} onClick={async () => { const r = await run(() => leadsService.markWon(lead.id, { ...f, deadline: f.deadline || null }), 'Lead marked won. Client created.'); onDone?.(r); onClose(); }}>Confirm won</Button></>}>
    <div className="space-y-4">
      <Field label="Closing note"><Textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Signed work order, advance received" /></Field>
      <Checkbox label="Also create a project for this client" checked={f.createProject} onChange={(e) => setF({ ...f, createProject: e.target.checked })} />
      {f.createProject && <div className="grid gap-4 sm:grid-cols-2"><Field label="Project name"><Input value={f.projectName} onChange={(e) => setF({ ...f, projectName: e.target.value })} /></Field><Field label="Deadline"><Input type="date" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} /></Field></div>}
    </div>
  </Modal>;
}
export function MarkLostModal({ open, onClose, lead, onDone }) {
  const { busy, run } = useBusy(); const [f, setF] = useState({ reason: LOST_REASONS[0], revisit: false, revisitDate: '' });
  useEffect(() => { if (open) setF({ reason: LOST_REASONS[0], revisit: false, revisitDate: '' }); }, [open]);
  return <Modal open={open} onClose={onClose} title="Mark lead as lost" size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" loading={busy} onClick={async () => { const r = await run(() => leadsService.markLost(lead.id, { ...f, revisitDate: f.revisitDate || null }), 'Lead closed as lost'); onDone?.(r); onClose(); }}>Mark lost</Button></>}>
    <div className="space-y-4">
      <Field label="Lost reason" required><Select value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} options={LOST_REASONS.map((r) => ({ value: r, label: r }))} /></Field>
      <Checkbox label="Flag to revisit later" checked={f.revisit} onChange={(e) => setF({ ...f, revisit: e.target.checked })} />
      {f.revisit && <Field label="Revisit on"><Input type="date" min={toInputDate(new Date())} value={f.revisitDate} onChange={(e) => setF({ ...f, revisitDate: e.target.value })} /></Field>}
    </div>
  </Modal>;
}
export function FollowUpModal({ open, onClose, lead, onDone }) {
  const { busy, run } = useBusy(); const [f, setF] = useState({ date: '', note: '' });
  useEffect(() => { if (open) setF({ date: toInputDateTime(new Date(Date.now() + 86400000)), note: '' }); }, [open]);
  return <Modal open={open} onClose={onClose} title="Schedule follow-up" size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.date} onClick={async () => { const r = await run(() => leadsService.addFollowUp(lead.id, { date: new Date(f.date).toISOString(), note: f.note }), 'Follow-up scheduled'); onDone?.(r); onClose(); }}>Save</Button></>}><div className="space-y-4"><Field label="When" required><Input type="datetime-local" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field><Field label="Note"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="What to do" /></Field></div></Modal>;
}
export function InteractionModal({ open, onClose, onSubmit, title = 'Log interaction' }) {
  const { busy, run } = useBusy(); const [f, setF] = useState({ type: 'call', summary: '' });
  useEffect(() => { if (open) setF({ type: 'call', summary: '' }); }, [open]);
  return <Modal open={open} onClose={onClose} title={title} size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.summary.trim()} onClick={async () => { await run(() => onSubmit(f), 'Interaction logged'); onClose(); }}>Save</Button></>}><div className="space-y-4"><Field label="Type"><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} options={INTERACTION_TYPES.filter((t) => !['visit', 'enquiry'].includes(t.value))} /></Field><Field label="Summary" required><Textarea autoFocus value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} placeholder="What was discussed, next steps…" /></Field></div></Modal>;
}
export function ProposalRequestModal({ open, onClose, lead, onDone }) {
  const { busy, run } = useBusy(); const [note, setNote] = useState('');
  useEffect(() => { if (open) setNote(''); }, [open]);
  return <Modal open={open} onClose={onClose} title="Request proposal approval" description="Your manager will be notified to approve or send it back." size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={async () => { const r = await run(() => leadsService.requestProposal(lead.id, note), 'Approval requested'); onDone?.(r); onClose(); }}>Send for approval</Button></>}><Field label="Proposal summary"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Scope, timeline and commercial summary" /></Field></Modal>;
}
export function ProposalReviewModal({ open, onClose, lead, onDone }) {
  const { busy, run } = useBusy(); const [comment, setComment] = useState('');
  useEffect(() => { if (open) setComment(''); }, [open]);
  const decide = async (decision) => { const r = await run(() => leadsService.reviewProposal(lead.id, decision, comment), decision === 'approved' ? 'Proposal approved' : 'Proposal sent back'); onDone?.(r); onClose(); };
  return <Modal open={open} onClose={onClose} title="Review proposal" size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" loading={busy} disabled={!comment.trim()} onClick={() => decide('sent_back')}>Send back</Button><Button variant="success" loading={busy} onClick={() => decide('approved')}>Approve</Button></>}><div className="space-y-3"><p className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-900">{lead?.proposalApproval?.note || 'No summary provided.'}</p><Field label="Comment" hint="Required when sending back"><Textarea value={comment} onChange={(e) => setComment(e.target.value)} /></Field></div></Modal>;
}
