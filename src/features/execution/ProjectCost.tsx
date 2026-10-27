import { useQuery } from '@tanstack/react-query';
import { Download, IndianRupee, PiggyBank, Receipt, Scale, ShoppingCart, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { Skeleton, Stat } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fmtDateTime, money, num } from '@/lib/format';
import { useToast } from '@/lib/toast';
import { BOQ_KIND_LABEL, COST_SOURCE_LABEL, loanNo } from './shared';

const refOf = (e: any) => {
  if (!e.refNumber) return '—';
  const to = ({ exec_request: `/execution/requests/${e.refId}`, exec_po: `/execution/pos/${e.refId}`, exec_wo: `/execution/work-orders/${e.refId}`, exec_loan: '/execution/loans', exec_return: `/execution/returns?open=${e.refId}` } as any)[e.refType];
  const label = ({ exec_request: 'SR', exec_po: 'PO', exec_wo: 'WO', exec_loan: 'LN', exec_return: 'RT' } as any)[e.refType] ?? '#';
  const text = `${label}-${String(e.refNumber).padStart(4, '0')}`;
  return to ? <Link className="font-mono text-brand hover:underline" to={to}>{text}</Link> : <span className="font-mono">{text}</span>;
};

function Ledger({ projectId }: { projectId: string }) {
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');
  const { data, isLoading } = useQuery({ queryKey: ['exec-cost-entries', projectId, page, category], queryFn: () => api.get(`/execution/sites/${projectId}/cost/entries`, { page, limit: 25, category: category || undefined }), placeholderData: (p) => p });
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between"><p className="text-sm font-semibold">Cost ledger</p><div className="w-44"><Select allowEmpty emptyLabel="Every category" value={category} onChange={(v) => { setCategory(v); setPage(1); }} options={Object.entries(BOQ_KIND_LABEL).map(([value, label]) => ({ value, label }))} /></div></div>
      <DataTable loading={isLoading} data={data?.items} dense page={data && { page, limit: 25, total: data.total, onChange: setPage }} empty={{ title: 'No cost booked yet', description: 'Cost is booked when material is received at the site and when work-order progress is recorded.' }}
        columns={[
          { header: 'When', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="whitespace-nowrap text-muted">{fmtDateTime(getValue())}</span> },
          { header: 'What', accessorKey: 'description', cell: ({ row: { original: e } }: any) => <div><p className="font-medium">{e.description}</p><p className="text-xs text-muted">{COST_SOURCE_LABEL[e.source] ?? e.source}{e.counterparty ? ` · ${e.counterparty}` : ''}</p></div> },
          { header: 'Qty', accessorKey: 'qty', meta: { className: 'text-right' }, cell: ({ row: { original: e } }: any) => <span className="tabular">{e.qty ? num(e.qty) : '—'}</span> },
          { header: 'Unit cost', accessorKey: 'unitCost', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular text-muted">{getValue() ? money(getValue()) : '—'}</span> },
          { header: 'Amount', accessorKey: 'amount', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className={cn('tabular font-semibold', getValue() < 0 && 'text-ok')}>{money(getValue())}</span> },
          { header: 'Document', accessorKey: 'refNumber', enableSorting: false, cell: ({ row: { original: e } }: any) => refOf(e) },
        ] as any} />
    </div>
  );
}

