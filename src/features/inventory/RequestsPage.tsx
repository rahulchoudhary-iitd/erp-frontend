import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, PackageCheck, PackageX, Plus, Repeat2, Search, Trash2, Truck, Undo2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useDebounced } from '@/lib/hooks';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { Avatar, PageHeader } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDateTime, money, num } from '@/lib/format';
import StockUploadModal from '@/components/StockUploadModal';
import { idOf, usePlants, useProjects } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { AdjustmentSheet, ReturnSheet } from './DocSheet';
import { ItemPicker, PlantStoreFilter, REQ_STATUS_LABEL, StockHint } from './shared';

// ----------------------------------------------------------------------------- new request
export function NewRequest({ open, onClose, preset }: { open: boolean; onClose: () => void; preset?: { deliverableId?: string } }) {
  const toast = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const { options: projects } = useProjects();
  const { me } = useAuth();
  const [f, setF] = useState<any>({ projectId: '', deliverableId: '', notes: '', neededBy: '', lines: [{ itemId: '', label: '', qty: '', storeId: '' }] });
  const dels = useQuery({ queryKey: ['deliverables', f.projectId], queryFn: () => api.get(`/projects/${f.projectId}/deliverables`), enabled: open && !!f.projectId });
  const pre = useQuery({ queryKey: ['deliverable', preset?.deliverableId], queryFn: () => api.get(`/deliverables/${preset!.deliverableId}`), enabled: open && !!preset?.deliverableId });
  useEffect(() => { if (open) setF({ projectId: '', deliverableId: '', notes: '', neededBy: '', lines: [{ itemId: '', label: '', qty: '', storeId: '' }] }); }, [open]);
  useEffect(() => { if (pre.data) setF((x: any) => ({ ...x, projectId: pre.data.project.id, deliverableId: pre.data.id })); }, [pre.data]);
  const mine = (dels.data?.deliverables ?? []).filter((d: any) => d.kind === 'furniture' && d.ownerId === me?.user.id);
  const deliverable = mine.find((d: any) => d.id === f.deliverableId);
  const { plants } = usePlants(open);
  const plant = plants.find((p: any) => p.id === deliverable?.plantId);
  const itemIds = [...new Set(f.lines.map((l: any) => l.itemId).filter(Boolean))].join(',');
  const avail = useQuery({ queryKey: ['availability', itemIds], queryFn: () => api.get<any>('/inventory/availability', { itemIds }), enabled: open && !!itemIds, staleTime: 10_000 });
  const stores: any[] = avail.data?.stores ?? [];
  const valid = f.lines.some((l: any) => l.itemId && +l.qty > 0) && !!f.deliverableId;
  const m = useMutation({
    mutationFn: () => api.post('/inventory/requests', { deliverableId: f.deliverableId, notes: f.notes || undefined, neededBy: f.neededBy || undefined, lines: f.lines.filter((l: any) => l.itemId && +l.qty > 0).map((l: any) => ({ itemId: l.itemId, qty: +l.qty, storeId: l.storeId || undefined })) }),
    onSuccess: (r) => { toast.success('Request submitted'); qc.invalidateQueries({ queryKey: ['mreq'] }); onClose(); nav(`/inventory/requests/${idOf(r)}`); }, onError: (e) => toast.error(e),
  });
  const fromBom = useMutation({ mutationFn: () => api.post('/inventory/requests/from-bom', { deliverableId: f.deliverableId }), onSuccess: (r) => { toast.success('Request created from BOM'); qc.invalidateQueries({ queryKey: ['mreq'] }); onClose(); nav(`/inventory/requests/${idOf(r)}`); }, onError: (e) => toast.error(e) });
  const set = (i: number, p: any) => setF({ ...f, lines: f.lines.map((l: any, j: number) => (j === i ? { ...l, ...p } : l)) });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} size="lg" title="Request material" description="Say what you need and what it is for. An approver then decides what to supply."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!valid} onClick={() => m.mutate()}>Submit request</Button></>}>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project" required><Combobox value={f.projectId} onChange={(v) => setF({ ...f, projectId: v, deliverableId: '' })} options={projects} placeholder="Choose project" /></Field>
          <Field label="Deliverable" required hint={f.projectId && !mine.length ? 'You are not the production in-charge of any deliverable in this project' : plant ? `Produced at ${plant.name}. Cost is booked to the deliverable when issued.` : 'Only deliverables you produce. Cost is booked here when issued.'}><Combobox disabled={!f.projectId} value={f.deliverableId} onChange={(v) => setF({ ...f, deliverableId: v })} options={mine.map((d: any) => ({ value: d.id, label: d.name, hint: d.statusName }))} placeholder="Choose deliverable" /></Field>
        </div>
        {deliverable?.bomId && <div className="flex items-center justify-between rounded-xl border border-brand/30 bg-brand-soft/40 p-3 text-sm"><span>This deliverable has a bill of materials. Generate the request from it.</span><Button size="sm" loading={fromBom.isPending} onClick={() => fromBom.mutate()}>Use BOM</Button></div>}
        <div>
          <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Items</p><Button size="sm" variant="outline" onClick={() => setF({ ...f, lines: [...f.lines, { itemId: '', label: '', qty: '', storeId: '' }] })}><Plus />Add line</Button></div>
          <div className="space-y-3">{f.lines.map((l: any, i: number) => (
            <div key={i} className="space-y-1.5">
              <div className="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-center gap-2"><ItemPicker allowCreate value={l.itemId} selectedLabel={l.label} onChange={(id, it) => set(i, { itemId: id, label: it?.name ?? l.label, unit: it?.unit, storeId: '' })} /><div className="relative"><Input type="number" min="0" step="any" placeholder="Qty" value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} />{l.unit && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted">{l.unit}</span>}</div><Button variant="ghost" size="icon-sm" className="text-bad" disabled={f.lines.length === 1} onClick={() => setF({ ...f, lines: f.lines.filter((_: any, j: number) => j !== i) })}><Trash2 /></Button></div>
              {l.itemId && stores.length > 1 && <div className="grid grid-cols-[minmax(0,1fr)] gap-1 pl-1 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center"><Select size="sm" allowEmpty emptyLabel={plant?.primaryStoreId ? `Plant's main store (${plant.stores.find((s: any) => s.id === plant.primaryStoreId)?.name})` : 'Default store'} placeholder="Store" value={l.storeId} onChange={(v) => set(i, { storeId: v })} options={stores.map((s) => ({ value: s.id, label: `${s.name}${s.plantName ? ` · ${s.plantName}` : ''}`, hint: `${num(avail.data?.items?.[l.itemId]?.[s.id] ?? 0)} ${l.unit ?? ''}` }))} /><StockHint stores={stores} qtys={avail.data?.items?.[l.itemId]} unit={l.unit} chosen={l.storeId || plant?.primaryStoreId} /></div>}
            </div>
          ))}</div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Needed by"><Input type="date" value={f.neededBy} onChange={(e) => setF({ ...f, neededBy: e.target.value })} /></Field><Field label="Notes"><Textarea rows={1} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- tabs
