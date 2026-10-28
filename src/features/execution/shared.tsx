import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Search } from 'lucide-react';
import { useRef, useState } from 'react';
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
import { useToast } from '@/lib/toast';

export interface ExecItem { id: string; name: string; unit: string; group?: string; storeQty: number; stores?: Array<{ storeId: string; name: string; qty: number; value?: number }>; reorderLevel?: number | null; active: boolean; low: boolean; storeValue?: number; avgCost?: number }

export { EXEC_VIEW } from './perms';

export const useExecItems = (includeInactive = false) =>
  useQuery({ queryKey: ['exec-items', includeInactive], queryFn: () => api.get<ExecItem[]>('/execution/items', { includeInactive }), staleTime: 30_000 });

/** Stores with their manager and what they hold; `mine` marks the ones the person runs. */
export const useExecStores = (enabled = true) => {
  const q = useQuery({ queryKey: ['exec-stores'], queryFn: () => api.get<any[]>('/execution/stores'), staleTime: 30_000, enabled });
  const stores = (q.data ?? []).filter((s) => s.active);
  return { ...q, stores, options: stores.map((s) => ({ value: s.id, label: s.name })) };
};

export const useExecVendors = () => useQuery({ queryKey: ['exec-vendors'], queryFn: () => api.get<any[]>('/execution/vendors'), staleTime: 60_000 });

export function ExecItemPicker({ value, onChange, placeholder = 'Find an item…' }: { value?: string; onChange: (id: string, item?: ExecItem) => void; placeholder?: string }) {
  const { data } = useExecItems();
  const items = data ?? [];
  return <Combobox value={value} onChange={(v) => onChange(v, items.find((i) => i.id === v))} options={items.map((i) => ({ value: i.id, label: i.name, hint: `${i.storeQty} ${i.unit} in store` }))} placeholder={placeholder} emptyText="No matching items" />;
}

export const LINE_LABEL: Record<string, string> = { created: 'Awaiting project manager', pm_approved: 'Awaiting procurement', approved: 'Approved', rejected: 'Not approved', cancelled: 'Cancelled', received: 'Received' };
export const LINE_TONE: Record<string, string> = { created: 'pending', pm_approved: 'pending_approval', approved: 'approved', rejected: 'rejected', cancelled: 'cancelled', received: 'received' };
export const REQ_LABEL: Record<string, string> = { pending: 'Pending', approved: 'In progress', received: 'Received', closed: 'Closed' };
export const channelLabel = (f: any) => (f.kind === 'store' ? f.storeName ?? 'Central store' : f.kind === 'site' ? `Site: ${f.fromSiteName}${f.transferType === 'loan' ? ' (loan)' : ''}` : f.kind === 'local' ? 'Bought locally by the site' : 'Vendor purchase');
const pad = (p: string) => (n: number) => `${p}-${String(n).padStart(4, '0')}`;
export const reqNo = pad('SR');
export const poNo = pad('PO');
export const woNo = pad('WO');
export const loanNo = pad('LN');
export const changeNo = pad('BC');
export const FULFIL_LABEL: Record<string, string> = { awaiting_provider: 'Awaiting providing site', created: 'To dispatch', dispatched: 'Dispatched', received: 'Received', cancelled: 'Cancelled' };
export const PO_LABEL: Record<string, string> = { pending_approval: 'Awaiting approval', approved: 'Approved', partially_received: 'Partly received', received: 'Received', closed: 'Closed', rejected: 'Rejected', cancelled: 'Cancelled' };
export const WO_LABEL: Record<string, string> = { pending_approval: 'Awaiting approval', approved: 'Approved', completed: 'Completed', rejected: 'Rejected', cancelled: 'Cancelled' };
export const BOQ_KIND_LABEL: Record<string, string> = { material: 'Material', labour: 'Labour', work: 'Work', equipment: 'Equipment', other: 'Other' };
export const COST_SOURCE_LABEL: Record<string, string> = {
  store_issue: 'Issued from the store', site_transfer_in: 'Transferred in', site_transfer_out: 'Transferred out', loan_in: 'Borrowed', loan_out: 'Lent', loan_return_in: 'Loan returned to us', loan_return_out: 'Loan returned',
  local_purchase: 'Local purchase', vendor_purchase: 'Vendor PO delivery', return_to_store: 'Returned to the store', return_to_vendor: 'Returned to the vendor', work_order: 'Work order', adjustment: 'Adjustment',
};

/** Hidden file input + button that uploads one file and hands back its reference. */
export function useUpload(onDone: (f: { key: string; name: string }) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const input = <input ref={ref} hidden type="file" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; setBusy(true); try { const a = await api.upload(file, 'execution'); onDone({ key: a.key, name: a.name }); } catch (err) { toast.error(err); } finally { setBusy(false); } }} />;
  return { input, busy, pick: () => ref.current?.click() };
}

/** BOQ position of an item: how much is left and how far the usage has gone. */
export function BoqPosition({ p, unit, compact }: { p?: { boqQty: number; used: number; remaining: number; usagePercent: number; flagged: boolean } | null; unit?: string; compact?: boolean }) {
  if (!p) return <span className="text-xs text-muted">Not in the BOQ</span>;
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1.5 text-xs', p.flagged ? 'text-warn' : 'text-muted')}>
      {p.flagged && <AlertTriangle className="h-3.5 w-3.5" />}
      <span><b className="tabular font-semibold">{num(p.remaining)}</b> {unit} left of {num(p.boqQty)}{!compact && ` · ${num(p.usagePercent, 0)}% used`}</span>
    </span>
  );
}

