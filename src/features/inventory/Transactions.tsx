import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, ListFilter, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fmtDateTime, money, num } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { PlantStoreFilter } from './shared';

const TYPES = [
  { value: 'purchase_receipt,local_purchase,opening', label: 'Stock in (purchases, opening)' },
  { value: 'issue,consume', label: 'Issued to work' },
  { value: 'return_in,return_out', label: 'Returns' },
  { value: 'adjustment', label: 'Adjustments' },
  { value: 'transfer_in,transfer_out', label: 'Transfers' },
  { value: 'purchase_return', label: 'Returned to vendor' },
  { value: 'tool_issue,tool_return', label: 'Tools issued & returned' },
];

const docLink = (d: any) => (d?.kind === 'request' ? `/inventory/requests/${d.id}` : d?.kind === 'return' ? '/inventory/requests?tab=returns' : d?.kind === 'adjustment' ? '/inventory/requests?tab=adjustments' : null);

/**
 * The stock transaction trail. Used at store level (everything), item level and deliverable level - pass the scope you want.
 * `compact` drops the filter bar and the less important columns for use inside a side sheet.
 */
export function TransactionsTable({ itemId, deliverableId, projectId, compact, limit = 25, types }: { itemId?: string; deliverableId?: string; projectId?: string; compact?: boolean; limit?: number; /** fixed transaction types (the type filter is then hidden) */ types?: string }) {
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [pf, setPf] = useState({ plantId: '', storeId: '' });
  const params = { plantId: pf.plantId || undefined, locationId: pf.storeId || undefined, itemId, deliverableId, projectId, type: types || type || undefined, from: from || undefined, to: to || undefined, q: dq || undefined, page, limit };
  const { data, isLoading } = useQuery({ queryKey: ['ledger', params], queryFn: () => api.get('/inventory/ledger', params), placeholderData: (p) => p });
  const t = data?.totals;
  const cols = [
    { header: 'When', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="whitespace-nowrap text-muted">{fmtDateTime(getValue())}</span> },
    { header: 'Transaction', accessorKey: 'type', cell: ({ row: { original: e } }: any) => (
      <div className="flex items-center gap-2"><span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', e.qtyDelta > 0 ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad')}>{e.qtyDelta > 0 ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}</span>
        <div><p className="font-medium">{e.typeLabel}</p>{e.doc && (docLink(e.doc) ? <Link className="text-xs text-brand hover:underline" to={docLink(e.doc)!} onClick={(ev) => ev.stopPropagation()}>{e.doc.label}</Link> : <p className="text-xs text-muted">{e.doc.label}</p>)}</div></div>) },
    ...(itemId ? [] : [{ header: 'Item', accessorKey: 'itemName', cell: ({ row: { original: e } }: any) => <div><p className="font-medium">{e.itemName}</p>{e.sku && <p className="text-xs text-muted">{e.sku}</p>}</div> }]),
    { header: 'Qty', accessorKey: 'qtyDelta', meta: { className: 'text-right' }, cell: ({ row: { original: e } }: any) => <span className={cn('tabular font-semibold', e.qtyDelta > 0 ? 'text-ok' : 'text-bad')}>{e.qtyDelta > 0 ? '+' : ''}{num(e.qtyDelta)} <span className="text-xs font-normal text-muted">{e.unit}</span></span> },
    { header: 'Value', accessorKey: 'value', meta: { className: 'text-right' }, cell: ({ row: { original: e } }: any) => <div className="text-right"><p className="tabular">{money(Math.abs(e.value))}</p><p className="text-xs text-muted">@ {money(e.unitCost)}</p></div> },
    { header: 'Balance after', accessorKey: 'runningQty', meta: { className: 'text-right' }, cell: ({ row: { original: e } }: any) => <span className="tabular text-muted">{num(e.runningQty)}</span> },
    ...(deliverableId ? [] : [{ header: 'For', accessorKey: 'deliverableName', enableSorting: false, cell: ({ row: { original: e } }: any) => e.deliverableName || e.projectName ? <div>{e.deliverableName && <p className="text-sm">{e.deliverableName}</p>}{e.projectName && <p className="text-xs text-muted">{e.projectName}</p>}</div> : <span className="text-muted">Stock</span> }]),
    ...(compact ? [] : [{ header: 'Where', accessorKey: 'locationName', enableSorting: false, cell: ({ getValue }: any) => <span className="text-muted">{getValue() ?? '—'}</span> }]),
    { header: 'By', accessorKey: 'byName', enableSorting: false, cell: ({ getValue }: any) => <span className="text-muted">{getValue() ?? 'System'}</span> },
    ...(compact ? [] : [{ header: 'Note', accessorKey: 'note', enableSorting: false, cell: ({ getValue }: any) => <span className="block max-w-[16rem] truncate text-xs text-muted" title={getValue()}>{getValue()}</span> }]),
  ];
  return (
    <div className="space-y-4">
      {!compact && (
        <div className="flex flex-wrap items-center gap-3">
          {!itemId && <div className="min-w-[14rem] flex-1 sm:max-w-xs"><Input leading={<Search />} placeholder="Search items…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>}
          <PlantStoreFilter value={pf} onChange={(v) => { setPf(v); setPage(1); }} />
          {!types && <div className="w-60"><Select allowEmpty emptyLabel="All transactions" placeholder="All transactions" value={type} onChange={(v) => { setType(v); setPage(1); }} options={TYPES} /></div>}
          <label className="flex items-center gap-2 text-sm text-muted">From<Input className="h-9 w-40" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
          <label className="flex items-center gap-2 text-sm text-muted">To<Input className="h-9 w-40" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
        </div>
      )}
      {t && (
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge tone="ok">In: {num(t.inQty)} · {money(t.inValue)}</Badge><Badge tone="bad">Out: {num(t.outQty)} · {money(t.outValue)}</Badge>
          <Badge tone="neutral"><ListFilter className="h-3 w-3" />{data.total} transaction{data.total === 1 ? '' : 's'}</Badge>
        </div>
      )}
      <DataTable columns={cols as any} data={data?.items} loading={isLoading} page={data && { page, limit, total: data.total, onChange: setPage }} empty={{ icon: ListFilter, title: 'No transactions', description: 'Stock coming in or going out shows up here.' }} />
    </div>
  );
}