function RequestsTab() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [status, setStatus] = useState(sp.get('status') ?? '');
  const [mine, setMine] = useState(false);
  const [actionable, setActionable] = useState(sp.get('actionable') === 'true');
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [pf, setPf] = useState({ plantId: '', storeId: '' });
  const { data, isLoading } = useQuery({ queryKey: ['mreq', status, mine, actionable, pf, page, dq], queryFn: () => api.get('/inventory/requests', { q: dq.trim() || undefined, status, mine, actionable, plantId: pf.plantId || undefined, storeId: pf.storeId || undefined, page, limit: 25 }), placeholderData: (p) => p });
  const cols = [
    { header: '#', accessorKey: 'number', cell: ({ getValue }: any) => <span className="font-mono font-semibold">REQ-{String(getValue()).padStart(4, '0')}</span> },
    { header: 'For', accessorKey: 'deliverableName', cell: ({ row: { original: r } }: any) => <div><p className="font-medium">{r.deliverableName ?? r.projectName}</p>{r.deliverableName && <p className="text-xs text-muted">{r.projectName}</p>}</div> },
    { header: 'Plant', accessorKey: 'plantName', cell: ({ row: { original: r } }: any) => <div><p>{r.plantName ?? '—'}</p><p className="text-xs text-muted">{[...new Set(r.lines.map((l: any) => l.storeName).filter(Boolean))].join(', ')}</p></div> },
    { header: 'Lines', accessorKey: 'lines', enableSorting: false, cell: ({ getValue }: any) => <span className="text-muted">{getValue().length} item{getValue().length === 1 ? '' : 's'}</span> },
    { header: 'Requested by', accessorKey: 'requestedByUser', enableSorting: false, cell: ({ getValue }: any) => getValue() ? <span className="flex items-center gap-2"><Avatar name={getValue().name} size={22} />{getValue().name}</span> : '—' },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="text-muted">{fmtDateTime(getValue())}</span> },
    { header: 'Decided', accessorKey: 'decidedAt', cell: ({ row: { original: r } }: any) => r.decidedAt ? <div className="text-xs"><p className="font-medium">{r.decidedByName}</p><p className="text-muted">{fmtDateTime(r.decidedAt)}</p></div> : <span className="text-muted">—</span> },
    { header: 'Status', accessorKey: 'status', cell: ({ row: { original: r } }: any) => <StatusBadge status={r.status} /> },
  ];
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3"><div className="w-64"><Input leading={<Search />} placeholder="Search request #, project, item…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div><PlantStoreFilter value={pf} onChange={(v) => { setPf(v); setPage(1); }} /><div className="w-44"><Select allowEmpty emptyLabel="Any status" placeholder="Any status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={['pending', 'approved', 'rejected', 'cancelled'].map((s) => ({ value: s, label: REQ_STATUS_LABEL[s] }))} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />Mine only</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={actionable} onChange={(e) => setActionable(e.target.checked)} />Pending provide</label></div>
      <DataTable columns={cols as any} data={data?.items} loading={isLoading} onRowClick={(r: any) => nav(`/inventory/requests/${idOf(r)}`)} page={data && { page, limit: 25, total: data.total, onChange: setPage }} empty={{ icon: ClipboardList, title: 'No material requests', description: 'Request material for a deliverable you own.' }} />
    </>
  );
}

function ReceiptsTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['pending-receipts'], queryFn: () => api.get<any[]>('/inventory/movements/pending') });
  const rec = useMutation({ mutationFn: (id: string) => api.post(`/inventory/movements/${id}/receive`, {}), onSuccess: () => { toast.success('Marked as received'); qc.invalidateQueries({ queryKey: ['pending-receipts'] }); qc.invalidateQueries({ queryKey: ['tool-allocations'] }); qc.invalidateQueries({ queryKey: ['mreq'] }); qc.invalidateQueries({ queryKey: ['stock'] }); }, onError: (e) => toast.error(e) });
  const cols = [
    { header: 'Item', accessorKey: 'itemName', cell: ({ row: { original: m } }: any) => <div><p className="font-medium">{m.itemName}</p><p className="text-xs text-muted">{m.requestNumber ? `REQ-${String(m.requestNumber).padStart(4, '0')} · ` : m.allocated ? 'Tool allocation · ' : ''}{m.forName}</p>{m.comment && <p className="text-xs italic text-muted">“{m.comment}”</p>}</div> },
    { header: 'Quantity', accessorKey: 'qty', cell: ({ row: { original: m } }: any) => <span className="tabular font-medium">{num(m.qty)} {m.unit}</span> },
    { header: 'For', accessorKey: 'forName', enableSorting: false, cell: ({ row: { original: m } }: any) => <span className="text-muted">{m.forName}</span> },
    { header: 'Dispatched', accessorKey: 'dispatchedAt', cell: ({ getValue }: any) => <span className="text-muted">{fmtDateTime(getValue())}</span> },
    { header: '', id: 'a', enableSorting: false, cell: ({ row: { original: m } }: any) => <Button size="sm" loading={rec.isPending && rec.variables === m.id} onClick={() => rec.mutate(m.id)}><PackageCheck />Received</Button> },
  ];
  return (<><div className="mb-4 flex items-center justify-between"><p className="text-sm text-muted">Material the store has sent you. Confirm it when it arrives - the cost is already booked to your deliverable.</p></div>
    <DataTable columns={cols as any} data={data} loading={isLoading} empty={{ icon: Truck, title: 'Nothing in transit', description: 'Dispatched stock waiting for confirmation appears here.' }} /></>);
}