export const TXN_LABEL: Record<string, string> = {
  opening: 'Opening stock', adjustment: 'Count / adjustment', purchase_receipt: 'Purchase received', issued_to_site: 'Issued to a site', receipt_from_store: 'Received from the store',
  lent_to_site: 'Lent to another site', borrowed_from_site: 'Borrowed from a site', local_purchase: 'Bought locally', vendor_purchase: 'Vendor delivery', return_out: 'Returned from site', return_in: 'Returned to the store',
  transferred_to_site: 'Transferred to a site', transferred_from_site: 'Transferred from a site', loan_returned_out: 'Loan sent back', loan_returned_in: 'Loan came back',
};
const refLink = (t: any) => {
  const label = t.refNumber ? ({ exec_request: reqNo, exec_purchase: pad('PR'), exec_return: pad('RT'), exec_po: poNo, exec_loan: loanNo } as any)[t.refType]?.(t.refNumber) : null;
  if (!label) return t.refType === 'exec_item' ? <span className="text-muted">Store count</span> : <span className="text-muted">—</span>;
  const to = ({ exec_request: `/execution/requests/${t.refId}`, exec_purchase: `/execution/purchases?open=${t.refId}`, exec_po: `/execution/pos/${t.refId}`, exec_loan: '/execution/loans' } as any)[t.refType] ?? `/execution/returns?open=${t.refId}`;
  return <Link to={to} className="font-mono font-semibold text-brand hover:underline" onClick={(e) => e.stopPropagation()}>{label}</Link>;
};

/** The stock trail of the central store or of one site: every receipt, issue, loan, return and count, newest first. */
export function TxnTable({ scope, projectId }: { scope: 'store' | 'site'; projectId?: string }) {
  const [q, setQ] = useState('');
  const [storeId, setStoreId] = useState('');
  const { stores } = useExecStores(scope === 'store');
  const dq = useDebounced(q);
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ['exec-txns', scope, projectId, storeId, dq, type, from, to, page],
    queryFn: () => api.get('/execution/transactions', { scope, projectId, storeId: storeId || undefined, q: dq || undefined, type: type || undefined, from: from || undefined, to: to || undefined, page, limit: 25 }),
    placeholderData: (p) => p,
  });
  const reset = (fn: () => void) => { fn(); setPage(1); };
  const types = scope === 'store' ? ['opening', 'adjustment', 'purchase_receipt', 'issued_to_site', 'return_in'] : ['receipt_from_store', 'transferred_from_site', 'borrowed_from_site', 'loan_returned_in', 'local_purchase', 'vendor_purchase', 'transferred_to_site', 'lent_to_site', 'loan_returned_out', 'return_out'];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {scope === 'store' && stores.length > 1 && <div className="w-48"><Select allowEmpty emptyLabel="All stores" placeholder="All stores" value={storeId} onChange={(v) => reset(() => setStoreId(v))} options={stores.map((s) => ({ value: s.id, label: s.name }))} /></div>}
        <div className="w-56"><Input leading={<Search />} placeholder="Search item…" value={q} onChange={(e) => reset(() => setQ(e.target.value))} /></div>
        <div className="w-52"><Select allowEmpty emptyLabel="Every kind" value={type} onChange={(v) => reset(() => setType(v))} options={types.map((t) => ({ value: t, label: TXN_LABEL[t] }))} /></div>
        <label className="flex items-center gap-2 text-sm text-muted">From<Input className="h-9 w-40" type="date" value={from} onChange={(e) => reset(() => setFrom(e.target.value))} /></label>
        <label className="flex items-center gap-2 text-sm text-muted">To<Input className="h-9 w-40" type="date" value={to} onChange={(e) => reset(() => setTo(e.target.value))} /></label>
      </div>
      <DataTable loading={isLoading} data={data?.items} page={data && { page, limit: 25, total: data.total, onChange: setPage }} empty={{ title: 'No stock movements yet', description: 'Every receipt, issue, loan, return and count shows up here.' }}
        columns={[
          { header: 'When', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="whitespace-nowrap text-muted">{fmtDateTime(getValue())}</span> },
          { header: 'Item', accessorKey: 'itemName', cell: ({ row: { original: t } }: any) => <div><p className="font-medium">{t.itemName}</p>{scope === 'store' && <p className="text-xs text-muted">{[t.storeName, t.siteName].filter(Boolean).join(' · ')}</p>}</div> },
          { header: 'Movement', accessorKey: 'type', cell: ({ row: { original: t } }: any) => <div><Badge tone={t.qtyDelta > 0 ? 'ok' : 'warn'}>{t.qtyDelta > 0 ? <ArrowDownLeft className="h-3 w-3" /> : <ArrowUpRight className="h-3 w-3" />}{TXN_LABEL[t.type] ?? t.type}</Badge>{t.counterparty && <p className="mt-0.5 text-xs text-muted">{t.qtyDelta > 0 ? 'from' : 'to'} {t.counterparty}</p>}</div> },
          { header: 'Qty', accessorKey: 'qtyDelta', meta: { className: 'text-right' }, cell: ({ row: { original: t } }: any) => <span className={cn('tabular font-semibold', t.qtyDelta > 0 ? 'text-ok' : 'text-bad')}>{t.qtyDelta > 0 ? '+' : ''}{num(t.qtyDelta)} <span className="text-xs font-normal text-muted">{t.unit}</span></span> },
          { header: 'Balance', accessorKey: 'runningQty', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular text-muted">{num(getValue())}</span> },
          { header: 'Document', accessorKey: 'refNumber', enableSorting: false, cell: ({ row: { original: t } }: any) => refLink(t) },
          { header: 'By', accessorKey: 'byName', cell: ({ row: { original: t } }: any) => <div><span>{t.byName ?? '—'}</span>{t.note && <p className="max-w-[16rem] truncate text-xs text-muted" title={t.note}>{t.note}</p>}</div> },
        ] as any} />
    </div>
  );
}
