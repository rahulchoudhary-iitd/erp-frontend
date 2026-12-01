import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Check, FileText, PackageX, Pencil, Plus, Repeat, RotateCcw, Search, Trash2, Undo2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal, Sheet } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { PageHeader, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Fact, Timeline } from '@/components/Timeline';
import { fmtDate, fmtDateTime, money, num } from '@/lib/format';
import { idOf, usePlants } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { useDebounced } from '@/lib/hooks';
import { ItemPicker, PlantStoreFilter } from '@/features/inventory/shared';

/** what a purchase request line still has to buy: quantity less what was closed as not needed */
const need = (l: any) => l.quantity - (l.closedQty ?? 0);
const PO_STATUS_LABEL: Record<string, string> = { pending_approval: 'Pending approval', approved: 'Approved', partially_received: 'Partly received', fully_received: 'Fully received', closed: 'Closed', cancelled: 'Cancelled' };

type Origin = { requestId: string; requestNumber: number; projectId: string | null; projectName: string | null; deliverableId: string | null; deliverableName: string | null };

/** The distinct project / deliverable origins of some lines (standalone lines have none). */
const originsOf = (lines: any[]): Origin[] => {
  const seen = new Map<string, Origin>();
  for (const l of lines ?? []) if (l.origin) seen.set(l.origin.deliverableId ?? l.origin.requestId, l.origin);
  return [...seen.values()];
};