function ReturnsTab() {
  const { can, me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [pf, setPf] = useState({ plantId: '', storeId: '' });
  const [sel, setSel] = useState<any | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['returns', pf, page], queryFn: () => api.get('/inventory/returns', { plantId: pf.plantId || undefined, storeId: pf.storeId || undefined, page, limit: 25 }), placeholderData: (p) => p });
  const act = useMutation({ mutationFn: ({ id, a, reason }: any) => api.post(`/inventory/returns/${id}/${a}`, a === 'reject' ? { reason } : {}), onSuccess: () => { qc.invalidateQueries({ queryKey: ['returns'] }); qc.invalidateQueries({ queryKey: ['stock'] }); }, onError: (e) => toast.error(e) });
  const cols = [
    { header: '#', accessorKey: 'number', cell: ({ getValue }: any) => <span className="font-mono font-semibold">RET-{String(getValue()).padStart(4, '0')}</span> },
    { header: 'Items', accessorFn: (r: any) => r.summary, enableSorting: false, cell: ({ row: { original: r } }: any) => <div className="space-y-0.5">
      {r.lines.slice(0, 3).map((l: any) => <p key={l.id} className="flex flex-wrap items-center gap-1.5"><span className="font-medium">{l.itemName}</span><span className="tabular text-muted">{num(l.qty)} {l.unit}</span>{l.isTool && <ToolBadge l={l} />}</p>)}
      {r.lines.length > 3 && <p className="text-xs text-muted">and {r.lines.length - 3} more</p>}
      {r.reason && <p className="text-xs text-muted">{r.reason}</p>}</div> },
    { header: 'From', accessorKey: 'projectName', enableSorting: false, cell: ({ row: { original: r } }: any) => <div><p className="text-muted">{r.deliverableName ?? r.projectName}</p>{r.plantName && <p className="text-xs text-subtle">{r.plantName}</p>}</div> },
    { header: 'Back to', accessorKey: 'toName', enableSorting: false, cell: ({ getValue }: any) => <span className="text-muted">{getValue() ?? '—'}</span> },
    { header: 'By', accessorKey: 'requestedByUser', enableSorting: false, cell: ({ getValue }: any) => getValue()?.name ?? '—' },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} label={getValue() === 'lost' ? 'Written off' : undefined} /> },
    { header: '', id: 'a', enableSorting: false, cell: ({ row: { original: r } }: any) => (
      <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
        {r.can?.approve && <><Button size="sm" variant="outline" onClick={() => act.mutate({ id: idOf(r), a: 'reject' })}>Reject</Button><Button size="sm" onClick={() => act.mutate({ id: idOf(r), a: 'approve' })}>{r.lines.every((l: any) => l.condition === 'lost') ? 'Approve write-off' : 'Approve'}</Button></>}
        {r.status === 'approved' && r.requestedBy === me?.user.id && <Button size="sm" onClick={() => act.mutate({ id: idOf(r), a: 'dispatch' })}>Mark dispatched</Button>}
        {r.can?.receive && <Button size="sm" onClick={() => act.mutate({ id: idOf(r), a: 'receive' })}>Receive</Button>}
        {['pending', 'approved'].includes(r.status) && <Button size="sm" variant="ghost" onClick={() => act.mutate({ id: idOf(r), a: 'cancel' })}>Cancel</Button>}
      </div>) },
  ];
  return (<><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex gap-3"><PlantStoreFilter value={pf} onChange={(v) => { setPf(v); setPage(1); }} /></div>{can('inventory.request') && <Button onClick={() => setOpen(true)}><Undo2 />New return</Button>}</div>
    <DataTable columns={cols as any} data={data?.items} loading={isLoading} onRowClick={setSel} page={data && { page, limit: 25, total: data.total, onChange: setPage }} empty={{ icon: Undo2, title: 'No returns' }} /><ReturnSheet r={sel && (data?.items.find((x: any) => x.id === sel.id) ?? sel)} onClose={() => setSel(null)} /><NewReturn open={open} onClose={() => setOpen(false)} /></>);
}