/** Budget, BOQ, real cost (booked on receipt), committed (ordered / contracted, not yet delivered) and loans of one project. */
export function CostTab({ projectId }: { projectId: string }) {
  const { data: c } = useQuery({ queryKey: ['exec-cost', projectId], queryFn: () => api.get<any>(`/execution/sites/${projectId}/cost`) });
  if (!c) return <Skeleton className="h-48" />;
  const over = c.remainingBudget < 0;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Execution budget" value={money(c.budget.execution)} icon={PiggyBank} hint={c.boq ? `BOQ v${c.boq.version}: ${money(c.boq.totalAmount)}` : 'No approved BOQ'} />
        <Stat label="Real cost so far" value={money(c.actual.total)} icon={IndianRupee} tone="info" hint="Booked when received at site / work done" />
        <Stat label="Committed" value={money(c.committed.total)} icon={ShoppingCart} tone="warn" hint={`POs ${money(c.committed.purchaseOrders)} · work orders ${money(c.committed.workOrders)}`} />
        <Stat label="Forecast" value={money(c.forecast)} icon={TrendingUp} hint="Real + committed" />
        <Stat label="Budget left" value={money(c.remainingBudget)} icon={Scale} tone={over ? 'bad' : 'ok'} hint={over ? 'Over budget' : 'After real and committed cost'} />
        <Stat label="Loans" value={money(c.loans.borrowedValue)} icon={Receipt} hint={`Borrowed and held here · lent out ${money(c.loans.lentValue)}`} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5"><p className="mb-3 text-sm font-semibold">Real cost by category</p>
          {!Object.keys(c.actual.byCategory).length ? <p className="text-sm text-muted">Nothing booked yet.</p> : <ul className="space-y-2 text-sm">{Object.entries(c.actual.byCategory).map(([k, v]: any) => <li key={k} className="flex justify-between"><span>{BOQ_KIND_LABEL[k] ?? k}</span><span className="tabular font-medium">{money(v)}</span></li>)}</ul>}
        </Card>
        <Card className="p-5"><p className="mb-3 text-sm font-semibold">Real cost by source</p>
          {!Object.keys(c.actual.bySource).length ? <p className="text-sm text-muted">Nothing booked yet.</p> : <ul className="space-y-2 text-sm">{Object.entries(c.actual.bySource).map(([k, v]: any) => <li key={k} className="flex justify-between"><span>{COST_SOURCE_LABEL[k] ?? k}</span><span className={cn('tabular font-medium', v < 0 && 'text-ok')}>{money(v)}</span></li>)}</ul>}
        </Card>
      </div>
      {(c.loans.borrowed.length > 0 || c.loans.lent.length > 0) && (
        <Card className="p-5"><p className="mb-3 text-sm font-semibold">Loans not yet returned</p>
          <ul className="divide-y text-sm">
            {c.loans.borrowed.map((l: any) => <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2"><span><Badge tone="info">Borrowed</Badge> {l.item} from {l.from} <span className="font-mono text-xs text-muted">{loanNo(l.number)}</span></span><span className="tabular">{num(l.outstanding)} {l.unit} · {money(l.value)}</span></li>)}
            {c.loans.lent.map((l: any) => <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2"><span><Badge tone="warn">Lent</Badge> {l.item} to {l.to} <span className="font-mono text-xs text-muted">{loanNo(l.number)}</span></span><span className="tabular">{num(l.outstanding)} {l.unit} · {money(l.value)}</span></li>)}
          </ul>
        </Card>
      )}
      <div className="space-y-3">
        <p className="text-sm font-semibold">BOQ against real and committed cost</p>
        <DataTable data={c.lines} dense empty={{ title: 'No approved BOQ' }}
          columns={[
            { header: 'Line', accessorKey: 'description', cell: ({ row: { original: l } }: any) => <div><p className="font-medium">{l.description}</p><p className="text-xs text-muted">{BOQ_KIND_LABEL[l.kind]} · {num(l.boqQty)} {l.unit} @ {money(l.boqRate)}</p></div> },
            { header: 'BOQ', accessorKey: 'boqAmount', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{money(getValue())}</span> },
            { header: 'Real', accessorKey: 'actualAmount', meta: { className: 'text-right' }, cell: ({ row: { original: l } }: any) => <span className="tabular">{money(l.actualAmount)}{l.actualQty !== undefined && <span className="block text-xs text-muted">{num(l.actualQty)} {l.unit}</span>}</span> },
            { header: 'Committed', accessorKey: 'committed', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular text-muted">{money(getValue())}</span> },
            { header: 'Forecast', accessorKey: 'forecast', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{money(getValue())}</span> },
            { header: 'Variance', accessorKey: 'variance', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className={cn('tabular font-semibold', getValue() < 0 ? 'text-bad' : 'text-ok')}>{money(getValue())}</span> },
          ] as any} />
        {(c.outsideBoq.materials.length > 0 || c.outsideBoq.workOrders.contracted > 0) && (
          <Card className="p-4 text-sm"><p className="mb-2 font-semibold text-warn">Outside the BOQ</p>
            <ul className="space-y-1">{c.outsideBoq.materials.map((m: any) => <li key={m.itemId} className="flex justify-between"><span>{m.name} · {num(m.qty)} {m.unit}</span><span className="tabular">{money(m.amount)}</span></li>)}
              {c.outsideBoq.workOrders.contracted > 0 && <li className="flex justify-between"><span>Work orders not tied to a BOQ line (contracted {money(c.outsideBoq.workOrders.contracted)})</span><span className="tabular">{money(c.outsideBoq.workOrders.executed)}</span></li>}</ul>
          </Card>
        )}
      </div>
      <Ledger projectId={projectId} />
    </div>
  );
}

const IN_COLS: Array<[string, string]> = [['fromStore', 'From store'], ['fromSites', 'From sites'], ['borrowed', 'Borrowed'], ['loanReturnedIn', 'Loans back'], ['localPurchase', 'Local'], ['vendorPurchase', 'Vendor POs']];
const OUT_COLS: Array<[string, string]> = [['returned', 'Returned'], ['toSites', 'To sites'], ['lent', 'Lent'], ['loanReturnedOut', 'Loans sent back']];

/** Material reconciliation: BOQ, every way material came in and went out, loans, what the site holds, what is pending, what is left. */
export function ReconciliationTab({ projectId, costs }: { projectId: string; costs: boolean }) {
  const toast = useToast();
  const { data } = useQuery({ queryKey: ['exec-recon', projectId], queryFn: () => api.get<any>(`/execution/sites/${projectId}/reconciliation`) });
  if (!data) return <Skeleton className="h-48" />;
  const q = (v?: number) => <span className={cn('tabular', !v && 'text-subtle')}>{v ? num(v) : '0'}</span>;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between"><p className="text-sm text-muted">{data.boqVersion ? `Against BOQ version ${data.boqVersion}` : 'No approved BOQ'} · held = in − out; remaining = BOQ − held − pending</p>
        <Button variant="outline" size="sm" onClick={() => api.download(`/execution/sites/${projectId}/reconciliation`, { format: 'xlsx' }, 'reconciliation.xlsx').catch((e) => toast.error(e))}><Download />Excel</Button></div>
      <DataTable data={data.rows} dense empty={{ title: 'No material yet' }}
        columns={[
          { header: 'Item', accessorKey: 'name', cell: ({ row: { original: r } }: any) => <div><p className="font-medium">{r.name}</p><p className="text-xs text-muted">{r.unit}{!r.inBoq && <span className="ml-1 text-warn">· not in BOQ</span>}</p></div> },
          { header: 'BOQ', accessorKey: 'boqQty', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{num(getValue())}</span> },
          ...IN_COLS.map(([k, label]) => ({ header: label, id: `in-${k}`, meta: { className: 'text-right' }, cell: ({ row: { original: r } }: any) => q(r.in[k]) })),
          ...OUT_COLS.map(([k, label]) => ({ header: label, id: `out-${k}`, meta: { className: 'text-right' }, cell: ({ row: { original: r } }: any) => q(r.out[k]) })),
          { header: 'Held', accessorKey: 'held', meta: { className: 'text-right' }, cell: ({ row: { original: r } }: any) => <span className="tabular font-semibold">{num(r.held)}{(r.loanedIn > 0 || r.loanedOut > 0) && <span className="block text-xs font-normal text-muted">{r.loanedIn > 0 ? `${num(r.loanedIn)} on loan` : ''}{r.loanedOut > 0 ? ` ${num(r.loanedOut)} lent` : ''}</span>}</span> },
          { header: 'Pending', accessorKey: 'pending', meta: { className: 'text-right' }, cell: ({ getValue }: any) => q(getValue()) },
          { header: 'Remaining', accessorKey: 'remaining', meta: { className: 'text-right' }, cell: ({ row: { original: r } }: any) => <span className={cn('tabular font-semibold', r.remaining < 0 ? 'text-bad' : '')}>{r.inBoq ? num(r.remaining) : '—'}</span> },
          ...(costs ? [{ header: 'Real cost', accessorKey: 'actualAmount', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{money(getValue())}</span> }] : []),
        ] as any} />
    </div>
  );
}
