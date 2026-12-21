'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, UserCheck, UserX, UserCog, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useListQuery } from '@/hooks/useQuery';
import { usersService } from '@/services';
import { ROLES, USER_STATUSES } from '@/lib/constants';
import { fmtDate, labelOf } from '@/lib/utils';
import { Avatar, Badge, Button, ConfirmDialog, PageHeader, SearchInput, Select, StatusBadge } from '@/components/ui';
import { UserFormModal } from '@/components/employees/UserFormModal';
import { DataTable } from '@/components/DataTable';
import { RequireModule } from '@/components/layout/AppShell';

export default function EmployeesPage() { return <RequireModule module="employees"><Employees /></RequireModule>; }
function Employees() {
  const { can, isOwner, isManager, user, userName, departments, departmentName, refresh } = useAuth(); const toast = useToast(); const router = useRouter(); const [modal, setModal] = useState(null); const [f, setF] = useState({ role: '', status: '', departmentId: '' });
  const [deleteIds, setDeleteIds] = useState([]);
  const [deleting, setDeleting] = useState(false);
  const list = useListQuery((p) => usersService.list(p), { sort: 'name', order: 'asc' });
  useEffect(() => { list.setFilters(f); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.role, f.status, f.departmentId]);
  const bulk = async (ids, status) => { try { await usersService.bulkStatus(ids, status); toast.success(`${ids.length} user(s) ${status === 'active' ? 'activated' : 'deactivated'}`); list.refetch(true); refresh(); } catch (e) { toast.error(e); } };
  const canEdit = can('employees', 'edit');
  const canDelete = (isOwner || isManager) && can('employees', 'delete');
  const editableIds = new Set(list.rows.filter((person) => person.role !== 'owner' &&
    (isOwner || (person.role === 'employee' && person.reportingManagerId === user.id))).map((person) => person.id));
  const deletableIds = new Set(list.rows.filter((employee) => employee.id !== user.id && employee.role !== 'owner' &&
    (isOwner || (employee.role === 'employee' && employee.reportingManagerId === user.id))).map((employee) => employee.id));
  const bulkActions = [
    ...(canEdit ? [{ label: 'Activate', icon: UserCheck, disabled: !list.selected.every((id) => editableIds.has(id)), onClick: (ids) => bulk(ids, 'active') }, { label: 'Deactivate', icon: UserX, variant: 'danger', disabled: !list.selected.every((id) => editableIds.has(id)), onClick: (ids) => bulk(ids, 'inactive') }] : []),
    ...(canDelete ? [{ label: 'Delete', icon: Trash2, variant: 'danger', disabled: !list.selected.every((id) => deletableIds.has(id)), onClick: setDeleteIds }] : []),
  ];
  async function removeSelected() {
    if (deleting || !deleteIds.length) return;
    setDeleting(true);
    try {
      const { deleted } = await usersService.bulkRemove(deleteIds);
      toast.success(deleted === 1 ? 'Employee deleted' : `${deleted} employees deleted`);
      setDeleteIds([]);
      const lastPage = Math.max(1, Math.ceil((list.total - deleted) / list.params.pageSize));
      if (list.params.page > lastPage) list.setPage(lastPage);
      else list.refetch(true);
      await refresh();
    } catch (error) {
      toast.error(error);
    } finally {
      setDeleting(false);
    }
  }
  const cols = [
    { key: 'name', header: 'Employee', sortable: true, mobile: 'title', render: (u) => <div className="flex items-center gap-3"><Avatar name={u.name} color={u.avatarColor} size="sm" /><div><Link href={`/employees/${u.id}`} className="font-medium text-slate-900 hover:text-indigo-600 dark:text-white">{u.name}</Link><p className="text-xs text-slate-500">{u.designation || '—'}</p></div></div> },
    { key: 'role', header: 'Role', sortable: true, render: (u) => <Badge color={{ owner: 'violet', manager: 'blue', employee: 'slate' }[u.role]}>{labelOf(ROLES, u.role)}</Badge> },
    { key: 'departmentId', header: 'Department', render: (u) => u.role === 'owner' ? 'All departments' : departmentName(u.departmentId) },
    { key: 'reportingManagerId', header: 'Reports to', render: (u) => userName(u.reportingManagerId) },
    { key: 'email', header: 'Contact', mobile: 'hide', render: (u) => <div className="text-xs"><p>{u.email}</p><p className="text-slate-500">{u.phone}</p></div> },
    { key: 'status', header: 'Status', sortable: true, render: (u) => <StatusBadge list={USER_STATUSES} value={u.status} /> },
    { key: 'createdAt', header: 'Joined', sortable: true, mobile: 'hide', render: (u) => <span className="text-xs text-slate-500">{fmtDate(u.createdAt)}</span> },
  ];
  return <div>
    <PageHeader title="Employees" subtitle={isOwner ? 'Owner creates managers; owner or managers create employees.' : 'Your team members and their reporting lines.'} actions={can('employees', 'create') && <Button icon={Plus} onClick={() => setModal('create')}>Add user</Button>} />
    <div className="mb-4 grid gap-2 sm:grid-cols-5"><SearchInput value={list.params.q} onChange={list.setQ} placeholder="Search name, email, designation…" className="sm:col-span-2" /><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} placeholder="All roles" options={ROLES} /><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} placeholder="All statuses" options={USER_STATUSES} /><Select value={f.departmentId} onChange={(e) => setF({ ...f, departmentId: e.target.value })} placeholder="All departments" options={departments.map((department) => ({ value: department.id, label: department.name }))} /></div>
    <DataTable columns={cols} rows={list.rows} loading={list.loading} error={list.error} onRetry={list.refetch} page={list.params.page} pageSize={list.params.pageSize} total={list.total} totalPages={list.data?.totalPages} onPageChange={list.setPage} sort={list.params.sort} order={list.params.order} onSort={list.setSort} selectable={canEdit || canDelete} selected={list.selected} onSelect={list.setSelected} onRowClick={(u) => router.push(`/employees/${u.id}`)} bulkActions={bulkActions} emptyIcon={UserCog} emptyTitle="No users" />
    <UserFormModal open={modal === 'create'} onClose={() => setModal(null)} onSaved={() => { list.refetch(true); refresh(); }} />
    <ConfirmDialog open={deleteIds.length > 0} onClose={() => { if (!deleting) setDeleteIds([]); }}
      title={deleteIds.length === 1 ? 'Delete selected employee?' : `Delete ${deleteIds.length} employees?`}
      message="This permanently removes the selected accounts and their access. Open assignments are handed over and existing CRM records are kept."
      confirmLabel="Delete selected" loading={deleting} onConfirm={removeSelected} />
  </div>;
}
