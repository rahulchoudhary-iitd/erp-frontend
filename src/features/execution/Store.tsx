import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Plus, Scale, Upload, Warehouse } from 'lucide-react';
import { useRef, useState } from 'react';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { PageHeader, Stat } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { downloadCsv, readTable, toObjects } from '@/lib/csv';
import { money, num } from '@/lib/format';
import { idOf } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { cn } from '@/lib/cn';
import { type ExecItem, TxnTable, useExecItems, useExecVendors } from './shared';

function ItemModal({ item, onClose }: { item: Partial<ExecItem> | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const isNew = !item?.id;
  const [f, setF] = useState<any>({ name: item?.name ?? '', unit: item?.unit ?? '', group: item?.group ?? '', storeQty: '', openingRate: '', reorderLevel: item?.reorderLevel ?? '' });
  const m = useMutation({
    mutationFn: () => isNew ? api.post('/execution/items', { name: f.name, unit: f.unit, group: f.group || undefined, storeQty: f.storeQty === '' ? undefined : +f.storeQty, openingRate: f.openingRate === '' ? undefined : +f.openingRate, reorderLevel: f.reorderLevel === '' ? undefined : +f.reorderLevel }) : api.patch(`/execution/items/${item!.id}`, { name: f.name, unit: f.unit, group: f.group, reorderLevel: f.reorderLevel === '' ? null : +f.reorderLevel }),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['exec-items'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!item} onOpenChange={(o) => !o && onClose()} title={isNew ? 'New item' : 'Edit item'} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.name || !f.unit} onClick={() => m.mutate()}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Unit" required hint="bag, ton, nos…"><Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
        <Field label="Group"><Input value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })} /></Field>
        {isNew && <Field label="Opening store quantity"><Input type="number" min="0" step="any" value={f.storeQty} onChange={(e) => setF({ ...f, storeQty: e.target.value })} /></Field>}
        {isNew && <Field label="Opening rate" hint="Cost per unit of the opening stock"><Input type="number" min="0" step="any" value={f.openingRate} onChange={(e) => setF({ ...f, openingRate: e.target.value })} /></Field>}
        <Field label="Reorder level" hint="Flag as low at or below this"><Input type="number" min="0" step="any" value={f.reorderLevel} onChange={(e) => setF({ ...f, reorderLevel: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function AdjustModal({ item, onClose }: { item: ExecItem | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState({ delta: '', reason: '', rate: '' });
  const m = useMutation({ mutationFn: () => api.post(`/execution/items/${item!.id}/adjust`, { delta: +f.delta, reason: f.reason, rate: +f.delta > 0 && f.rate !== '' ? +f.rate : undefined }), onSuccess: () => { toast.success('Store updated'); qc.invalidateQueries({ queryKey: ['exec-items'] }); setF({ delta: '', reason: '', rate: '' }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={!!item} onOpenChange={(o) => !o && onClose()} size="sm" title={`Count ${item?.name ?? ''}`} description={item ? `${num(item.storeQty)} ${item.unit} in the store now` : undefined}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!+f.delta || !f.reason.trim()} onClick={() => m.mutate()}>Apply</Button></>}>
      <div className="space-y-4"><Field label="Change" hint="Positive adds, negative removes"><Input type="number" step="any" value={f.delta} onChange={(e) => setF({ ...f, delta: e.target.value })} /></Field>{+f.delta > 0 && <Field label="Rate of the stock added" hint={item?.avgCost !== undefined ? `Empty = current average (${num(item.avgCost)})` : 'Empty = current average'}><Input type="number" min="0" step="any" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></Field>}<Field label="Reason" required><Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Damaged in rain" /></Field></div>
    </Modal>
  );
}

const DEMO = [
  ['Name', 'Unit', 'Group', 'Qty', 'Rate'],
  ['Cement 50kg bag', 'bag', 'Civil', '200', '380'],
  ['TMT bar 12mm', 'kg', 'Civil', '1500', '62'],
  ['River sand', 'cft', 'Civil', '800', '55'],
  ['Wall putty 20kg', 'bag', 'Finishing', '60', '720'],
  ['Emulsion paint 20L', 'bucket', 'Finishing', '25', '4200'],
  ['PVC pipe 1 inch', 'pcs', 'Plumbing', '', ''],
];

function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const ref = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<any[]>([]);
  const m = useMutation({ mutationFn: () => api.post('/execution/items/import', { rows }), onSuccess: (r: any) => { toast.success(`${r.created} created, ${r.skipped} skipped`); setRows([]); qc.invalidateQueries({ queryKey: ['exec-items'] }); onClose(); }, onError: (e) => toast.error(e) });
  const pick = async (file?: File) => { if (!file) return; try { setRows(toObjects(await readTable(file), { name: ['name', 'item'], unit: ['unit', 'uom'], group: ['group', 'category'], qty: ['qty', 'quantity', 'stock'], rate: ['rate', 'price', 'cost'] }).filter((r) => r.name && r.unit).map((r) => ({ ...r, qty: r.qty ? +r.qty : undefined, rate: r.rate ? +r.rate : undefined }))); } catch (e) { toast.error(e); } };
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Import items" description="CSV or Excel with columns Name, Unit, Group, Qty and Rate (the last three optional; rate is the cost per unit of the opening qty). Existing names are skipped." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!rows.length} onClick={() => m.mutate()}>Import {rows.length || ''}</Button></>}>
      <input ref={ref} hidden type="file" accept=".csv,.xlsx,.xls" onChange={(e) => pick(e.target.files?.[0])} /><Button variant="outline" onClick={() => ref.current?.click()}><Upload />Choose file</Button> <Button variant="ghost" onClick={() => downloadCsv('execution-items-demo.csv', DEMO)}><Download />Download demo file</Button>{!!rows.length && <p className="mt-3 text-sm text-muted">{rows.length} items ready.</p>}
    </Modal>
  );
}

function VendorsTab() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data } = useExecVendors();
  const [edit, setEdit] = useState<any | null>(null);
  const body = () => ({ name: edit.name, ...Object.fromEntries(['phone', 'email', 'gstin', 'pan', 'address'].map((k) => [k, edit[k] || undefined])), contractor: !!edit.contractor });
  const m = useMutation({ mutationFn: () => edit.id ? api.put(`/execution/vendors/${edit.id}`, { ...body(), active: edit.active !== false }) : api.post('/execution/vendors', body()), onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['exec-vendors'] }); setEdit(null); }, onError: (e) => toast.error(e) });
  const manage = can('execution.catalog', 'execution.procure');
  return (
    <div className="space-y-3">
      {manage && <div className="flex justify-end"><Button onClick={() => setEdit({ name: '', phone: '' })}><Plus />New vendor</Button></div>}
      <DataTable data={data ?? []} onRowClick={manage ? (v: any) => setEdit({ ...v, id: idOf(v) }) : undefined} empty={{ title: 'No vendors yet' }}
        columns={[{ header: 'Vendor', accessorKey: 'name', cell: ({ row: { original: v } }: any) => <div><p className="font-medium">{v.name}</p>{v.contractor && <Badge tone="info">Contractor</Badge>}</div> }, { header: 'Phone', accessorKey: 'phone', cell: ({ getValue }: any) => <span className="text-muted">{getValue() ?? '—'}</span> }, { header: 'GSTIN', accessorKey: 'gstin', cell: ({ getValue }: any) => <span className="font-mono text-xs text-muted">{getValue() ?? '—'}</span> }, { header: 'Status', accessorKey: 'active', cell: ({ getValue }: any) => <StatusBadge status={getValue() ? 'active' : 'disabled'} label={getValue() ? 'Active' : 'Inactive'} /> }] as any} />
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? 'Edit vendor' : 'New vendor'} footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={m.isPending} disabled={!edit?.name} onClick={() => m.mutate()}>Save</Button></>}>
        {edit && <div className="space-y-4">
          <Field label="Name" required><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone"><Input value={edit.phone ?? ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            <Field label="Email"><Input type="email" value={edit.email ?? ''} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
            <Field label="GSTIN"><Input value={edit.gstin ?? ''} onChange={(e) => setEdit({ ...edit, gstin: e.target.value.toUpperCase() })} /></Field>
            <Field label="PAN"><Input value={edit.pan ?? ''} onChange={(e) => setEdit({ ...edit, pan: e.target.value.toUpperCase() })} /></Field>
          </div>
          <Field label="Address"><Input value={edit.address ?? ''} onChange={(e) => setEdit({ ...edit, address: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!edit.contractor} onChange={(e) => setEdit({ ...edit, contractor: e.target.checked })} />Contractor - can be given work orders</label>
          {edit.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />Active</label>}
        </div>}
      </Modal>
    </div>
  );
}

