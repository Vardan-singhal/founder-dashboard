'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { departmentsService } from '@/services';
import { Avatar, Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader } from '@/components/ui';

export default function DepartmentsPage() {
  const { departments, directory, isOwner, refresh } = useAuth();
  const toast = useToast();
  const [editor, setEditor] = useState(null);
  const [name, setName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  function openEditor(department) {
    setName(department?.name || '');
    setEditor(department || {});
  }

  async function save(event) {
    event.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true);
    try {
      if (editor.id) await departmentsService.update(editor.id, name);
      else await departmentsService.create(name);
      await refresh();
      toast.success(editor.id ? 'Department updated' : 'Department created');
      setEditor(null);
    } catch (error) {
      toast.error(error);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await departmentsService.remove(deleteTarget.id);
      await refresh();
      toast.success('Department deleted');
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error);
    } finally {
      setBusy(false);
    }
  }

  return <div>
    <PageHeader title="Departments" subtitle={isOwner ? 'Manage departments and view their managers and employees.' : 'Members of your department.'}
      actions={isOwner && <Button icon={Plus} onClick={() => openEditor()}>Add department</Button>} />
    <div className="grid gap-4 lg:grid-cols-2">
      {departments.map((department) => {
        const members = directory.filter((person) => person.departmentId === department.id);
        const managers = members.filter((person) => person.role === 'manager');
        const employees = members.filter((person) => person.role === 'employee');
        return <Card key={department.id} title={department.name} icon={Building2}
          subtitle={`${managers.length} managers · ${employees.length} employees`}
          actions={isOwner && <div className="flex gap-2">
            <Button size="sm" variant="secondary" icon={Pencil} onClick={() => openEditor(department)}>Edit</Button>
            <Button size="sm" variant="danger" icon={Trash2} disabled={members.length > 0 || departments.length === 1} onClick={() => setDeleteTarget(department)} aria-label={`Delete ${department.name}`} />
          </div>}>
          {members.length ? <ul className="divide-y divide-[var(--divider)]">
            {[...managers, ...employees].map((person) => <li key={person.id} className="flex items-center gap-3 py-2">
              <Avatar name={person.name} size="sm" />
              <div className="min-w-0 flex-1"><p className="font-medium text-sm">{isOwner ? <Link className="hover:underline" href={`/employees/${person.id}`}>{person.name}</Link> : person.name}</p><p className="text-xs text-[var(--muted)]">{person.designation || person.email}</p></div>
              <Badge color={person.role === 'manager' ? 'blue' : 'slate'}>{person.role === 'manager' ? 'Manager' : 'Employee'}</Badge>
            </li>)}
          </ul> : <p className="text-sm text-[var(--muted)]">No staff assigned. {isOwner && <Link href="/employees" className="text-[var(--link)] hover:underline">Add staff from Employees.</Link>}</p>}
        </Card>;
      })}
    </div>
    {!departments.length && <Card><EmptyState title="No departments available" icon={Building2} /></Card>}
    <Modal open={!!editor} onClose={() => { if (!busy) setEditor(null); }} title={editor?.id ? 'Edit department' : 'Add department'}
      footer={<><Button variant="secondary" onClick={() => setEditor(null)} disabled={busy}>Cancel</Button><Button type="submit" form="department-form" loading={busy} disabled={!name.trim()}>Save</Button></>}>
      <form id="department-form" onSubmit={save}><Field label="Department name" required><Input autoFocus required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></Field></form>
    </Modal>
    <ConfirmDialog open={!!deleteTarget} onClose={() => { if (!busy) setDeleteTarget(null); }} loading={busy} title="Delete department?"
      message={`Permanently remove ${deleteTarget?.name || 'this department'}?`} confirmLabel="Delete department" onConfirm={remove} />
  </div>;
}
