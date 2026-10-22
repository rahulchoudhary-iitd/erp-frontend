import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fmtDateTime, num } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';

export interface ExecItem { id: string; name: string; unit: string; group?: string; storeQty: number; reorderLevel?: number | null; active: boolean; low: boolean }

export const useExecItems = (includeInactive = false) =>
  useQuery({ queryKey: ['exec-items', includeInactive], queryFn: () => api.get<ExecItem[]>('/execution/items', { includeInactive }), staleTime: 30_000 });

export const useExecVendors = () => useQuery({ queryKey: ['exec-vendors'], queryFn: () => api.get<any[]>('/execution/vendors'), staleTime: 60_000 });

export function ExecItemPicker({ value, onChange, placeholder = 'Find an item…' }: { value?: string; onChange: (id: string, item?: ExecItem) => void; placeholder?: string }) {
  const { data } = useExecItems();
  const items = data ?? [];
  return <Combobox value={value} onChange={(v) => onChange(v, items.find((i) => i.id === v))} options={items.map((i) => ({ value: i.id, label: i.name, hint: `${i.storeQty} ${i.unit} in store` }))} placeholder={placeholder} emptyText="No matching items" />;
}

export const LINE_LABEL: Record<string, string> = { created: 'Awaiting decision', approved: 'Approved', rejected: 'Not approved', cancelled: 'Cancelled', received: 'Received' };
export const REQ_LABEL: Record<string, string> = { pending: 'Pending', approved: 'In progress', received: 'Received', closed: 'Closed' };
export const channelLabel = (f: any) => (f.kind === 'store' ? 'Central store' : f.kind === 'site' ? `Site: ${f.fromSiteName}` : f.kind === 'local' ? 'Bought locally by the site' : 'Vendor purchase');
export const reqNo = (n: number) => `SR-${String(n).padStart(4, '0')}`;

export const TXN_LABEL: Record<string, string> = {
  opening: 'Opening stock', adjustment: 'Count / adjustment', purchase_receipt: 'Purchase received', issued_to_site: 'Issued to a site', receipt_from_store: 'Received from the store',
  lent_to_site: 'Lent to another site', borrowed_from_site: 'Borrowed from a site', local_purchase: 'Bought locally', vendor_purchase: 'Vendor delivery', return_out: 'Returned from site', return_in: 'Returned to the store',
};
const refLink = (t: any) => {
  const label = t.refNumber ? ({ exec_request: reqNo, exec_purchase: (n: number) => `PR-${String(n).padStart(4, '0')}`, exec_return: (n: number) => `RT-${String(n).padStart(4, '0')}` } as any)[t.refType]?.(t.refNumber) : null;
  if (!label) return t.refType === 'exec_item' ? <span className="text-muted">Store count</span> : <span className="text-muted">—</span>;
  const to = t.refType === 'exec_request' ? `/execution/requests/${t.refId}` : t.refType === 'exec_purchase' ? `/execution/purchases?open=${t.refId}` : `/execution/returns?open=${t.refId}`;
  return <Link to={to} className="font-mono font-semibold text-brand hover:underline" onClick={(e) => e.stopPropagation()}>{label}</Link>;
};

/** The stock trail of the central store or of one site: every receipt, issue, loan, return and count, newest first. */
export function TxnTable({ scope, projectId }: { scope: 'store' | 'site'; projectId?: string }) {
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ['exec-txns', scope, projectId, dq, type, from, to, page],
    queryFn: () => api.get('/execution/transactions', { scope, projectId, q: dq || undefined, type: type || undefined, from: from || undefined, to: to || undefined, page, limit: 25 }),
    placeholderData: (p) => p,
  });
  const reset = (fn: () => void) => { fn(); setPage(1); };
  const types = scope === 'store' ? ['opening', 'adjustment', 'purchase_receipt', 'issued_to_site', 'return_in'] : ['receipt_from_store', 'borrowed_from_site', 'local_purchase', 'vendor_purchase', 'lent_to_site', 'return_out'];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-56"><Input leading={<Search />} placeholder="Search item…" value={q} onChange={(e) => reset(() => setQ(e.target.value))} /></div>
        <div className="w-52"><Select allowEmpty emptyLabel="Every kind" value={type} onChange={(v) => reset(() => setType(v))} options={types.map((t) => ({ value: t, label: TXN_LABEL[t] }))} /></div>
        <label className="flex items-center gap-2 text-sm text-muted">From<Input className="h-9 w-40" type="date" value={from} onChange={(e) => reset(() => setFrom(e.target.value))} /></label>
        <label className="flex items-center gap-2 text-sm text-muted">To<Input className="h-9 w-40" type="date" value={to} onChange={(e) => reset(() => setTo(e.target.value))} /></label>
      </div>
      <DataTable loading={isLoading} data={data?.items} page={data && { page, limit: 25, total: data.total, onChange: setPage }} empty={{ title: 'No stock movements yet', description: 'Every receipt, issue, loan, return and count shows up here.' }}
        columns={[
          { header: 'When', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="whitespace-nowrap text-muted">{fmtDateTime(getValue())}</span> },
          { header: 'Item', accessorKey: 'itemName', cell: ({ row: { original: t } }: any) => <div><p className="font-medium">{t.itemName}</p>{scope === 'store' && t.siteName && <p className="text-xs text-muted">{t.siteName}</p>}</div> },
          { header: 'Movement', accessorKey: 'type', cell: ({ row: { original: t } }: any) => <div><Badge tone={t.qtyDelta > 0 ? 'ok' : 'warn'}>{t.qtyDelta > 0 ? <ArrowDownLeft className="h-3 w-3" /> : <ArrowUpRight className="h-3 w-3" />}{TXN_LABEL[t.type] ?? t.type}</Badge>{t.counterparty && <p className="mt-0.5 text-xs text-muted">{t.qtyDelta > 0 ? 'from' : 'to'} {t.counterparty}</p>}</div> },
          { header: 'Qty', accessorKey: 'qtyDelta', meta: { className: 'text-right' }, cell: ({ row: { original: t } }: any) => <span className={cn('tabular font-semibold', t.qtyDelta > 0 ? 'text-ok' : 'text-bad')}>{t.qtyDelta > 0 ? '+' : ''}{num(t.qtyDelta)} <span className="text-xs font-normal text-muted">{t.unit}</span></span> },
          { header: 'Balance', accessorKey: 'runningQty', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular text-muted">{num(getValue())}</span> },
          { header: 'Document', accessorKey: 'refNumber', enableSorting: false, cell: ({ row: { original: t } }: any) => refLink(t) },
          { header: 'By', accessorKey: 'byName', cell: ({ row: { original: t } }: any) => <div><span>{t.byName ?? '—'}</span>{t.note && <p className="max-w-[16rem] truncate text-xs text-muted" title={t.note}>{t.note}</p>}</div> },
        ] as any} />
    </div>
  );
}
