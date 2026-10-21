import { flexRender, getCoreRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Inbox, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './button';
import { EmptyState, Skeleton } from './misc';

export interface DataTableProps<T> {
  columns: ColumnDef<T, any>[];
  data: T[] | undefined;
  loading?: boolean;
  empty?: { icon?: LucideIcon; title: string; description?: ReactNode; action?: ReactNode };
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
  /** server-side pagination */
  page?: { page: number; limit: number; total: number; onChange: (p: number) => void };
  dense?: boolean;
  className?: string;
  footer?: ReactNode;
}

export function DataTable<T>({ columns, data, loading, empty, onRowClick, rowClassName, page, dense, className, footer }: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const table = useReactTable({ data: data ?? [], columns, state: { sorting }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel() });
  const pad = dense ? 'px-3 py-2' : 'px-4 py-3';
  const pages = page ? Math.max(1, Math.ceil(page.total / page.limit)) : 1;

  return (
    <div className={cn('card overflow-hidden', className)}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-sm">
          <thead className="bg-surface-2/70">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const can = h.column.getCanSort();
                  const dir = h.column.getIsSorted();
                  return (
                    <th key={h.id} className={cn('whitespace-nowrap border-b text-left text-xs font-semibold uppercase tracking-wide text-muted', pad, (h.column.columnDef.meta as any)?.className)}>
                      {h.isPlaceholder ? null : can ? (
                        <button className="inline-flex items-center gap-1 uppercase hover:text-fg" onClick={h.column.getToggleSortingHandler()}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : dir === 'desc' ? <ArrowDown className="h-3 w-3" /> : <ChevronsUpDown className="h-3 w-3 opacity-40" />}
                        </button>
                      ) : flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {loading && !data ? Array.from({ length: 6 }).map((_, i) => (
              <tr key={i} className="border-b last:border-0">{columns.map((_, j) => <td key={j} className={pad}><Skeleton className="h-4" /></td>)}</tr>
            )) : table.getRowModel().rows.map((r) => (
              <tr key={r.id} onClick={onRowClick ? () => onRowClick(r.original) : undefined} className={cn('border-b transition-colors last:border-0', onRowClick && 'cursor-pointer hover:bg-surface-2/60', rowClassName?.(r.original))}>
                {r.getVisibleCells().map((c) => <td key={c.id} className={cn(pad, 'align-middle', (c.column.columnDef.meta as any)?.className)}>{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}
              </tr>
            ))}
          </tbody>
          {footer && <tfoot className="border-t bg-surface-2/50">{footer}</tfoot>}
        </table>
      </div>
      {!loading && data && data.length === 0 && <EmptyState icon={empty?.icon ?? Inbox} title={empty?.title ?? 'Nothing here yet'} description={empty?.description} action={empty?.action} />}
      {page && page.total > page.limit && (
        <div className="flex items-center justify-between border-t px-4 py-2.5 text-sm text-muted">
          <span className="tabular">{(page.page - 1) * page.limit + 1}–{Math.min(page.page * page.limit, page.total)} of {page.total}</span>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" disabled={page.page <= 1} onClick={() => page.onChange(page.page - 1)} aria-label="Previous page"><ChevronLeft /></Button>
            <span className="tabular px-2">{page.page} / {pages}</span>
            <Button variant="ghost" size="icon-sm" disabled={page.page >= pages} onClick={() => page.onChange(page.page + 1)} aria-label="Next page"><ChevronRight /></Button>
          </div>
        </div>
      )}
    </div>
  );
}
