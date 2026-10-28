import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FolderPlus, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { EmptyState, PageHeader } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { downloadCsv, readTable, toObjects } from '@/lib/csv';
import { num } from '@/lib/format';
import { useToast } from '@/lib/toast';
import { ItemPicker } from './shared';

// ----------------------------------------------------------------------------- items
function ItemModal({ item, tree, onClose }: { item: any | null; tree: any[]; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const isNew = item?.id === undefined;
  const [f, setF] = useState<any>(() => ({ categoryId: item?.categoryId ?? '', name: item?.name ?? '', sku: item?.sku ?? '', unit: item?.unit ?? '', reorderLevel: item?.reorderLevel ?? '', openingQty: '', openingUnitCost: '', description: item?.description ?? '' }));
  const cats = tree.flatMap((g) => g.categories.map((c: any) => ({ value: c.id, label: c.name, hint: g.name })));
  const m = useMutation({
    mutationFn: () => isNew
      ? api.post('/inventory/items', { categoryId: f.categoryId, name: f.name, sku: f.sku || undefined, unit: f.unit, description: f.description || undefined, reorderLevel: f.reorderLevel === '' ? undefined : +f.reorderLevel, openingQty: f.openingQty === '' ? undefined : +f.openingQty, openingUnitCost: f.openingUnitCost === '' ? undefined : +f.openingUnitCost })
      : api.patch(`/inventory/items/${item.id}`, { categoryId: f.categoryId, name: f.name, sku: f.sku, unit: f.unit, description: f.description, reorderLevel: f.reorderLevel === '' ? null : +f.reorderLevel }),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['stock'] }); qc.invalidateQueries({ queryKey: ['item-search'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!item} onOpenChange={(o) => !o && onClose()} title={isNew ? 'New item' : 'Edit item'} size="lg" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.name || !f.unit || !f.categoryId} onClick={() => m.mutate()}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Category" required><Combobox value={f.categoryId} onChange={(v) => setF({ ...f, categoryId: v })} options={cats} placeholder="Choose category" /></Field>
        <Field label="Unit" required hint="e.g. pcs, kg, m"><Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
        <Field label="SKU"><Input value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} /></Field>
        <Field label="Reorder level" hint="Flag as low below this quantity"><Input type="number" min="0" step="any" value={f.reorderLevel} onChange={(e) => setF({ ...f, reorderLevel: e.target.value })} /></Field>
        {isNew && <>
          <Field label="Opening quantity"><Input type="number" min="0" step="any" value={f.openingQty} onChange={(e) => setF({ ...f, openingQty: e.target.value })} /></Field>
          <Field label="Opening unit cost"><Input type="number" min="0" step="any" value={f.openingUnitCost} onChange={(e) => setF({ ...f, openingUnitCost: e.target.value })} /></Field>
        </>}
        <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function TreeModal({ kind, tree, onClose }: { kind: 'group' | 'category' | null; tree: any[]; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState({ name: '', code: '', groupId: '' });
  const m = useMutation({
    mutationFn: () => kind === 'group' ? api.post('/inventory/groups', { name: f.name, code: f.code || undefined }) : api.post('/inventory/categories', { name: f.name, code: f.code || undefined, groupId: f.groupId }),
    onSuccess: () => { toast.success('Added'); qc.invalidateQueries({ queryKey: ['inv-tree'] }); setF({ name: '', code: '', groupId: '' }); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!kind} onOpenChange={(o) => !o && onClose()} title={kind === 'group' ? 'New group' : 'New category'} size="sm" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.name || (kind === 'category' && !f.groupId)} onClick={() => m.mutate()}>Add</Button></>}>
      <div className="space-y-4">
        {kind === 'category' && <Field label="Group" required><Select value={f.groupId} onChange={(v) => setF({ ...f, groupId: v })} options={tree.map((g) => ({ value: g.id, label: g.name }))} /></Field>}
        <Field label="Name" required><Input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Code"><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function ItemsTab() {
  const [editing, setEditing] = useState<any | null>(null);
  const [tree, setTree] = useState<'group' | 'category' | null>(null);
  const [cat, setCat] = useState('');
  const t = useQuery({ queryKey: ['inv-tree'], queryFn: () => api.get<any[]>('/inventory/tree') });
  const stock = useQuery({ queryKey: ['stock', 'catalog', cat], queryFn: () => api.get('/inventory/stock', { categoryId: cat || undefined, limit: 200, includeInactive: true }) });
  const groups = t.data ?? [];
  return (
    <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <Card className="h-fit p-3">
        <div className="mb-2 flex items-center justify-between px-2"><p className="text-sm font-semibold">Categories</p><div className="flex gap-1"><Button size="icon-sm" variant="ghost" title="New group" onClick={() => setTree('group')}><FolderPlus /></Button><Button size="icon-sm" variant="ghost" title="New category" disabled={!groups.length} onClick={() => setTree('category')}><Plus /></Button></div></div>
        <button onClick={() => setCat('')} className={`w-full rounded-lg px-2.5 py-1.5 text-left text-sm ${!cat ? 'bg-brand-soft font-medium text-brand-strong' : 'hover:bg-surface-2'}`}>All items</button>
        {groups.map((g) => <div key={g.id} className="mt-2"><p className="px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-muted">{g.name}</p>{g.categories.map((c: any) => <button key={c.id} onClick={() => setCat(c.id)} className={`w-full rounded-lg px-2.5 py-1.5 text-left text-sm ${cat === c.id ? 'bg-brand-soft font-medium text-brand-strong' : 'hover:bg-surface-2'}`}>{c.name}</button>)}</div>)}
      </Card>
      <div className="space-y-3">
        <div className="flex justify-end"><Button onClick={() => setEditing({})} disabled={!groups.some((g) => g.categories.length)}><Plus />New item</Button></div>
        <DataTable loading={stock.isLoading} data={stock.data?.items ?? []} empty={{ title: "No items", description: "Create a group and category, then add items — or import a spreadsheet." }}
          columns={[
            { header: 'Item', accessorKey: 'name', cell: ({ row: { original: i } }: any) => <div><p className="font-medium">{i.name}</p><p className="text-xs text-muted">{i.group} › {i.category}{i.sku ? ` · ${i.sku}` : ''}</p></div> },
            { header: 'Unit', accessorKey: 'unit' },
            { header: 'Reorder at', accessorKey: 'reorderLevel', cell: ({ getValue }: any) => <span className="tabular text-muted">{getValue() ?? '—'}</span> },
            { header: 'In stock', accessorKey: 'qty', cell: ({ getValue }: any) => <span className="tabular">{num(getValue())}</span> },
            { id: 'a', header: '', enableSorting: false, cell: ({ row: { original: i } }: any) => <Button size="icon-sm" variant="ghost" onClick={() => setEditing({ ...i, categoryId: i.categoryId })}><Pencil /></Button> },
          ] as any} />
      </div>
      {editing && <ItemModal key={editing.id ?? 'new'} item={editing} tree={groups} onClose={() => setEditing(null)} />}
      <TreeModal kind={tree} tree={groups} onClose={() => setTree(null)} />
    </div>
  );
}

// ----------------------------------------------------------------------------- BOMs
function BomsTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['boms'], queryFn: () => api.get<any[]>('/inventory/boms') });
  const [edit, setEdit] = useState<any | null>(null);
  const save = useMutation({
    mutationFn: () => { const body = { name: edit.name, description: edit.description || undefined, active: edit.active !== false, lines: edit.lines.filter((l: any) => l.itemId && +l.qtyPerUnit > 0).map((l: any) => ({ itemId: l.itemId, qtyPerUnit: +l.qtyPerUnit })) }; return edit.id ? api.put(`/inventory/boms/${edit.id}`, body) : api.post('/inventory/boms', body); },
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['boms'] }); setEdit(null); }, onError: (e) => toast.error(e),
  });
  const setLine = (i: number, p: any) => setEdit({ ...edit, lines: edit.lines.map((l: any, j: number) => (j === i ? { ...l, ...p } : l)) });
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between"><p className="text-sm text-muted">A bill of materials lists what one unit of a deliverable consumes. Attach it to a deliverable to raise requests in one click.</p><Button onClick={() => setEdit({ name: '', lines: [{ itemId: '', qtyPerUnit: '' }] })}><Plus />New BOM</Button></div>
      {!data?.length ? <EmptyState title="No bills of materials" /> : <div className="grid gap-3 md:grid-cols-2">{data.map((b) => (
        <Card key={b.id} className="p-4"><div className="flex items-start justify-between"><div><p className="font-medium">{b.name} {b.active === false && <Badge>Inactive</Badge>}</p><p className="text-xs text-muted">{b.lines.length} items</p></div><Button size="icon-sm" variant="ghost" onClick={() => setEdit({ ...b })}><Pencil /></Button></div>
          <ul className="mt-2 space-y-0.5 text-sm text-muted">{b.lines.slice(0, 5).map((l: any) => <li key={l.itemId}>{num(l.qtyPerUnit)} {l.unit} · {l.itemName}</li>)}{b.lines.length > 5 && <li>+{b.lines.length - 5} more</li>}</ul></Card>
      ))}</div>}
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} size="lg" title={edit?.id ? 'Edit BOM' : 'New BOM'} footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={save.isPending} disabled={!edit?.name} onClick={() => save.mutate()}>Save</Button></>}>
        {edit && <div className="space-y-4">
          <Field label="Name" required><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <div className="space-y-2"><div className="flex items-center justify-between"><p className="text-sm font-semibold">Items per unit</p><Button size="sm" variant="outline" onClick={() => setEdit({ ...edit, lines: [...edit.lines, { itemId: '', qtyPerUnit: '' }] })}><Plus />Add</Button></div>
            {edit.lines.map((l: any, i: number) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_7rem_auto] gap-2"><ItemPicker value={l.itemId} selectedLabel={l.itemName} onChange={(id) => setLine(i, { itemId: id })} /><Input type="number" min="0" step="any" placeholder="Qty" value={l.qtyPerUnit} onChange={(e) => setLine(i, { qtyPerUnit: e.target.value })} /><Button size="icon-sm" variant="ghost" className="text-bad" onClick={() => setEdit({ ...edit, lines: edit.lines.filter((_: any, j: number) => j !== i) })}><Trash2 /></Button></div>)}</div>
        </div>}
      </Modal>
    </div>
  );
}

