import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, MapPin, Pencil, Plus, Trash2, Upload } from 'lucide-react';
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
import { EmptyState, PageHeader, Switch } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { readTable, toObjects } from '@/lib/csv';
import { num } from '@/lib/format';
import { useProjects } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { ItemPicker } from './shared';

// ----------------------------------------------------------------------------- items
function ItemModal({ item, tree, onClose }: { item: any | null; tree: any[]; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const locs = useQuery({ queryKey: ['locations'], queryFn: () => api.get<any[]>('/inventory/locations') });
  const isNew = item?.id === undefined;
  const [f, setF] = useState<any>(() => ({ categoryId: item?.categoryId ?? '', name: item?.name ?? '', sku: item?.sku ?? '', unit: item?.unit ?? '', reorderLevel: item?.reorderLevel ?? '', openingQty: '', openingUnitCost: '', openingLocationId: '', description: item?.description ?? '' }));
  const cats = tree.flatMap((g) => g.categories.map((c: any) => ({ value: c.id, label: c.name, hint: g.name })));
  const m = useMutation({
    mutationFn: () => isNew
      ? api.post('/inventory/items', { categoryId: f.categoryId, name: f.name, sku: f.sku || undefined, unit: f.unit, description: f.description || undefined, reorderLevel: f.reorderLevel === '' ? undefined : +f.reorderLevel, openingQty: f.openingQty === '' ? undefined : +f.openingQty, openingUnitCost: f.openingUnitCost === '' ? undefined : +f.openingUnitCost, openingLocationId: f.openingLocationId || undefined })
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
          <Field label="Opening location" className="sm:col-span-2"><Select allowEmpty emptyLabel="Main store" value={f.openingLocationId} onChange={(v) => setF({ ...f, openingLocationId: v })} options={(locs.data ?? []).map((l) => ({ value: l.id, label: l.name }))} /></Field>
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

// ----------------------------------------------------------------------------- locations
function LocationsTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const { options: projects } = useProjects();
  const { data } = useQuery({ queryKey: ['locations', 'all'], queryFn: () => api.get<any[]>('/inventory/locations', { includeInactive: true }) });
  const [edit, setEdit] = useState<any | null>(null);
  const save = useMutation({
    mutationFn: () => edit.id ? api.put(`/inventory/locations/${edit.id}`, { name: edit.name, code: edit.code || undefined, kind: edit.kind, projectId: edit.projectId || null, isDefault: !!edit.isDefault, active: edit.active !== false }) : api.post('/inventory/locations', { name: edit.name, code: edit.code || undefined, kind: edit.kind, projectId: edit.projectId || undefined, isDefault: !!edit.isDefault }),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['locations'] }); setEdit(null); }, onError: (e) => toast.error(e),
  });
  return (
    <div className="space-y-3">
      <div className="flex justify-end"><Button onClick={() => setEdit({ kind: 'store', name: '' })}><Plus />New location</Button></div>
      <Card className="divide-y">{(data ?? []).map((l) => (
        <div key={l.id} className="flex items-center gap-3 px-4 py-3"><MapPin className="h-4 w-4 text-muted" /><div className="min-w-0 flex-1"><p className="font-medium">{l.name} {l.isDefault && <Badge tone="brand">Default</Badge>} {!l.active && <Badge>Inactive</Badge>}</p><p className="text-xs text-muted">{l.kind}{l.code ? ` · ${l.code}` : ''}</p></div><Button size="icon-sm" variant="ghost" onClick={() => setEdit(l)}><Pencil /></Button></div>
      ))}</Card>
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? 'Edit location' : 'New location'} footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={save.isPending} disabled={!edit?.name} onClick={() => save.mutate()}>Save</Button></>}>
        {edit && <div className="space-y-4">
          <Field label="Name" required><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Code"><Input value={edit.code ?? ''} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></Field>
            <Field label="Kind"><Select value={edit.kind} onChange={(v) => setEdit({ ...edit, kind: v })} options={['store', 'site', 'floor', 'other'].map((k) => ({ value: k, label: k }))} /></Field></div>
          <Field label="Linked project"><Combobox clearable value={edit.projectId ?? ''} onChange={(v) => setEdit({ ...edit, projectId: v })} options={projects} placeholder="None" /></Field>
          <label className="flex items-center gap-2 text-sm"><Switch checked={!!edit.isDefault} onCheckedChange={(v) => setEdit({ ...edit, isDefault: v })} />Default store (where requests are fulfilled from)</label>
          {edit.id && <label className="flex items-center gap-2 text-sm"><Switch checked={edit.active !== false} onCheckedChange={(v) => setEdit({ ...edit, active: v })} />Active</label>}
        </div>}
      </Modal>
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
function ImportTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const ref = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<any[]>([]);
  const m = useMutation({ mutationFn: () => api.post('/inventory/import', { rows }), onSuccess: (r: any) => { toast.success(`Imported: ${r.created ?? 0} created, ${r.skipped ?? 0} skipped`); setRows([]); qc.invalidateQueries(); }, onError: (e) => toast.error(e) });
  const pick = async (file?: File) => {
    if (!file) return;
    try {
      const objs = toObjects(await readTable(file), ALIASES).filter((r) => r.name);
      setRows(objs.map((r) => ({ ...r, reorderLevel: r.reorderLevel ? +r.reorderLevel : undefined, openingQty: r.openingQty ? +r.openingQty : undefined, unitCost: r.unitCost ? +r.unitCost : undefined })));
    } catch (e) { toast.error(e); }
  };
  return (
    <Card className="p-6">
      <p className="font-semibold">Import items from a spreadsheet</p>
      <p className="mt-1 text-sm text-muted">Columns: Group, Category, Name, Unit (required) · SKU, Reorder level, Qty, Unit cost, Location (optional). Groups, categories and locations are created as needed.</p>
      <input ref={ref} hidden type="file" accept=".csv,.xlsx" onChange={(e) => pick(e.target.files?.[0])} />
      <div className="mt-4 flex items-center gap-3"><Button variant="outline" onClick={() => ref.current?.click()}><Upload />Choose file</Button>{!!rows.length && <><span className="text-sm text-muted">{rows.length} rows ready</span><Button loading={m.isPending} onClick={() => m.mutate()}>Import</Button></>}</div>
    </Card>
  );
}

export default function CatalogPage() {
  return (
    <>
      <PageHeader title="Catalog & locations" description="Items, categories, stock locations and bills of materials." />
      <Tabs defaultValue="items">
        <TabsList><TabsTrigger value="items">Items</TabsTrigger><TabsTrigger value="locations">Locations</TabsTrigger><TabsTrigger value="boms">Bills of materials</TabsTrigger><TabsTrigger value="import">Import</TabsTrigger></TabsList>
        <TabsContent value="items"><ItemsTab /></TabsContent><TabsContent value="locations"><LocationsTab /></TabsContent><TabsContent value="boms"><BomsTab /></TabsContent><TabsContent value="import"><ImportTab /></TabsContent>
      </Tabs>
    </>
  );
}
