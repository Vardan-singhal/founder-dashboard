'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { usersService } from '@/services';
import { ROLES } from '@/lib/constants';
import { USE_COOKIE_SESSION } from '@/lib/config';
import { Button, Field, Input, Modal, Select } from '@/components/ui';

export function UserFormModal({ open, onClose, user: edit, onSaved }) {
  const { isOwner, directory, departments, user: me } = useAuth(); const toast = useToast(); const [busy, setBusy] = useState(false);
  const empty = { name: '', email: '', phone: '', role: 'employee', designation: '', departmentId: isOwner ? (departments.length === 1 ? departments[0].id : '') : me.departmentId || '', reportingManagerId: isOwner ? '' : me.id, password: '' };
  const [f, setF] = useState(empty);
  useEffect(() => { if (open) setF(edit ? { ...empty, ...Object.fromEntries(Object.keys(empty).map((k) => [k, edit[k] ?? ''])), password: '' } : empty); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, edit]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const managers = directory.filter((u) => u.role === 'manager' && u.status === 'active' && u.departmentId === f.departmentId && u.id !== edit?.id);
  const canSetPassword = !edit || (USE_COOKIE_SESSION && isOwner && edit.role !== 'owner');
  const invalidPassword = USE_COOKIE_SESSION && f.password && f.password.length < 8;
  async function saveUser() {
    setBusy(true);
    try {
      const payload = { ...f, email: f.email.trim(), reportingManagerId: f.reportingManagerId || null };
      if (!payload.password) delete payload.password;
      if (edit && !isOwner) delete payload.role;
      const result = edit ? await usersService.update(edit.id, payload) : await usersService.create(payload);
      if (result.invitationStatus === 'failed') {
        toast.error('The account was saved, but the welcome email failed. Use Resend invitation on the employee profile.');
      } else if (result.invitationStatus === 'accepted') {
        toast.success('Welcome email sent with temporary sign-in details.');
      } else {
        toast.success(edit ? 'User updated' : `User created${!USE_COOKIE_SESSION && !f.password ? ' (default password: password123)' : ''}`);
      }
      onSaved?.();
      onClose();
    } catch (error) {
      toast.error(error);
    } finally {
      setBusy(false);
    }
  }
  return <Modal open={open} onClose={onClose} title={edit ? 'Edit user' : 'Add user'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.name.trim() || !f.email.trim() || !f.departmentId || invalidPassword} onClick={saveUser}>{edit ? 'Save' : USE_COOKIE_SESSION ? 'Create user and send email' : 'Create user'}</Button></>}>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Full name" required><Input value={f.name} onChange={set('name')} /></Field>
      <Field label="Email" required><Input type="email" value={f.email} onChange={set('email')} /></Field>
      <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
      <Field label="Designation"><Input value={f.designation} onChange={set('designation')} placeholder="e.g. Sales Executive" /></Field>
      <Field label="Role" hint={isOwner ? 'Owner can create managers and employees' : 'Managers can only create employees'}><Select value={f.role} onChange={set('role')} options={ROLES.filter((r) => r.value !== 'owner' && (isOwner || r.value === 'employee'))} disabled={!!edit && !isOwner} /></Field>
      <Field label="Department" required><Select value={f.departmentId} onChange={(event) => setF({ ...f, departmentId: event.target.value, reportingManagerId: '' })} placeholder="Select department" options={departments.map((department) => ({ value: department.id, label: department.name }))} disabled={!isOwner} /></Field>
      {f.role === 'employee' && <Field label="Reporting manager"><Select value={f.reportingManagerId} onChange={set('reportingManagerId')} placeholder="None" options={managers.map((m) => ({ value: m.id, label: m.name }))} disabled={!isOwner} /></Field>}
      {canSetPassword && <Field label={edit ? 'New password' : 'Temporary password'} hint={USE_COOKIE_SESSION ? (edit ? 'Leave blank to keep the current password. Use at least 8 characters to reset it.' : 'Use at least 8 characters, or leave blank to generate one for the welcome email.') : 'Leave blank for password123'} className="sm:col-span-2"><Input type="password" autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>}
    </div>
  </Modal>;
}
