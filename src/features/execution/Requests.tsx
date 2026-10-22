import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ClipboardList, Paperclip, PackageCheck, Plus, Trash2, Truck, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Avatar, PageHeader, Progress, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { Fact, Timeline } from '@/components/Timeline';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime, num } from '@/lib/format';
import { idOf } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { channelLabel, ExecItemPicker, LINE_LABEL, REQ_LABEL, reqNo, useExecItems, useExecVendors } from './shared';

// ----------------------------------------------------------------------------- new request
export function NewExecRequest({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadFor, setUploadFor] = useState<number | null>(null);
  const sites = useQuery({ queryKey: ['exec-sites', true], queryFn: () => api.get<any[]>('/execution/sites', { mine: true }), enabled: open });
  const mySites = (sites.data ?? []).filter((s) => s.supervisorId);
  const [projectId, setProjectId] = useState('');
  const [lines, setLines] = useState<any[]>([{ itemId: '', qty: '', notes: '', image: null, unit: '' }]);
  const set = (i: number, p: any) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const valid = (projectId || mySites.length === 1) && lines.some((l) => l.itemId && +l.qty > 0);
  const m = useMutation({
    mutationFn: () => api.post('/execution/requests', { projectId: projectId || mySites[0]?.projectId, lines: lines.filter((l) => l.itemId && +l.qty > 0).map((l) => ({ itemId: l.itemId, qty: +l.qty, notes: l.notes || undefined, image: l.image ?? undefined })) }),
    onSuccess: (r) => { toast.success('Request sent'); qc.invalidateQueries({ queryKey: ['exec-requests'] }); setLines([{ itemId: '', qty: '', notes: '', image: null, unit: '' }]); onClose(); nav(`/execution/requests/${idOf(r)}`); }, onError: (e) => toast.error(e),
  });
  const upload = async (file?: File) => { if (!file || uploadFor === null) return; try { const a = await api.upload(file, 'execution'); set(uploadFor, { image: { key: a.key, name: a.name } }); } catch (e) { toast.error(e); } };
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} size="lg" title="Request material for your site" description="Say what the site needs. The project manager then decides where it comes from."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!valid} onClick={() => m.mutate()}>Send request</Button></>}>
      <input ref={fileRef} hidden type="file" accept="image/*" onChange={(e) => upload(e.target.files?.[0])} />
      <div className="space-y-5">
        {!mySites.length && !sites.isLoading ? <p className="rounded-xl border border-dashed p-4 text-sm text-muted">You are not the supervisor of any site. Ask an administrator to assign you.</p> : (
          <Field label="Site"><Combobox value={projectId || (mySites.length === 1 ? mySites[0].projectId : '')} onChange={setProjectId} options={mySites.map((s) => ({ value: s.projectId, label: s.name }))} placeholder="Choose site" /></Field>
        )}
        <div className="space-y-2">
          <div className="flex items-center justify-between"><p className="text-sm font-semibold">Items</p><Button size="sm" variant="outline" onClick={() => setLines([...lines, { itemId: '', qty: '', notes: '', image: null, unit: '' }])}><Plus />Add line</Button></div>
          {lines.map((l, i) => (
            <div key={i} className="space-y-2 rounded-xl border p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-center gap-2">
                <ExecItemPicker value={l.itemId} onChange={(id, it) => set(i, { itemId: id, unit: it?.unit ?? '' })} />
                <div className="relative"><Input type="number" min="0" step="any" placeholder="Qty" value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} />{l.unit && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted">{l.unit}</span>}</div>
                <Button variant="ghost" size="icon-sm" className="text-bad" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 /></Button>
              </div>
              <div className="flex items-center gap-2"><Input placeholder="Note (optional)" value={l.notes} onChange={(e) => set(i, { notes: e.target.value })} />
                <Button size="sm" variant="outline" onClick={() => { setUploadFor(i); fileRef.current?.click(); }}><Paperclip />{l.image ? 'Photo added' : 'Photo'}</Button></div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- list
export default function ExecRequestsPage() {
  const { can } = useAuth();
  const nav = useNavigate();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['exec-requests', status, page], queryFn: () => api.get('/execution/requests', { status: status || undefined, page, limit: 25 }), placeholderData: (p) => p });
  const cols = [
    { header: '#', accessorKey: 'number', cell: ({ getValue }: any) => <span className="font-mono font-semibold">{reqNo(getValue())}</span> },
    { header: 'Site', accessorKey: 'projectName', cell: ({ getValue }: any) => <span className="font-medium">{getValue()}</span> },
    { header: 'Items', accessorKey: 'lines', enableSorting: false, cell: ({ getValue }: any) => <span className="text-muted">{getValue().slice(0, 2).map((l: any) => l.itemName).join(', ')}{getValue().length > 2 ? ` +${getValue().length - 2}` : ''}</span> },
    { header: 'Supervisor', accessorKey: 'requestedByUser', enableSorting: false, cell: ({ getValue }: any) => getValue() ? <span className="flex items-center gap-2"><Avatar name={getValue().name} size={22} />{getValue().name}</span> : '—' },
    { header: 'Raised', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="text-muted">{fmtDate(getValue(), 'd MMM')}</span> },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} label={REQ_LABEL[getValue()]} /> },
  ];
  return (
    <>
      <PageHeader title="Site requests" description="What each site needs and where it is coming from." actions={can('execution.request') && <Button onClick={() => setCreating(true)}><Plus />New request</Button>} />
      <div className="mb-4 w-48"><Select allowEmpty emptyLabel="Any status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={Object.entries(REQ_LABEL).map(([value, label]) => ({ value, label }))} /></div>
      <DataTable loading={isLoading} data={data?.items} columns={cols as any} onRowClick={(r: any) => nav(`/execution/requests/${idOf(r)}`)} page={data && { page, limit: 25, total: data.total, onChange: setPage }} empty={{ icon: ClipboardList, title: 'No site requests', description: 'Site supervisors raise requests here.' }} />
      <NewExecRequest open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

// ----------------------------------------------------------------------------- allocate
function AllocateModal({ req, line, onClose }: { req: any; line: any; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const items = useExecItems();
  const vendors = useExecVendors();
  const holders = useQuery({ queryKey: ['exec-holders', line?.itemId, req.projectId], queryFn: () => api.get<any[]>(`/execution/items/${line.itemId}/holders`, { except: req.projectId }), enabled: !!line });
  const [f, setF] = useState<any>({ fromStore: '', localPurchase: '', purchase: '', vendorId: '', sites: {} as Record<string, string> });
  const store = items.data?.find((i) => i.id === line?.itemId);
  const borrowed = Object.values(f.sites).reduce((a: number, v: any) => a + (+v || 0), 0);
  const total = (+f.fromStore || 0) + (+f.localPurchase || 0) + (+f.purchase || 0) + borrowed;
  const ok = total > 0 && total <= line?.qty + 1e-9 && (!(+f.purchase > 0) || !!f.vendorId);
  const m = useMutation({
    mutationFn: () => api.post(`/execution/requests/${idOf(req)}/lines/${line.id}/allocate`, { fromStore: +f.fromStore || 0, localPurchase: +f.localPurchase || 0, purchase: +f.purchase || 0, vendorId: +f.purchase > 0 ? f.vendorId : undefined, siteToSite: Object.entries(f.sites).filter(([, q]) => +(q as string) > 0).map(([siteId, q]) => ({ siteId, qty: +(q as string) })) }),
    onSuccess: () => { toast.success('Allocated'); qc.invalidateQueries({ queryKey: ['exec-request'] }); qc.invalidateQueries({ queryKey: ['exec-requests'] }); qc.invalidateQueries({ queryKey: ['exec-items'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  const row = (label: string, hint: string | undefined, key: string) => (
    <div className="grid grid-cols-[1fr_8rem] items-center gap-3"><div><p className="text-sm font-medium">{label}</p>{hint && <p className="text-xs text-muted">{hint}</p>}</div><Input type="number" min="0" step="any" value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} /></div>
  );
  return (
    <Modal open={!!line} onOpenChange={(o) => !o && onClose()} size="lg" title={`Where does ${line?.itemName ?? ''} come from?`} description={line ? `${num(line.qty)} ${line.unit} requested for ${req.projectName}` : undefined}
      footer={<><span className={`mr-auto text-sm ${total > (line?.qty ?? 0) ? 'text-bad' : 'text-muted'}`}>Allocated <b className="tabular text-fg">{num(total)}</b> of {num(line?.qty ?? 0)}</span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!ok} onClick={() => m.mutate()}>Approve</Button></>}>
      <div className="space-y-4">
        {row('From the central store', store ? `${num(store.storeQty)} ${store.unit} in store` : undefined, 'fromStore')}
        <div className="space-y-2 rounded-xl border p-3"><p className="text-sm font-medium">Borrow from other sites</p>
          {!holders.data?.length ? <p className="text-xs text-muted">No other site holds this item.</p> : holders.data.map((h) => (
            <div key={h.siteId} className="grid grid-cols-[1fr_8rem] items-center gap-3"><p className="text-sm">{h.name} <span className="text-xs text-muted">holds {num(h.qty)}</span></p><Input type="number" min="0" step="any" value={f.sites[h.siteId] ?? ''} onChange={(e) => setF({ ...f, sites: { ...f.sites, [h.siteId]: e.target.value } })} /></div>
          ))}</div>
        {row('Site buys locally', 'The supervisor purchases it and books it on receipt', 'localPurchase')}
        {row('Purchase from a vendor', 'Raises a purchase for the vendor below', 'purchase')}
        {+f.purchase > 0 && <Field label="Vendor" required><Select value={f.vendorId} onChange={(v) => setF({ ...f, vendorId: v })} options={(vendors.data ?? []).filter((v) => v.active).map((v) => ({ value: idOf(v), label: v.name }))} placeholder="Choose vendor" /></Field>}
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- receive
function ReceiveModal({ req, line, onClose }: { req: any; line: any; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState<Record<string, string>>({});
  const open = (line?.fulfilments ?? []).filter((f: any) => f.status !== 'cancelled' && f.received < f.qty - 1e-9);
  const ready = (f: any) => !['store', 'site'].includes(f.kind) || f.status === 'dispatched';
  const m = useMutation({
    mutationFn: () => {
      const get = (kind: string) => +(q[(open.find((f: any) => f.kind === kind) ?? {}).id] ?? 0) || 0;
      return api.post(`/execution/requests/${idOf(req)}/lines/${line.id}/receive`, { fromStore: get('store'), localPurchase: get('local'), purchase: get('purchase'), siteToSite: open.filter((f: any) => f.kind === 'site').map((f: any) => ({ siteId: f.fromSiteId, qty: +(q[f.id] ?? 0) || 0 })).filter((s: any) => s.qty > 0) });
    },
    onSuccess: () => { toast.success('Receipt booked'); qc.invalidateQueries({ queryKey: ['exec-request'] }); qc.invalidateQueries({ queryKey: ['exec-requests'] }); qc.invalidateQueries({ queryKey: ['exec-incoming'] }); setQ({}); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!line} onOpenChange={(o) => !o && onClose()} title={`Receive ${line?.itemName ?? ''}`} description="Enter what actually arrived on each channel. You can receive in several instalments."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!Object.values(q).some((v) => +v > 0)} onClick={() => m.mutate()}>Book receipt</Button></>}>
      <div className="space-y-3">{open.map((f: any) => (
        <div key={f.id} className="grid grid-cols-[1fr_8rem] items-center gap-3"><div><p className="text-sm font-medium">{channelLabel(f)}</p><p className="text-xs text-muted">{num(f.qty - f.received)} {f.unit} due{!ready(f) ? ' · not dispatched yet' : ''}</p></div>
          <Input type="number" min="0" step="any" disabled={!ready(f)} value={q[f.id] ?? ''} onChange={(e) => setQ({ ...q, [f.id]: e.target.value })} /></div>
      ))}{!open.length && <p className="text-sm text-muted">Everything has been received.</p>}</div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- detail
export function ExecRequestDetail() {
  const { id } = useParams();
  const { can, me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: r, isLoading } = useQuery({ queryKey: ['exec-request', id], queryFn: () => api.get(`/execution/requests/${id}`) });
  const queue = useQuery({ queryKey: ['exec-dispatches'], queryFn: () => api.get<any[]>('/execution/dispatches'), enabled: can('execution.request', 'execution.store') });
  const canDispatch = new Set((queue.data ?? []).map((f) => idOf(f)));
  const [allocating, setAllocating] = useState<any | null>(null);
  const [receiving, setReceiving] = useState<any | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['exec-request'] }); qc.invalidateQueries({ queryKey: ['exec-requests'] }); qc.invalidateQueries({ queryKey: ['exec-dispatches'] }); };
  const act = useMutation({ mutationFn: ({ path, body }: { path: string; body?: any }) => api.post(path, body), onSuccess: refresh, onError: (e) => toast.error(e) });
  if (isLoading || !r) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
  const mine = r.requestedBy === me?.user.id;
  const live = (r.lines.find((l: any) => allocating && l.id === allocating)) ?? null;
  return (
    <>
      <PageHeader back={<Link to="/execution/requests" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Site requests</Link>} title={<span className="flex items-center gap-3">{reqNo(r.number)}<StatusBadge status={r.status} label={REQ_LABEL[r.status]} /></span>} description={`${r.projectName} · raised by ${r.requestedByName}`} />
      <Card className="mb-5 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Site"><Link className="text-brand hover:underline" to="/execution">{r.projectName}</Link></Fact>
        <Fact label="Raised by">{r.requestedByName}</Fact>
        <Fact label="Raised on">{fmtDateTime(r.createdAt)}</Fact>
        <Fact label="Last activity">{fmtDateTime(r.history?.[r.history.length - 1]?.at ?? r.updatedAt)}</Fact>
        <Fact label="Site supervisor">{r.supervisorName ?? 'Unassigned'}</Fact>
        <Fact label="Project manager">{r.managerName ?? 'Unassigned'}</Fact>
        <Fact label="Lines">{r.lines.filter((l: any) => l.status === 'received').length} received · {r.lines.filter((l: any) => l.status === 'approved').length} in progress · {r.lines.filter((l: any) => ['rejected', 'cancelled'].includes(l.status)).length} closed without supply · {r.lines.filter((l: any) => l.status === 'created').length} awaiting</Fact>
        <Fact label="Quantity asked">{r.lines.map((l: any) => `${num(l.qty)} ${l.unit}`).join(', ')}</Fact>
      </Card>
      <div className="space-y-4">{r.lines.map((l: any) => {
        const fs = l.fulfilments.filter((f: any) => f.status !== 'cancelled');
        return (
          <Card key={l.id} className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 border-b bg-surface-2 px-5 py-3">
              <div className="min-w-0 flex-1"><p className="font-semibold">{l.itemName} <span className="font-normal text-muted">· {num(l.qty)} {l.unit}</span></p>{l.notes && <p className="text-sm text-muted">{l.notes}</p>}{l.image && <a className="text-xs text-brand hover:underline" target="_blank" rel="noreferrer" href={fileUrl(l.image.key)}>View photo</a>}</div>
              <StatusBadge status={l.status} label={LINE_LABEL[l.status]} />
              {l.status === 'created' && can('execution.allocate') && <><Button size="sm" variant="outline" className="text-bad" onClick={() => act.mutate({ path: `/execution/requests/${id}/lines/${l.id}/reject`, body: {} })}><X />Reject</Button><Button size="sm" onClick={() => setAllocating(l.id)}><Check />Allocate</Button></>}
              {l.status === 'created' && mine && <Button size="sm" variant="ghost" onClick={() => act.mutate({ path: `/execution/requests/${id}/lines/${l.id}/cancel` })}>Cancel</Button>}
              {l.status === 'approved' && mine && <Button size="sm" onClick={() => setReceiving(l.id)}><PackageCheck />Receive</Button>}
            </div>
            {(l.processedByName || l.cancelledByName) && <p className="border-b px-5 py-2 text-xs text-muted">{l.status === 'cancelled' && l.cancelledByName ? `Cancelled by ${l.cancelledByName} · ${fmtDateTime(l.cancelledAt)}` : `${l.status === 'rejected' ? 'Rejected' : 'Allocated'} by ${l.processedByName} · ${fmtDateTime(l.processedAt)}`}</p>}
            {l.rejectionReason && <p className="px-5 py-3 text-sm text-bad">Reason: {l.rejectionReason}</p>}
            {!!fs.length && <ul className="divide-y">{fs.map((f: any) => (
              <li key={f.id} className="grid items-center gap-3 px-5 py-3 text-sm sm:grid-cols-[1fr_10rem_auto]">
                <div><p className="font-medium">{channelLabel(f)}</p><p className="text-xs text-muted">{f.kind === 'purchase' && l.allocation?.vendorName ? `${l.allocation.vendorName} · ` : ''}{num(f.qty)} {f.unit}</p></div>
                <div><Progress value={(f.received / f.qty) * 100} /><p className="mt-1 text-xs text-muted tabular">{num(f.received)} / {num(f.qty)} received</p></div>
                <div className="flex justify-end">{f.status === 'created' && canDispatch.has(f.id) ? <Button size="sm" variant="outline" onClick={() => act.mutate({ path: `/execution/dispatches/${f.id}/dispatch` })}><Truck />Dispatch</Button> : <StatusBadge status={f.status} />}</div>
                {(f.dispatchedByName || f.receipts?.length > 0) && <div className="space-y-0.5 text-xs text-muted sm:col-span-3">
                  {f.dispatchedByName && <p>Dispatched by <b className="font-medium text-fg">{f.dispatchedByName}</b> · {fmtDateTime(f.dispatchedAt)}</p>}
                  {f.receipts?.map((rc: any, i: number) => <p key={i}>Received {num(rc.qty)} {f.unit}{rc.byName ? <> by <b className="font-medium text-fg">{rc.byName}</b></> : null} · {fmtDateTime(rc.at)}</p>)}
                </div>}
              </li>
            ))}</ul>}
          </Card>
        );
      })}</div>
      <Card className="mt-5 p-5"><p className="mb-4 text-sm font-semibold">History</p><Timeline items={r.history} /></Card>
      {allocating && live && <AllocateModal req={r} line={live} onClose={() => setAllocating(null)} />}
      {receiving && <ReceiveModal req={r} line={r.lines.find((l: any) => l.id === receiving)} onClose={() => setReceiving(null)} />}
    </>
  );
}
