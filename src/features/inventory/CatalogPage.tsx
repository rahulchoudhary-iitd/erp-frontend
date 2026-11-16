import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FolderInput, FolderPlus, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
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
import OpeningBalances, { openingLines, type OpeningInput } from '@/components/OpeningBalances';
import { downloadCsv, ignoredColumns, readTable, storeColumns, toCatalogRows } from '@/lib/csv';
import { usePlants } from '@/lib/queries';
import { money, num } from '@/lib/format';
import { useToast } from '@/lib/toast';
import { useDebounced } from '@/lib/hooks';
import { GroupCategoryFilter, ItemPicker } from './shared';

// ----------------------------------------------------------------------------- items
function ItemModal({ item, tree, onClose }: { item: any | null; tree: any[]; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const isNew = item?.id === undefined;
  const [f, setF] = useState<any>(() => ({ categoryId: item?.categoryId ?? '', name: item?.name ?? '', sku: item?.sku ?? '', unit: item?.unit ?? '', reorderLevel: item?.reorderLevel ?? '', description: item?.description ?? '' }));
  const cats = tree.flatMap((g) => g.categories.map((c: any) => ({ value: c.id, label: c.name, hint: g.name })));
  const { stores } = usePlants(isNew);
  const [opening, setOpening] = useState<OpeningInput>({});
  const ob = openingLines(opening);
  const m = useMutation({
    mutationFn: () => isNew
      ? api.post('/inventory/items', { categoryId: f.categoryId, name: f.name, sku: f.sku || undefined, unit: f.unit, description: f.description || undefined, reorderLevel: f.reorderLevel === '' ? undefined : +f.reorderLevel, openings: ob.lines.length ? ob.lines.map((l) => ({ locationId: l.storeId, qty: l.qty, unitCost: l.cost })) : undefined })
      : api.patch(`/inventory/items/${item.id}`, { categoryId: f.categoryId, name: f.name, sku: f.sku, unit: f.unit, description: f.description, reorderLevel: f.reorderLevel === '' ? null : +f.reorderLevel }),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['stock'] }); qc.invalidateQueries({ queryKey: ['item-search'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!item} onOpenChange={(o) => !o && onClose()} title={isNew ? 'New item' : 'Edit item'} size="lg" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.name || !f.unit || !f.categoryId || ob.invalid} onClick={() => m.mutate()}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Category" required><Combobox value={f.categoryId} onChange={(v) => setF({ ...f, categoryId: v })} options={cats} placeholder="Choose category" /></Field>
        <Field label="Unit" required hint="e.g. pcs, kg, m"><Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
        <Field label="SKU"><Input value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} /></Field>
        <Field label="Reorder level" hint="Flag as low below this quantity"><Input type="number" min="0" step="any" value={f.reorderLevel} onChange={(e) => setF({ ...f, reorderLevel: e.target.value })} /></Field>
        {isNew && <OpeningBalances stores={stores.filter((s) => s.active && s.canChangeStock).map((s) => ({ id: s.id, name: s.name, hint: s.plantName }))} hidden={stores.filter((s) => s.active && !s.canChangeStock).length} value={opening} onChange={setOpening} />}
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

function MoveItemsModal({ ids, tree, onClose, onDone }: { ids: string[]; tree: any[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [categoryId, setCategoryId] = useState('');
  const cats = tree.flatMap((g) => g.categories.map((c: any) => ({ value: c.id, label: c.name, hint: g.name })));
  const m = useMutation({
    mutationFn: () => api.post<{ moved: number }>('/inventory/items/move', { itemIds: ids, categoryId }),
    onSuccess: (r) => { toast.success(`Moved ${r.moved} item${r.moved === 1 ? '' : 's'}`); qc.invalidateQueries({ queryKey: ['stock'] }); qc.invalidateQueries({ queryKey: ['item-search'] }); onDone(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!ids.length} onOpenChange={(o) => !o && onClose()} size="sm" title={`Move ${ids.length} item${ids.length === 1 ? '' : 's'}`} description="Only the group and category change. Quantities, costs and past transactions stay as they are; reports will show these items under the new category."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!categoryId} onClick={() => m.mutate()}>Move</Button></>}>
      <Field label="New category" required><Combobox value={categoryId} onChange={setCategoryId} options={cats} placeholder="Pick a category" /></Field>
    </Modal>
  );
}

function MoveCategoryModal({ cat, tree, onClose }: { cat: any | null; tree: any[]; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [groupId, setGroupId] = useState('');
  const m = useMutation({
    mutationFn: () => api.put(`/inventory/categories/${cat.id}`, { name: cat.name, code: cat.code || undefined, groupId }),
    onSuccess: () => { toast.success('Category moved'); qc.invalidateQueries({ queryKey: ['inv-tree'] }); qc.invalidateQueries({ queryKey: ['stock'] }); setGroupId(''); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!cat} onOpenChange={(o) => !o && onClose()} size="sm" title={`Move "${cat?.name ?? ''}" to another group`} description="The category goes with all its items. Quantities, costs and transactions are not affected."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!groupId || groupId === cat?.groupId} onClick={() => m.mutate()}>Move</Button></>}>
      <Field label="Group" required><Select value={groupId || cat?.groupId} onChange={setGroupId} options={tree.map((g) => ({ value: g.id, label: g.name }))} /></Field>
    </Modal>
  );
}

function ItemsTab() {
  const [editing, setEditing] = useState<any | null>(null);
  const [tree, setTree] = useState<'group' | 'category' | null>(null);
  const [cat, setCat] = useState('');
  const [grp, setGrp] = useState('');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [moving, setMoving] = useState(false);
  const [movingCat, setMovingCat] = useState<any | null>(null);
  const dq = useDebounced(q);
  const t = useQuery({ queryKey: ['inv-tree'], queryFn: () => api.get<any[]>('/inventory/tree') });
  const stock = useQuery({ queryKey: ['stock', 'catalog', grp, cat, dq], queryFn: () => api.get('/inventory/stock', { groupId: grp || undefined, categoryId: cat || undefined, q: dq || undefined, limit: 200, includeInactive: true }) });
  const groups = t.data ?? [];
  const rows: any[] = stock.data?.items ?? [];
  const allSel = !!rows.length && rows.every((r) => sel.includes(r.id));
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <Card className="h-fit p-3">
        <div className="mb-2 flex items-center justify-between px-2"><p className="text-sm font-semibold">Categories</p><div className="flex gap-1"><Button size="icon-sm" variant="ghost" title="New group" onClick={() => setTree('group')}><FolderPlus /></Button><Button size="icon-sm" variant="ghost" title="New category" disabled={!groups.length} onClick={() => setTree('category')}><Plus /></Button></div></div>
        <button onClick={() => { setCat(''); setGrp(''); }} className={`w-full rounded-lg px-2.5 py-1.5 text-left text-sm ${!cat && !grp ? 'bg-brand-soft font-medium text-brand-strong' : 'hover:bg-surface-2'}`}>All items</button>
        {groups.map((g) => <div key={g.id} className="mt-2"><button onClick={() => { setGrp(g.id); setCat(''); }} className={`w-full rounded-lg px-2.5 py-1 text-left text-xs font-semibold uppercase tracking-wide ${grp === g.id && !cat ? 'bg-brand-soft text-brand-strong' : 'text-muted hover:bg-surface-2'}`}>{g.name}</button>{g.categories.map((c: any) => <div key={c.id} className="group/cat flex items-center"><button onClick={() => { setGrp(g.id); setCat(c.id); }} className={`min-w-0 flex-1 truncate rounded-lg px-2.5 py-1.5 text-left text-sm ${cat === c.id ? 'bg-brand-soft font-medium text-brand-strong' : 'hover:bg-surface-2'}`}>{c.name}</button><Button size="icon-sm" variant="ghost" className="opacity-0 focus:opacity-100 group-hover/cat:opacity-100" title="Move to another group" onClick={() => setMovingCat({ ...c, groupId: g.id })}><FolderInput /></Button></div>)}</div>)}
      </Card>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-3"><div className="w-56"><Input leading={<Search />} placeholder="Search items or SKU…" value={q} onChange={(e) => setQ(e.target.value)} /></div><GroupCategoryFilter value={{ groupId: grp, categoryId: cat }} onChange={(v) => { setGrp(v.groupId); setCat(v.categoryId); }} /></div><Button onClick={() => setEditing({})} disabled={!groups.some((g) => g.categories.length)}><Plus />New item</Button></div>
        {!!sel.length && <div className="flex items-center gap-3 rounded-xl border bg-brand-soft/50 px-4 py-2 text-sm"><span className="font-medium">{sel.length} selected</span><Button size="sm" onClick={() => setMoving(true)}><FolderInput />Move to category</Button><Button size="sm" variant="ghost" onClick={() => setSel([])}>Clear</Button></div>}
        <DataTable loading={stock.isLoading} data={rows} empty={{ title: "No items", description: "Create a group and category, then add items — or import a spreadsheet." }}
          columns={[
            { id: 's', enableSorting: false, header: () => <input type="checkbox" aria-label="Select all" checked={allSel} onChange={() => setSel(allSel ? [] : rows.map((r) => r.id))} />, cell: ({ row: { original: i } }: any) => <input type="checkbox" aria-label={`Select ${i.name}`} checked={sel.includes(i.id)} onChange={() => toggle(i.id)} /> },
            { header: 'Item', accessorKey: 'name', cell: ({ row: { original: i } }: any) => <div><p className="font-medium">{i.name}</p><p className="text-xs text-muted">{i.group} › {i.category}{i.sku ? ` · ${i.sku}` : ''}</p></div> },
            { header: 'Unit', accessorKey: 'unit' },
            { header: 'Reorder at', accessorKey: 'reorderLevel', cell: ({ getValue }: any) => <span className="tabular text-muted">{getValue() ?? '—'}</span> },
            { header: 'In stock', accessorKey: 'qty', cell: ({ getValue }: any) => <span className="tabular">{num(getValue())}</span> },
            { id: 'a', header: '', enableSorting: false, cell: ({ row: { original: i } }: any) => <Button size="icon-sm" variant="ghost" onClick={() => setEditing({ ...i, categoryId: i.categoryId })}><Pencil /></Button> },
          ] as any} />
      </div>
      {editing && <ItemModal key={editing.id ?? 'new'} item={editing} tree={groups} onClose={() => setEditing(null)} />}
      <TreeModal kind={tree} tree={groups} onClose={() => setTree(null)} />
      {moving && <MoveItemsModal ids={sel} tree={groups} onClose={() => setMoving(false)} onDone={() => { setMoving(false); setSel([]); }} />}
      <MoveCategoryModal key={movingCat?.id ?? 'none'} cat={movingCat} tree={groups} onClose={() => setMovingCat(null)} />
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
const ALIASES = { group: ['group', 'item group'], category: ['category'], name: ['name', 'item', 'item name'], unit: ['unit', 'uom'], sku: ['sku', 'code'], reorderLevel: ['reorder level', 'reorder', 'min stock'], openingQty: ['qty', 'quantity', 'opening qty', 'opening quantity'], unitCost: ['unit cost', 'cost', 'rate', 'price'], location: ['store', 'location', 'store name'] };
/** A sample sheet built from the company's own stores: one Qty / Unit cost pair per store, filled for some rows and left empty for others. */
function buildDemo(storeNames: string[]) {
  const stores = storeNames.length ? storeNames : ['Main store'];
  const head = ['Group', 'Category', 'Name', 'Unit', 'SKU', 'Reorder level', ...stores.flatMap((s) => [`Qty (${s})`, `Unit cost (${s})`])];
  // [group, category, name, unit, sku, reorder, [qty, cost] for each store; blank where that store holds none]
  const items: Array<[string, string, string, string, string, string, Array<[string, string]>]> = [
    ['Wood', 'Plywood', 'Plywood 18mm BWP', 'sheet', 'PLY-18', '20', [['120', '2150'], ['40', '2150'], ['25', '2200']]],
    ['Wood', 'Plywood', 'Plywood 12mm BWP', 'sheet', 'PLY-12', '20', [['80', '1650'], ['', ''], ['10', '1700']]],
    ['Wood', 'Laminates', 'Laminate 1mm Walnut', 'sheet', 'LAM-WAL', '30', [['200', '980'], ['60', '980'], ['', '']]],
    ['Hardware', 'Hinges', 'Soft-close hinge', 'pcs', 'HNG-SC', '100', [['500', '85'], ['', ''], ['150', '88']]],
    ['Hardware', 'Screws', 'Screw 1.5 inch', 'box', 'SCR-15', '10', [['40', '120'], ['', ''], ['', '']]],
    ['Finishing', 'Adhesives', 'Wood adhesive 5L', 'can', '', '5', [['', ''], ['', ''], ['', '']]],
  ];
  return [head, ...items.map(([g, c, n, u, sku, re, q]) => [g, c, n, u, sku, re, ...stores.flatMap((_, i) => q[i % q.length] ?? ['', ''])])];
}

/**
 * Catalog import in two steps: the sheet is checked on the server and shown as a preview (nothing saved), and only a
 * sheet whose every row is clean can be imported - all rows or none.
 */
function ImportTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const ref = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [file, setFile] = useState('');
  const [plan, setPlan] = useState<any | null>(null);
  const [ignored, setIgnored] = useState<string[]>([]);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const { stores: allStores } = usePlants();
  const storeNames = allStores.filter((x) => x.active).map((x) => x.name as string);
  const check = useMutation({
    mutationFn: ({ rows: r, skipped }: { rows: any[]; skipped: string[] }) => api.post('/inventory/import', { rows: r, preview: true, ignoredColumns: skipped }),
    onSuccess: (p: any) => { setPlan(p); setOnlyProblems(!p.ok); },
    onError: (e) => toast.error(e),
  });
  const save = useMutation({
    mutationFn: () => api.post('/inventory/import', { rows, ignoredColumns: ignored }),
    onSuccess: (r: any) => {
      toast.success(`Imported ${r.created} item${r.created === 1 ? '' : 's'}`, `${r.openings} with opening stock worth ${money(r.stockValue)}${r.groups || r.categories ? ` · ${r.groups} new group${r.groups === 1 ? '' : 's'}, ${r.categories} new categor${r.categories === 1 ? 'y' : 'ies'}` : ''}`);
      setRows([]); setPlan(null); setFile('');
      qc.invalidateQueries();
    },
    // the sheet changed under us (e.g. someone added an item meanwhile): show the fresh check
    onError: (e: any) => { if (e?.data?.preview) { setPlan(e.data.preview); setOnlyProblems(true); } toast.error(e); },
  });
  // "1,200" / "₹ 85" -> 1200 / 85; anything else is sent as written so the check can point at it
  const toNum = (v?: string) => { const t = (v ?? '').replace(/[₹$,\s]/g, ''); if (!t) return undefined; const n = Number(t); return Number.isFinite(n) ? n : v; };
  const pick = async (f?: File) => {
    if (!f) return;
    setPlan(null);
    try {
      const table = await readTable(f);
      const cols = storeColumns(table, ['qty', 'quantity', 'opening qty', 'opening quantity'], ['unit cost', 'cost', 'rate', 'price']);
      const skipped = ignoredColumns(table, ALIASES, cols);
      setIgnored(skipped);
      const objs = toCatalogRows(table, ALIASES, cols).filter((r) => Object.values(r).some((v) => String(v ?? '').trim()));
      if (!objs.length) return toast.warn('No rows found in that file', 'The first row must be the header, with at least Group, Category, Name and Unit columns.');
      const parsed = objs.map((r) => ({ ...r, reorderLevel: toNum(r.reorderLevel), openingQty: toNum(r.openingQty), unitCost: toNum(r.unitCost), stores: r.stores.map((x) => ({ store: x.store, qty: toNum(x.qty), unitCost: toNum(x.cost) })) }));
      setRows(parsed);
      setFile(f.name);
      check.mutate({ rows: parsed, skipped });
    } catch (e) { toast.error(e); }
  };
  const shown = (plan?.rows ?? []).filter((r: any) => !onlyProblems || r.errors.length);
  const sm = plan?.summary;
  return (
    <Card className="p-6">
      <p className="font-semibold">Import items from a spreadsheet</p>
      <div className="mt-3 rounded-xl border bg-surface-2/40 p-4 text-sm">
        <p className="font-medium">How to fill the sheet</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted">
          <li><b className="text-fg">Required columns:</b> Group, Category, Name, Unit. <b className="text-fg">Optional:</b> SKU, Reorder level.</li>
          <li><b className="text-fg">Opening stock, store by store:</b> add two columns for every store that holds stock, named after the store - <code className="rounded bg-surface px-1">Qty (Store name)</code> and <code className="rounded bg-surface px-1">Unit cost (Store name)</code>. Leave them empty for a store that holds none.{storeNames.length > 0 && <> Your stores: {storeNames.map((n) => <code key={n} className="mr-1 rounded bg-surface px-1">{n}</code>)}</>}</li>
          <li>A quantity needs its unit cost, and a cost needs its quantity. Store names must match the stores above.</li>
          <li><b className="text-fg">Only a store's manager (or the Admin) can enter opening stock for that store, and a store needs a manager before any stock can be entered.</b> A row for a store you do not manage rejects the whole sheet.</li>
          <li>Each item is registered once. Items already in the catalog, repeated names and reused SKUs are rejected; change existing stock with a stock adjustment.</li>
          <li>Older sheets with single <code className="rounded bg-surface px-1">Qty</code>, <code className="rounded bg-surface px-1">Unit cost</code> and <code className="rounded bg-surface px-1">Store</code> columns still work (one store per item).</li>
          <li><b className="text-fg">Nothing is imported unless every row is correct.</b> You see a preview first, with each problem listed against its row. Columns with data that are not recognised also stop the import.</li>
        </ul>
      </div>
      {/* reset the input so choosing the same (corrected) file again still fires onChange */}
      <input ref={ref} hidden type="file" accept=".csv,.xlsx,.xls" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="outline" loading={check.isPending} onClick={() => ref.current?.click()}><Upload />{plan ? 'Choose another file' : 'Choose file'}</Button>
        <Button variant="ghost" onClick={() => downloadCsv('furniture-catalog-demo.csv', buildDemo(storeNames))}><Download />Download demo file</Button>
        {plan && <Button className="ml-auto" disabled={!plan.ok} loading={save.isPending} onClick={() => save.mutate()}>Import all {sm.rows} row{sm.rows === 1 ? '' : 's'}</Button>}
      </div>
      {plan && (
        <div className="mt-5 space-y-3">
          <div className={plan.ok ? 'rounded-lg border border-ok/30 bg-ok-soft p-3 text-sm' : 'rounded-lg border border-bad/30 bg-bad-soft p-3 text-sm'}>
            <p className="font-medium">{plan.ok ? `Ready: ${file} - every row is correct.` : `${sm.invalid ? `${sm.invalid} of ${sm.rows} row${sm.rows === 1 ? '' : 's'} need fixing` : 'The sheet needs fixing'} - nothing will be imported until the sheet is correct.`}</p>
            {!!plan.sheetErrors?.length && <ul className="mt-1 list-disc pl-5 text-bad">{plan.sheetErrors.map((x: string) => <li key={x}>{x}</li>)}</ul>}
            <p className="mt-0.5 text-muted">{sm.rows} item{sm.rows === 1 ? '' : 's'} · {sm.withStock} with opening stock worth {money(sm.stockValue)} · {sm.newGroups} new group{sm.newGroups === 1 ? '' : 's'} · {sm.newCategories} new categor{sm.newCategories === 1 ? 'y' : 'ies'}</p>
          </div>
          {!plan.ok && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} />Only rows with problems</label>}
          <DataTable data={shown} dense rowClassName={(r: any) => (r.errors.length ? 'bg-bad-soft/40' : '')} empty={{ title: 'No rows to show' }}
            columns={[
              { header: 'Row', accessorKey: 'row', cell: ({ getValue }: any) => <span className="tabular text-muted">{getValue()}</span> },
              { header: 'Item', accessorKey: 'name', cell: ({ row: { original: r } }: any) => <div className="min-w-[14rem]"><p className="font-medium">{r.name || <span className="text-bad">(no name)</span>}</p><p className="text-xs text-muted">{r.group}{r.newGroup && <Badge tone="info" className="ml-1">new</Badge>} › {r.category}{r.newCategory && <Badge tone="info" className="ml-1">new</Badge>}{r.sku ? ` · ${r.sku}` : ''}</p></div> },
              { header: 'Unit', accessorKey: 'unit' },
              { header: 'Qty', accessorKey: 'openingQty', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{getValue() ? num(getValue()) : '—'}</span> },
              { header: 'Avg unit cost', accessorKey: 'unitCost', meta: { className: 'text-right' }, cell: ({ row: { original: r } }: any) => <span className="tabular">{r.openingQty ? money(r.unitCost) : '—'}</span> },
              { header: 'Value', accessorKey: 'value', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{getValue() ? money(getValue()) : '—'}</span> },
              { header: 'Stores', accessorKey: 'store', cell: ({ row: { original: r } }: any) => r.openings?.length ? <ul className="min-w-[12rem] space-y-0.5 text-xs text-muted">{r.openings.map((x: any) => <li key={x.storeId}><span className="font-medium text-fg">{x.store}</span>: {num(x.qty)} × {money(x.unitCost)}</li>)}</ul> : <span className="text-muted">—</span> },
              { header: 'Check', id: 'check', enableSorting: false, cell: ({ row: { original: r } }: any) => r.errors.length ? <ul className="min-w-[16rem] list-disc pl-4 text-xs text-bad">{r.errors.map((x: string) => <li key={x}>{x}</li>)}</ul> : <Badge tone="ok">OK</Badge> },
            ] as any} />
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
