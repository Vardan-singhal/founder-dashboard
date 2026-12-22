'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import { useAppState } from '@/context/AppStateContext';
import { useListQuery } from '@/hooks/useQuery';
import { notificationsService } from '@/services';
import { cn, fmtRelative, fmtDateTime } from '@/lib/utils';
import { Button, Card, EmptyState, ErrorState, PageHeader, Pagination, SkeletonList, Tabs } from '@/components/ui';
import { PushNotificationSettings } from '@/components/PushNotificationSettings';

export default function NotificationsPage() {
  const router = useRouter(); const { notifications } = useAppState(); const [tab, setTab] = useState('all');
  const list = useListQuery((p) => notificationsService.list(p), { pageSize: 25, filters: { unread: '' } });
  useEffect(() => { list.setFilter('unread', tab === 'unread' ? 'true' : ''); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  const openItem = async (n) => { if (!n.read) { await notifications.markRead([n.id]); list.refetch(true); } if (n.link) router.push(n.link); };
  return <div>
    <PageHeader title="Notifications" subtitle="CRM alerts and device push notifications." actions={<Button variant="secondary" icon={CheckCheck} onClick={async () => { await notifications.markAllRead(); list.refetch(true); }}>Mark all read</Button>} />
    <PushNotificationSettings />
    <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: 'all', label: 'All' }, { key: 'unread', label: 'Unread', count: list.data?.unreadCount }]} />
    <Card dense padded={false}>
      {list.error && !list.data ? <ErrorState error={list.error} onRetry={list.refetch} className="m-4" /> : list.loading && !list.data ? <SkeletonList className="p-4" /> : !list.rows.length ? <EmptyState icon={Bell} title="No notifications" className="m-4" /> : <ul className="divide-y divide-slate-100 dark:divide-slate-700">{list.rows.map((n) => <li key={n.id}><button onClick={() => openItem(n)} className={cn('flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-700/50', !n.read && 'bg-indigo-50/50 dark:bg-indigo-950/20')}><span className={cn('mt-2 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-indigo-600')} /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{n.title}</p><p className="text-sm text-slate-600 dark:text-slate-300">{n.body}</p><p className="mt-0.5 text-xs text-slate-400" title={fmtDateTime(n.createdAt)}>{fmtRelative(n.createdAt)}</p></div></button></li>)}</ul>}
      <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-700"><Pagination page={list.params.page} totalPages={list.data?.totalPages || 1} total={list.total} pageSize={list.params.pageSize} onChange={list.setPage} /></div>
    </Card>
  </div>;
}
