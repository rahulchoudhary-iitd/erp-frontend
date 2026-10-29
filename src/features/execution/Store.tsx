import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Pencil, Plus, Scale, Store as StoreIcon, Upload, Warehouse } from 'lucide-react';
import { useRef, useState } from 'react';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { Select } from '@/components/ui/select';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { Avatar, PageHeader, Stat } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import OpeningBalances, { openingLines, type OpeningInput } from '@/components/OpeningBalances';
import StockUploadModal from '@/components/StockUploadModal';
import { downloadCsv, ignoredColumns, readTable, storeColumns, toCatalogRows } from '@/lib/csv';
import { money, num } from '@/lib/format';
import { idOf } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { cn } from '@/lib/cn';
import { type ExecItem, TxnTable, useExecItems, useExecStores, useExecVendors } from './shared';

function ItemModal({ item, onClose }: { item: Partial<ExecItem> | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const isNew = !item?.id;
  const { stores: execStores } = useExecStores(isNew);
  const [opening, setOpening] = useState<OpeningInput>({});
  const ob = openingLines(opening);
  const [f, setF] = useState<any>({ name: item?.name ?? '', unit: item?.unit ?? '', group: item?.group ?? '', reorderLevel: item?.reorderLevel ?? '' });
  const m = useMutation({
    mutationFn: () => isNew ? api.post('/execution/items', { name: f.name, unit: f.unit, group: f.group || undefined, openings: ob.lines.length ? ob.lines.map((l) => ({ storeId: l.storeId, qty: l.qty, rate: l.cost })) : undefined, reorderLevel: f.reorderLevel === '' ? undefined : +f.reorderLevel }) : api.patch(`/execution/items/${item!.id}`, { name: f.name, unit: f.unit, group: f.group, reorderLevel: f.reorderLevel === '' ? null : +f.reorderLevel }),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['exec-items'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!item} onOpenChange={(o) => !o && onClose()} title={isNew ? 'New item' : 'Edit item'} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.name || !f.unit || ob.invalid} onClick={() => m.mutate()}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Unit" required hint="bag, ton, nos…"><Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
        <Field label="Group"><Input value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })} /></Field>
        {isNew && <OpeningBalances stores={execStores.filter((x: any) => x.canChangeStock).map((x: any) => ({ id: x.id, name: x.name }))} hidden={execStores.filter((x: any) => !x.canChangeStock).length} value={opening} onChange={setOpening} costLabel="Rate" />}
        <Field label="Reorder level" hint="Flag as low at or below this"><Input type="number" min="0" step="any" value={f.reorderLevel} onChange={(e) => setF({ ...f, reorderLevel: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function AdjustModal({ item, onClose }: { item: ExecItem | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { stores } = useExecStores();
  const mine = stores.filter((x: any) => x.canChangeStock);
  const [f, setF] = useState({ delta: '', reason: '', rate: '', storeId: '' });
  const storeId = f.storeId || mine[0]?.id || '';
  const held = item?.stores?.find((x) => x.storeId === storeId)?.qty ?? 0;
  const m = useMutation({ mutationFn: () => api.post(`/execution/items/${item!.id}/adjust`, { delta: +f.delta, reason: f.reason, storeId: storeId || undefined, rate: +f.delta > 0 && f.rate !== '' ? +f.rate : undefined }), onSuccess: () => { toast.success('Store updated'); qc.invalidateQueries({ queryKey: ['exec-items'] }); setF({ delta: '', reason: '', rate: '', storeId: '' }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={!!item} onOpenChange={(o) => !o && onClose()} size="sm" title={`Count ${item?.name ?? ''}`} description={item ? `${num(held)} ${item.unit} in ${stores.find((x) => x.id === storeId)?.name ?? 'the store'} now` : undefined}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!+f.delta || !f.reason.trim()} onClick={() => m.mutate()}>Apply</Button></>}>
      <div className="space-y-4">{mine.length > 1 && <Field label="Store" hint="Only the stores you manage"><Select value={storeId} onChange={(v) => setF({ ...f, storeId: v })} options={mine.map((x) => ({ value: x.id, label: x.name }))} /></Field>}<Field label="Change" hint="Positive adds, negative removes"><Input type="number" step="any" value={f.delta} onChange={(e) => setF({ ...f, delta: e.target.value })} /></Field>{+f.delta > 0 && <Field label="Rate of the stock added" hint={item?.avgCost !== undefined ? `Empty = current average (${num(item.avgCost)})` : 'Empty = current average'}><Input type="number" min="0" step="any" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></Field>}<Field label="Reason" required><Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Damaged in rain" /></Field></div>
    </Modal>
  );
}

/** A sample sheet built from the company's own stores: one Qty / Rate pair per store, filled for some rows and left empty for others. */
function buildDemo(storeNames: string[]) {
  const stores = storeNames.length ? storeNames : ['Central store'];
  const head = ['Name', 'Unit', 'Group', ...stores.flatMap((s) => [`Qty (${s})`, `Rate (${s})`])];
  const items: Array<[string, string, string, Array<[string, string]>]> = [
    ['Cement 50kg bag', 'bag', 'Civil', [['200', '380'], ['80', '385'], ['', '']]],
    ['TMT bar 12mm', 'kg', 'Civil', [['1500', '62'], ['', ''], ['400', '63']]],
    ['River sand', 'cft', 'Civil', [['800', '55'], ['300', '56'], ['', '']]],
    ['Wall putty 20kg', 'bag', 'Finishing', [['60', '720'], ['', ''], ['', '']]],
    ['Emulsion paint 20L', 'bucket', 'Finishing', [['25', '4200'], ['10', '4250'], ['', '']]],
    ['PVC pipe 1 inch', 'pcs', 'Plumbing', [['', ''], ['', ''], ['', '']]],
  ];
  return [head, ...items.map(([n, u, g, q]) => [n, u, g, ...stores.flatMap((_, i) => q[i % q.length] ?? ['', ''])])];
}

const ALIASES = { name: ['name', 'item'], unit: ['unit', 'uom'], group: ['group', 'category'], qty: ['qty', 'quantity', 'stock'], rate: ['rate', 'price', 'cost'], store: ['store', 'location'] };

/** Import in two steps: the sheet is checked on the server and previewed (nothing saved); it is imported only when every row is correct. */
function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const ref = useRef<HTMLInputElement>(null);
  const { stores } = useExecStores();
  const storeNames = stores.map((x: any) => x.name as string);
  const [rows, setRows] = useState<any[]>([]);
  const [ignored, setIgnored] = useState<string[]>([]);
  const [file, setFile] = useState('');
  const [plan, setPlan] = useState<any | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const reset = () => { setRows([]); setPlan(null); setFile(''); setIgnored([]); };
  const check = useMutation({ mutationFn: ({ rows: r, skipped }: { rows: any[]; skipped: string[] }) => api.post('/execution/items/import', { rows: r, preview: true, ignoredColumns: skipped }), onSuccess: (p: any) => { setPlan(p); setOnlyProblems(!p.ok); }, onError: (e) => toast.error(e) });
  const save = useMutation({
    mutationFn: () => api.post('/execution/items/import', { rows, ignoredColumns: ignored }),
    onSuccess: (r: any) => { toast.success(`Imported ${r.created} item${r.created === 1 ? '' : 's'}`, `${r.openings} with opening stock worth ${money(r.stockValue)}`); reset(); qc.invalidateQueries({ queryKey: ['exec-items'] }); qc.invalidateQueries({ queryKey: ['exec-stores'] }); onClose(); },
    onError: (e: any) => { if (e?.data?.preview) { setPlan(e.data.preview); setOnlyProblems(true); } toast.error(e); },
  });
  // "1,200" / "₹ 85" -> 1200 / 85; anything else is sent as written so the check can point at it
  const toNum = (v?: string) => { const t = (v ?? '').replace(/[₹$,\s]/g, ''); if (!t) return undefined; const n = Number(t); return Number.isFinite(n) ? n : v; };
  const pick = async (f?: File) => {
    if (!f) return;
    setPlan(null);
    try {
      const table = await readTable(f);
      const cols = storeColumns(table, ['qty', 'quantity', 'opening qty', 'stock'], ['rate', 'price', 'cost', 'unit cost']);
      const skipped = ignoredColumns(table, ALIASES, cols);
      setIgnored(skipped);
      const objs = toCatalogRows(table, ALIASES, cols).filter((r) => Object.values(r).some((v) => String(v ?? '').trim()));
      if (!objs.length) return toast.warn('No rows found in that file', 'The first row must be the header, with at least Name and Unit columns.');
      const parsed = objs.map((r) => ({ ...r, qty: toNum(r.qty), rate: toNum(r.rate), stores: r.stores.map((x) => ({ store: x.store, qty: toNum(x.qty), rate: toNum(x.cost) })) }));
      setRows(parsed); setFile(f.name);
      check.mutate({ rows: parsed, skipped });
    } catch (e) { toast.error(e); }
  };
  const shown = (plan?.rows ?? []).filter((r: any) => !onlyProblems || r.errors.length);
  const sm = plan?.summary;
  return (
    <Modal open={open} onOpenChange={(o) => { if (!o) { reset(); onClose(); } }} size="xl" title="Import items" description="Add many items at once, with their opening stock in each store. Nothing is imported unless every row is correct."
      footer={<><Button variant="ghost" onClick={() => { reset(); onClose(); }}>Cancel</Button><Button disabled={!plan?.ok} loading={save.isPending} onClick={() => save.mutate()}>{plan ? `Import all ${sm.rows} row${sm.rows === 1 ? '' : 's'}` : 'Import'}</Button></>}>
      <div className="rounded-xl border bg-surface-2/40 p-4 text-sm">
        <p className="font-medium">How to fill the sheet</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted">
          <li><b className="text-fg">Required columns:</b> Name, Unit. <b className="text-fg">Optional:</b> Group.</li>
          <li><b className="text-fg">Opening stock, store by store:</b> add two columns for every store that holds stock, named after the store - <code className="rounded bg-surface px-1">Qty (Store name)</code> and <code className="rounded bg-surface px-1">Rate (Store name)</code>, the rate being the cost of one unit. Leave them empty for a store that holds none.{storeNames.length > 0 && <> Your stores: {storeNames.map((n) => <code key={n} className="mr-1 rounded bg-surface px-1">{n}</code>)}</>}</li>
          <li>A quantity needs its rate, and a rate needs its quantity. Store names must match the stores above.</li>
          <li><b className="text-fg">Only a store's manager (or the Admin) can enter opening stock for that store, and a store needs a manager before any stock can be entered.</b> A row for a store you do not manage rejects the whole sheet.</li>
          <li>Each item is registered once. Items already in the catalog and repeated names are rejected; change existing stock with a store adjustment.</li>
          <li>Older sheets with single <code className="rounded bg-surface px-1">Qty</code>, <code className="rounded bg-surface px-1">Rate</code> (and optional <code className="rounded bg-surface px-1">Store</code>) columns still work; without a Store the quantity goes to the default store.</li>
          <li>You see a preview first, with each problem listed against its row. Columns with data that are not recognised also stop the import.</li>
        </ul>
      </div>
      <input ref={ref} hidden type="file" accept=".csv,.xlsx,.xls" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="outline" loading={check.isPending} onClick={() => ref.current?.click()}><Upload />{plan ? 'Choose another file' : 'Choose file'}</Button>
        <Button variant="ghost" onClick={() => downloadCsv('execution-items-demo.csv', buildDemo(storeNames))}><Download />Download demo file</Button>
        {file && <span className="text-sm text-muted">{file}</span>}
      </div>
      {plan && (
        <div className="mt-4 space-y-3">
          <div className={plan.ok ? 'rounded-lg border border-ok/30 bg-ok-soft p-3 text-sm' : 'rounded-lg border border-bad/30 bg-bad-soft p-3 text-sm'}>
            <p className="font-medium">{plan.ok ? `Ready: ${file} - every row is correct.` : `${sm.invalid ? `${sm.invalid} of ${sm.rows} row${sm.rows === 1 ? '' : 's'} need fixing` : 'The sheet needs fixing'} - nothing will be imported until the sheet is correct.`}</p>
            {!!plan.sheetErrors?.length && <ul className="mt-1 list-disc pl-5 text-bad">{plan.sheetErrors.map((x: string) => <li key={x}>{x}</li>)}</ul>}
            <p className="mt-0.5 text-muted">{sm.rows} item{sm.rows === 1 ? '' : 's'} · {sm.withStock} with opening stock worth {money(sm.stockValue)}</p>
          </div>
          {!plan.ok && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} />Only rows with problems</label>}
          <DataTable data={shown} dense rowClassName={(r: any) => (r.errors.length ? 'bg-bad-soft/40' : '')} empty={{ title: 'No rows to show' }}
            columns={[
              { header: 'Row', accessorKey: 'row', cell: ({ getValue }: any) => <span className="tabular text-muted">{getValue()}</span> },
              { header: 'Item', accessorKey: 'name', cell: ({ row: { original: r } }: any) => <div className="min-w-[12rem]"><p className="font-medium">{r.name || <span className="text-bad">(no name)</span>}</p><p className="text-xs text-muted">{[r.unit, r.group].filter(Boolean).join(' · ')}</p></div> },
              { header: 'Qty', accessorKey: 'totalQty', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{getValue() ? num(getValue()) : '—'}</span> },
              { header: 'Value', accessorKey: 'value', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{getValue() ? money(getValue()) : '—'}</span> },
              { header: 'Stores', id: 'stores', enableSorting: false, cell: ({ row: { original: r } }: any) => r.openings?.length ? <ul className="min-w-[12rem] space-y-0.5 text-xs text-muted">{r.openings.map((x: any) => <li key={x.storeId}><span className="font-medium text-fg">{x.store}</span>: {num(x.qty)} × {money(x.rate)}</li>)}</ul> : <span className="text-muted">—</span> },
              { header: 'Check', id: 'check', enableSorting: false, cell: ({ row: { original: r } }: any) => r.errors.length ? <ul className="min-w-[16rem] list-disc pl-4 text-xs text-bad">{r.errors.map((x: string) => <li key={x}>{x}</li>)}</ul> : <Badge tone="ok">OK</Badge> },
            ] as any} />
        </div>
      )}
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

// ----------------------------------------------------------------------------- stores
function StoreModal({ store, onClose }: { store: any | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { can } = useAuth();
  const manage = can('execution.stores_manage');
  const assign = can('execution.assign');
  const isNew = !store?.id;
  const [f, setF] = useState<any>({ name: store?.name ?? '', code: store?.code ?? '', address: store?.address ?? '', managerId: store?.managerId ?? '' });
  const eligible = useQuery({ queryKey: ['exec-eligible', 'store_manager'], queryFn: () => api.get<any[]>('/execution/eligible', { role: 'store_manager' }), enabled: !!store && assign });
  const options = (eligible.data ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.designation ?? undefined }));
  if (store?.managerId && !options.some((o) => o.value === store.managerId) && store.manager) options.unshift({ value: store.managerId, label: `${store.manager.name} (not eligible any more)`, hint: undefined });
  const m = useMutation({
    mutationFn: () => {
      const body: any = {};
      if (manage) Object.assign(body, { name: f.name, code: f.code, address: f.address });
      if (assign && !isNew) body.managerId = f.managerId || null;
      return isNew ? api.post('/execution/stores', body) : api.patch(`/execution/stores/${store.id}`, body);
    },
    onSuccess: () => { toast.success(isNew ? 'Store added' : 'Store saved'); ['exec-stores', 'exec-items'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!store} onOpenChange={(o) => !o && onClose()} title={isNew ? 'Add a store' : `Edit ${store?.name}`} description="A store holds stock and has one store manager, who dispatches from it, receives into it and counts it."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={manage && !f.name.trim()} onClick={() => m.mutate()}>{isNew ? 'Add store' : 'Save'}</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_9rem]"><Field label="Name" required><Input disabled={!manage} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Yard store" /></Field><Field label="Code"><Input disabled={!manage} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field></div>
        <Field label="Address"><Input disabled={!manage} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        {isNew ? <p className="text-xs text-muted">Add the store first, then choose its store manager.</p> : <Field label="Store manager" hint={'Needs the "Can be a store manager" permission.'}><Combobox clearable disabled={!assign} value={f.managerId} onChange={(v) => setF({ ...f, managerId: v })} options={options} placeholder="No store manager" /></Field>}
      </div>
    </Modal>
  );
}

function StoreStockModal({ store, onClose }: { store: any | null; onClose: () => void }) {
  const { can } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ['exec-store-stock', store?.id], queryFn: () => api.get<any[]>(`/execution/stores/${store.id}/stock`), enabled: !!store });
  return (
    <Modal open={!!store} onOpenChange={(o) => !o && onClose()} size="lg" title={`${store?.name ?? ''} - what it holds`} description={store?.manager ? `Store manager: ${store.manager.name}` : 'No store manager assigned'}>
      <DataTable loading={isLoading} data={data ?? []} dense empty={{ icon: Warehouse, title: 'Nothing in this store' }}
        columns={[
          { header: 'Item', accessorKey: 'name', cell: ({ row: { original: i } }: any) => <div><p className="font-medium">{i.name}</p><p className="text-xs text-muted">{i.group}</p></div> },
          { header: 'Quantity', accessorKey: 'qty', cell: ({ row: { original: i } }: any) => <span className="tabular font-semibold">{num(i.qty)} <span className="text-xs font-normal text-muted">{i.unit}</span></span> },
          ...(can('execution.view_costs') ? [{ header: 'Value', accessorKey: 'value', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{money(getValue())}</span> }] : []),
        ] as any} />
    </Modal>
  );
}

function StoresTab() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['exec-stores'], queryFn: () => api.get<any[]>('/execution/stores') });
  const [edit, setEdit] = useState<any | null>(null);
  const [view, setView] = useState<any | null>(null);
  const manage = can('execution.stores_manage');
  const toggle = useMutation({ mutationFn: ({ id, active }: any) => api.patch(`/execution/stores/${id}`, { active }), onSuccess: () => qc.invalidateQueries({ queryKey: ['exec-stores'] }), onError: (e) => toast.error(e) });
  return (
    <div className="space-y-4">
      {manage && <div className="flex justify-end"><Button onClick={() => setEdit({})}><Plus />Add store</Button></div>}
      {isLoading ? null : !data?.length ? <Card className="p-8 text-center text-sm text-muted">No stores yet.</Card> : (
        <div className="grid gap-4 md:grid-cols-2">{data.map((s) => (
          <Card key={s.id} className={cn('p-5', !s.active && 'opacity-60')}>
            <div className="flex items-start justify-between gap-3">
              <div><p className="flex items-center gap-2 font-semibold"><StoreIcon className="h-4 w-4 text-brand" />{s.name}{s.code && <span className="text-xs font-normal text-muted">{s.code}</span>}{s.isDefault && <Badge tone="info">Default</Badge>}{!s.active && <Badge tone="neutral">Closed</Badge>}{s.mine && <Badge tone="ok">Yours</Badge>}</p>{s.address && <p className="text-xs text-muted">{s.address}</p>}</div>
              <div className="flex gap-1.5">{(manage || can('execution.assign')) && <Button size="sm" variant="outline" onClick={() => setEdit(s)}><Pencil />Edit</Button>}{manage && <Button size="sm" variant="ghost" onClick={() => toggle.mutate({ id: s.id, active: !s.active })}>{s.active ? 'Close' : 'Reopen'}</Button>}</div>
            </div>
            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
              <div><p className="mb-1 text-xs uppercase text-muted">Store manager</p>{s.manager ? <span className="flex items-center gap-1.5"><Avatar name={s.manager.name} size={20} />{s.manager.name}</span> : <span className="text-muted">Not assigned</span>}</div>
              <div><p className="mb-1 text-xs uppercase text-muted">Items held</p><span className="tabular font-medium">{s.items}</span></div>
              {s.value !== undefined && <div><p className="mb-1 text-xs uppercase text-muted">Stock value</p><span className="tabular font-medium">{money(s.value)}</span></div>}
            </div>
            <div className="mt-4 flex justify-end"><Button size="sm" variant="ghost" onClick={() => setView(s)}>See what it holds</Button></div>
          </Card>
        ))}</div>
      )}
      {edit && <StoreModal key={edit.id ?? 'new'} store={edit} onClose={() => setEdit(null)} />}
      <StoreStockModal store={view} onClose={() => setView(null)} />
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
  const [adjusting, setAdjusting] = useState(false);
  const { stores: myStores } = useExecStores();
  const { data, isLoading } = useExecItems(true);
  const rows = (data ?? []).filter((i) => i.name.toLowerCase().includes(q.toLowerCase()) && (!low || i.low));
  const lowCount = (data ?? []).filter((i) => i.low && i.active).length;
  return (
    <>
      <PageHeader title="Stores" description="What each store holds and who runs it. Procurement decides which store serves a site request." actions={<>{can('execution.store', 'execution.store_manager') && <Button variant="outline" onClick={() => setAdjusting(true)}><Scale />Upload adjustments</Button>}{can('execution.catalog') && <><Button variant="outline" onClick={() => setImporting(true)}><Upload />Import</Button><Button onClick={() => setEdit({})}><Plus />New item</Button></>}</>} />
      <Tabs defaultValue="stores">
        <TabsList><TabsTrigger value="stores">Stores</TabsTrigger><TabsTrigger value="items">Items</TabsTrigger><TabsTrigger value="txns">Transactions</TabsTrigger><TabsTrigger value="vendors">Vendors</TabsTrigger></TabsList>
        <TabsContent value="stores"><StoresTab /></TabsContent>
        <TabsContent value="items">
          <div className="mb-4 grid gap-4 sm:grid-cols-3"><Stat label="Items" value={data?.filter((i) => i.active).length ?? '–'} icon={Warehouse} /><Stat label="Running low" value={lowCount} tone={lowCount ? 'warn' : 'ok'} onClick={() => setLow(true)} hint="Click to filter" />{can('execution.view_costs') && <Stat label="Store value" value={money((data ?? []).reduce((a, i) => a + (i.storeValue ?? 0), 0))} hint="At weighted average cost" />}</div>
          <div className="mb-3 flex flex-wrap items-center gap-3"><div className="w-64"><Input placeholder="Search items…" value={q} onChange={(e) => setQ(e.target.value)} /></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={low} onChange={(e) => setLow(e.target.checked)} />Low only</label></div>
          <DataTable loading={isLoading} data={rows} empty={{ icon: Warehouse, title: 'No items', description: 'Add items or import a spreadsheet.' }}
            columns={[
              { header: 'Item', accessorKey: 'name', cell: ({ row: { original: i } }: any) => <div><p className={cn('font-medium', !i.active && 'text-muted line-through')}>{i.name}</p><p className="text-xs text-muted">{i.group}</p></div> },
              { header: 'In stores', accessorKey: 'storeQty', cell: ({ row: { original: i } }: any) => <div><span className="flex items-center gap-2"><span className={cn('tabular font-semibold', i.low && 'text-bad')}>{num(i.storeQty)}</span><span className="text-xs text-muted">{i.unit}</span>{i.low && <Badge tone="bad">Low</Badge>}</span>{(i.stores?.length ?? 0) > 1 && <p className="text-xs text-muted">{i.stores.map((x: any) => `${x.name} ${num(x.qty)}`).join(' · ')}</p>}</div> },
              ...(can('execution.view_costs') ? [
                { header: 'Avg cost', accessorKey: 'avgCost', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular text-muted">{money(getValue())}</span> },
                { header: 'Value', accessorKey: 'storeValue', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{money(getValue())}</span> },
              ] : []),
              { header: 'Reorder at', accessorKey: 'reorderLevel', cell: ({ getValue }: any) => <span className="text-muted tabular">{getValue() ?? '—'}</span> },
              { id: 'a', header: '', enableSorting: false, cell: ({ row: { original: i } }: any) => <div className="flex justify-end gap-1">{can('execution.store', 'execution.store_manager') && <Button size="sm" variant="ghost" onClick={() => setAdjust(i)}><Scale />Count</Button>}{can('execution.catalog') && <Button size="sm" variant="ghost" onClick={() => setEdit(i)}>Edit</Button>}</div> },
            ] as any} />
        </TabsContent>
        <TabsContent value="txns"><TxnTable scope="store" /></TabsContent>
        <TabsContent value="vendors"><VendorsTab /></TabsContent>
      </Tabs>
      {edit && <ItemModal key={edit.id ?? 'new'} item={edit} onClose={() => setEdit(null)} />}
      <AdjustModal item={adjust} onClose={() => setAdjust(null)} />
      <ImportModal open={importing} onClose={() => setImporting(false)} />
      <StockUploadModal open={adjusting} onClose={() => setAdjusting(false)} endpoint="/execution/items/adjust-import" title="Upload stock adjustments" invalidate={[['exec-items'], ['exec-stores'], ['exec-txns']]} doneText={(r) => `${r.adjusted} adjustment${r.adjusted === 1 ? '' : 's'} applied`}
        intro={<li><b className="text-fg">Changes apply at once</b> and are recorded against the store with your reason.</li>}
        demo={() => { const items = (data ?? []).slice(0, 2).map((i) => i.name); const s = myStores.find((x: any) => x.canChangeStock)?.name ?? 'Central store'; return [['Item', 'Store', 'Increase/Decrease', 'Qty', 'Price', 'Reason'], [items[0] ?? 'Cement 50kg bag', s, 'Increase', '50', '385', 'Count correction'], [items[1] ?? 'River sand', s, 'Decrease', '10', '', 'Damaged']]; }} />
    </>
  );
}
