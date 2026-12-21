'use client';
import { ArrowUpDown, ArrowUp, ArrowDown, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Checkbox, EmptyState, ErrorState, Pagination, Skeleton } from './ui';

/**
 * Generic table: server-driven sort/pagination, multi-select with bulk actions, mobile card fallback.
 * columns: [{ key, header, render?(row), sortable?, className?, mobile?: 'title'|'hide' }]
 */
export function DataTable({ columns, rows = [], rowKey = 'id', loading, error, onRetry, page = 1, pageSize = 20, total = 0, totalPages = 1, onPageChange, sort, order, onSort, selectable, selected = [], onSelect, bulkActions = [], onRowClick, emptyTitle = 'No records found', emptyDescription, emptyAction, emptyIcon, footer }) {
  const allIds = rows.map((r) => r[rowKey]);
  const allSelected = allIds.length > 0 && allIds.every((id) => selected.includes(id));
  const toggleAll = () => onSelect(allSelected ? selected.filter((id) => !allIds.includes(id)) : [...new Set([...selected, ...allIds])]);
  const toggle = (id) => onSelect(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const cell = (c, r) => (c.render ? c.render(r) : r[c.key] ?? '—');
  const titleCol = columns.find((c) => c.mobile === 'title') || columns[0];

  return (
    <div className="fo-table-wrap">
      {selectable && selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--divider)] bg-[var(--selected)] px-4 py-3">
          <span className="text-[13px] font-bold text-[var(--heading)] dark:text-[var(--slate-600)]">{selected.length} selected</span>
          <div className="ml-auto flex flex-wrap gap-2">{bulkActions.map((a) => <Button key={a.label} size="sm" variant={a.variant || 'secondary'} icon={a.icon || (a.label.toLowerCase().includes('delete') ? Trash2 : undefined)} disabled={a.disabled} onClick={() => a.onClick(selected)}>{a.label}</Button>)}<Button size="sm" variant="ghost" onClick={() => onSelect([])}>Clear</Button></div>
        </div>
      )}
      {error ? <ErrorState error={error} onRetry={onRetry} className="m-4" /> : loading && !rows.length ? (
        <div className="space-y-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : !rows.length ? <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} icon={emptyIcon} className="m-4" /> : (
        <>
          <div className={cn('hidden overflow-x-auto md:block', loading && 'opacity-60')}>
            <table className="fo-table min-w-[680px]">
              <thead><tr>
                {selectable && <th className="w-12"><input type="checkbox" aria-label="Select all rows" checked={allSelected} onChange={toggleAll} className="fo-check" /></th>}
                {columns.map((c) => <th key={c.key} className={c.className}>{c.sortable ? <button type="button" onClick={() => onSort?.(c.key)} className="inline-flex items-center gap-1.5 transition-colors hover:text-[var(--heading)]">{c.header}{sort === c.key ? order === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" /> : <ArrowUpDown className="h-3 w-3 opacity-45" />}</button> : c.header}</th>)}
              </tr></thead>
              <tbody>
                {rows.map((r) => {
                  const id = r[rowKey]; const sel = selected.includes(id);
                  return (
                    <tr key={id} data-selected={sel} onClick={() => onRowClick?.(r)} className={onRowClick ? 'cursor-pointer' : ''}>
                      {selectable && <td onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select row ${id}`} checked={sel} onChange={() => toggle(id)} className="fo-check" /></td>}
                      {columns.map((c) => <td key={c.key} className={c.className}>{cell(c, r)}</td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className={cn('divide-y divide-[var(--divider)] md:hidden', loading && 'opacity-60')}>
            {rows.map((r) => {
              const id = r[rowKey];
              return (
                <li key={id} className="flex gap-3 px-4 py-4" onClick={() => onRowClick?.(r)}>
                  {selectable && <div className="pt-1" onClick={(e) => e.stopPropagation()}><Checkbox checked={selected.includes(id)} onChange={() => toggle(id)} /></div>}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[var(--heading)] dark:text-[var(--slate-600)]">{cell(titleCol, r)}</div>
                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">{columns.filter((c) => c !== titleCol && c.mobile !== 'hide').map((c) => <div key={c.key} className="min-w-0"><dt className="text-[10px] font-bold uppercase tracking-[.06em] text-[var(--muted)]">{c.header}</dt><dd className="truncate text-xs text-[var(--text)]">{cell(c, r)}</dd></div>)}</dl>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {(total > pageSize || footer) && <div className="border-t border-[var(--divider)] px-4 py-3.5">{footer}<Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onChange={onPageChange} /></div>}
    </div>
  );
}