/** "Deliverable · Project", optionally linked to the deliverable and to the material request it came from. */
function OriginRef({ o, links, request = true }: { o: Origin; links?: boolean; request?: boolean }) {
  const dl = o.deliverableName ?? o.projectName ?? '—';
  return (
    <span className="min-w-0">
      {links && o.projectId ? <Link className="font-medium text-brand hover:underline" to={`/projects/${o.projectId}${o.deliverableId ? `?d=${o.deliverableId}` : ''}`}>{dl}</Link> : <span className="font-medium">{dl}</span>}
      <span className="block text-xs font-normal text-muted">
        {o.deliverableName && o.projectName ? o.projectName : ''}
        {request && <>{o.deliverableName && o.projectName ? ' · ' : ''}{links ? <Link className="hover:underline" to={`/inventory/requests/${o.requestId}`}>request #{o.requestNumber}</Link> : `request #${o.requestNumber}`}</>}
      </span>
    </span>
  );
}

/** Compact "for" cell for list rows: the first origin plus how many more. */
const ForCell = ({ lines }: { lines: any[] }) => {
  const os = originsOf(lines);
  if (!os.length) return <span className="text-muted">Standalone</span>;
  return <div className="text-sm"><OriginRef o={os[0]} />{os.length > 1 && <span className="text-xs text-muted">+{os.length - 1} more</span>}</div>;
};

const useVendors = () => useQuery({ queryKey: ['vendors'], queryFn: () => api.get<any[]>('/procurement/vendors', { includeInactive: true }) });

// ----------------------------------------------------------------------------- purchase request sheet (quotes & allocation)
function PrSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: pr } = useQuery({ queryKey: ['pr', id], queryFn: () => api.get(`/procurement/requests/${id}`), enabled: !!id });
  const vendors = useVendors();
  const [quoting, setQuoting] = useState<any | null>(null);
  const [q, setQ] = useState<any>({ vendorId: '', unitPrice: '', gstPercent: '', quantityOffered: '', leadTimeDays: '', validUntil: '', notes: '' });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['pr'] }); qc.invalidateQueries({ queryKey: ['prs'] }); qc.invalidateQueries({ queryKey: ['allocations'] }); };
  const fail = (e: any) => toast.error(e);
  const addQuote = useMutation({ mutationFn: () => api.post(`/procurement/requests/${id}/lines/${quoting.id}/quotes`, { vendorId: q.vendorId, unitPrice: +q.unitPrice, gstPercent: +q.gstPercent > 0 ? +q.gstPercent : undefined, quantityOffered: +q.quantityOffered, leadTimeDays: q.leadTimeDays === '' ? undefined : +q.leadTimeDays, validUntil: q.validUntil || undefined, notes: q.notes || undefined }), onSuccess: () => { toast.success('Quote added'); setQuoting(null); refresh(); }, onError: fail });
  const allocate = useMutation({ mutationFn: (a: { line: any; quote: any }) => api.post(`/procurement/requests/${id}/lines/${a.line.id}/quotes/${a.quote.id}/allocate`, { qty: Math.min(a.quote.quantityOffered, need(a.line) - a.line.allocatedQty) }), onSuccess: refresh, onError: fail });
  const unallocate = useMutation({ mutationFn: (a: { line: any; quote: any }) => api.del(`/procurement/requests/${id}/lines/${a.line.id}/quotes/${a.quote.id}/allocation`), onSuccess: refresh, onError: fail });
  const cancelQuote = useMutation({ mutationFn: (a: { line: any; quote: any }) => api.del(`/procurement/requests/${id}/lines/${a.line.id}/quotes/${a.quote.id}`), onSuccess: refresh, onError: fail });
  const cancelLine = useMutation({ mutationFn: (lineId: string) => api.del(`/procurement/requests/${id}/lines/${lineId}`), onSuccess: refresh, onError: fail });
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()} width="max-w-3xl" title={pr ? `Purchase request #${pr.number}` : 'Purchase request'} description={pr ? `${pr.createdByName ?? ''} · ${pr.initiation.replace('_', ' ')}` : undefined}>
      {!pr ? <div className="p-5"><Skeleton className="h-48" /></div> : (
        <div className="space-y-5 p-5">
          <Card className="p-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Fact label="Raised by"><span>{pr.createdByName ?? '—'}<span className="block text-xs font-normal text-muted">{fmtDateTime(pr.createdAt)}</span></span></Fact>
              <Fact label="For">{originsOf(pr.lines).length ? <span className="space-y-1.5">{originsOf(pr.lines).map((o) => <span key={o.requestId + o.deliverableId} className="block"><OriginRef o={o} links /></span>)}</span> : 'Standalone'}</Fact>
              <Fact label="Status"><StatusBadge status={pr.status} /></Fact>
              <Fact label="Items">{pr.lines.length}</Fact>
              <Fact label="Estimated value">{money(pr.lines.reduce((a: number, l: any) => { const c = l.quotes.filter((x: any) => !x.cancelled); return a + (c.length ? Math.min(...c.map((x: any) => x.unitPrice)) * l.quantity : 0); }, 0))}</Fact>
              <Fact label="Quotes received">{pr.lines.reduce((a: number, l: any) => a + l.quotes.filter((x: any) => !x.cancelled).length, 0)}</Fact>
              <Fact label="Last activity">{pr.history?.length ? fmtDateTime(pr.history[pr.history.length - 1].at) : fmtDateTime(pr.updatedAt)}</Fact>
            </div>
            {pr.notes && <p className="mt-3 text-sm text-muted">{pr.notes}</p>}
          </Card>
          {pr.lines.map((l: any) => {
            const cheapest = Math.min(...l.quotes.filter((x: any) => !x.cancelled).map((x: any) => x.unitPrice));
            return (
              <Card key={l.id} className="overflow-hidden">
                <div className="flex items-center gap-3 border-b bg-surface-2 px-4 py-3">
                  <div className="min-w-0 flex-1"><p className="font-medium">{l.itemName}</p><p className="text-xs text-muted">{num(l.quantity)} {l.unit} · allocated {num(l.allocatedQty)} · received {num(l.receivedQty)}{l.closedQty > 0 ? ` · ${num(l.closedQty)} not needed` : ''}{l.origin ? ` · for ${l.origin.deliverableName ?? l.origin.projectName}${l.origin.deliverableName && l.origin.projectName ? ` (${l.origin.projectName})` : ''} · request #${l.origin.requestNumber}` : l.originNumber ? ` · from request #${l.originNumber}` : ''}{l.deliverToName ? ` · to ${l.deliverToName}` : ''}</p></div>
                  <StatusBadge status={l.status} />
                  {can('procurement.quote') && l.status !== 'cancelled' && <Button size="sm" variant="outline" onClick={() => { setQuoting(l); setQ({ vendorId: '', unitPrice: '', gstPercent: '', quantityOffered: String(l.quantity), leadTimeDays: '', validUntil: '', notes: '' }); }}><Plus />Quote</Button>}
                  {can('procurement.request', 'procurement.allocate') && l.status === 'open' && !l.allocatedQty && <Button size="icon-sm" variant="ghost" className="text-bad" onClick={() => cancelLine.mutate(l.id)}><Trash2 /></Button>}
                </div>
                {!l.quotes.length ? <p className="p-4 text-sm text-muted">No quotes yet.</p> : (
                  <ul className="divide-y">{l.quotes.map((x: any) => {
                    const a = x.allocation;
                    return (
                      <li key={x.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 text-sm ${x.cancelled ? 'opacity-50' : ''}`}>
                        <div className="min-w-0 flex-1"><p className="font-medium">{x.vendorName} {!x.cancelled && x.unitPrice === cheapest && l.quotes.length > 1 && <Badge tone="ok">Lowest</Badge>}</p><p className="text-xs text-muted">Offers {num(x.quantityOffered)} {l.unit}{x.leadTimeDays != null ? ` · ${x.leadTimeDays}d lead` : ''}{x.validUntil ? ` · valid to ${fmtDate(x.validUntil)}` : ''}{x.notes ? ` · ${x.notes}` : ''}</p><p className="text-xs text-muted">Quoted{x.quotedByName ? ` by ${x.quotedByName}` : ''} on {fmtDateTime(x.quotedAt)}{a && a.status !== 'unapproved' && <> · chosen{a.approvedByName ? ` by ${a.approvedByName}` : ''} on {fmtDateTime(a.approvedAt)}{a.poNumber && <> · <b>{a.poNumber}</b></>}</>}</p></div>
                        <p className="text-right tabular font-semibold">{money(x.unitPrice)}<span className="text-xs font-normal text-muted"> /{l.unit}</span>{x.gstPercent > 0 && <span className="block text-xs font-normal text-muted">{money(x.basePrice)} + {num(x.gstPercent)}% GST</span>}</p>
                        {x.cancelled ? <Badge>Withdrawn</Badge> : a?.status === 'locked' ? <Badge tone="info">On PO · {num(a.qty)}</Badge> : a?.status === 'approved' ? <>
                          <Badge tone="ok">Allocated {num(a.qty)}</Badge>{can('procurement.allocate') && <Button size="sm" variant="ghost" onClick={() => unallocate.mutate({ line: l, quote: x })}><Undo2 />Undo</Button>}</>
                          : <>{can('procurement.allocate') && l.allocatedQty < need(l) - 1e-9 && <Button size="sm" onClick={() => allocate.mutate({ line: l, quote: x })}><Check />Allocate</Button>}{can('procurement.quote') && <Button size="icon-sm" variant="ghost" className="text-bad" onClick={() => cancelQuote.mutate({ line: l, quote: x })}><Trash2 /></Button>}</>}
                      </li>
                    );
                  })}</ul>
                )}
              </Card>
            );
          })}
          <Card className="p-5"><p className="mb-4 text-sm font-semibold">History</p><Timeline items={pr.history} /></Card>
        </div>
      )}
      <Modal open={!!quoting} onOpenChange={(o) => !o && setQuoting(null)} title="Add vendor quote" description={quoting?.itemName} footer={<><Button variant="ghost" onClick={() => setQuoting(null)}>Cancel</Button><Button loading={addQuote.isPending} disabled={!q.vendorId || !(+q.unitPrice >= 0 && q.unitPrice !== '') || !(+q.quantityOffered > 0)} onClick={() => addQuote.mutate()}>Add quote</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vendor" required className="sm:col-span-2"><Combobox value={q.vendorId} onChange={(v) => setQ({ ...q, vendorId: v })} options={(vendors.data ?? []).filter((v) => v.active).map((v) => ({ value: v.id, label: v.name }))} placeholder="Choose vendor" /></Field>
          <Field label="Unit price (before GST)" required><Input type="number" min="0" step="any" value={q.unitPrice} onChange={(e) => setQ({ ...q, unitPrice: e.target.value })} /></Field>
          <Field label="GST %" hint="Optional. Added to the price automatically."><Input type="number" min="0" max="100" step="any" placeholder="e.g. 18" value={q.gstPercent} onChange={(e) => setQ({ ...q, gstPercent: e.target.value })} /></Field>
          {+q.gstPercent > 0 && q.unitPrice !== '' && <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm sm:col-span-2">{money(+q.unitPrice)} + {num(+q.gstPercent)}% GST ({money(+q.unitPrice * +q.gstPercent / 100)}) = <b className="tabular">{money(+q.unitPrice * (1 + +q.gstPercent / 100))}</b> per {quoting?.unit}</p>}
          <Field label="Quantity offered" required><Input type="number" min="0" step="any" value={q.quantityOffered} onChange={(e) => setQ({ ...q, quantityOffered: e.target.value })} /></Field>
          <Field label="Lead time (days)"><Input type="number" min="0" value={q.leadTimeDays} onChange={(e) => setQ({ ...q, leadTimeDays: e.target.value })} /></Field>
          <Field label="Valid until"><Input type="date" value={q.validUntil} onChange={(e) => setQ({ ...q, validUntil: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={q.notes} onChange={(e) => setQ({ ...q, notes: e.target.value })} /></Field>
        </div>
      </Modal>
    </Sheet>
  );
}

/** Plant filter for the lists; hidden when there is only one plant. */
function PlantFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { plantOptions } = usePlants();
  if (plantOptions.length < 2) return null;
  return <div className="w-48"><Select allowEmpty emptyLabel="All plants" placeholder="All plants" value={value} onChange={onChange} options={plantOptions} /></div>;
}

function NewPr({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [lines, setLines] = useState<any[]>([{ itemId: '', label: '', qty: '' }]);
  const [notes, setNotes] = useState('');
  const [storeId, setStoreId] = useState('');
  const { storeOptions } = usePlants(open);
  const m = useMutation({ mutationFn: () => api.post('/procurement/requests', { notes: notes || undefined, storeId: storeId || undefined, lines: lines.filter((l) => l.itemId && +l.qty > 0).map((l) => ({ itemId: l.itemId, qty: +l.qty })) }), onSuccess: () => { toast.success('Purchase request created'); qc.invalidateQueries({ queryKey: ['prs'] }); setLines([{ itemId: '', label: '', qty: '' }]); onClose(); }, onError: (e) => toast.error(e) });
  const set = (i: number, p: any) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} size="lg" title="New purchase request" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!lines.some((l) => l.itemId && +l.qty > 0)} onClick={() => m.mutate()}>Create</Button></>}>
      <div className="space-y-4">
        <div className="space-y-2"><div className="flex items-center justify-between"><p className="text-sm font-semibold">Items</p><Button size="sm" variant="outline" onClick={() => setLines([...lines, { itemId: '', label: '', qty: '' }])}><Plus />Add line</Button></div>
          {lines.map((l, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_7rem_auto] gap-2"><ItemPicker allowCreate value={l.itemId} selectedLabel={l.label} onChange={(id, it) => set(i, { itemId: id, label: it?.name })} /><Input type="number" min="0" step="any" placeholder="Qty" value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} /><Button size="icon-sm" variant="ghost" className="text-bad" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 /></Button></div>)}</div>
        {storeOptions.length > 1 && <Field label="Buy into store" hint="The store that will receive this material. Its plant's purchase manager handles the request."><Select allowEmpty emptyLabel="Main store" placeholder="Main store" value={storeId} onChange={setStoreId} options={storeOptions} /></Field>}
        <Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function RequestsTab() {
  const { can } = useAuth();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [pf, setPf] = useState({ plantId: '', storeId: '' });
  const { plants } = usePlants();
  const plantName = (id?: string) => plants.find((p: any) => p.id === id)?.name ?? '—';
  const { data, isLoading } = useQuery({ queryKey: ['prs', status, pf, page], queryFn: () => api.get('/procurement/requests', { status: status || undefined, plantId: pf.plantId || undefined, page, limit: 30 }), placeholderData: (p) => p });
  return (
    <div className="space-y-3">
      <div className="flex justify-between gap-3"><div className="flex flex-wrap gap-3"><PlantFilter value={pf.plantId} onChange={(v) => { setPf({ plantId: v, storeId: '' }); setPage(1); }} /><div className="w-48"><Select allowEmpty emptyLabel="All statuses" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={['open', 'partially_approved', 'fully_approved', 'closed', 'cancelled'].map((s) => ({ value: s, label: s.replace('_', ' ') }))} /></div></div>{can('procurement.request') && <Button onClick={() => setCreating(true)}><Plus />New request</Button>}</div>
      <DataTable loading={isLoading} data={data?.items ?? []} onRowClick={(r: any) => setSel(r.id)} page={data && { page, limit: 30, total: data.total, onChange: setPage }} empty={{ title: 'No purchase requests' }}
        columns={[
          { header: '#', accessorKey: 'number', cell: ({ getValue }: any) => <span className="font-medium">#{getValue()}</span> },
          { header: 'Items', accessorKey: 'lines', enableSorting: false, cell: ({ getValue }: any) => <span>{getValue().slice(0, 2).map((l: any) => l.itemName).join(', ')}{getValue().length > 2 ? ` +${getValue().length - 2}` : ''}</span> },
          { header: 'Plant', accessorKey: 'plantId', enableSorting: false, cell: ({ getValue }: any) => <span className="text-muted">{plantName(getValue())}</span> },
          { header: 'Raised by', accessorFn: (r: any) => r.createdByName ?? r.createdByUser?.name ?? '' },
          { header: 'For', accessorKey: 'initiation', enableSorting: false, cell: ({ row: { original: r } }: any) => <ForCell lines={r.lines} /> },
          { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
          { header: 'Created', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="whitespace-nowrap text-muted">{fmtDateTime(getValue())}</span> },
        ] as any} />
      <PrSheet id={sel} onClose={() => setSel(null)} />
      <NewPr open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

// ----------------------------------------------------------------------------- flat charges
const CHARGE_LABEL: Record<string, string> = { delivery: 'Delivery', insurance: 'Insurance', loading: 'Loading / unloading', other: 'Other' };
type Charge = { type: string; amount: string; note: string };
const chargesIn = (cs: any[] = []): Charge[] => cs.map((c) => ({ type: c.type, amount: String(c.amount), note: c.note ?? '' }));
const chargesOut = (cs: Charge[]) => cs.filter((c) => +c.amount > 0).map((c) => ({ type: c.type, amount: +c.amount, note: c.note.trim() || undefined }));

/** Delivery, insurance... on a purchase order: spread over its items by value into their received cost. */
/** round off is a paisa-level adjustment to a whole amount: less than 1 either way */
const roundOk = (v: string) => !v.trim() || (Number.isFinite(+v) && Math.abs(+v) < 1);

function ChargesEditor({ value, onChange, roundOff, onRoundOff, base, help, deduct }: { value: Charge[]; onChange: (v: Charge[]) => void; roundOff: string; onRoundOff: (v: string) => void; base: number; help?: string; deduct?: boolean }) {
  // on a return the charges come off the amount (the returner bears them); on an order they add to it
  const before = base + (deduct ? -1 : 1) * chargesOut(value).reduce((a, c) => a + c.amount, 0);
  const nearest = Math.round(before) - before;
  const set = (i: number, p: Partial<Charge>) => onChange(value.map((c, j) => (j === i ? { ...c, ...p } : c)));
  return (
    <div className="space-y-2">
      {value.map((c, i) => (
        <div key={i} className="flex items-center gap-2">
          <Select className="w-44" value={c.type} onChange={(v) => set(i, { type: v })} options={Object.entries(CHARGE_LABEL).map(([k, l]) => ({ value: k, label: l }))} />
          <Input className="w-32 text-right" type="number" min="0" step="any" placeholder="Amount" value={c.amount} onChange={(e) => set(i, { amount: e.target.value })} />
          <Input className="min-w-0 flex-1" placeholder="Note (optional)" value={c.note} onChange={(e) => set(i, { note: e.target.value })} />
          <Button size="sm" variant="ghost" aria-label="Remove charge" onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 /></Button>
        </div>
      ))}
      <Button size="sm" variant="outline" onClick={() => onChange([...value, { type: 'delivery', amount: '', note: '' }])}><Plus />Add charge</Button>
      <div className="flex items-center gap-2 pt-1">
        <span className="w-44 text-sm text-muted">Round off</span>
        <Input className="w-32 text-right" type="number" step="0.01" min="-0.99" max="0.99" placeholder="e.g. -0.40" aria-invalid={!roundOk(roundOff)} value={roundOff} onChange={(e) => onRoundOff(e.target.value)} />
        <Button size="sm" variant="ghost" disabled={Math.abs(nearest) < 0.005} onClick={() => onRoundOff(String(+nearest.toFixed(2)))}>Round to {money(Math.round(before))}</Button>
      </div>
      {!roundOk(roundOff) && <p className="text-xs text-bad">Round off must be less than 1 either way (e.g. -0.40 or 0.60).</p>}
      {help ? <p className="text-xs text-muted">{help}</p> : <p className="text-xs text-muted">Item prices are taken as GST-inclusive. Charges are shared over the items by value and added to their cost when received, so every project or deliverable that uses them carries its share. Round off only changes the amount payable, not the stock cost.</p>}
    </div>
  );
}

// ----------------------------------------------------------------------------- orders
function NewPo({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const vendors = useVendors();
  const [vendorId, setVendorId] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [expected, setExpected] = useState('');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const ent = useQuery({ queryKey: ['enterprise'], queryFn: () => api.get<any>('/enterprise'), enabled: open });
  // the company's standard terms are the starting point; they can be changed for this order
  useEffect(() => { if (open && ent.data) setTerms(ent.data.settings?.poTerms ?? ''); }, [open, ent.data]);
  const [charges, setCharges] = useState<Charge[]>([]);
  const [roundOff, setRoundOff] = useState('');
  const { data: allocs } = useQuery({ queryKey: ['allocations', vendorId], queryFn: () => api.get<any[]>('/procurement/allocations', { vendorId }), enabled: open && !!vendorId });
  const toggle = (k: string) => { const n = new Set(picked); n.has(k) ? n.delete(k) : n.add(k); setPicked(n); };
  const chosen = (allocs ?? []).filter((a) => picked.has(a.quoteId));
  const goods = chosen.reduce((s, a) => s + a.qty * a.unitPrice, 0);
  const extra = chargesOut(charges).reduce((s, c) => s + c.amount, 0);
  const round = +roundOff || 0;
  const total = goods + extra + round;
  const m = useMutation({ mutationFn: () => api.post('/procurement/orders', { vendorId, charges: chargesOut(charges), roundOff: round || undefined, allocations: chosen.map((a) => ({ prId: a.prId, lineId: a.lineId, quoteId: a.quoteId })), expectedDate: expected || undefined, notes: notes || undefined, terms: terms.trim() === (ent.data?.settings?.poTerms ?? '').trim() ? undefined : terms }), onSuccess: (po: any) => { toast.success('Purchase order created'); qc.invalidateQueries({ queryKey: ['pos'] }); qc.invalidateQueries({ queryKey: ['allocations'] }); onClose(); nav(`/procurement/orders/${idOf(po)}`); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} size="lg" title="New purchase order" description="Combine approved allocations for one vendor. A purchase order always needs approval before goods can be received." footer={<><span className="mr-auto text-sm text-muted">{(extra > 0 || round !== 0) && <>Goods {money(goods)}{extra > 0 && <> + charges {money(extra)}</>}{round !== 0 && <> {round > 0 ? '+' : '−'} round off {money(Math.abs(round))}</>} · </>}Total <b className="tabular text-fg">{money(total)}</b></span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!chosen.length || !roundOk(roundOff)} onClick={() => m.mutate()}>Create PO</Button></>}>
      <div className="space-y-4">
        <Field label="Vendor"><Combobox value={vendorId} onChange={(v) => { setVendorId(v); setPicked(new Set()); }} options={(vendors.data ?? []).filter((v) => v.active).map((v) => ({ value: v.id, label: v.name }))} placeholder="Choose vendor" /></Field>
        {vendorId && (!allocs?.length ? <p className="rounded-xl border border-dashed p-4 text-sm text-muted">No allocated quotes for this vendor yet. Allocate quotes on a purchase request first.</p> : (
          <ul className="divide-y rounded-xl border">{allocs.map((a) => (
            <li key={a.quoteId}>
              <label className="flex cursor-pointer items-center gap-3 px-4 py-3 text-sm hover:bg-surface-2"><input type="checkbox" checked={picked.has(a.quoteId)} onChange={() => toggle(a.quoteId)} /><div className="min-w-0 flex-1"><p className="font-medium">{a.itemName}</p><p className="text-xs text-muted">PR #{a.prNumber}{a.origin ? ` · for ${a.origin.deliverableName ?? a.origin.projectName}${a.origin.deliverableName && a.origin.projectName ? ` (${a.origin.projectName})` : ''} · request #${a.origin.requestNumber}` : ' · standalone'}</p></div><span className="text-right tabular">{num(a.qty)} {a.unit} × {money(a.unitPrice)}<span className="block font-medium">{money(a.qty * a.unitPrice)}</span><span className="block text-xs text-muted">Cost <b className="tabular text-fg">{money(a.unitPrice * (picked.has(a.quoteId) && goods > 0 ? 1 + extra / goods : 1))}</b> / {a.unit}{picked.has(a.quoteId) && extra > 0 ? ' with charges' : ''}</span></span></label>
            </li>
          ))}</ul>))}
        <Field label="Flat charges and round off" hint="Delivery, insurance and similar - optional"><ChargesEditor value={charges} onChange={setCharges} roundOff={roundOff} onRoundOff={setRoundOff} base={goods} /></Field>
        <Field label="Expected date" hint="Goods are received into the central store"><Input type="date" value={expected} onChange={(e) => setExpected(e.target.value)} /></Field>
        <Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <Field label="Terms and conditions" hint="Printed on the purchase order. Starts from the company's standard terms (Settings)."><Textarea rows={4} value={terms} onChange={(e) => setTerms(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function OrdersTab() {
  const { can } = useAuth();
  const nav = useNavigate();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [pf, setPf] = useState({ plantId: '', storeId: '' });
  const [search, setSearch] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const vendors = useVendors();
  const dq = useDebounced(search, 300);
  const filtered = !!(status || pf.plantId || pf.storeId || search || vendorId || from || to);
  const reset = (f: () => void) => { f(); setPage(1); };
  const { data, isLoading } = useQuery({ queryKey: ['pos', status, pf, dq, vendorId, from, to, page], queryFn: () => api.get('/procurement/orders', { status: status || undefined, plantId: pf.plantId || undefined, storeId: pf.storeId || undefined, q: dq.trim() || undefined, vendorId: vendorId || undefined, from: from || undefined, to: to || undefined, page, limit: 30 }), placeholderData: (p) => p });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-60"><Input leading={<Search />} placeholder="Search PO no., vendor, item…" value={search} onChange={(e) => reset(() => setSearch(e.target.value))} /></div>
          <div className="w-48"><Select allowEmpty emptyLabel="All statuses" placeholder="All statuses" value={status} onChange={(v) => reset(() => setStatus(v))} options={Object.entries(PO_STATUS_LABEL).map(([value, label]) => ({ value, label }))} /></div>
          <div className="w-48"><Combobox clearable value={vendorId} onChange={(v) => reset(() => setVendorId(v))} options={(vendors.data ?? []).map((v) => ({ value: v.id, label: v.name }))} placeholder="All vendors" /></div>
          <PlantStoreFilter value={pf} onChange={(v) => reset(() => setPf(v))} />
          <label className="flex items-center gap-1.5 text-sm text-muted">Created<Input className="w-36" type="date" value={from} max={to || undefined} onChange={(e) => reset(() => setFrom(e.target.value))} />–<Input className="w-36" type="date" value={to} min={from || undefined} onChange={(e) => reset(() => setTo(e.target.value))} /></label>
          {filtered && <Button variant="ghost" size="sm" onClick={() => { setStatus(''); setPf({ plantId: '', storeId: '' }); setSearch(''); setVendorId(''); setFrom(''); setTo(''); setPage(1); }}><X />Clear</Button>}
        </div>
        {can('procurement.order') && <Button onClick={() => setCreating(true)}><Plus />New PO</Button>}
      </div>
      <DataTable loading={isLoading} data={data?.items ?? []} onRowClick={(r: any) => nav(`/procurement/orders/${r.id}`)} page={data && { page, limit: 30, total: data.total, onChange: setPage }} empty={{ title: filtered ? 'No purchase orders match these filters' : 'No purchase orders' }}
        columns={[
          { header: 'PO', accessorKey: 'poNumber', cell: ({ getValue }: any) => <span className="font-medium">{getValue()}</span> },
          { header: 'Vendor', accessorKey: 'vendorName' },
          { header: 'For', id: 'for', enableSorting: false, cell: ({ row: { original: r } }: any) => <ForCell lines={r.lines} /> },
          { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} label={PO_STATUS_LABEL[getValue()]} /> },
          { header: 'Created by', accessorKey: 'createdByName', enableSorting: false, cell: ({ row: { original: r } }: any) => <div className="text-sm"><p>{r.createdByName ?? '—'}</p><p className="text-xs text-muted">{fmtDateTime(r.createdAt)}</p></div> },
          { header: 'Approved by', accessorKey: 'approvedByName', enableSorting: false, cell: ({ row: { original: r } }: any) => r.approvedByName ? <div className="text-sm"><p>{r.approvedByName}</p><p className="text-xs text-muted">{fmtDateTime(r.approvedAt)}</p></div> : <span className="text-muted">{r.status === 'cancelled' ? `Cancelled${r.cancelledByName ? ` by ${r.cancelledByName}` : ''}` : '—'}</span> },
          { header: 'Expected', accessorKey: 'expectedDate', cell: ({ getValue }: any) => <span className="text-muted">{fmtDate(getValue())}</span> },
          { header: 'Received', id: 'rcv', enableSorting: false, cell: ({ row: { original: r } }: any) => { const q = r.lines.reduce((a: number, l: any) => a + l.qty - (l.closedQty ?? 0), 0); const g = r.lines.reduce((a: number, l: any) => a + l.receivedQty - (l.returnedQty ?? 0), 0); return <span className="tabular text-muted">{q ? Math.round((g / q) * 100) : 0}%</span>; } },
          { header: 'Total', accessorKey: 'totalAmount', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{money(getValue())}</span> },
        ] as any} />
      <NewPo open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

// ----------------------------------------------------------------------------- vendors
export function VendorsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useVendors();
  const [edit, setEdit] = useState<any | null>(null);
  const [s, setS] = useState('');
  const save = useMutation({ mutationFn: () => { const { id, ...body } = edit; const clean = Object.fromEntries(Object.entries(body).filter(([k, v]) => ['name', 'gstNumber', 'panNumber', 'address', 'contactName', 'contactPhone', 'contactEmail', 'bankAccountName', 'bankAccountNumber', 'bankIfsc', 'paymentTerms', 'active'].includes(k) && v !== '' && v !== null)); return id ? api.put(`/procurement/vendors/${id}`, clean) : api.post('/procurement/vendors', clean); }, onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['vendors'] }); setEdit(null); }, onError: (e) => toast.error(e) });
  const f = (k: string, label: string, props: any = {}) => <Field label={label} className={props.span ? 'sm:col-span-2' : ''}><Input value={edit?.[k] ?? ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></Field>;
  const rows = (data ?? []).filter((v) => v.name.toLowerCase().includes(s.toLowerCase()));
  return (
    <>
      <PageHeader title="Vendors" description="Suppliers you quote, order from and pay." actions={can('procurement.vendors') && <Button onClick={() => setEdit({ name: '', active: true })}><Plus />New vendor</Button>} />
      <div className="mb-3 max-w-xs"><Input placeholder="Search vendors…" value={s} onChange={(e) => setS(e.target.value)} /></div>
      <DataTable loading={isLoading} data={rows} onRowClick={can('procurement.vendors') ? (v: any) => setEdit({ ...v }) : undefined} empty={{ title: 'No vendors' }}
        columns={[
          { header: 'Vendor', accessorKey: 'name', cell: ({ row: { original: v } }: any) => <div><p className="font-medium">{v.name}</p><p className="text-xs text-muted">{v.contactName}{v.contactPhone ? ` · ${v.contactPhone}` : ''}</p></div> },
          { header: 'GST', accessorKey: 'gstNumber', cell: ({ getValue }: any) => <span className="text-muted">{getValue() ?? '—'}</span> },
          { header: 'Terms', accessorKey: 'paymentTerms', cell: ({ getValue }: any) => <span className="text-muted">{getValue() ?? '—'}</span> },
          { header: 'Status', accessorKey: 'active', cell: ({ getValue }: any) => <StatusBadge status={getValue() ? 'active' : 'disabled'} label={getValue() ? 'Active' : 'Inactive'} /> },
        ] as any} />
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} size="lg" title={edit?.id ? 'Edit vendor' : 'New vendor'} footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={save.isPending} disabled={!edit?.name} onClick={() => save.mutate()}>Save</Button></>}>
        {edit && <div className="grid gap-4 sm:grid-cols-2">
          {f('name', 'Name', { span: true })}{f('contactName', 'Contact person')}{f('contactPhone', 'Phone')}{f('contactEmail', 'Email')}{f('paymentTerms', 'Payment terms')}{f('gstNumber', 'GST number')}{f('panNumber', 'PAN')}{f('address', 'Address', { span: true })}{f('bankAccountName', 'Bank account name')}{f('bankAccountNumber', 'Account number')}{f('bankIfsc', 'IFSC')}
        </div>}
      </Modal>
    </>
  );
}

// ----------------------------------------------------------------------------- PO detail (printable)
const RETURN_STATUS: Record<string, { label: string; tone: 'warn' | 'ok' | 'bad' | 'neutral' }> = { pending: { label: 'Waiting for approval', tone: 'warn' }, approved: { label: 'Approved', tone: 'ok' }, rejected: { label: 'Rejected', tone: 'bad' }, cancelled: { label: 'Withdrawn', tone: 'neutral' }, reversed: { label: 'Undone', tone: 'neutral' } };
const RETURN_MODE_LABEL: Record<string, string> = { replace: 'To be replaced', reorder: 'Credited · order again', not_needed: 'Credited · not needed' };

export function PoDetail() {
  const { id } = useParams();
  const { can, me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: po } = useQuery({ queryKey: ['po', id], queryFn: () => api.get(`/procurement/orders/${id}`) });
  const [recv, setRecv] = useState<Record<string, string> | null>(null);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [closing, setClosing] = useState<any | null>(null);
  const [closeMode, setCloseMode] = useState<'reorder' | 'not_needed'>('reorder');
  const [closeReason, setCloseReason] = useState('');
  const [editCharges, setEditCharges] = useState<Charge[] | null>(null);
  const [editTerms, setEditTerms] = useState<string | null>(null);
  const stdTerms: string = useQuery({ queryKey: ['enterprise'], queryFn: () => api.get<any>('/enterprise') }).data?.settings?.poTerms ?? '';
  const [chargeReason, setChargeReason] = useState('');
  const [editRound, setEditRound] = useState('');
  const [ret, setRet] = useState<Record<string, string> | null>(null);
  const [retMode, setRetMode] = useState<'replace' | 'reorder' | 'not_needed'>('replace');
  const [retReason, setRetReason] = useState('');
  const [retNote, setRetNote] = useState('');
  const [retCharges, setRetCharges] = useState<Charge[]>([]);
  const [retRound, setRetRound] = useState('');
  const [editRet, setEditRet] = useState<any | null>(null);
  const [editRetCharges, setEditRetCharges] = useState<Charge[]>([]);
  const [editRetRound, setEditRetRound] = useState('');
  const [editRetReason, setEditRetReason] = useState('');
  const refresh = () => { qc.invalidateQueries({ queryKey: ['po'] }); qc.invalidateQueries({ queryKey: ['pos'] }); qc.invalidateQueries({ queryKey: ['pr'] }); qc.invalidateQueries({ queryKey: ['mreq'] }); };
  const closeLine = useMutation({
    mutationFn: () => api.post(`/procurement/orders/${id}/lines/${closing.id}/close`, { mode: closeMode, reason: closeReason.trim() || undefined }),
    onSuccess: () => { toast.success('Line closed', closeMode === 'reorder' ? 'The quantity is open on the purchase request to order again.' : 'The quantity is no longer being bought.'); setClosing(null); refresh(); },
    onError: (e) => toast.error(e),
  });
  const saveTerms = useMutation({
    mutationFn: () => api.put(`/procurement/orders/${id}/terms`, { terms: editTerms ?? '' }),
    onSuccess: () => { toast.success('Terms saved'); setEditTerms(null); refresh(); },
    onError: (e) => toast.error(e),
  });
  const saveCharges = useMutation({
    mutationFn: () => api.put(`/procurement/orders/${id}/charges`, { charges: chargesOut(editCharges!), roundOff: +editRound || 0, reason: chargeReason.trim() || undefined }),
    onSuccess: () => { toast.success('Charges saved'); setEditCharges(null); setChargeReason(''); refresh(); },
    onError: (e) => toast.error(e),
  });
  const approve = useMutation({ mutationFn: () => api.post(`/procurement/orders/${id}/approve`), onSuccess: () => { toast.success('Approved'); refresh(); }, onError: (e) => toast.error(e) });
  const cancel = useMutation({ mutationFn: () => api.post(`/procurement/orders/${id}/cancel`, {}), onSuccess: refresh, onError: (e) => toast.error(e) });
  const receive = useMutation({ mutationFn: () => api.post(`/procurement/orders/${id}/receive`, { invoiceNo: invoiceNo || undefined, lines: Object.entries(recv!).filter(([, q]) => +q > 0).map(([lineId, qty]) => ({ lineId, qty: +qty })) }), onSuccess: () => { toast.success('Goods received into stock'); setRecv(null); refresh(); }, onError: (e) => toast.error(e) });
  const returnGoods = useMutation({
    mutationFn: () => api.post(`/procurement/orders/${id}/return`, { mode: retMode, reason: retReason.trim(), note: retNote.trim() || undefined, charges: chargesOut(retCharges), roundOff: +retRound || undefined, lines: Object.entries(ret!).filter(([, q]) => +q > 0).map(([lineId, qty]) => ({ lineId, qty: +qty })) }),
    onSuccess: () => { toast.success('Return requested', 'Nothing moves until it is approved.'); setRet(null); refresh(); },
    onError: (e) => toast.error(e),
  });
  const [deciding, setDeciding] = useState<{ r: any; kind: 'reject' | 'reverse' } | null>(null);
  const [decideWhy, setDecideWhy] = useState('');
  const decide = useMutation({
    mutationFn: ({ r, kind, reason }: { r: any; kind: 'approve' | 'reject' | 'cancel' | 'reverse'; reason?: string }) => api.post(`/procurement/orders/${id}/returns/${r.id}/${kind}`, reason ? { reason } : {}),
    onSuccess: (_d, v) => { toast.success({ approve: 'Return approved - the goods are out of stock', reject: 'Return rejected', cancel: 'Return withdrawn', reverse: 'Return undone - the goods are back in stock' }[v.kind]); setDeciding(null); refresh(); qc.invalidateQueries({ queryKey: ['stock'] }); },
    onError: (e) => toast.error(e),
  });
  const saveRetCharges = useMutation({
    mutationFn: () => api.put(`/procurement/orders/${id}/returns/${editRet.id}/charges`, { charges: chargesOut(editRetCharges), roundOff: +editRetRound || 0, reason: editRetReason.trim() }),
    onSuccess: () => { toast.success('Return charges saved'); setEditRet(null); refresh(); },
    onError: (e) => toast.error(e),
  });
  if (!po) return <Skeleton className="h-96" />;
  const open = po.status === 'approved' || po.status === 'partially_received';
  const canEditTerms = po.status !== 'cancelled' && can('procurement.approve', 'procurement.order');
  const canEditCharges = !['cancelled', 'fully_received', 'closed'].includes(po.status) && can('procurement.approve', 'procurement.order');
  const canCloseLines = open && can('procurement.approve', 'procurement.order');
  const closedValue = po.lines.reduce((a: number, l: any) => a + (l.closedQty ?? 0) * l.unitPrice, 0) - (po.creditTotal ?? 0);
  const canReturn = po.lines.some((l: any) => l.returnable > 0) && can('procurement.receive', 'procurement.approve', 'procurement.approve_return', 'procurement.order');
  const canApproveReturns = can('procurement.approve_return', 'procurement.approve');
  const retLines = ret ? po.lines.filter((l: any) => +ret[l.id] > 0) : [];
  const retValue = retLines.reduce((a: number, l: any) => a + +ret![l.id] * l.unitPrice, 0);
  const retBad = retLines.some((l: any) => +ret![l.id] > l.returnable + 1e-9);
  const retChargeSum = chargesOut(retCharges).reduce((a, c) => a + c.amount, 0);
  const retCredit = (retMode === 'replace' ? 0 : retValue) - retChargeSum + (+retRound || 0);
  const owed = (n: number) => (n < -0.005 ? `${money(-n)} payable to vendor` : `${money(n)} owed back`);
  const canEditReturns = can('procurement.approve', 'procurement.order');
  const v = po.vendorSnapshot ?? {}; const e = po.enterpriseSnapshot ?? {};
  // GST breakup: lines quoted with GST on top split into taxable value and tax; older lines are GST-inclusive with no split
  const gstLines = po.lines.filter((l: any) => l.gstPercent > 0);
  const hasGst = gstLines.length > 0;
  const taxable = (l: any) => Math.round(l.basePrice * l.qty * 100) / 100;
  const rates = [...new Set(gstLines.map((l: any) => l.gstPercent))].sort((x: any, y: any) => x - y);
  // Total = goods before GST; GST = what is left of the goods value, so the figures always add up to the order total
  const goodsExGst = po.lines.reduce((a: number, l: any) => a + (l.gstPercent > 0 ? taxable(l) : l.lineTotal), 0);
  const gstTotal = (po.goodsTotal ?? 0) - goodsExGst;
  const cartage = po.chargesTotal ?? 0;
  const span = hasGst ? 4 : 3;
  const buyerAddress = [e.addressLine1, e.addressLine2, [e.city, e.state].filter(Boolean).join(', ') + (e.pincode ? ` ${e.pincode}` : ''), e.country].map((x) => (x ?? '').trim()).filter(Boolean).join('\n');
  return (
    <>
      <div className="print:hidden"><PageHeader back={<Link to="/procurement" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Purchasing</Link>} title={<span className="flex items-center gap-3">{po.poNumber}<StatusBadge status={po.status} label={PO_STATUS_LABEL[po.status]} /></span>}
        actions={<><Button variant="outline" onClick={() => window.print()}><FileText />Print</Button>
          {po.status === 'pending_approval' && can('procurement.approve') && <Button loading={approve.isPending} onClick={() => approve.mutate()}><Check />Approve</Button>}
          {['pending_approval', 'approved'].includes(po.status) && can('procurement.approve', 'procurement.order') && <Button variant="outline" className="text-bad" onClick={() => cancel.mutate()}>Cancel PO</Button>}
          {canReturn && !recv && <Button variant="outline" onClick={() => { setRet(Object.fromEntries(po.lines.map((l: any) => [l.id, '']))); setRetMode('replace'); setRetReason(''); setRetNote(''); setRetCharges([]); setRetRound(''); }}><PackageX />Return to vendor</Button>}
          {open && can('procurement.receive') && !recv && <Button onClick={() => setRecv(Object.fromEntries(po.lines.map((l: any) => [l.id, String(l.pending)])))}>Receive goods</Button>}</>} /></div>
      <Card className="mx-auto max-w-4xl p-8 print:border-0 print:shadow-none">
        <div className="flex justify-between"><div><p className="text-xl font-semibold">{e.legalName || e.name}</p>{buyerAddress && <p className="whitespace-pre-line text-sm text-muted">{buyerAddress}</p>}{e.gstNumber && <p className="text-sm text-muted">GST {e.gstNumber}</p>}{(e.contactPhone || e.contactEmail) && <p className="text-sm text-muted">{[e.contactPhone, e.contactEmail].filter(Boolean).join(' · ')}</p>}</div><div className="text-right"><p className="text-2xl font-semibold tracking-tight">PURCHASE ORDER</p><p className="text-sm text-muted">{po.poNumber} · {fmtDate(po.createdAt)}</p></div></div>
        <div className="mt-6 grid gap-6 sm:grid-cols-2"><div><p className="text-xs font-semibold uppercase text-muted">Vendor</p><p className="font-medium">{v.name}</p><p className="whitespace-pre-line text-sm text-muted">{v.address}</p>{v.gstNumber && <p className="text-sm text-muted">GST {v.gstNumber}</p>}{(v.contactPhone || v.contactEmail) && <p className="text-sm text-muted">{[v.contactPhone, v.contactEmail].filter(Boolean).join(' · ')}</p>}</div><div><p className="text-xs font-semibold uppercase text-muted">Deliver to</p><p className="font-medium">{po.deliverToName}</p>{po.expectedDate && <p className="text-sm text-muted">Expected {fmtDate(po.expectedDate)}</p>}</div></div>
        <table className="mt-6 w-full text-sm"><thead className="border-y text-left text-xs uppercase text-muted"><tr><th className="py-2">Item</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Rate</th>{hasGst && <th className="py-2 text-right">GST</th>}<th className="py-2 text-right">Amount</th>{recv && <th className="py-2 text-right print:hidden">Receive now</th>}<th className="py-2 text-right print:hidden">Received</th></tr></thead>
          <tbody className="divide-y">{po.lines.map((l: any) => <tr key={l.id}><td className="py-2.5 font-medium">{l.itemName}</td><td className="py-2.5 text-right tabular">{num(l.qty)} {l.unit}</td><td className="py-2.5 text-right tabular">{money(l.gstPercent > 0 ? l.basePrice : l.unitPrice)}</td>{hasGst && <td className="py-2.5 text-right tabular">{l.gstPercent > 0 ? <>{num(l.gstPercent)}%<span className="block text-xs text-muted">{money(l.lineTotal - taxable(l))}</span></> : <span className="text-muted">—</span>}</td>}<td className="py-2.5 text-right tabular">{money(l.lineTotal)}</td>{recv && <td className="py-2.5 text-right print:hidden">{l.pending > 0 ? <Input className="ml-auto h-8 w-24 text-right" type="number" min="0" step="any" value={recv[l.id]} onChange={(ev) => setRecv({ ...recv, [l.id]: ev.target.value })} /> : <span className="text-xs text-muted">{l.status === 'closed' ? 'Closed' : 'Done'}</span>}</td>}<td className="py-2.5 text-right tabular text-muted print:hidden">{num(l.held)}</td></tr>)}</tbody>
          <tfoot>
            <tr className="border-t"><td colSpan={span} className="py-1.5 text-right text-muted">Total</td><td className="py-1.5 text-right tabular">{money(goodsExGst)}</td></tr>
            <tr><td colSpan={span} className="py-1 text-right text-muted">Cartage{po.charges?.length ? <span className="text-xs"> ({po.charges.map((c: any) => CHARGE_LABEL[c.type] ?? c.type).join(', ')})</span> : ''}</td><td className="py-1 text-right tabular">{money(cartage)}</td></tr>
            <tr className="border-t"><td colSpan={span} className="py-1.5 text-right font-medium">Sub total</td><td className="py-1.5 text-right font-medium tabular">{money(goodsExGst + cartage)}</td></tr>
            <tr><td colSpan={span} className="py-1 text-right text-muted">GST{rates.length ? ` (${rates.map((r: any) => `${num(r)}%`).join(', ')})` : ''}</td><td className="py-1 text-right tabular">{money(gstTotal)}</td></tr>
            {!!po.roundOff && <tr><td colSpan={span} className="py-1 text-right text-muted">Round off</td><td className="py-1 text-right tabular">{po.roundOff < 0 ? '−' : ''}{money(Math.abs(po.roundOff))}</td></tr>}
            <tr className="border-t"><td colSpan={span} className="py-3 text-right font-semibold">Grand Total</td><td className="py-3 text-right text-lg font-semibold tabular">{money(po.totalAmount)}</td></tr>
            {Math.abs(po.creditTotal ?? 0) > 0.005 && <>
              <tr className="print:hidden"><td colSpan={span} className="py-1 text-right text-muted">Returns (net of return charges)</td><td className="py-1 text-right tabular">{po.creditTotal > 0 ? '−' : '+'}{money(Math.abs(po.creditTotal))}</td></tr>
              <tr className="print:hidden"><td colSpan={span} className="py-2 text-right font-semibold">Payable</td><td className="py-2 text-right font-semibold tabular">{money(po.payable)}</td></tr>
            </>}</tfoot></table>
        {po.notes && <p className="mt-4 text-sm text-muted">{po.notes}</p>}
        {(po.terms || canEditTerms) && <div className={`mt-6 border-t pt-4 ${po.terms ? '' : 'print:hidden'}`}><div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase text-muted">Terms and conditions</p>{canEditTerms && <button type="button" className="flex items-center gap-1 text-xs text-brand hover:underline print:hidden" onClick={() => setEditTerms(po.terms ?? stdTerms)}><Pencil className="h-3 w-3" />{po.terms ? 'Edit' : 'Add terms'}</button>}</div>{po.terms ? <p className="mt-1 whitespace-pre-line text-sm">{po.terms}</p> : <p className="mt-1 text-sm text-muted print:hidden">No terms on this order.</p>}</div>}
        {recv && <div className="mt-4 flex items-end gap-3 print:hidden"><Field label="Supplier invoice no."><Input value={invoiceNo} onChange={(ev) => setInvoiceNo(ev.target.value)} /></Field><Button loading={receive.isPending} onClick={() => receive.mutate()}>Confirm receipt</Button><Button variant="ghost" onClick={() => setRecv(null)}>Cancel</Button></div>}
      </Card>
      <div className="mx-auto mt-5 max-w-4xl space-y-5 print:hidden">
        <Card className="p-5">
          <p className="mb-4 text-sm font-semibold">Order details</p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
            <Fact label="Created by"><span>{po.createdByName ?? '—'}<span className="block text-xs font-normal text-muted">{fmtDateTime(po.createdAt)}</span></span></Fact>
            <Fact label={po.status === 'cancelled' ? 'Cancelled by' : 'Approved by'}>{po.status === 'cancelled' ? <span>{po.cancelledByName ?? '—'}<span className="block text-xs font-normal text-muted">{po.cancelledAt ? fmtDateTime(po.cancelledAt) : ''}</span></span> : po.approvedByName ? <span>{po.approvedByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(po.approvedAt)}</span></span> : <span className="font-normal text-muted">Awaiting approval</span>}</Fact>
            <Fact label="For">{originsOf(po.lines).length ? <span className="space-y-1.5">{originsOf(po.lines).map((o) => <span key={o.requestId + o.deliverableId} className="block"><OriginRef o={o} links /></span>)}</span> : 'Standalone'}</Fact>
            <Fact label="Deliver to">{po.deliverToName ?? 'Main store'}</Fact>
            <Fact label="Expected by">{po.expectedDate ? fmtDate(po.expectedDate) : '—'}</Fact>
            <Fact label="Order value">{money(po.totalAmount)}{(po.chargesTotal > 0 || !!po.roundOff) && <span className="block text-xs font-normal text-muted">goods {money(po.goodsTotal)}{po.chargesTotal > 0 && <> + charges {money(po.chargesTotal)}</>}{!!po.roundOff && <> {po.roundOff > 0 ? '+' : '−'} round off {money(Math.abs(po.roundOff))}</>}</span>}</Fact>
            <Fact label="Charges and round off">{po.chargesTotal > 0 ? <span>{money(po.chargesTotal)}<span className="block text-xs font-normal text-muted">{money(po.chargesBooked ?? 0)} in stock cost so far</span></span> : <span className="font-normal text-muted">None</span>}{canEditCharges && <button type="button" className="mt-1 flex items-center gap-1 text-xs font-normal text-brand hover:underline" onClick={() => { setEditCharges(chargesIn(po.charges)); setEditRound(po.roundOff ? String(po.roundOff) : ''); setChargeReason(''); }}><Pencil className="h-3 w-3" />{po.chargesTotal > 0 ? 'Change' : 'Add'}</button>}</Fact>
            <Fact label="Received value">{money(po.lines.reduce((a: number, l: any) => a + l.held * l.unitPrice, 0))}{po.returns?.length > 0 && <span className="block text-xs font-normal text-muted">net of returns</span>}</Fact>
            <Fact label="Still to receive">{money(po.lines.reduce((a: number, l: any) => a + l.pending * l.unitPrice, 0))}</Fact>
            {closedValue > 0.005 && <Fact label="Closed, not received">{money(closedValue)}</Fact>}
            {po.returns?.length > 0 && Math.abs(po.creditTotal) > 0.005 && <Fact label="Returns">{po.creditTotal > 0 ? `${money(po.creditTotal)} owed back` : `${money(-po.creditTotal)} payable`}<span className="block text-xs font-normal text-muted">{po.returnChargesTotal > 0 ? `after ${money(po.returnChargesTotal)} return charges · ` : ''}payable {money(po.payable)}</span></Fact>}
            <Fact label="Last activity">{po.history?.length ? fmtDateTime(po.history[po.history.length - 1].at) : fmtDateTime(po.updatedAt)}</Fact>
          </div>
          {po.cancelReason && <p className="mt-4 rounded-lg bg-bad-soft p-3 text-sm text-bad"><b>Cancelled:</b> {po.cancelReason}</p>}
        </Card>
        <Card className="overflow-hidden">
          <table className="w-full text-sm"><thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2.5">Item</th><th className="px-4 py-2.5">For</th><th className="px-4 py-2.5 text-right">Ordered</th><th className="px-4 py-2.5 text-right">Received</th><th className="px-4 py-2.5 text-right">Pending</th><th className="px-4 py-2.5">Status</th><th /></tr></thead>
            <tbody className="divide-y">{po.lines.map((l: any) => <tr key={l.id}><td className="px-4 py-2.5 font-medium">{l.itemName}</td><td className="px-4 py-2.5">{l.origin ? <OriginRef o={l.origin} links /> : <span className="text-muted">Standalone</span>}<span className="block text-xs text-muted">PR #{l.prNumber ?? '—'}</span></td><td className="px-4 py-2.5 text-right tabular">{num(l.qty)} {l.unit}</td><td className="px-4 py-2.5 text-right tabular">{num(l.held)}{l.returnedQty > 0 && <span className="block text-xs text-muted">{num(l.returnedQty)} returned</span>}</td><td className="px-4 py-2.5 text-right tabular">{num(l.pending)}{l.closedQty > 0 && <span className="block text-xs text-muted" title={[l.closedReason, l.closedByName && `by ${l.closedByName}`, l.closedAt && fmtDateTime(l.closedAt)].filter(Boolean).join(' · ')}>{num(l.closedQty)} closed{l.closedMode ? ` · ${l.closedMode === 'reorder' ? 'to reorder' : 'not needed'}` : ''}</span>}</td><td className="px-4 py-2.5"><StatusBadge status={l.status} /></td>
              <td className="px-4 py-2.5 text-right">{canCloseLines && l.pending > 0 && <Button size="sm" variant="ghost" onClick={() => { setClosing(l); setCloseMode('reorder'); setCloseReason(''); }}><Ban />Close remaining</Button>}</td></tr>)}</tbody></table>
        </Card>
        {po.returns?.length > 0 && <Card className="p-5"><p className="mb-3 text-sm font-semibold">Returns to vendor</p>
          <ul className="divide-y text-sm">{po.returns.map((r: any) => <li key={r.id ?? r.number} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
            <div className="min-w-0"><p className={`font-medium ${['rejected', 'cancelled', 'reversed'].includes(r.status) ? 'text-muted line-through' : ''}`}>Return {r.number} · {r.lines.map((x: any) => `${num(x.qty)} ${x.unit} ${x.itemName}`).join(', ')}</p>
              <p className="text-xs text-muted">{r.reason}{r.note ? ` · ${r.note}` : ''} · asked by {r.returnedByName ?? '—'} · {fmtDateTime(r.returnedAt)}</p>
              {r.decidedByName && <p className="text-xs text-muted">{RETURN_STATUS[r.status]?.label ?? r.status} by {r.decidedByName} · {fmtDateTime(r.decidedAt)}{r.rejectionReason ? ` · ${r.rejectionReason}` : ''}</p>}
              {r.status === 'reversed' && <p className="text-xs text-muted">Undone by {r.reversedByName ?? '—'} · {fmtDateTime(r.reversedAt)} · {r.reversalReason}</p>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {r.status === 'pending' && canApproveReturns && <><Button size="sm" loading={decide.isPending && decide.variables?.r.id === r.id && decide.variables?.kind === 'approve'} onClick={() => decide.mutate({ r, kind: 'approve' })}><Check />Approve</Button><Button size="sm" variant="outline" onClick={() => { setDeciding({ r, kind: 'reject' }); setDecideWhy(''); }}>Reject</Button></>}
                {r.status === 'pending' && (canApproveReturns || r.returnedBy === me?.user.id) && <Button size="sm" variant="ghost" onClick={() => decide.mutate({ r, kind: 'cancel' })}>Withdraw</Button>}
                {r.status === 'approved' && canApproveReturns && <Button size="sm" variant="ghost" onClick={() => { setDeciding({ r, kind: 'reverse' }); setDecideWhy(''); }}><Undo2 />Undo return</Button>}
              </div></div>
            <div className="text-right"><span className="flex justify-end gap-1"><Badge tone={RETURN_STATUS[r.status]?.tone ?? 'neutral'} dot>{RETURN_STATUS[r.status]?.label ?? r.status}</Badge><Badge>{RETURN_MODE_LABEL[r.mode] ?? r.mode}</Badge></span>
              <p className="mt-1 text-xs tabular text-muted">{r.mode === 'replace' ? `goods ${money(r.value)} to be replaced` : `goods ${money(r.value)}`}{(r.charges ?? []).map((c: any) => ` − ${(CHARGE_LABEL[c.type] ?? c.type).toLowerCase()} ${money(c.amount)}`).join('')}{r.roundOff ? ` ${r.roundOff > 0 ? '+' : '−'} round off ${money(Math.abs(r.roundOff))}` : ''}</p>
              <p className="text-sm font-medium tabular">{r.status === 'pending' ? `${owed(r.credit ?? 0)} once approved` : r.status === 'approved' ? owed(r.credit ?? 0) : <span className="text-muted">nothing owed</span>}</p>
              {canEditReturns && ['pending', 'approved'].includes(r.status) && <button type="button" className="ml-auto mt-1 flex items-center gap-1 text-xs text-brand hover:underline" onClick={() => { setEditRet(r); setEditRetCharges(chargesIn(r.charges)); setEditRetRound(r.roundOff ? String(r.roundOff) : ''); setEditRetReason(''); }}><Pencil className="h-3 w-3" />{r.charges?.length ? 'Change charges' : 'Add charges'}</button>}</div>
          </li>)}</ul></Card>}
        {po.attachments?.length > 0 && <Card className="p-5"><p className="mb-2 text-sm font-semibold">Attachments</p><ul className="text-sm text-muted">{po.attachments.map((a: any) => <li key={a.key}>{a.name}</li>)}</ul></Card>}
        <Card className="p-5"><p className="mb-4 text-sm font-semibold">History</p>
          <Timeline items={po.history} />
        </Card>
      </div>
      <Modal open={editTerms !== null} onOpenChange={(o) => !o && setEditTerms(null)} title="Terms and conditions" description={`${po.poNumber}: printed at the bottom of this purchase order. Only this order is changed.`}
        footer={<><Button variant="ghost" onClick={() => setEditTerms(null)}>Back</Button><Button loading={saveTerms.isPending} onClick={() => saveTerms.mutate()}>Save terms</Button></>}>
        <Textarea rows={8} autoFocus value={editTerms ?? ''} onChange={(ev) => setEditTerms(ev.target.value)} placeholder={'e.g.\n1. Payment within 30 days of receipt of goods.\n2. Rejected goods will be returned at the vendor\'s cost.'} />
      </Modal>
      <Modal open={!!editCharges} onOpenChange={(o) => !o && setEditCharges(null)} title="Flat charges and round off" description={`${po.poNumber}: delivery, insurance and similar. They are spread over the items by value into the cost of what is received.`}
        footer={<><Button variant="ghost" onClick={() => setEditCharges(null)}>Back</Button><Button loading={saveCharges.isPending} disabled={!roundOk(editRound)} onClick={() => saveCharges.mutate()}>Save charges</Button></>}>
        <div className="space-y-4 text-sm">
          {editCharges && <ChargesEditor value={editCharges} onChange={setEditCharges} roundOff={editRound} onRoundOff={setEditRound} base={po.goodsTotal} />}
          {po.status !== 'pending_approval' && <Field label="Reason" hint="Required: the order is already approved"><Textarea rows={2} value={chargeReason} onChange={(ev) => setChargeReason(ev.target.value)} /></Field>}
          {(po.chargesBooked ?? 0) > 0 && <p className="text-xs text-muted">{money(po.chargesBooked)} is already in the cost of goods received and cannot be taken back.</p>}
        </div>
      </Modal>
      <Modal open={!!closing} onOpenChange={(o) => !o && setClosing(null)} title="Close the remaining quantity" description={closing ? `${closing.itemName}: ${num(closing.pending)} ${closing.unit} still due of ${num(closing.qty)} ordered (${num(closing.receivedQty)} received). The other lines of this order are not affected.` : undefined}
        footer={<><Button variant="ghost" onClick={() => setClosing(null)}>Back</Button><Button loading={closeLine.isPending} onClick={() => closeLine.mutate()}><Ban />Close {closing ? `${num(closing.pending)} ${closing.unit}` : ''}</Button></>}>
        <div className="space-y-4 text-sm">
          <div className="grid gap-2" role="radiogroup" aria-label="What happens to the quantity">
            {([
              ['reorder', RotateCcw, 'Order it again', 'Still needed - the quantity goes back to the purchase request to quote and order again, from this or another vendor.'],
              ['not_needed', Ban, 'Not needed anymore', 'Dropped from the purchase request too. If it came from a material request, the store can issue it from stock or the requester can close it.'],
            ] as const).map(([m, I, title, help]) => (
              <button key={m} type="button" role="radio" aria-checked={closeMode === m} onClick={() => setCloseMode(m)}
                className={`flex gap-3 rounded-lg border p-3 text-left transition-colors ${closeMode === m ? 'border-brand/40 bg-brand-soft/30' : 'hover:bg-surface-2'}`}>
                <I className={`mt-0.5 h-4 w-4 shrink-0 ${closeMode === m ? 'text-brand' : 'text-muted'}`} /><span><span className="block font-medium">{title}</span><span className="text-muted">{help}</span></span>
              </button>
            ))}
          </div>
          <Field label="Reason"><Textarea rows={2} value={closeReason} placeholder="e.g. vendor out of stock, design changed" onChange={(ev) => setCloseReason(ev.target.value)} /></Field>
          <p className="text-xs text-muted">Stock and costs do not change - nothing closed was received.</p>
        </div>
      </Modal>
      <Modal open={!!ret} onOpenChange={(o) => !o && setRet(null)} title="Return goods to the vendor" description={`${po.poNumber}: send back any part of what was received from ${v.name ?? 'the vendor'}. Nothing moves until someone who approves returns to vendor approves it; then the goods leave ${po.deliverToName ?? 'the store'} at what they cost.`}
        footer={<><Button variant="ghost" onClick={() => setRet(null)}>Back</Button><Button loading={returnGoods.isPending} disabled={!retLines.length || retBad || !retReason.trim() || !roundOk(retRound)} onClick={() => returnGoods.mutate()}><PackageX />Request return{retLines.length ? ` · ${owed(retCredit)}` : ''}</Button></>}>
        {ret && <div className="space-y-4 text-sm">
          <table className="w-full"><thead className="text-left text-xs uppercase text-muted"><tr><th className="py-1.5">Item</th><th className="py-1.5 text-right">Held</th><th className="py-1.5 text-right">Return</th></tr></thead>
            <tbody className="divide-y">{po.lines.map((l: any) => <tr key={l.id}><td className="py-2"><span className="font-medium">{l.itemName}</span><span className="block text-xs text-muted">{money(l.unitPrice)} / {l.unit}</span></td>
              <td className="py-2 text-right tabular">{num(l.held)} {l.unit}{l.returnable < l.held - 1e-9 && <span className="block text-xs text-muted">{num(l.held - l.returnable)} on a pending return</span>}</td>
              <td className="py-2 text-right">{l.returnable > 0 ? <><Input className="ml-auto h-8 w-24 text-right" type="number" min="0" max={l.returnable} step="any" aria-label={`Return ${l.itemName}`} value={ret[l.id]} onChange={(ev) => setRet({ ...ret, [l.id]: ev.target.value })} />{+ret[l.id] > l.returnable + 1e-9 && <span className="text-xs text-bad">max {num(l.returnable)}</span>}</> : <span className="text-xs text-muted">Nothing to return</span>}</td></tr>)}</tbody></table>
          <div className="grid gap-2" role="radiogroup" aria-label="What the vendor does">
            {([
              ['replace', Repeat, 'Vendor replaces them', 'Due on this order again - receive the replacement as usual. Nothing is credited.'],
              ['reorder', RotateCcw, 'Credited, order again', 'The vendor credits the value. The quantity goes back to the purchase request to order again, from this or another vendor.'],
              ['not_needed', Ban, 'Credited, not needed', 'The vendor credits the value and the quantity is no longer bought. If it came from a material request, the store can issue from stock or the requester can close it.'],
            ] as const).map(([m, I, title, help]) => (
              <button key={m} type="button" role="radio" aria-checked={retMode === m} onClick={() => setRetMode(m)}
                className={`flex gap-3 rounded-lg border p-3 text-left transition-colors ${retMode === m ? 'border-brand/40 bg-brand-soft/30' : 'hover:bg-surface-2'}`}>
                <I className={`mt-0.5 h-4 w-4 shrink-0 ${retMode === m ? 'text-brand' : 'text-muted'}`} /><span><span className="block font-medium">{title}</span><span className="text-muted">{help}</span></span>
              </button>
            ))}
          </div>
          <div><p className="mb-2 font-medium">Return charges and round off</p>
            <ChargesEditor value={retCharges} onChange={setRetCharges} roundOff={retRound} onRoundOff={setRetRound} deduct base={retMode === 'replace' ? 0 : retValue}
              help={`Return freight, loading... are borne by us: ${retMode === 'replace' ? 'nothing is credited on a replacement, so they are added to what we pay the vendor' : 'the vendor deducts them from what it credits'}. They do not change stock cost, and the order's own charges are never credited back.`} />
            {retLines.length > 0 && <p className="mt-2 text-right tabular">{retMode === 'replace' ? <span className="text-muted">goods {money(retValue)} to be replaced</span> : <>goods {money(retValue)}</>}{retChargeSum > 0 && <> − charges {money(retChargeSum)}</>}{!!+retRound && <> {+retRound > 0 ? '+' : '−'} round off {money(Math.abs(+retRound))}</>} = <b>{owed(retCredit)}</b></p>}</div>
          <Field label="Reason" hint="Required"><Textarea rows={2} value={retReason} placeholder="e.g. damaged in transit, wrong size" onChange={(ev) => setRetReason(ev.target.value)} /></Field>
          <Field label="Note"><Input value={retNote} placeholder="e.g. debit note / gate pass no." onChange={(ev) => setRetNote(ev.target.value)} /></Field>
        </div>}
      </Modal>
      <Modal open={!!deciding} onOpenChange={(o) => !o && setDeciding(null)} title={deciding ? `${deciding.kind === 'reject' ? 'Reject' : 'Undo'} return ${deciding.r.number}` : ''}
        description={deciding?.kind === 'reverse' ? 'The goods come back into the store at the cost they left at; the order, the purchase request and what is owed back are restored. Not possible once a replacement has arrived or the quantity was ordered again elsewhere.' : 'Nothing goes back to the vendor.'}
        footer={<><Button variant="ghost" onClick={() => setDeciding(null)}>Back</Button><Button loading={decide.isPending} disabled={deciding?.kind === 'reverse' && !decideWhy.trim()} onClick={() => deciding && decide.mutate({ r: deciding.r, kind: deciding.kind, reason: decideWhy.trim() || undefined })}>{deciding?.kind === 'reverse' ? <><Undo2 />Undo return</> : 'Reject'}</Button></>}>
        <Field label="Reason" hint={deciding?.kind === 'reverse' ? 'Required' : undefined}><Textarea rows={2} value={decideWhy} onChange={(ev) => setDecideWhy(ev.target.value)} /></Field>
      </Modal>
      <Modal open={!!editRet} onOpenChange={(o) => !o && setEditRet(null)} title={editRet ? `Return ${editRet.number}: charges and round off` : ''} description="Return charges are borne by us and come off what the vendor credits (on a replacement they add to what we pay). The round off adjusts the result."
        footer={<><Button variant="ghost" onClick={() => setEditRet(null)}>Back</Button><Button loading={saveRetCharges.isPending} disabled={(editRet?.status === 'approved' && !editRetReason.trim()) || !roundOk(editRetRound)} onClick={() => saveRetCharges.mutate()}>Save charges</Button></>}>
        {editRet && <div className="space-y-4 text-sm">
          <ChargesEditor value={editRetCharges} onChange={setEditRetCharges} roundOff={editRetRound} onRoundOff={setEditRetRound} deduct base={editRet.mode === 'replace' ? 0 : editRet.value} help="Stock cost does not change." />
          <Field label="Reason" hint={editRet.status === 'approved' ? 'Required: the return is approved' : undefined}><Textarea rows={2} value={editRetReason} placeholder="e.g. transporter's bill received" onChange={(ev) => setEditRetReason(ev.target.value)} /></Field>
        </div>}
      </Modal>
    </>
  );
}

export default function ProcurementPage() {
  const [sp, setSp] = useSearchParams();
  const { can } = useAuth();
  return (
    <>
      <PageHeader title="Purchasing" description="Purchase requests, vendor quotes and purchase orders." actions={can('procurement.vendors', 'procurement.view') && <Button variant="outline" asChild><Link to="/procurement/vendors">Vendors</Link></Button>} />
      <Tabs value={sp.get('tab') ?? 'requests'} onValueChange={(t) => setSp({ tab: t })}>
        <TabsList><TabsTrigger value="requests">Requests & quotes</TabsTrigger><TabsTrigger value="orders">Purchase orders</TabsTrigger></TabsList>
        <TabsContent value="requests"><RequestsTab /></TabsContent><TabsContent value="orders"><OrdersTab /></TabsContent>
      </Tabs>
    </>
  );
}
