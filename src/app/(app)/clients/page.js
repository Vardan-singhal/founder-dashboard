'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, Trash2, Building2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useListQuery } from '@/hooks/useQuery';
import { clientsService } from '@/services';
import { USER_STATUSES } from '@/lib/constants';
import { fmtDate } from '@/lib/utils';
import { Button, ConfirmDialog, PageHeader, SearchInput, Select, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { RequireModule } from '@/components/layout/AppShell';
import { ClientFormModal } from '@/components/clients/ClientFormModal';

export default function ClientsPage() { return <RequireModule module="clients"><Clients /></RequireModule>; }
function Clients() {
  const { can } = useAuth(); const toast = useToast(); const router = useRouter(); const [modal, setModal] = useState(null); const [status, setStatus] = useState('');
  const list = useListQuery((p) => clientsService.list(p), { sort: 'createdAt', filters: { status: '' } });
  useEffect(() => { list.setFilter('status', status); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);
  const cols = [
    { key: 'company', header: 'Client', sortable: true, mobile: 'title', render: (c) => <div><Link href={`/clients/${c.id}`} className="font-medium text-slate-900 hover:text-indigo-600 dark:text-white">{c.company || c.name}</Link><p className="text-xs text-slate-500">{c.name} · {c.industry || '—'}</p></div> },
    { key: 'phone', header: 'Contact', render: (c) => <div className="text-sm"><a href={`tel:${c.phone}`} className="hover:text-indigo-600">{c.phone}</a><p className="text-xs text-slate-500">{c.email}</p></div> },
    { key: 'city', header: 'City', sortable: true, mobile: 'hide' },
    { key: 'ownerName', header: 'Account owner' },
    { key: 'projectCount', header: 'Projects', className: 'text-right' },
    { key: 'status', header: 'Status', render: (c) => <StatusBadge list={USER_STATUSES} value={c.status} /> },
    { key: 'createdAt', header: 'Since', sortable: true, mobile: 'hide', render: (c) => <span className="text-xs text-slate-500">{fmtDate(c.createdAt)}</span> },
  ];
  return <div>
    <PageHeader title="Clients" subtitle="Won leads become clients. Manage contacts, projects and interaction history." actions={can('clients', 'create') && <Button icon={Plus} onClick={() => setModal({ type: 'form' })}>New client</Button>} />
    <div className="mb-4 grid gap-2 sm:grid-cols-3"><SearchInput value={list.params.q} onChange={list.setQ} placeholder="Search company, contact, phone…" className="sm:col-span-2" /><Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" options={USER_STATUSES} /></div>
    <DataTable columns={cols} rows={list.rows} loading={list.loading} error={list.error} onRetry={list.refetch} page={list.params.page} pageSize={list.params.pageSize} total={list.total} totalPages={list.data?.totalPages} onPageChange={list.setPage} sort={list.params.sort} order={list.params.order} onSort={list.setSort} selectable={can('clients', 'delete')} selected={list.selected} onSelect={list.setSelected} onRowClick={(c) => router.push(`/clients/${c.id}`)} bulkActions={[{ label: 'Delete', icon: Trash2, variant: 'danger', onClick: (ids) => setModal({ type: 'bulkDelete', ids }) }]} emptyIcon={Building2} emptyTitle="No clients yet" emptyDescription="Mark a lead as won or add a client manually." />
    <ClientFormModal open={modal?.type === 'form'} onClose={() => setModal(null)} onSaved={(c) => { list.refetch(true); router.push(`/clients/${c.id}`); }} />
    <ConfirmDialog open={modal?.type === 'bulkDelete'} onClose={() => setModal(null)} title={`Delete ${modal?.ids?.length} clients?`} message="Linked projects remain but lose their client reference." confirmLabel="Delete" onConfirm={async () => { try { await clientsService.bulkDelete(modal.ids); toast.success('Deleted'); setModal(null); list.refetch(true); } catch (e) { toast.error(e); } }} />
  </div>;
}