export const ToolBadge = ({ l }: { l: any }) => <Badge tone={l.condition === 'lost' ? 'bad' : l.condition === 'damaged' ? 'warn' : 'info'}>{l.condition === 'lost' ? (l.writtenOff ? 'Tool · written off' : 'Tool · lost') : l.condition === 'damaged' ? 'Tool · damaged' : 'Tool'}</Badge>;

const blankLine = () => ({ key: Math.random().toString(36).slice(2), itemId: '', label: '', qty: '', condition: 'good', isTool: false });

/** One item on a new return: what the deliverable holds of it, and for a tool, the state it comes back in. */
function ReturnLineRow({ line, deliverableId, onChange, onRemove }: { line: any; deliverableId: string; onChange: (p: any) => void; onRemove?: () => void }) {
  const held = useQuery({ queryKey: ['held', deliverableId, line.itemId], queryFn: () => api.get('/inventory/held', { deliverableId, itemId: line.itemId }), enabled: !!deliverableId && !!line.itemId });
  useEffect(() => { if (held.data && !!held.data.isTool !== line.isTool) onChange({ isTool: !!held.data.isTool }); }, [held.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const over = held.data && +line.qty > held.data.qty + 1e-9;
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <div className="grid grid-cols-[minmax(0,1fr)_8rem_auto] items-start gap-2">
        <ItemPicker value={line.itemId} selectedLabel={line.label} onChange={(id, it) => onChange({ itemId: id, label: it?.name ?? '', isTool: !!it?.isTool, condition: 'good' })} />
        <div><Input type="number" min="0" step="any" placeholder="Qty" value={line.qty} onChange={(e) => onChange({ qty: e.target.value })} />{held.data && <p className={`mt-1 text-xs ${over ? 'text-bad' : 'text-muted'}`}>{num(held.data.qty)} held</p>}</div>
        {onRemove ? <Button size="icon" variant="ghost" aria-label="Remove line" onClick={onRemove}><Trash2 /></Button> : <span className="w-9" />}
      </div>
      {line.isTool && <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Tool condition">
        {([['good', 'Good', 'Back on the shelf'], ['damaged', 'Damaged', 'Back, noted as damaged'], ['lost', 'Lost', 'Not coming back - written off when approved']] as const).map(([c, t, h]) => (
          <button key={c} type="button" role="radio" aria-checked={line.condition === c} onClick={() => onChange({ condition: c })} className={`rounded-lg border p-2 text-left text-sm transition-colors ${line.condition === c ? 'border-brand/40 bg-brand-soft/30' : 'hover:bg-surface-2'}`}><span className="block font-medium">{t}</span><span className="text-xs text-muted">{h}</span></button>
        ))}</div>}
    </div>
  );
}

function NewReturn({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { options: projects } = useProjects();
  const fresh = () => ({ projectId: '', deliverableId: '', reason: '', lines: [blankLine()] });
  const [f, setF] = useState<any>(fresh);
  useEffect(() => { if (open) setF(fresh()); }, [open]);
  const dels = useQuery({ queryKey: ['deliverables', f.projectId], queryFn: () => api.get(`/projects/${f.projectId}/deliverables`), enabled: open && !!f.projectId });
  const set = (i: number, p: any) => setF((x: any) => ({ ...x, lines: x.lines.map((l: any, j: number) => (j === i ? { ...l, ...p } : l)) }));
  const chosen = f.lines.filter((l: any) => l.itemId && +l.qty > 0);
  const anyLost = chosen.some((l: any) => l.isTool && l.condition === 'lost');
  const allLost = chosen.length > 0 && chosen.every((l: any) => l.isTool && l.condition === 'lost');
  const twice = new Set(chosen.map((l: any) => l.itemId)).size !== chosen.length;
  const m = useMutation({
    mutationFn: () => api.post('/inventory/returns', { deliverableId: f.deliverableId, reason: f.reason || undefined, lines: chosen.map((l: any) => ({ itemId: l.itemId, qty: +l.qty, condition: l.isTool ? l.condition : undefined })) }),
    onSuccess: () => { toast.success(allLost ? 'Reported lost - waiting for approval' : 'Return requested'); qc.invalidateQueries({ queryKey: ['returns'] }); qc.invalidateQueries({ queryKey: ['tools'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} size="lg" title="Return to the store" description="Send unused material or tools back from one deliverable. The deliverable's cost (material only - tools never cost it) and the store's stock change when the store receives them."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!chosen.length || !f.deliverableId || twice || (anyLost && !f.reason.trim())} onClick={() => m.mutate()}>{allLost ? 'Report lost' : 'Request return'}</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Project"><Combobox value={f.projectId} onChange={(v) => setF({ ...f, projectId: v, deliverableId: '' })} options={projects} /></Field><Field label="Deliverable"><Combobox disabled={!f.projectId} value={f.deliverableId} onChange={(v) => setF({ ...f, deliverableId: v })} options={(dels.data?.deliverables ?? []).filter((d: any) => d.kind === 'furniture').map((d: any) => ({ value: d.id, label: d.name }))} /></Field></div>
        <div>
          <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Items</p><Button size="sm" variant="outline" onClick={() => setF({ ...f, lines: [...f.lines, blankLine()] })}><Plus />Add line</Button></div>
          <div className="space-y-2">{f.lines.map((l: any, i: number) => <ReturnLineRow key={l.key} line={l} deliverableId={f.deliverableId} onChange={(p) => set(i, p)} onRemove={f.lines.length > 1 ? () => setF({ ...f, lines: f.lines.filter((_: any, j: number) => j !== i) }) : undefined} />)}</div>
          {twice && <p className="mt-2 text-sm text-bad">An item is listed twice - put it on one line.</p>}
        </div>
        <Field label="Reason" hint={anyLost ? 'Required: how the tool was lost' : undefined}><Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function AdjustmentsTab() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { options: projects } = useProjects();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<any | null>(null);
  const [f, setF] = useState<any>({ kind: 'decrease', itemId: '', label: '', qty: '', reason: '', projectId: '', deliverableId: '', storeId: '' });
  const { stores: allStores } = usePlants();
  // only a store's manager can ask for a change to its stock, so only those stores are offered
  const mine = allStores.filter((s) => s.active && s.canChangeStock);
  const storeOptions = mine.map((s) => ({ value: s.id, label: s.name, hint: s.plantName }));
  const [uploading, setUploading] = useState(false);
  const dels = useQuery({ queryKey: ['deliverables', f.projectId], queryFn: () => api.get(`/projects/${f.projectId}/deliverables`), enabled: open && f.kind === 'wastage' && !!f.projectId });
  const { data, isLoading } = useQuery({ queryKey: ['adjustments', page], queryFn: () => api.get('/inventory/adjustments', { page, limit: 25 }), placeholderData: (p) => p });
  const act = useMutation({ mutationFn: ({ id, a }: any) => api.post(`/inventory/adjustments/${id}/${a}`), onSuccess: () => { qc.invalidateQueries({ queryKey: ['adjustments'] }); qc.invalidateQueries({ queryKey: ['stock'] }); }, onError: (e) => toast.error(e) });
  const create = useMutation({ mutationFn: () => api.post('/inventory/adjustments', { kind: f.kind, itemId: f.itemId, qty: +f.qty, reason: f.reason, deliverableId: f.kind === 'wastage' && f.deliverableId ? f.deliverableId : undefined, storeId: f.storeId || undefined }), onSuccess: () => { toast.success('Submitted for approval'); qc.invalidateQueries({ queryKey: ['adjustments'] }); setOpen(false); }, onError: (e) => toast.error(e) });
  const cols = [
    { header: '#', accessorKey: 'number', cell: ({ getValue }: any) => <span className="font-mono font-semibold">ADJ-{String(getValue()).padStart(4, '0')}</span> },
    { header: 'Item', accessorKey: 'itemName', cell: ({ row: { original: r } }: any) => <div><p className="font-medium">{r.itemName}</p><p className="text-xs text-muted">{r.reason}</p></div> },
    { header: 'Store', accessorKey: 'locationName', cell: ({ row: { original: r } }: any) => <div><p>{r.locationName ?? '—'}</p>{r.plantName && <p className="text-xs text-muted">{r.plantName}</p>}</div> },
    { header: 'Type', accessorKey: 'kind', cell: ({ getValue }: any) => <Badge tone={getValue() === 'increase' ? 'ok' : getValue() === 'wastage' ? 'warn' : 'bad'}>{getValue()}</Badge> },
    { header: 'Qty', accessorKey: 'qty', cell: ({ getValue }: any) => <span className="tabular">{num(getValue())}</span> },
    { header: 'Value', accessorKey: 'valueImpact', cell: ({ getValue }: any) => getValue() ? <span className={`tabular ${getValue() < 0 ? 'text-bad' : 'text-ok'}`}>{money(getValue())}</span> : '—' },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
    { header: '', id: 'a', enableSorting: false, cell: ({ row: { original: r } }: any) => r.status === 'pending' && <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>{r.can?.decide && <><Button size="sm" variant="outline" onClick={() => act.mutate({ id: idOf(r), a: 'reject' })}>Reject</Button><Button size="sm" onClick={() => act.mutate({ id: idOf(r), a: 'approve' })}>Approve</Button></>}<Button size="sm" variant="ghost" onClick={() => act.mutate({ id: idOf(r), a: 'cancel' })}>Cancel</Button></div> },
  ];
  return (
    <>
      <div className="mb-4 flex items-center justify-between"><p className="text-sm text-muted">Damage, loss, count corrections and wastage. Nothing moves until it is approved.</p>{can('inventory.adjust', 'inventory.store_manager') && <Button variant="outline" onClick={() => setUploading(true)}><Upload />Upload sheet</Button>}{can('inventory.adjust') && <Button onClick={() => { setF({ kind: 'decrease', itemId: '', label: '', qty: '', reason: '', projectId: '', deliverableId: '', storeId: '' }); setOpen(true); }}><Repeat2 />New adjustment</Button>}</div>
      <DataTable columns={cols as any} data={data?.items} loading={isLoading} onRowClick={setSel} page={data && { page, limit: 25, total: data.total, onChange: setPage }} empty={{ icon: PackageX, title: 'No adjustments' }} /><AdjustmentSheet a={sel && (data?.items.find((x: any) => x.id === sel.id) ?? sel)} onClose={() => setSel(null)} />
      <StockUploadModal open={uploading} onClose={() => setUploading(false)} endpoint="/inventory/adjustments/import" title="Upload stock adjustments" invalidate={[['adjustments'], ['stock']]} doneText={(r) => `${r.created} adjustment request${r.created === 1 ? '' : 's'} raised`}
        intro={<li><b className="text-fg">Each row becomes a request</b> for the plant head to approve. Nothing moves until it is approved; an approved increase comes in at the price you gave.</li>}
        demo={async () => { const items = ((await api.get<any>('/inventory/stock', { limit: 2 })).items ?? []).map((i: any) => i.name); const s = mine[0]?.name ?? 'Main store'; return [['Item', 'Store', 'Increase/Decrease', 'Qty', 'Price', 'Reason'], [items[0] ?? 'Plywood 18mm BWP', s, 'Increase', '10', '2150', 'Count correction'], [items[1] ?? 'Soft-close hinge', s, 'Decrease', '2', '', 'Damaged in handling']]; }} />
      <Modal open={open} onOpenChange={setOpen} title="Stock adjustment" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={create.isPending} disabled={!f.itemId || !+f.qty || !f.reason.trim() || (f.kind === 'wastage' && !f.deliverableId && false)} onClick={() => create.mutate()}>Submit</Button></>}>
        <div className="space-y-4">
          <Field label="Type"><Select value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={[{ value: 'decrease', label: 'Decrease (damage / loss / count)' }, { value: 'increase', label: 'Increase (count correction)' }, { value: 'wastage', label: 'Wastage' }]} /></Field>
          <Field label="Store" hint="The store whose stock is counted or written off - only its manager (or the Admin) can ask for a change"><Select allowEmpty={mine.length === 1} emptyLabel={mine[0]?.name ?? 'Your store'} placeholder={mine.length ? 'Choose a store' : 'You manage no store'} value={f.storeId} onChange={(v) => setF({ ...f, storeId: v })} options={storeOptions} /></Field>
          <Field label="Item"><ItemPicker value={f.itemId} selectedLabel={f.label} onChange={(id, it) => setF({ ...f, itemId: id, label: it?.name ?? '' })} /></Field>
          {f.kind === 'wastage' && <div className="grid gap-4 sm:grid-cols-2"><Field label="Project"><Combobox clearable value={f.projectId} onChange={(v) => setF({ ...f, projectId: v, deliverableId: '' })} options={projects} placeholder="Optional" /></Field><Field label="Deliverable" hint="Wasted from material already issued to it"><Combobox clearable disabled={!f.projectId} value={f.deliverableId} onChange={(v) => setF({ ...f, deliverableId: v })} options={(dels.data?.deliverables ?? []).filter((d: any) => d.kind === 'furniture').map((d: any) => ({ value: d.id, label: d.name }))} /></Field></div>}
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Quantity"><Input type="number" min="0" step="any" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field>{f.kind === 'increase' && <p className="self-end pb-2 text-xs text-muted">Added at the current average cost.</p>}</div>
          <Field label="Reason" required><Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Water damage in godown" /></Field>
        </div>
      </Modal>
    </>
  );
}

export default function RequestsPage() {
  const { can } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [creating, setCreating] = useState(sp.get('new') === '1');
  const tab = sp.get('tab') ?? 'requests';
  return (
    <>
      <PageHeader title="Material requests" description="Request, approve, fulfil and receive material." actions={can('inventory.request') && <Button onClick={() => setCreating(true)}><Plus />New request</Button>} />
      <Tabs value={tab} onValueChange={(t) => setSp({ tab: t })}>
        <TabsList><TabsTrigger value="requests">Requests</TabsTrigger><TabsTrigger value="receipts">To receive</TabsTrigger><TabsTrigger value="returns">Returns</TabsTrigger>{can('inventory.adjust', 'inventory.adjust_approve', 'inventory.plant_head', 'inventory.store_manager') && <TabsTrigger value="adjustments">Adjustments</TabsTrigger>}</TabsList>
        <TabsContent value="requests"><RequestsTab /></TabsContent><TabsContent value="receipts"><ReceiptsTab /></TabsContent><TabsContent value="returns"><ReturnsTab /></TabsContent><TabsContent value="adjustments"><AdjustmentsTab /></TabsContent>
      </Tabs>
      <NewRequest open={creating} onClose={() => { setCreating(false); if (sp.get('new')) { sp.delete('new'); sp.delete('deliverable'); setSp(sp); } }} preset={{ deliverableId: sp.get('deliverable') ?? undefined }} />
    </>
  );
}