// ----------------------------------------------------------------------------- import
const ALIASES = { group: ['group', 'item group'], category: ['category'], name: ['name', 'item', 'item name'], unit: ['unit', 'uom'], sku: ['sku', 'code'], reorderLevel: ['reorder level', 'reorder', 'min stock'], openingQty: ['qty', 'quantity', 'opening qty', 'opening quantity'], unitCost: ['unit cost', 'cost', 'rate', 'price'], location: ['location', 'store'] };
const DEMO = [
  ['Group', 'Category', 'Name', 'Unit', 'SKU', 'Reorder level', 'Qty', 'Unit cost', 'Location'],
  ['Wood', 'Plywood', 'Plywood 18mm BWP', 'sheet', 'PLY-18', '20', '120', '2150', 'Main store'],
  ['Wood', 'Plywood', 'Plywood 12mm BWP', 'sheet', 'PLY-12', '20', '80', '1650', 'Main store'],
  ['Wood', 'Laminates', 'Laminate 1mm Walnut', 'sheet', 'LAM-WAL', '30', '200', '980', 'Main store'],
  ['Hardware', 'Hinges', 'Soft-close hinge', 'pcs', 'HNG-SC', '100', '500', '85', 'Main store'],
  ['Hardware', 'Screws', 'Screw 1.5 inch', 'box', 'SCR-15', '10', '40', '120', 'Main store'],
  ['Finishing', 'Adhesives', 'Wood adhesive 5L', 'can', '', '5', '', '', ''],
];
const downloadDemo = () => downloadCsv('furniture-catalog-demo.csv', DEMO);

function ImportTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const ref = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [errors, setErrors] = useState<Array<{ row: number; error: string }>>([]);
  const m = useMutation({
    mutationFn: () => api.post('/inventory/import', { rows }),
    onSuccess: (r: any) => {
      const done = `${r.created ?? 0} new item${r.created === 1 ? '' : 's'}${r.openings ? `, ${r.openings} with opening stock` : ''}`;
      if (r.rejected) toast.warn(`Imported ${done}; ${r.rejected} row${r.rejected === 1 ? '' : 's'} not imported`, 'Items already in the catalog or repeated in the sheet are skipped - the rows are listed below.');
      else toast.success(`Imported: ${done}`);
      setErrors(r.errors ?? []);
      setRows([]);
      qc.invalidateQueries();
    },
    onError: (e) => toast.error(e),
  });
  // "1,200" / "₹ 85" -> number; blank or unreadable -> left out
  const toNum = (v?: string) => { const n = parseFloat((v ?? '').replace(/[^0-9.-]/g, '')); return isNaN(n) ? undefined : n; };
  const pick = async (file?: File) => {
    if (!file) return;
    setErrors([]);
    try {
      const objs = toObjects(await readTable(file), ALIASES).filter((r) => r.name);
      if (!objs.length) return toast.warn('No items found in that file', 'The first row must be the header, with at least Group, Category, Name and Unit columns.');
      setRows(objs.map((r) => ({ ...r, reorderLevel: toNum(r.reorderLevel), openingQty: toNum(r.openingQty), unitCost: toNum(r.unitCost) })));
    } catch (e) { toast.error(e); }
  };
  return (
    <Card className="p-6">
      <p className="font-semibold">Import items from a spreadsheet</p>
      <p className="mt-1 text-sm text-muted">Columns: Group, Category, Name, Unit (required) · SKU, Reorder level, Qty, Unit cost, Location (optional). Groups and categories are created as needed; a Location must be an existing store (blank = the default store). Each item is registered once: rows for items already in the catalog (same name, ignoring capitals and spaces) or repeated in the sheet are not imported, and their quantity is not added - change existing stock with a stock adjustment.</p>
      {/* reset the input so choosing the same (corrected) file again still fires onChange */}
      <input ref={ref} hidden type="file" accept=".csv,.xlsx,.xls" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="mt-4 flex items-center gap-3"><Button variant="outline" onClick={() => ref.current?.click()}><Upload />Choose file</Button><Button variant="ghost" onClick={downloadDemo}><Download />Download demo file</Button>{!!rows.length && <><span className="text-sm text-muted">{rows.length} rows ready</span><Button loading={m.isPending} onClick={() => m.mutate()}>Import</Button></>}</div>
      {!!errors.length && (
        <div className="mt-4 rounded-lg border border-bad/30 bg-bad/5 p-3 text-sm">
          <p className="mb-1 font-medium">Rows not imported</p>
          <ul className="max-h-60 space-y-0.5 overflow-auto">{errors.map((x) => <li key={x.row}><span className="text-muted">Row {x.row + 1}:</span> {x.error}</li>)}</ul>
        </div>
      )}
    </Card>
  );
}

export default function CatalogPage() {
  return (
    <>
      <PageHeader title="Catalog" description="Items, categories and bills of materials." />
      <Tabs defaultValue="items">
        <TabsList><TabsTrigger value="items">Items</TabsTrigger><TabsTrigger value="boms">Bills of materials</TabsTrigger><TabsTrigger value="import">Import</TabsTrigger></TabsList>
        <TabsContent value="items"><ItemsTab /></TabsContent><TabsContent value="boms"><BomsTab /></TabsContent><TabsContent value="import"><ImportTab /></TabsContent>
      </Tabs>
    </>
  );
}
