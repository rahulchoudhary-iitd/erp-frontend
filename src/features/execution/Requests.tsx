import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, ClipboardList, MessageSquare, Paperclip, Store, PackageCheck, Plus, Reply, Scissors, Send, Trash2, Truck, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/menus';
import { Avatar, PageHeader, Progress, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { Fact, Timeline } from '@/components/Timeline';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime, money, num } from '@/lib/format';
import { idOf } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { cn } from '@/lib/cn';
import { EXEC_PM, EXEC_PROC, EXEC_SUPERVISOR } from './perms';
import { BoqPosition, channelLabel, ExecItemPicker, FULFIL_LABEL, LINE_LABEL, LINE_TONE, poNo, REQ_LABEL, reqNo, useExecVendors, useUpload } from './shared';

const due = (f: any) => Math.max(0, f.qty - f.received - (f.closedQty ?? 0));

// ----------------------------------------------------------------------------- new request
export function NewExecRequest({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadFor, setUploadFor] = useState<number | null>(null);
  const sites = useQuery({ queryKey: ['exec-sites', true], queryFn: () => api.get<any[]>('/execution/sites', { mine: true }), enabled: open });
  const mySites = (sites.data ?? []).filter((s) => (s.supervisorIds ?? []).includes(me?.user.id));
  const [projectId, setProjectId] = useState('');
  const site = projectId || (mySites.length === 1 ? mySites[0].projectId : '');
  const boq = useQuery({ queryKey: ['exec-boq', site], queryFn: () => api.get<any>(`/execution/sites/${site}/boq`), enabled: open && !!site });
  const approved = !!boq.data && boq.data.version > 0;
  const settings = useQuery({ queryKey: ['exec-settings'], queryFn: () => api.get<any>('/execution/settings'), enabled: open });
  // no approved BOQ yet, but the company lets requests go ahead unchecked
  const free = !approved && !!settings.data?.allowRequestsWithoutBoq;
  const materials = (boq.data?.lines ?? []).filter((l: any) => l.kind === 'material' && l.itemId);
  const lineOf = (itemId: string) => materials.find((l: any) => l.itemId === itemId);
  const blank = { itemId: '', qty: '', notes: '', image: null, unit: '' };
  const [lines, setLines] = useState<any[]>([blank]);
  const set = (i: number, p: any) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const over = (l: any) => { const b = lineOf(l.itemId); return !!b && +l.qty > b.remaining + 1e-9; };
  const siteRow = mySites.find((x) => x.projectId === site);
  const valid = !!site && !!siteRow?.managerId && (approved || free) && lines.some((l) => l.itemId && +l.qty > 0) && !lines.some(over);
  const m = useMutation({
    mutationFn: () => api.post('/execution/requests', { projectId: site, lines: lines.filter((l) => l.itemId && +l.qty > 0).map((l) => ({ itemId: l.itemId, qty: +l.qty, notes: l.notes || undefined, image: l.image ?? undefined })) }),
    onSuccess: (r) => { toast.success('Request sent to the project manager'); qc.invalidateQueries({ queryKey: ['exec-requests'] }); qc.invalidateQueries({ queryKey: ['exec-boq'] }); setLines([blank]); onClose(); nav(`/execution/requests/${idOf(r)}`); }, onError: (e) => toast.error(e),
  });
  const upload = async (file?: File) => { if (!file || uploadFor === null) return; try { const a = await api.upload(file, 'execution'); set(uploadFor, { image: { key: a.key, name: a.name } }); } catch (e) { toast.error(e); } };
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} size="lg" title="Request material for your site" description="Only items in the site's approved BOQ, up to what is left of it. The project manager approves first, then procurement decides where it comes from."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!valid} onClick={() => m.mutate()}>Send request</Button></>}>
      <input ref={fileRef} hidden type="file" accept="image/*" onChange={(e) => upload(e.target.files?.[0])} />
      <div className="space-y-5">
        {!mySites.length && !sites.isLoading ? <p className="rounded-xl border border-dashed p-4 text-sm text-muted">You are not a supervisor of any site. Ask an administrator to assign you.</p> : (
          <Field label="Site"><Combobox value={site} onChange={(v) => { setProjectId(v); setLines([blank]); }} options={mySites.map((s) => ({ value: s.projectId, label: s.name }))} placeholder="Choose site" /></Field>
        )}
        {site && !siteRow?.managerId && <p className="rounded-xl border border-dashed border-warn p-4 text-sm text-warn">This site has no project manager assigned, so nobody could approve the request. Ask an administrator to assign one in Sites & stock.</p>}
        {site && !!siteRow?.managerId && !siteRow?.procurementManagerId && <p className="rounded-xl border border-dashed p-4 text-sm text-muted">This site has no procurement manager assigned yet, so level 2 will wait for whoever is assigned later. Ask an administrator to assign one in Sites & stock.</p>}
        {site && !boq.isLoading && !settings.isLoading && !approved && !free && <p className="rounded-xl border border-dashed border-warn p-4 text-sm text-warn">This site has no approved BOQ yet, so nothing can be requested. Ask for the BOQ to be prepared and approved.</p>}
        {site && free && <p className="rounded-xl border border-dashed p-4 text-sm text-muted">This site's BOQ is not approved yet. You can still request material; it is not checked against a BOQ until one is approved.</p>}
        {(approved || free) && (
          <div className="space-y-2">
            <div className="flex items-center justify-between"><p className="text-sm font-semibold">Items</p><Button size="sm" variant="outline" onClick={() => setLines([...lines, blank])}><Plus />Add line</Button></div>
            {lines.map((l, i) => {
              const b = lineOf(l.itemId);
              return (
                <div key={i} className="space-y-2 rounded-xl border p-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-center gap-2">
                    {free ? <ExecItemPicker value={l.itemId} onChange={(v, it) => set(i, { itemId: v, unit: it?.unit ?? '' })} /> : (
                      <Combobox value={l.itemId} onChange={(v) => set(i, { itemId: v, unit: lineOf(v)?.unit ?? '' })} placeholder="Find a BOQ item…" emptyText="Not in the BOQ"
                      options={materials.map((x: any) => ({ value: x.itemId, label: x.description, hint: `${num(x.remaining)} ${x.unit} left`, disabled: x.remaining <= 1e-9 || lines.some((o, j) => j !== i && o.itemId === x.itemId) }))} />
                    )}
                    <div className="relative"><Input type="number" min="0" step="any" placeholder="Qty" value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} className={cn(over(l) && 'border-bad')} />{l.unit && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted">{l.unit}</span>}</div>
                    <Button variant="ghost" size="icon-sm" className="text-bad" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 /></Button>
                  </div>
                  {b && <p className={cn('text-xs', over(l) ? 'text-bad' : 'text-muted')}>{over(l) ? `Only ${num(b.remaining)} ${b.unit} is left in the BOQ - a BOQ change is needed for more.` : <BoqPosition p={b} unit={b.unit} />}</p>}
                  <div className="flex items-center gap-2"><Input placeholder="Note (optional)" value={l.notes} onChange={(e) => set(i, { notes: e.target.value })} />
                    <Button size="sm" variant="outline" onClick={() => { setUploadFor(i); fileRef.current?.click(); }}><Paperclip />{l.image ? 'Photo added' : 'Photo'}</Button></div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- list
export default function ExecRequestsPage() {
  const { can } = useAuth();
  const nav = useNavigate();
  const [status, setStatus] = useState('');
  const isPm = can(...EXEC_PM), isProc = can(...EXEC_PROC);
  const [awaiting, setAwaiting] = useState<string>(isPm && !isProc ? 'pm' : isProc ? 'procurement' : '');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['exec-requests', status, awaiting, page], queryFn: () => api.get('/execution/requests', { status: status || undefined, awaiting: awaiting || undefined, page, limit: 25 }), placeholderData: (p) => p });
  const cols = [
    { header: '#', accessorKey: 'number', cell: ({ row: { original: r } }: any) => <span className="flex items-center gap-1.5 font-mono font-semibold">{reqNo(r.number)}{r.flagged && <AlertTriangle className="h-3.5 w-3.5 text-warn" />}</span> },
    { header: 'Site', accessorKey: 'projectName', cell: ({ getValue }: any) => <span className="font-medium">{getValue()}</span> },
    { header: 'Items', accessorKey: 'lines', enableSorting: false, cell: ({ getValue }: any) => <span className="text-muted">{getValue().slice(0, 2).map((l: any) => l.itemName).join(', ')}{getValue().length > 2 ? ` +${getValue().length - 2}` : ''}</span> },
    { header: 'Supervisor', accessorKey: 'requestedByUser', enableSorting: false, cell: ({ getValue }: any) => getValue() ? <span className="flex items-center gap-2"><Avatar name={getValue().name} size={22} />{getValue().name}</span> : '—' },
    { header: 'Raised', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="text-muted">{fmtDate(getValue(), 'd MMM')}</span> },
    { header: 'Stage', id: 'stage', enableSorting: false, cell: ({ row: { original: r } }: any) => { const w = r.lines.filter((l: any) => l.status === 'created').length, p = r.lines.filter((l: any) => l.status === 'pm_approved').length; return <span className="flex flex-wrap gap-1">{w > 0 && <Badge tone="warn">{w} with PM</Badge>}{p > 0 && <Badge tone="info">{p} with procurement</Badge>}{!w && !p && <StatusBadge status={r.status} label={REQ_LABEL[r.status]} />}</span>; } },
  ];
  const pick = (v: string) => { setAwaiting(v === 'all' ? '' : v); setPage(1); };
  return (
    <>
      <PageHeader title="Site requests" description="What each site needs: approved first by the site's project manager, then by procurement, who decides where it comes from." actions={can(...EXEC_SUPERVISOR) && <Button onClick={() => setCreating(true)}><Plus />New request</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {(isPm || isProc) && (
          <Tabs value={awaiting || 'all'} onValueChange={pick}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              {isPm && <TabsTrigger value="pm">Waiting for me (project manager)</TabsTrigger>}
              {isProc && <TabsTrigger value="procurement">Waiting for me (procurement)</TabsTrigger>}
            </TabsList>
          </Tabs>
        )}
        <div className="w-48"><Select allowEmpty emptyLabel="Any status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={Object.entries(REQ_LABEL).map(([value, label]) => ({ value, label }))} /></div>
      </div>
      <DataTable loading={isLoading} data={data?.items} columns={cols as any} onRowClick={(r: any) => nav(`/execution/requests/${idOf(r)}`)} page={data && { page, limit: 25, total: data.total, onChange: setPage }} empty={{ icon: ClipboardList, title: awaiting ? 'Nothing waiting' : 'No site requests', description: awaiting ? 'You are all caught up.' : 'Site supervisors raise requests here.' }} />
      <NewExecRequest open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

// ----------------------------------------------------------------------------- level 1: project manager
function PmModal({ req, onClose }: { req: any; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const waiting = req.lines.filter((l: any) => l.status === 'created');
  const [d, setD] = useState<Record<string, { approve: boolean; qty: string; note: string }>>(Object.fromEntries(waiting.map((l: any) => [l.id, { approve: true, qty: String(l.qty), note: '' }])));
  const set = (id: string, p: any) => setD({ ...d, [id]: { ...d[id], ...p } });
  const bad = waiting.some((l: any) => d[l.id].approve && !(+d[l.id].qty > 0 && +d[l.id].qty <= l.qty + 1e-9));
  const m = useMutation({
    mutationFn: () => api.post(`/execution/requests/${idOf(req)}/pm-decision`, { decisions: waiting.map((l: any) => ({ lineId: l.id, approve: d[l.id].approve, qty: d[l.id].approve ? +d[l.id].qty : undefined, note: d[l.id].note || undefined })) }),
    onSuccess: () => { toast.success('Decision saved'); qc.invalidateQueries({ queryKey: ['exec-request'] }); qc.invalidateQueries({ queryKey: ['exec-requests'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="lg" title={`Approve ${reqNo(req.number)} as project manager`} description={`${req.projectName} · approve the quantity needed, or reject. Procurement decides the source afterwards.`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={bad} onClick={() => m.mutate()}>Save decision</Button></>}>
      <div className="space-y-3">{waiting.map((l: any) => (
        <div key={l.id} className={cn('space-y-2 rounded-xl border p-3', l.boqNow?.flagged && 'border-warn')}>
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{l.itemName} <span className="font-normal text-muted">· {num(l.qty)} {l.unit} asked</span></p><BoqPosition p={l.boqNow} unit={l.unit} /></div>
          <div className="grid gap-2 sm:grid-cols-[10rem_8rem_minmax(0,1fr)]">
            <Select value={d[l.id].approve ? 'yes' : 'no'} onChange={(v) => set(l.id, { approve: v === 'yes' })} options={[{ value: 'yes', label: 'Approve' }, { value: 'no', label: 'Reject' }]} />
            <Input type="number" min="0" step="any" disabled={!d[l.id].approve} value={d[l.id].qty} onChange={(e) => set(l.id, { qty: e.target.value })} />
            <Input placeholder={d[l.id].approve ? 'Note (optional)' : 'Reason'} value={d[l.id].note} onChange={(e) => set(l.id, { note: e.target.value })} />
          </div>
        </div>
      ))}</div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- level 2: procurement allocates
function AllocateModal({ req, line, onClose }: { req: any; line: any; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { can } = useAuth();
  const vendors = useExecVendors();
  const holders = useQuery({ queryKey: ['exec-holders', line.itemId, req.projectId], queryFn: () => api.get<any[]>(`/execution/items/${line.itemId}/holders`, { except: req.projectId }) });
  const prices = useQuery({ queryKey: ['exec-price-history', line.itemId], queryFn: () => api.get<any[]>(`/execution/items/${line.itemId}/price-history`), enabled: can('execution.procure', 'execution.approve_procurement', 'execution.view_costs') });
  const avail = useQuery({ queryKey: ['exec-availability', line.itemId], queryFn: () => api.get<any>('/execution/availability', { itemIds: line.itemId }) });
  const [f, setF] = useState<any>({ stores: {} as Record<string, string>, localPurchase: '', purchase: '', vendorId: '', rate: '', gstPercent: '18', expectedDate: '', sites: {} as Record<string, string>, types: {} as Record<string, string> });
  const fromStores = Object.values(f.stores).reduce((a: number, v: any) => a + (+v || 0), 0);
  const borrowed = Object.values(f.sites).reduce((a: number, v: any) => a + (+v || 0), 0);
  const total = fromStores + (+f.localPurchase || 0) + (+f.purchase || 0) + borrowed;
  const max = line.unallocated;
  const buying = +f.purchase > 0;
  const overStore = Object.entries(f.stores).some(([sid, q]) => +(q as string) > (avail.data?.items?.[line.itemId]?.[sid]?.free ?? 0) + 1e-9);
  const ok = total > 0 && total <= max + 1e-9 && !overStore && (!buying || (!!f.vendorId && f.rate !== '' && +f.rate >= 0));
  const m = useMutation({
    mutationFn: () => api.post(`/execution/requests/${idOf(req)}/lines/${line.id}/allocate`, {
      stores: Object.entries(f.stores).filter(([, q]) => +(q as string) > 0).map(([storeId, q]) => ({ storeId, qty: +(q as string) })), localPurchase: +f.localPurchase || 0, purchase: +f.purchase || 0,
      ...(buying ? { vendorId: f.vendorId, rate: +f.rate, gstPercent: f.gstPercent === '' ? undefined : +f.gstPercent, expectedDate: f.expectedDate || undefined } : {}),
      siteToSite: Object.entries(f.sites).filter(([, q]) => +(q as string) > 0).map(([siteId, q]) => ({ siteId, qty: +(q as string), transferType: f.types[siteId] === 'loan' ? 'loan' : 'permanent' })),
    }),
    onSuccess: () => { toast.success('Approved and allocated'); ['exec-request', 'exec-requests', 'exec-items', 'exec-pos'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); onClose(); }, onError: (e) => toast.error(e),
  });
  const row = (label: string, hint: string | undefined, key: string) => (
    <div className="grid grid-cols-[1fr_8rem] items-center gap-3"><div><p className="text-sm font-medium">{label}</p>{hint && <p className="text-xs text-muted">{hint}</p>}</div><Input type="number" min="0" step="any" value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} /></div>
  );
  const last = prices.data?.[0];
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="lg" title={`Where does ${line.itemName} come from?`} description={`${num(max)} ${line.unit} approved and not yet allocated for ${req.projectName}`}
      footer={<><span className={cn('mr-auto text-sm', total > max + 1e-9 ? 'text-bad' : 'text-muted')}>Allocated <b className="tabular text-fg">{num(total)}</b> of {num(max)}</span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!ok} onClick={() => m.mutate()}>Approve</Button></>}>
      <div className="space-y-4">
        {line.boqNow && <div className="rounded-xl bg-surface-2 px-3 py-2"><BoqPosition p={line.boqNow} unit={line.unit} /></div>}
        <div className="space-y-2 rounded-xl border p-3"><p className="text-sm font-medium">From a store</p><p className="text-xs text-muted">You decide which store provides it. Its store manager then dispatches.</p>
          {!avail.data ? <p className="text-xs text-muted">Checking the stores…</p> : !avail.data.stores.length ? <p className="text-xs text-muted">There is no open store.</p> : avail.data.stores.map((st: any) => {
            const a = avail.data.items?.[line.itemId]?.[st.id] ?? { qty: 0, free: 0 };
            return (
              <div key={st.id} className="grid grid-cols-[1fr_8rem] items-center gap-3"><div><p className="text-sm">{st.name}</p><p className="text-xs text-muted">holds {num(a.qty)} {line.unit} · <span className={a.free <= 0 ? 'text-bad' : ''}>{num(a.free)} free</span>{a.qty > a.free ? ` (${num(a.qty - a.free)} promised to other requests)` : ''}</p></div>
                <Input type="number" min="0" step="any" disabled={a.free <= 0} className={cn(+f.stores[st.id] > a.free + 1e-9 && 'border-bad')} value={f.stores[st.id] ?? ''} onChange={(e) => setF({ ...f, stores: { ...f.stores, [st.id]: e.target.value } })} /></div>
            );
          })}</div>
        <div className="space-y-2 rounded-xl border p-3"><p className="text-sm font-medium">From other sites</p><p className="text-xs text-muted">The providing site's project manager approves before it is sent. A loan is returned later; its cost stays with this site while it is out.</p>
          {!holders.data?.length ? <p className="text-xs text-muted">No other site holds this item.</p> : holders.data.map((h) => (
            <div key={h.siteId} className="grid grid-cols-[1fr_8rem_8rem] items-center gap-3"><p className="text-sm">{h.name} <span className="text-xs text-muted">holds {num(h.qty)}</span></p>
              <Select value={f.types[h.siteId] ?? 'permanent'} onChange={(v) => setF({ ...f, types: { ...f.types, [h.siteId]: v } })} options={[{ value: 'permanent', label: 'Permanent' }, { value: 'loan', label: 'Loan' }]} />
              <Input type="number" min="0" step="any" value={f.sites[h.siteId] ?? ''} onChange={(e) => setF({ ...f, sites: { ...f.sites, [h.siteId]: e.target.value } })} /></div>
          ))}</div>
        {row('Site buys locally', 'The supervisor buys it and books the bill amount on receipt', 'localPurchase')}
        {row('Purchase order to a vendor', 'Raises an approved PO delivered to the site', 'purchase')}
        {buying && (
          <div className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2">
            <Field label="Vendor" required className="sm:col-span-2"><Select value={f.vendorId} onChange={(v) => setF({ ...f, vendorId: v })} options={(vendors.data ?? []).filter((v) => v.active).map((v) => ({ value: idOf(v), label: v.name }))} placeholder="Choose vendor" /></Field>
            <Field label={`Rate per ${line.unit}`} required hint={last ? `Last paid ${money(last.rate)} to ${last.vendorName} (${poNo(last.number)})` : 'Before GST'}><Input type="number" min="0" step="any" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></Field>
            <Field label="GST %"><Input type="number" min="0" max="100" step="any" value={f.gstPercent} onChange={(e) => setF({ ...f, gstPercent: e.target.value })} /></Field>
            <Field label="Expected delivery"><Input type="date" value={f.expectedDate} onChange={(e) => setF({ ...f, expectedDate: e.target.value })} /></Field>
            {f.rate !== '' && <p className="self-end pb-2 text-sm text-muted">PO value <b className="text-fg">{money(+f.purchase * +f.rate * (1 + (+f.gstPercent || 0) / 100))}</b> incl. GST</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- receive
function ReceiveModal({ req, line, onClose }: { req: any; line: any; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState<Record<string, string>>({});
  const [localAmount, setLocalAmount] = useState('');
  const [bill, setBill] = useState<any>(null);
  const [challanNo, setChallanNo] = useState('');
  const [challan, setChallan] = useState<any>(null);
  const billUp = useUpload(setBill);
  const challanUp = useUpload(setChallan);
  const open = (line.fulfilments ?? []).filter((f: any) => !['cancelled', 'awaiting_provider'].includes(f.status) && due(f) > 1e-9);
  const ready = (f: any) => !['store', 'site'].includes(f.kind) || f.status === 'dispatched';
  const qtyOf = (kind: string) => +(q[(open.find((f: any) => f.kind === kind) ?? {}).id] ?? 0) || 0;
  const storeLines = open.filter((f: any) => f.kind === 'store').map((f: any) => ({ storeId: f.storeId, qty: +(q[f.id] ?? 0) || 0 })).filter((x: any) => x.qty > 0);
  const local = qtyOf('local') > 0;
  const ok = Object.values(q).some((v) => +v > 0) && (!local || (localAmount !== '' && !!bill));
  const m = useMutation({
    mutationFn: () => api.post(`/execution/requests/${idOf(req)}/lines/${line.id}/receive`, {
      stores: storeLines, localPurchase: qtyOf('local'), purchase: qtyOf('purchase'),
      siteToSite: open.filter((f: any) => f.kind === 'site').map((f: any) => ({ siteId: f.fromSiteId, qty: +(q[f.id] ?? 0) || 0 })).filter((s: any) => s.qty > 0),
      ...(local ? { localAmount: +localAmount, localBill: bill } : {}),
      challanNo: challanNo || undefined, challan: challan ?? undefined,
    }),
    onSuccess: () => { toast.success('Receipt booked'); ['exec-request', 'exec-requests', 'exec-incoming', 'exec-boq'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={`Receive ${line.itemName}`} description="Enter what actually arrived on each channel. You can receive in several instalments."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!ok} onClick={() => m.mutate()}>Book receipt</Button></>}>
      {billUp.input}{challanUp.input}
      <div className="space-y-4">
        <div className="space-y-3">{open.map((f: any) => (
          <div key={f.id} className="grid grid-cols-[1fr_8rem] items-center gap-3"><div><p className="text-sm font-medium">{channelLabel(f)}</p><p className="text-xs text-muted">{num(due(f))} {f.unit} due{!ready(f) ? ' · not dispatched yet' : ''}</p></div>
            <Input type="number" min="0" step="any" disabled={!ready(f)} value={q[f.id] ?? ''} onChange={(e) => setQ({ ...q, [f.id]: e.target.value })} /></div>
        ))}{!open.length && <p className="text-sm text-muted">Nothing is due on this line right now.</p>}</div>
        {local && (
          <div className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2">
            <Field label="Bill amount (before GST)" required><Input type="number" min="0" step="any" value={localAmount} onChange={(e) => setLocalAmount(e.target.value)} /></Field>
            <Field label="Bill" required><Button variant="outline" loading={billUp.busy} onClick={billUp.pick}><Paperclip />{bill ? bill.name : 'Attach bill'}</Button></Field>
          </div>
        )}
        {!!open.length && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Challan / delivery note no."><Input value={challanNo} onChange={(e) => setChallanNo(e.target.value)} /></Field>
            <Field label="Challan copy"><Button variant="outline" loading={challanUp.busy} onClick={challanUp.pick}><Paperclip />{challan ? challan.name : 'Attach'}</Button></Field>
          </div>
        )}
      </div>
    </Modal>
  );
}

export function ReasonModal({ title, description, label = 'Reason', action, destructive, onSubmit, onClose }: { title: string; description?: string; label?: string; action: string; destructive?: boolean; onSubmit: (reason: string) => Promise<any>; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const go = async () => { setBusy(true); try { await onSubmit(reason); onClose(); } catch (e) { toast.error(e); } finally { setBusy(false); } };
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="sm" title={title} description={description}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={destructive ? 'destructive' : undefined} loading={busy} onClick={go}>{action}</Button></>}>
      <Field label={label}><Input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- detail
/** The discussion on a site request: comments, and replies to them (a reply to a reply stays in the same thread). */
function RequestDiscussion({ requestId }: { requestId: string }) {
  const { me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const key = ['exec-request-comments', requestId];
  const { data, isLoading } = useQuery({ queryKey: key, queryFn: () => api.get<any[]>(`/execution/requests/${requestId}/comments`), refetchInterval: 15_000 });
  const [text, setText] = useState('');
  const [replying, setReplying] = useState<any | null>(null); // the comment or reply being answered
  const send = useMutation({
    mutationFn: () => api.post(`/execution/requests/${requestId}/comments`, { body: text.trim(), parentId: replying?.id }),
    onSuccess: () => { setText(''); setReplying(null); qc.invalidateQueries({ queryKey: key }); },
    onError: (e) => toast.error(e),
  });
  const all = data ?? [];
  const roots = all.filter((c) => !c.parentId);
  const repliesOf = (id: string) => all.filter((c) => c.parentId === id);
  const Item = ({ c, reply }: { c: any; reply?: boolean }) => (
    <div className="flex gap-3">
      <Avatar name={c.authorName ?? '?'} size={reply ? 26 : 32} />
      <div className="min-w-0 flex-1">
        <p className="text-sm"><span className="font-medium">{c.authorName ?? 'Someone'}</span>{c.authorId === me?.user.id && <span className="ml-1 text-xs text-muted">(you)</span>}<span className="ml-2 text-xs text-muted">{fmtDateTime(c.createdAt)}</span></p>
        <p className="mt-0.5 whitespace-pre-line break-words text-sm">{c.replyToName && <span className="font-medium text-brand">@{c.replyToName} </span>}{c.body}</p>
        <button type="button" className="mt-1 inline-flex items-center gap-1 text-xs text-muted hover:text-fg" onClick={() => setReplying(c)}><Reply className="h-3 w-3" />Reply</button>
      </div>
    </div>
  );
  return (
    <Card className="mt-5 p-5">
      <p className="mb-4 flex items-center gap-2 text-sm font-semibold"><MessageSquare className="h-4 w-4" />Discussion{!!all.length && <span className="font-normal text-muted">({all.length})</span>}</p>
      {isLoading ? <Skeleton className="h-16" /> : !roots.length ? <p className="text-sm text-muted">No comments yet. Ask a question or leave a note for the people on this request.</p> : (
        <div className="space-y-5">{roots.map((c) => (
          <div key={c.id} className="space-y-3">
            <Item c={c} />
            {repliesOf(c.id).length > 0 && <div className="ml-4 space-y-3 border-l pl-5">{repliesOf(c.id).map((x) => <Item key={x.id} c={x} reply />)}</div>}
          </div>
        ))}</div>
      )}
      <div className="mt-5 space-y-2 border-t pt-4">
        {replying && <p className="flex items-center gap-2 text-xs text-muted"><Reply className="h-3 w-3" />Replying to <b className="text-fg">{replying.authorName}</b><span className="truncate">: {replying.body}</span><button type="button" className="ml-auto shrink-0 text-muted hover:text-fg" aria-label="Cancel reply" onClick={() => setReplying(null)}><X className="h-3.5 w-3.5" /></button></p>}
        <div className="flex items-end gap-2">
          <Textarea rows={2} className="flex-1" placeholder={replying ? `Reply to ${replying.authorName}…` : 'Write a comment…'} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim() && !send.isPending) send.mutate(); }} />
          <Button loading={send.isPending} disabled={!text.trim()} onClick={() => send.mutate()}><Send />{replying ? 'Reply' : 'Comment'}</Button>
        </div>
      </div>
    </Card>
  );
}

const ANSWER_LABEL: Record<string, string> = { available: 'Available', partial: 'Partly available', unavailable: 'Not available' };
const ANSWER_TONE: Record<string, any> = { available: 'ok', partial: 'warn', unavailable: 'bad' };

/**
 * Procurement asks a store's manager whether an item is in stock there; the manager answers. What each person sees and
 * can do comes from the server (canAsk / canAnswer follow their permissions and assignments).
 */
function StoreAvailability({ req }: { req: any }) {
  const toast = useToast();
  const qc = useQueryClient();
  const key = ['exec-store-queries', idOf(req)];
  const { data } = useQuery({ queryKey: key, queryFn: () => api.get<any>(`/execution/requests/${idOf(req)}/store-queries`), refetchInterval: 20_000 });
  const askable = (req.lines ?? []).filter((l: any) => l.status === 'pm_approved');
  const [asking, setAsking] = useState(false);
  const [f, setF] = useState({ lineId: '', storeId: '', note: '' });
  const [answering, setAnswering] = useState<any | null>(null);
  const [a, setA] = useState({ answer: 'available', qty: '', note: '' });
  const done = () => { qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: ['exec-request', idOf(req)] }); };
  const ask = useMutation({
    mutationFn: () => api.post(`/execution/requests/${idOf(req)}/lines/${f.lineId}/ask-store`, { storeId: f.storeId, note: f.note.trim() || undefined }),
    onSuccess: () => { toast.success('Question sent to the store manager'); setAsking(false); done(); },
    onError: (e) => toast.error(e),
  });
  const reply = useMutation({
    mutationFn: () => api.post(`/execution/requests/${idOf(req)}/store-queries/${answering.id}/answer`, { answer: a.answer, qty: a.qty === '' ? undefined : +a.qty, note: a.note.trim() || undefined }),
    onSuccess: () => { toast.success('Answer sent'); setAnswering(null); done(); },
    onError: (e) => toast.error(e),
  });
  const items: any[] = data?.items ?? [];
  const canAsk = !!data?.canAsk && askable.length > 0;
  if (!items.length && !canAsk) return null;
  const stores: any[] = data?.stores ?? [];
  return (
    <Card className="mt-5 p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold"><Store className="h-4 w-4" />Store availability</p>
        {canAsk && <Button size="sm" variant="outline" onClick={() => { setF({ lineId: askable[0]?.id ?? '', storeId: '', note: '' }); setAsking(true); }}><Send />Ask a store</Button>}
      </div>
      {!items.length ? <p className="text-sm text-muted">Ask a store manager whether an item is available in their store before deciding how to provide it.</p> : (
        <ul className="divide-y">{items.map((q) => (
          <li key={q.id} className="flex flex-wrap items-start gap-3 py-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{q.itemName} <span className="font-normal text-muted">· {num(q.qtyNeeded)} {q.unit} needed · {q.storeName}</span></p>
              <p className="text-xs text-muted">Asked by {q.askedByName} on {fmtDateTime(q.askedAt)}{q.note ? ` - "${q.note}"` : ''}</p>
              {q.status === 'answered' && <p className="mt-1 text-xs"><b>{q.answeredByName}</b> <span className="text-muted">answered {fmtDateTime(q.answeredAt)}</span>{q.answer !== 'unavailable' && q.answerQty != null ? <> · {num(q.answerQty)} {q.unit}</> : null}{q.answerNote ? <span className="text-muted"> - "{q.answerNote}"</span> : null}</p>}
            </div>
            {q.status === 'answered' ? <Badge tone={ANSWER_TONE[q.answer]}>{ANSWER_LABEL[q.answer]}</Badge>
              : q.canAnswer ? <Button size="sm" onClick={() => { setA({ answer: 'available', qty: '', note: '' }); setAnswering(q); }}>Answer</Button>
              : <Badge tone="info">Waiting for {q.storeName}</Badge>}
          </li>
        ))}</ul>
      )}
      <Modal open={asking} onOpenChange={(o) => !o && setAsking(false)} size="sm" title="Ask a store" description="The store's manager is notified and answers here."
        footer={<><Button variant="ghost" onClick={() => setAsking(false)}>Cancel</Button><Button loading={ask.isPending} disabled={!f.lineId || !f.storeId} onClick={() => ask.mutate()}>Send question</Button></>}>
        <div className="space-y-4">
          <Field label="Item" required><Select value={f.lineId} onChange={(v) => setF({ ...f, lineId: v })} options={askable.map((l: any) => ({ value: l.id, label: `${l.itemName} - ${num(l.pmQty ?? l.qty)} ${l.unit}` }))} /></Field>
          <Field label="Store" required><Select value={f.storeId} onChange={(v) => setF({ ...f, storeId: v })} placeholder="Choose store" options={stores.map((x) => ({ value: x.id, label: `${x.name}${x.managerName ? ` (${x.managerName})` : ' - no manager'}`, disabled: !x.managerName }))} /></Field>
          <Field label="Note"><Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. needed by Thursday" /></Field>
        </div>
      </Modal>
      <Modal open={!!answering} onOpenChange={(o) => !o && setAnswering(null)} size="sm" title={answering ? `${answering.itemName} in ${answering.storeName}` : ''} description={answering ? `${answering.askedByName} needs ${num(answering.qtyNeeded)} ${answering.unit}.${answering.systemQty != null ? ` Your records show ${num(answering.systemQty)} ${answering.unit} in stock.` : ''}` : undefined}
        footer={<><Button variant="ghost" onClick={() => setAnswering(null)}>Cancel</Button><Button loading={reply.isPending} disabled={a.answer === 'partial' && !(+a.qty > 0)} onClick={() => reply.mutate()}>Send answer</Button></>}>
        <div className="space-y-4">
          <div className="grid gap-2" role="radiogroup">{Object.entries(ANSWER_LABEL).map(([k, label]) => (
            <label key={k} className={cn('flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm', a.answer === k && 'border-brand bg-brand-soft/40')}><input type="radio" name="answer" checked={a.answer === k} onChange={() => setA({ ...a, answer: k })} />{label}</label>
          ))}</div>
          {a.answer === 'partial' && <Field label={`How much can the store give? (${answering?.unit ?? ''})`} required><Input type="number" min="0" step="any" value={a.qty} onChange={(e) => setA({ ...a, qty: e.target.value })} /></Field>}
          <Field label="Note"><Textarea rows={2} value={a.note} onChange={(e) => setA({ ...a, note: e.target.value })} placeholder="e.g. rest arrives next week" /></Field>
        </div>
      </Modal>
    </Card>
  );
}

export function ExecRequestDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: r, isLoading } = useQuery({ queryKey: ['exec-request', id], queryFn: () => api.get(`/execution/requests/${id}`) });
  const [allocating, setAllocating] = useState<string | null>(null);
  const [receiving, setReceiving] = useState<string | null>(null);
  const [pm, setPm] = useState(false);
  const [reason, setReason] = useState<{ kind: 'reject' | 'short'; line: any } | null>(null);
  const refresh = () => ['exec-request', 'exec-requests', 'exec-dispatches'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const act = useMutation({ mutationFn: ({ path, body }: { path: string; body?: any }) => api.post(path, body), onSuccess: refresh, onError: (e) => toast.error(e) });
  if (isLoading || !r) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
  // what this person may do comes from the server: their role at THIS site and store, not just their permissions
  const mine = !!r.can?.receive;
  const isPm = !!r.can?.pmDecide;
  const proc = !!r.can?.procurementDecide;
  const costs = can('execution.view_costs');
  const waitingPm = r.lines.filter((l: any) => l.status === 'created').length;
  const lineById = (lid: string | null) => r.lines.find((l: any) => l.id === lid);
  const count = (...s: string[]) => r.lines.filter((l: any) => s.includes(l.status)).length;
  return (
    <>
      <PageHeader back={<Link to="/execution/requests" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Site requests</Link>} title={<span className="flex items-center gap-3">{reqNo(r.number)}<StatusBadge status={r.status} label={REQ_LABEL[r.status]} /></span>} description={`${r.projectName} · raised by ${r.requestedByName}`}
        actions={isPm && waitingPm > 0 && <Button onClick={() => setPm(true)}><Check />Review as project manager ({waitingPm})</Button>} />
      <Card className="mb-5 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Site"><Link className="text-brand hover:underline" to="/execution">{r.projectName}</Link></Fact>
        <Fact label="Raised by">{r.requestedByName}</Fact>
        <Fact label="Raised on">{fmtDateTime(r.createdAt)}</Fact>
        <Fact label="Last activity">{fmtDateTime(r.history?.[r.history.length - 1]?.at ?? r.updatedAt)}</Fact>
        <Fact label="Site supervisor">{r.supervisorName ?? 'Unassigned'}</Fact>
        <Fact label="Project manager (level 1)">{r.managerName ?? 'Unassigned'}</Fact>
        <Fact label="Procurement manager (level 2)">{r.procurementManagerName ?? 'Unassigned'}</Fact>
        <Fact label="Lines">{count('created')} with PM · {count('pm_approved')} with procurement · {count('approved')} in progress · {count('received')} received · {count('rejected', 'cancelled')} closed</Fact>
        <Fact label="Quantity asked">{r.lines.map((l: any) => `${num(l.qty)} ${l.unit}`).join(', ')}</Fact>
      </Card>
      <div className="space-y-4">{r.lines.map((l: any) => {
        const fs = l.fulfilments.filter((f: any) => f.status !== 'cancelled');
        const refused = l.fulfilments.filter((f: any) => f.status === 'cancelled' && f.kind === 'site');
        const approvedQty = l.pmQty ?? l.qty;
        return (
          <Card key={l.id} className={cn('overflow-hidden', l.boq?.flagged && ['created', 'pm_approved'].includes(l.status) && 'border-warn')}>
            <div className="flex flex-wrap items-center gap-3 border-b bg-surface-2 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{l.itemName} <span className="font-normal text-muted">· {num(l.qty)} {l.unit} asked{l.pmQty !== undefined && l.pmQty !== null && l.pmQty < l.qty ? ` · ${num(l.pmQty)} approved by PM` : ''}</span></p>
                <div className="flex flex-wrap items-center gap-2">{l.boq?.flagged && <Badge tone="warn"><AlertTriangle className="h-3 w-3" />Takes BOQ usage to {num(l.boq.usagePercent, 0)}%</Badge>}{['created', 'pm_approved', 'approved'].includes(l.status) && <BoqPosition p={l.boqNow} unit={l.unit} />}</div>
                {l.notes && <p className="text-sm text-muted">{l.notes}</p>}{l.image && <a className="text-xs text-brand hover:underline" target="_blank" rel="noreferrer" href={fileUrl(l.image.key)}>View photo</a>}
              </div>
              <StatusBadge status={LINE_TONE[l.status]} label={LINE_LABEL[l.status]} />
              {l.status === 'pm_approved' && proc && <><Button size="sm" variant="outline" className="text-bad" onClick={() => setReason({ kind: 'reject', line: l })}><X />Reject</Button><Button size="sm" onClick={() => setAllocating(l.id)}><Check />Approve & allocate</Button></>}
              {l.status === 'approved' && proc && l.unallocated > 1e-9 && <><Button size="sm" variant="outline" onClick={() => setReason({ kind: 'short', line: l })}><Scissors />Close short</Button><Button size="sm" onClick={() => setAllocating(l.id)}>Allocate {num(l.unallocated)} more</Button></>}
              {l.status === 'created' && r.can?.cancel && <Button size="sm" variant="ghost" onClick={() => act.mutate({ path: `/execution/requests/${id}/lines/${l.id}/cancel` })}>Cancel</Button>}
              {l.status === 'approved' && mine && <Button size="sm" onClick={() => setReceiving(l.id)}><PackageCheck />Receive</Button>}
            </div>
            <div className="space-y-0.5 border-b px-5 py-2 text-xs text-muted empty:hidden">
              {l.pmApprovedByName && <p>Project manager: approved {num(approvedQty)} {l.unit} · <b className="font-medium text-fg">{l.pmApprovedByName}</b> · {fmtDateTime(l.pmApprovedAt)}{l.pmNote ? ` · "${l.pmNote}"` : ''}</p>}
              {l.status === 'cancelled' && l.cancelledByName && <p>Cancelled by {l.cancelledByName} · {fmtDateTime(l.cancelledAt)}</p>}
              {l.processedByName && l.status !== 'cancelled' && <p>{l.status === 'rejected' ? 'Rejected' : 'Procurement allocated'} by <b className="font-medium text-fg">{l.processedByName}</b> · {fmtDateTime(l.processedAt)}</p>}
              {l.shortClosedQty > 0 && <p className="text-warn">{num(l.shortClosedQty)} {l.unit} closed short{l.shortClosedReason ? `: ${l.shortClosedReason}` : ''}</p>}
              {refused.map((f: any) => <p key={f.id} className="text-bad">{f.fromSiteName} refused {num(f.qty)} {f.unit}{f.providerNote ? `: ${f.providerNote}` : ''}</p>)}
            </div>
            {l.rejectionReason && <p className="px-5 py-3 text-sm text-bad">Reason: {l.rejectionReason}</p>}
            {!!fs.length && <ul className="divide-y">{fs.map((f: any) => (
              <li key={f.id} className="grid items-center gap-3 px-5 py-3 text-sm sm:grid-cols-[1fr_10rem_auto]">
                <div>
                  <p className="font-medium">{channelLabel(f)}</p>
                  <p className="text-xs text-muted">{f.kind === 'purchase' && l.allocation?.vendorName ? `${l.allocation.vendorName} · ` : ''}{num(f.qty)} {f.unit}{f.closedQty > 0 ? ` · ${num(f.closedQty)} closed` : ''}
                    {f.poId && <> · <Link className="font-mono text-brand hover:underline" to={`/execution/pos/${f.poId}`}>View PO</Link></>}</p>
                </div>
                <div><Progress value={(f.received / f.qty) * 100} /><p className="mt-1 text-xs text-muted tabular">{num(f.received)} / {num(f.qty)} received</p></div>
                <div className="flex justify-end">{f.status === 'created' && f.canDispatch ? <Button size="sm" variant="outline" onClick={() => act.mutate({ path: `/execution/dispatches/${f.id}/dispatch` })}><Truck />Dispatch</Button> : <StatusBadge status={f.status === 'awaiting_provider' ? 'pending_approval' : f.status} label={FULFIL_LABEL[f.status]} />}</div>
                {(f.providerDecidedByName || f.dispatchedByName || f.receipts?.length > 0) && <div className="space-y-0.5 text-xs text-muted sm:col-span-3">
                  {f.providerDecidedByName && <p>Approved by {f.fromSiteName}'s project manager <b className="font-medium text-fg">{f.providerDecidedByName}</b> · {fmtDateTime(f.providerDecidedAt)}</p>}
                  {f.dispatchedByName && <p>Dispatched by <b className="font-medium text-fg">{f.dispatchedByName}</b> · {fmtDateTime(f.dispatchedAt)}</p>}
                  {f.receipts?.map((rc: any, i: number) => (
                    <p key={i}>Received {num(rc.qty)} {f.unit}{rc.byName ? <> by <b className="font-medium text-fg">{rc.byName}</b></> : null} · {fmtDateTime(rc.at)}
                      {costs && rc.amount !== undefined && <> · {money(rc.amount)} ({money(rc.unitCost)}/{f.unit})</>}
                      {rc.challanNo && <> · challan {rc.challanNo}</>}
                      {rc.challan && <> · <a className="text-brand hover:underline" target="_blank" rel="noreferrer" href={fileUrl(rc.challan.key)}>challan</a></>}
                      {rc.bill && <> · <a className="text-brand hover:underline" target="_blank" rel="noreferrer" href={fileUrl(rc.bill.key)}>bill</a></>}
                    </p>
                  ))}
                </div>}
              </li>
            ))}</ul>}
          </Card>
        );
      })}</div>
      <StoreAvailability req={r} />
      <RequestDiscussion requestId={idOf(r)} />
      <Card className="mt-5 p-5"><p className="mb-4 text-sm font-semibold">History</p><Timeline items={r.history} /></Card>
      {pm && <PmModal req={r} onClose={() => setPm(false)} />}
      {allocating && lineById(allocating) && <AllocateModal key={allocating} req={r} line={lineById(allocating)} onClose={() => setAllocating(null)} />}
      {receiving && lineById(receiving) && <ReceiveModal key={receiving} req={r} line={lineById(receiving)} onClose={() => setReceiving(null)} />}
      {reason && <ReasonModal destructive={reason.kind === 'reject'} title={reason.kind === 'reject' ? `Reject ${reason.line.itemName}` : `Close ${reason.line.itemName} short`}
        description={reason.kind === 'reject' ? 'The supervisor is told it will not be provided.' : `${num(reason.line.unallocated)} ${reason.line.unit} still to be allocated will not be provided. What is already allocated continues.`}
        action={reason.kind === 'reject' ? 'Reject' : 'Close short'}
        onSubmit={(why) => api.post(`/execution/requests/${id}/lines/${reason.line.id}/${reason.kind === 'reject' ? 'reject' : 'short-close'}`, { reason: why || undefined }).then(refresh)} onClose={() => setReason(null)} />}
    </>
  );
}
