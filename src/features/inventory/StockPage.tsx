import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Boxes, Download, Search, Truck, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Sheet } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { TransactionsTable } from './Transactions';
import { Skeleton, Stat } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { money, num } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { useToast } from '@/lib/toast';
import { GroupCategoryFilter, PlantStoreFilter } from './shared';
import { Select } from '@/components/ui/select';

function ItemSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data } = useQuery({ queryKey: ['item', id], queryFn: () => api.get(`/inventory/items/${id}`), enabled: !!id });
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()} width="max-w-3xl" title={data?.item.name ?? 'Item'} description={data ? `${data.item.sku ? `SKU ${data.item.sku} · ` : ''}per ${data.item.unit}` : undefined}>
      {!data ? <div className="p-5"><Skeleton className="h-40" /></div> : (
        <div className="space-y-6 p-5">
          <div className="grid grid-cols-3 gap-3"><Stat label="In stores" value={`${num(data.locations.reduce((a: number, l: any) => a + l.qty, 0))} ${data.item.unit}`} /><Stat label="Average cost" value={money(data.locations.reduce((a: number, l: any) => a + l.value, 0) / (data.locations.reduce((a: number, l: any) => a + l.qty, 0) || 1))} /><Stat label="Value" value={money(data.locations.reduce((a: number, l: any) => a + l.value, 0), { compact: true })} /></div>
          {data.locations.length > 1 && <div><p className="mb-2 text-sm font-semibold">By store</p><ul className="divide-y rounded-xl border text-sm">{data.locations.map((l: any) => <li key={l.locationId} className="flex items-center justify-between gap-3 px-4 py-2"><span className="font-medium">{l.name}</span><span className="tabular">{num(l.qty)} {data.item.unit} <span className="text-muted">· {money(l.value)}</span></span></li>)}</ul></div>}
          <div><p className="mb-2 text-sm font-semibold">Transactions</p><TransactionsTable itemId={id!} compact limit={15} /></div>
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
  const [low, setLow] = useState(false);
  const [page, setPage] = useState(1);
  const [pf, setPf] = useState({ plantId: '', storeId: '' });
  const [gc, setGc] = useState({ groupId: '', categoryId: '' });
  const [sel, setSel] = useState<string | null>(null);
  const [kind, setKind] = useState('');
  const { data, isLoading } = useQuery({ queryKey: ['stock', dq, low, pf, gc, kind, page], queryFn: () => api.get('/inventory/stock', { q: dq, lowOnly: low, kind: kind || undefined, groupId: gc.groupId || undefined, categoryId: gc.categoryId || undefined, plantId: pf.plantId || undefined, locationId: pf.storeId || undefined, page, limit: 40 }), placeholderData: (p) => p });
  const summary = useQuery({ queryKey: ['stock-value'], queryFn: () => api.get('/inventory/value') });
  const cols = [
    { header: 'Item', accessorKey: 'name', cell: ({ row: { original: i } }: any) => <div><p className="flex items-center gap-2 font-medium">{i.name}{i.isTool && <Badge tone="info"><Wrench className="h-3 w-3" />Tool</Badge>}</p><p className="text-xs text-muted">{i.group} › {i.category}{i.sku ? ` · ${i.sku}` : ''}</p></div> },
    { header: 'In stock', accessorKey: 'qty', cell: ({ row: { original: i } }: any) => <div className="flex items-center gap-2"><span className={cn('tabular font-semibold', i.low && 'text-bad')}>{num(i.qty)}</span><span className="text-xs text-muted">{i.unit}</span>{i.low && <Badge tone="bad"><AlertTriangle className="h-3 w-3" />Low</Badge>}</div> },
    { header: 'On its way', accessorKey: 'dispatchedNotReceived', cell: ({ row: { original: i }, getValue }: any) => i.isTool ? (i.toolsOut || i.toolsLost ? <span className="text-xs"><span className="tabular font-medium">{num(i.toolsOut)}</span> out with people{i.toolsLost ? <span className="text-bad"> · {num(i.toolsLost)} lost</span> : ''}</span> : <span className="text-muted">—</span>) : getValue() ? <Badge tone="info"><Truck className="h-3 w-3" />{num(getValue())}</Badge> : <span className="text-muted">—</span> },
    { header: 'Avg cost', accessorKey: 'avgCost', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular text-muted">{money(getValue())}</span> },
    { header: 'Value', accessorKey: 'value', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{money(getValue())}</span> },
  ];
  return (
    <>
      <PageHeader title="Stock" description="What the store holds, what is on its way to requesters and what it is worth." actions={can('reports.cost') && <Button variant="outline" onClick={async () => { try { await api.download('/reports/stock-valuation', { format: 'xlsx', q: dq.trim() || undefined, lowOnly: low || undefined, kind: kind || undefined, groupId: gc.groupId || undefined, categoryId: gc.categoryId || undefined, plantId: pf.plantId || undefined, locationId: pf.storeId || undefined, activeOnly: true }); } catch (e) { toast.error(e); } }}><Download />Valuation</Button>} />
      <Tabs defaultValue="items">
      <TabsList className="mb-4"><TabsTrigger value="items">Items</TabsTrigger><TabsTrigger value="transactions">Transactions</TabsTrigger></TabsList>
      <TabsContent value="transactions"><TransactionsTable /></TabsContent>
      <TabsContent value="items">
      <div className="mb-5 grid gap-4 sm:grid-cols-4">
        <Stat label="Store value" value={summary.data ? money(summary.data.storeValue, { compact: true }) : '–'} icon={Boxes} />
        <Stat label="Dispatched, not received" value={summary.data ? money(summary.data.dispatchedNotReceivedValue, { compact: true }) : '–'} hint={summary.data ? `${summary.data.dispatchedNotReceivedCount} hand-offs open` : undefined} tone="info" icon={Truck} />
        <Stat label="Running low" value={data?.totals.lowCount ?? '–'} tone={data?.totals.lowCount ? 'warn' : 'ok'} onClick={() => { setLow(true); setPage(1); }} hint="Click to filter" />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-[14rem] flex-1 sm:max-w-xs"><Input leading={<Search />} placeholder="Search items or SKU…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        <GroupCategoryFilter value={gc} onChange={(v) => { setGc(v); setPage(1); }} />
        <PlantStoreFilter value={pf} onChange={(v) => { setPf(v); setPage(1); }} />
        <div className="w-40"><Select allowEmpty emptyLabel="Materials & tools" value={kind} onChange={(v) => { setKind(v); setPage(1); }} options={[{ value: 'materials', label: 'Materials only' }, { value: 'tools', label: 'Tools only' }]} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={low} onChange={(e) => { setLow(e.target.checked); setPage(1); }} />Low stock only</label>
      </div>
      <DataTable columns={cols as any} data={data?.items} loading={isLoading} onRowClick={(i: any) => setSel(i.id)} page={data && { page, limit: 40, total: data.total, onChange: setPage }} empty={{ icon: Boxes, title: 'No items found', description: 'Add items under Catalog, or import them from a spreadsheet.' }} />
      </TabsContent>
      </Tabs>
      <ItemSheet id={sel} onClose={() => setSel(null)} />
    </>
  );
}