export default function StorePage() {
  const { can } = useAuth();
  const [q, setQ] = useState('');
  const [low, setLow] = useState(false);
  const [edit, setEdit] = useState<Partial<ExecItem> | null>(null);
  const [adjust, setAdjust] = useState<ExecItem | null>(null);
  const [importing, setImporting] = useState(false);
  const { data, isLoading } = useExecItems(true);
  const rows = (data ?? []).filter((i) => i.name.toLowerCase().includes(q.toLowerCase()) && (!low || i.low));
  const lowCount = (data ?? []).filter((i) => i.low && i.active).length;
  return (
    <>
      <PageHeader title="Central store" description="Quantities held in the main store. Sites draw from here." actions={can('execution.catalog') && <><Button variant="outline" onClick={() => setImporting(true)}><Upload />Import</Button><Button onClick={() => setEdit({})}><Plus />New item</Button></>} />
      <Tabs defaultValue="items">
        <TabsList><TabsTrigger value="items">Items</TabsTrigger><TabsTrigger value="txns">Transactions</TabsTrigger><TabsTrigger value="vendors">Vendors</TabsTrigger></TabsList>
        <TabsContent value="items">
          <div className="mb-4 grid gap-4 sm:grid-cols-3"><Stat label="Items" value={data?.filter((i) => i.active).length ?? '–'} icon={Warehouse} /><Stat label="Running low" value={lowCount} tone={lowCount ? 'warn' : 'ok'} onClick={() => setLow(true)} hint="Click to filter" />{can('execution.view_costs') && <Stat label="Store value" value={money((data ?? []).reduce((a, i) => a + (i.storeValue ?? 0), 0))} hint="At weighted average cost" />}</div>
          <div className="mb-3 flex flex-wrap items-center gap-3"><div className="w-64"><Input placeholder="Search items…" value={q} onChange={(e) => setQ(e.target.value)} /></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={low} onChange={(e) => setLow(e.target.checked)} />Low only</label></div>
          <DataTable loading={isLoading} data={rows} empty={{ icon: Warehouse, title: 'No items', description: 'Add items or import a spreadsheet.' }}
            columns={[
              { header: 'Item', accessorKey: 'name', cell: ({ row: { original: i } }: any) => <div><p className={cn('font-medium', !i.active && 'text-muted line-through')}>{i.name}</p><p className="text-xs text-muted">{i.group}</p></div> },
              { header: 'In store', accessorKey: 'storeQty', cell: ({ row: { original: i } }: any) => <span className="flex items-center gap-2"><span className={cn('tabular font-semibold', i.low && 'text-bad')}>{num(i.storeQty)}</span><span className="text-xs text-muted">{i.unit}</span>{i.low && <Badge tone="bad">Low</Badge>}</span> },
              ...(can('execution.view_costs') ? [
                { header: 'Avg cost', accessorKey: 'avgCost', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular text-muted">{money(getValue())}</span> },
                { header: 'Value', accessorKey: 'storeValue', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{money(getValue())}</span> },
              ] : []),
              { header: 'Reorder at', accessorKey: 'reorderLevel', cell: ({ getValue }: any) => <span className="text-muted tabular">{getValue() ?? '—'}</span> },
              { id: 'a', header: '', enableSorting: false, cell: ({ row: { original: i } }: any) => <div className="flex justify-end gap-1">{can('execution.store') && <Button size="sm" variant="ghost" onClick={() => setAdjust(i)}><Scale />Count</Button>}{can('execution.catalog') && <Button size="sm" variant="ghost" onClick={() => setEdit(i)}>Edit</Button>}</div> },
            ] as any} />
        </TabsContent>
        <TabsContent value="txns"><TxnTable scope="store" /></TabsContent>
        <TabsContent value="vendors"><VendorsTab /></TabsContent>
      </Tabs>
      {edit && <ItemModal key={edit.id ?? 'new'} item={edit} onClose={() => setEdit(null)} />}
      <AdjustModal item={adjust} onClose={() => setAdjust(null)} />
      <ImportModal open={importing} onClose={() => setImporting(false)} />
    </>
  );
}
