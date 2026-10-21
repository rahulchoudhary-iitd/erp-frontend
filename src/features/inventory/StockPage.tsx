import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Boxes, Download, Search } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { Sheet } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton, Stat } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { fmtDateTime, money, num, titleCase } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { useLocations } from '@/lib/queries';
import { useToast } from '@/lib/toast';

function ItemSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data } = useQuery({ queryKey: ['item', id], queryFn: () => api.get(`/inventory/items/${id}`), enabled: !!id });
  const ledger = useQuery({ queryKey: ['ledger', id], queryFn: () => api.get('/inventory/ledger', { itemId: id, limit: 40 }), enabled: !!id });
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()} width="max-w-xl" title={data?.item.name ?? 'Item'} description={data ? `${data.item.sku ? `SKU ${data.item.sku} · ` : ''}per ${data.item.unit}` : undefined}>
      {!data ? <div className="p-5"><Skeleton className="h-40" /></div> : (
        <div className="space-y-6 p-5">
          <div><p className="mb-2 text-sm font-semibold">Where it is</p>
            {!data.locations.length ? <p className="text-sm text-muted">Not in stock anywhere.</p> : <ul className="divide-y rounded-xl border">{data.locations.map((l: any) => <li key={l.locationId} className="flex items-center gap-3 px-4 py-3 text-sm"><span className="flex-1 font-medium">{l.name}</span><Badge tone="outline">{l.kind}</Badge><span className="w-24 text-right tabular">{num(l.qty)} {data.item.unit}</span><span className="w-24 text-right tabular text-muted">{money(l.value)}</span></li>)}</ul>}</div>
          <div><p className="mb-2 text-sm font-semibold">Recent movements</p>
            <ul className="divide-y rounded-xl border">{ledger.data?.items.map((e: any) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-2.5 text-sm"><span className={cn('flex h-7 w-7 items-center justify-center rounded-lg', e.qtyDelta > 0 ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad')}>{e.qtyDelta > 0 ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}</span><div className="min-w-0 flex-1"><p className="font-medium">{titleCase(e.type)} <span className="font-normal text-muted">· {e.locationName}</span></p><p className="truncate text-xs text-muted">{fmtDateTime(e.createdAt)}{e.note ? ` · ${e.note}` : ''}</p></div><div className="text-right"><p className={cn('tabular font-medium', e.qtyDelta > 0 ? 'text-ok' : 'text-bad')}>{e.qtyDelta > 0 ? '+' : ''}{num(e.qtyDelta)}</p><p className="text-xs text-muted tabular">@ {money(e.unitCost)}</p></div></li>
            ))}{!ledger.data?.items.length && <li className="p-4 text-sm text-muted">No movements yet.</li>}</ul></div>
        </div>
      )}
    </Sheet>
  );
}

export default function StockPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [loc, setLoc] = useState('');
  const [low, setLow] = useState(false);
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<string | null>(null);
  const { options } = useLocations();
  const { data, isLoading } = useQuery({ queryKey: ['stock', dq, loc, low, page], queryFn: () => api.get('/inventory/stock', { q: dq, locationId: loc, lowOnly: low, page, limit: 40 }), placeholderData: (p) => p });
  const cols = [
    { header: 'Item', accessorKey: 'name', cell: ({ row: { original: i } }: any) => <div><p className="font-medium">{i.name}</p><p className="text-xs text-muted">{i.group} › {i.category}{i.sku ? ` · ${i.sku}` : ''}</p></div> },
    { header: 'In stock', accessorKey: 'qty', cell: ({ row: { original: i } }: any) => <div className="flex items-center gap-2"><span className={cn('tabular font-semibold', i.low && 'text-bad')}>{num(i.qty)}</span><span className="text-xs text-muted">{i.unit}</span>{i.low && <Badge tone="bad"><AlertTriangle className="h-3 w-3" />Low</Badge>}</div> },
    { header: 'Where', accessorKey: 'locations', enableSorting: false, cell: ({ getValue }: any) => <div className="flex flex-wrap gap-1.5">{getValue().slice(0, 3).map((l: any) => <Badge key={l.locationId} tone="outline">{l.name}: {num(l.qty)}</Badge>)}{getValue().length > 3 && <Badge>+{getValue().length - 3}</Badge>}</div> },
    { header: 'Avg cost', accessorKey: 'avgCost', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular text-muted">{money(getValue())}</span> },
    { header: 'Value', accessorKey: 'value', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{money(getValue())}</span> },
  ];
  return (
    <>
      <PageHeader title="Stock" description="What you have, where it is and what it is worth." actions={can('reports.cost') && <Button variant="outline" onClick={async () => { try { await api.download('/reports/stock-valuation', { format: 'xlsx' }); } catch (e) { toast.error(e); } }}><Download />Valuation</Button>} />
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Stat label="Stock value" value={data ? money(data.totals.value, { compact: true }) : '–'} icon={Boxes} />
        <Stat label="Items" value={data?.total ?? '–'} tone="info" />
        <Stat label="Running low" value={data?.totals.lowCount ?? '–'} tone={data?.totals.lowCount ? 'warn' : 'ok'} onClick={() => { setLow(true); setPage(1); }} hint="Click to filter" />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-[14rem] flex-1 sm:max-w-xs"><Input leading={<Search />} placeholder="Search items or SKU…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        <div className="w-52"><Select allowEmpty emptyLabel="All locations" placeholder="All locations" value={loc} onChange={(v) => { setLoc(v); setPage(1); }} options={options} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={low} onChange={(e) => { setLow(e.target.checked); setPage(1); }} />Low stock only</label>
      </div>
      <DataTable columns={cols as any} data={data?.items} loading={isLoading} onRowClick={(i: any) => setSel(i.id)} page={data && { page, limit: 40, total: data.total, onChange: setPage }} empty={{ icon: Boxes, title: 'No items found', description: 'Add items under Catalog & locations, or import them from a spreadsheet.' }} />
      <ItemSheet id={sel} onClose={() => setSel(null)} />
      <span hidden>{String(Card)}</span>
    </>
  );
}
