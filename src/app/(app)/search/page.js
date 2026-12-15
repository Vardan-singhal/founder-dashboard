'use client';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { searchService } from '@/services';
import { titleCase } from '@/lib/utils';
import { Card, EmptyState, ErrorState, PageHeader, SkeletonList } from '@/components/ui';

export default function SearchPage() { return <Suspense fallback={null}><SearchResults /></Suspense>; }
function SearchResults() {
  const q = useSearchParams().get('q') || ''; const { data, loading, error, refetch } = useQuery(() => searchService.search(q), [q], { enabled: q.length >= 2 });
  const groups = data ? Object.entries(data).filter(([, v]) => v.length) : [];
  return <div>
    <PageHeader title={`Search: “${q}”`} subtitle="Across leads, clients, projects, tasks and visits you can access." />
    {q.length < 2 ? <EmptyState icon={Search} title="Type at least 2 characters" /> : error && !data ? <ErrorState error={error} onRetry={refetch} /> : loading && !data ? <SkeletonList /> : !groups.length ? <EmptyState icon={Search} title="No results" description="Try a different name, phone number or keyword." /> : <div className="grid gap-4 md:grid-cols-2">{groups.map(([k, items]) => <Card key={k} title={titleCase(k)} subtitle={`${items.length} result(s)`} padded={false}><ul className="divide-y divide-slate-100 dark:divide-slate-700">{items.map((it) => <li key={it.id}><Link href={it.link} className="block px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-700/50"><p className="text-sm font-medium">{it.title}</p><p className="text-xs text-slate-500">{it.subtitle}</p></Link></li>)}</ul></Card>)}</div>}
  </div>;
}
