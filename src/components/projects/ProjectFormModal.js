'use client';
import { useEffect, useState } from 'react';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { projectsService } from '@/services';
import { PROJECT_STATUSES, PRIORITIES } from '@/lib/constants';
import { toInputDate } from '@/lib/utils';
import { Button, Field, Input, Modal, Select, Textarea } from '@/components/ui';
import { ClientSelect, UserMultiSelect, UserSelect } from '@/components/pickers';

export function ProjectFormModal({ open, onClose, project, defaults = {}, onSaved }) {
  const toast = useToast(); const { user, isEmployee } = useAuth(); const [busy, setBusy] = useState(false);
  const empty = { name: '', clientId: defaults.clientId || '', managerId: isEmployee ? '' : user.id, memberIds: [], status: 'planning', priority: 'medium', startDate: toInputDate(new Date()), deadline: '', description: '' };
  const [f, setF] = useState(empty);
  useEffect(() => { if (open) setF(project ? { name: project.name, clientId: project.clientId || '', managerId: project.managerId || '', memberIds: project.memberIds || [], status: project.status, priority: project.priority, startDate: toInputDate(project.startDate), deadline: toInputDate(project.deadline), description: project.description || '' } : { ...empty, ...defaults }); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, project]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return <Modal open={open} onClose={onClose} title={project ? 'Edit project' : 'New project'} size="lg" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.name.trim() || !f.clientId} onClick={async () => { setBusy(true); try { const payload = { ...f, deadline: f.deadline ? new Date(f.deadline).toISOString() : null, startDate: f.startDate ? new Date(f.startDate).toISOString() : null }; const r = project ? await projectsService.update(project.id, payload) : await projectsService.create(payload); toast.success(project ? 'Project updated' : 'Project created'); onSaved?.(r); onClose(); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>{project ? 'Save' : 'Create'}</Button></>}>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Project name" required className="sm:col-span-2"><Input autoFocus value={f.name} onChange={set('name')} /></Field>
      <Field label="Client" required><ClientSelect value={f.clientId} onChange={(v) => setF({ ...f, clientId: v || '' })} /></Field>
      <Field label="Project manager"><UserSelect value={f.managerId} onChange={(v) => setF({ ...f, managerId: v || '' })} roles={['manager', 'employee']} /></Field>
      <Field label="Status"><Select value={f.status} onChange={set('status')} options={PROJECT_STATUSES} /></Field>
      <Field label="Priority"><Select value={f.priority} onChange={set('priority')} options={PRIORITIES} /></Field>
      <Field label="Start date"><Input type="date" value={f.startDate} onChange={set('startDate')} /></Field>
      <Field label="Deadline"><Input type="date" value={f.deadline} onChange={set('deadline')} /></Field>
      <Field label="Team members" className="sm:col-span-2"><UserMultiSelect value={f.memberIds} onChange={(v) => setF({ ...f, memberIds: v })} /></Field>
      <Field label="Description" className="sm:col-span-2"><Textarea value={f.description} onChange={set('description')} /></Field>
    </div>
  </Modal>;
}
