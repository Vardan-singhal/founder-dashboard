'use client';
import { ArrowUpDown, ArrowUp, ArrowDown, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Checkbox, EmptyState, ErrorState, Pagination, Select, Skeleton } from './ui';

/**
 * Generic table: server-driven sort/pagination, multi-select with bulk actions, mobile card fallback.
 * columns: [{ key, header, render?(row), sortable?, className?, mobile?: 'title'|'hide' }]
 */
export function DataTable({ columns, rows = [], rowKey = 'id', loading, error, onRetry, page = 1, pageSize = 20, total = 0, totalPages = 1, onPageChange, sort, order, onSort, selectable, selected = [], onSelect, bulkActions = [], onRowClick, emptyTitle = 'No records found', emptyDescription, emptyAction, emptyIcon, footer, embedded = false }) {
  const allIds = rows.map((r) => r[rowKey]);
  const allSelected = allIds.length > 0 && allIds.every((id) => selected.includes(id));
  const toggleAll = () => onSelect(allSelected ? selected.filter((id) => !allIds.includes(id)) : [...new Set([...selected, ...allIds])]);
  const toggle = (id) => onSelect(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const cell = (c, r) => (c.render ? c.render(r) : r[c.key] ?? '—');
  const titleCol = columns.find((c) => c.mobile === 'title') || columns[0];
  const visibleColumns = columns.filter((c) => c !== titleCol && c.mobile !== 'hide');
  const extraColumns = columns.filter((c) => c !== titleCol && c.mobile === 'hide');
  const sortableColumns = columns.filter((c) => c.sortable);
  const renderDetails = (fields, row) => <dl className="fo-record-fields grid grid-cols-2 gap-x-3 gap-y-3">{fields.map((c) => <div key={c.key} className={cn("min-w-0", ["actions", "meta"].includes(c.key) && "col-span-full")}><dt className="text-[10px] font-bold uppercase tracking-[.06em] text-[var(--muted)]">{c.header}</dt><dd className="mt-0.5 text-sm text-[var(--text)]">{cell(c, row)}</dd></div>)}</dl>;

  return (
    <div className={cn(embedded ? "min-w-0" : "fo-table-wrap", "fo-responsive-table")}>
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
          <div className={cn('hidden overflow-x-auto lg:block', loading && 'opacity-60')}>
            <table className={cn("fo-table", !embedded && "min-w-[680px]")}>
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
          <div className={cn('lg:hidden', loading && 'opacity-60')}>
            {(selectable || (onSort && sortableColumns.length > 0)) && <div className="flex flex-wrap items-center gap-2 border-b border-[var(--divider)] px-3 py-3">
              {selectable && <Checkbox label="Select all" checked={allSelected} onChange={toggleAll} />}
              {onSort && sortableColumns.length > 0 && <div className="flex min-w-0 flex-1 items-center gap-2">
                <Select aria-label="Sort records" value={sortableColumns.some((c) => c.key === sort) ? sort : ''} placeholder="Sort by" options={sortableColumns.map((c) => ({ value: c.key, label: c.header }))} onChange={(event) => { if (event.target.value && event.target.value !== sort) onSort(event.target.value); }} />
                <Button size="sm" variant="secondary" icon={order === 'asc' ? ArrowUp : ArrowDown} aria-label="Reverse sort order" disabled={!sort} onClick={() => onSort(sort)} />
              </div>}
            </div>}
            <ul className="divide-y divide-[var(--divider)]">
              {rows.map((r) => {
                const id = r[rowKey];
                return (
                  <li key={id} className="fo-record-card min-w-0 px-3 py-4" onClick={(event) => {
                    if (!event.target.closest('a, button, input, select, label, summary, details')) onRowClick?.(r);
                  }}>
                    <div className="flex min-w-0 items-start gap-3">
                      {selectable && <div className="shrink-0 pt-1"><Checkbox aria-label={'Select record ' + id} checked={selected.includes(id)} onChange={() => toggle(id)} /></div>}
                      <div className="min-w-0 flex-1 text-sm font-bold text-[var(--heading)]">{cell(titleCol, r)}</div>
                      {onRowClick && <Button size="sm" variant="ghost" onClick={() => onRowClick(r)}>Open</Button>}
                    </div>
                    {visibleColumns.length > 0 && <div className="mt-3">{renderDetails(visibleColumns, r)}</div>}
                    {extraColumns.length > 0 && <details className="mt-3 border-t border-[var(--divider)] pt-2">
                      <summary className="cursor-pointer py-2 text-xs font-semibold text-[var(--link)]">More details</summary>
                      <div className="mt-2">{renderDetails(extraColumns, r)}</div>
                    </details>}
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
      {(total > pageSize || footer) && <div className="border-t border-[var(--divider)] px-4 py-3.5">{footer}<Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onChange={onPageChange} /></div>}
    </div>
  );
}
