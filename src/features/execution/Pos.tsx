import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Check, FileText, PackageCheck, Paperclip, Plus, Scissors, ShoppingCart, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { PageHeader, Progress, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { Fact, Timeline } from '@/components/Timeline';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime, money, num } from '@/lib/format';
import { idOf } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { ReasonModal } from './Requests';
import { ExecItemPicker, PO_LABEL, poNo, reqNo, useExecStores, useExecVendors, useUpload } from './shared';
import { EXEC_PROC } from './perms';

const OPEN = ['approved', 'partially_received'];

function NewPo({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const vendors = useExecVendors();
  const { options: storeOptions } = useExecStores();
  const blank = { itemId: '', unit: '', qty: '', rate: '', gstPercent: '18' };
  const [f, setF] = useState({ vendorId: '', storeId: '', expectedDate: '', terms: '', notes: '' });
  const [lines, setLines] = useState<any[]>([blank]);
  const set = (i: number, p: any) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const filled = lines.filter((l) => l.itemId);
  const ok = !!f.vendorId && (storeOptions.length < 2 || !!f.storeId) && filled.length > 0 && filled.every((l) => +l.qty > 0 && l.rate !== '' && +l.rate >= 0) && new Set(filled.map((l) => l.itemId)).size === filled.length;
  const sub = filled.reduce((a, l) => a + (+l.qty || 0) * (+l.rate || 0), 0);
  const gst = filled.reduce((a, l) => a + (+l.qty || 0) * (+l.rate || 0) * ((+l.gstPercent || 0) / 100), 0);
  const m = useMutation({
    mutationFn: () => api.post('/execution/pos', { vendorId: f.vendorId, storeId: f.storeId || undefined, expectedDate: f.expectedDate || undefined, terms: f.terms || undefined, notes: f.notes || undefined, lines: filled.map((l) => ({ itemId: l.itemId, qty: +l.qty, rate: +l.rate, gstPercent: l.gstPercent === '' ? undefined : +l.gstPercent })) }),
    onSuccess: (po) => { toast.success('PO raised - waiting for approval'); qc.invalidateQueries({ queryKey: ['exec-pos'] }); onClose(); nav(`/execution/pos/${idOf(po)}`); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="xl" title="Purchase order for a store" description="Every line needs its price. A procurement manager other than you approves it; the store's manager receives it through GRNs."
      footer={<><span className="mr-auto text-sm text-muted">{money(sub)} + GST {money(gst)} = <b className="text-fg">{money(sub + gst)}</b></span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!ok} onClick={() => m.mutate()}>Raise PO</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vendor" required><Select value={f.vendorId} onChange={(v) => setF({ ...f, vendorId: v })} options={(vendors.data ?? []).filter((v) => v.active).map((v) => ({ value: idOf(v), label: v.name }))} placeholder="Choose vendor" /></Field>
          {storeOptions.length > 1 && <Field label="Deliver to store" required hint="The store whose manager will receive it"><Select value={f.storeId} onChange={(v) => setF({ ...f, storeId: v })} options={storeOptions} placeholder="Choose store" /></Field>}
          <Field label="Expected delivery"><Input type="date" value={f.expectedDate} onChange={(e) => setF({ ...f, expectedDate: e.target.value })} /></Field>
        </div>
        <div className="space-y-2">
          <div className="hidden grid-cols-[minmax(0,1fr)_6rem_7rem_5rem_auto] gap-2 px-1 text-xs font-medium text-muted sm:grid"><span>Item</span><span>Qty</span><span>Rate</span><span>GST %</span><span /></div>
          {lines.map((l, i) => (
            <div key={i} className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_7rem_5rem_auto]">
              <ExecItemPicker value={l.itemId} onChange={(id, it) => set(i, { itemId: id, unit: it?.unit ?? '' })} />
              <Input type="number" min="0" step="any" placeholder={l.unit || 'Qty'} value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} />
              <Input type="number" min="0" step="any" placeholder="Rate" value={l.rate} onChange={(e) => set(i, { rate: e.target.value })} />
              <Input type="number" min="0" max="100" step="any" value={l.gstPercent} onChange={(e) => set(i, { gstPercent: e.target.value })} />
              <Button variant="ghost" size="icon-sm" className="text-bad" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 /></Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => setLines([...lines, blank])}><Plus />Add line</Button>
        </div>
        <Field label="Terms"><Textarea rows={2} value={f.terms} onChange={(e) => setF({ ...f, terms: e.target.value })} placeholder="Payment, delivery, warranty…" /></Field>
        <Field label="Notes"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

export default function PosPage() {
  const { can } = useAuth();
  const nav = useNavigate();
  const [status, setStatus] = useState('open');
  const [deliverTo, setDeliverTo] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['exec-pos', status, deliverTo, page], queryFn: () => api.get('/execution/pos', { status: status || undefined, deliverTo: deliverTo || undefined, page, limit: 25 }), placeholderData: (p) => p });
  return (
    <>
      <PageHeader title="Purchase orders" description="Priced orders to vendors: for a store, or straight to a site from a request." actions={can('execution.procure') && <Button onClick={() => setCreating(true)}><Plus />PO for the store</Button>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="w-48"><Select allowEmpty emptyLabel="Any status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: 'open', label: 'Open' }, ...Object.entries(PO_LABEL).map(([value, label]) => ({ value, label }))]} /></div>
        <div className="w-44"><Select allowEmpty emptyLabel="Store and sites" value={deliverTo} onChange={(v) => { setDeliverTo(v); setPage(1); }} options={[{ value: 'store', label: 'For the store' }, { value: 'site', label: 'For sites' }]} /></div>
      </div>
      <DataTable loading={isLoading} data={data?.items} onRowClick={(p: any) => nav(`/execution/pos/${idOf(p)}`)} page={data && { page, limit: 25, total: data.total, onChange: setPage }} empty={{ icon: ShoppingCart, title: 'No purchase orders' }}
        columns={[
          { header: '#', accessorKey: 'number', cell: ({ getValue }: any) => <span className="font-mono font-semibold">{poNo(getValue())}</span> },
          { header: 'Vendor', accessorKey: 'vendorName', cell: ({ getValue }: any) => <span className="font-medium">{getValue()}</span> },
          { header: 'For', accessorKey: 'deliverTo', cell: ({ row: { original: p } }: any) => p.deliverTo === 'store' ? <Badge>Central store</Badge> : <span>{p.projectName}{p.lines[0]?.requestNumber && <span className="ml-1 font-mono text-xs text-muted">{reqNo(p.lines[0].requestNumber)}</span>}</span> },
          { header: 'Items', accessorKey: 'lines', enableSorting: false, cell: ({ getValue }: any) => <span className="text-muted">{getValue().slice(0, 2).map((l: any) => l.itemName).join(', ')}{getValue().length > 2 ? ` +${getValue().length - 2}` : ''}</span> },
          ...(data?.items?.[0]?.pricesVisible ? [{ header: 'Total', accessorKey: 'totalAmount', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{money(getValue())}</span> }] : []),
          { header: 'Expected', accessorKey: 'expectedDate', cell: ({ getValue }: any) => <span className="text-muted">{getValue() ? fmtDate(getValue(), 'd MMM') : '—'}</span> },
          { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} label={PO_LABEL[getValue()]} /> },
        ] as any} />
      {creating && <NewPo onClose={() => setCreating(false)} />}
    </>
  );
}

function GrnModal({ po, onClose }: { po: any; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const open = po.lines.filter((l: any) => l.due > 1e-9);
  const [q, setQ] = useState<Record<string, string>>(Object.fromEntries(open.map((l: any) => [l.id, String(l.due)])));
  const [f, setF] = useState<{ challanNo: string; note: string; challan: any }>({ challanNo: '', note: '', challan: null });
  const up = useUpload((c) => setF((x) => ({ ...x, challan: c })));
  const lines = open.map((l: any) => ({ lineId: l.id, qty: +q[l.id] || 0 })).filter((l: any) => l.qty > 0);
  const bad = open.some((l: any) => (+q[l.id] || 0) > l.due + 1e-9);
  const m = useMutation({
    mutationFn: () => api.post(`/execution/pos/${po.id}/receive`, { lines, challanNo: f.challanNo || undefined, challan: f.challan ?? undefined, note: f.note || undefined }),
    onSuccess: () => { toast.success('GRN booked - store stock updated'); ['exec-po', 'exec-pos', 'exec-items'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="lg" title={`Goods received against ${poNo(po.number)}`} description="Enter what actually arrived. Receive the rest later, or close it if it will not come."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!lines.length || bad} onClick={() => m.mutate()}>Book GRN</Button></>}>
      {up.input}
      <div className="space-y-4">
        {open.map((l: any) => (
          <div key={l.id} className="grid grid-cols-[1fr_8rem] items-center gap-3"><div><p className="text-sm font-medium">{l.itemName}</p><p className="text-xs text-muted">{num(l.due)} {l.unit} due of {num(l.qty)}</p></div>
            <Input type="number" min="0" step="any" value={q[l.id] ?? ''} onChange={(e) => setQ({ ...q, [l.id]: e.target.value })} /></div>
        ))}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Challan / invoice no."><Input value={f.challanNo} onChange={(e) => setF({ ...f, challanNo: e.target.value })} /></Field>
          <Field label="Challan copy"><Button variant="outline" loading={up.busy} onClick={up.pick}><Paperclip />{f.challan ? f.challan.name : 'Attach'}</Button></Field>
        </div>
        <Field label="Note"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

export function PoDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: po, isLoading } = useQuery({ queryKey: ['exec-po', id], queryFn: () => api.get(`/execution/pos/${id}`) });
  const [grn, setGrn] = useState(false);
  const [reason, setReason] = useState<{ kind: 'reject' | 'cancel' | 'close'; line?: any } | null>(null);
  const refresh = () => ['exec-po', 'exec-pos', 'exec-request'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const act = useMutation({ mutationFn: ({ path, body }: any) => api.post(path, body), onSuccess: () => { toast.success('Done'); refresh(); }, onError: (e) => toast.error(e) });
  const up = useUpload((f) => act.mutate({ path: `/execution/pos/${id}/attachments`, body: f }));
  if (isLoading || !po) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
  const prices = po.pricesVisible;
  const open = OPEN.includes(po.status);
  const nothingIn = po.lines.every((l: any) => !l.receivedQty);
  const canCancel = ['pending_approval', 'approved'].includes(po.status) && nothingIn && !!po.can?.cancel;
  const canClose = open && !!po.can?.close;
  return (
    <>
      {up.input}
      <PageHeader back={<Link to="/execution/pos" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Purchase orders</Link>}
        title={<span className="flex items-center gap-3">{poNo(po.number)}<StatusBadge status={po.status} label={PO_LABEL[po.status]} /></span>}
        description={`${po.vendorName} · ${po.deliverTo === 'store' ? `for ${po.storeName ?? 'the store'}` : `delivered to ${po.projectName}`}`}
        actions={<>
          {po.can?.decide && <><Button variant="outline" className="text-bad" onClick={() => setReason({ kind: 'reject' })}><X />Reject</Button><Button loading={act.isPending} onClick={() => act.mutate({ path: `/execution/pos/${id}/decision`, body: { approve: true } })}><Check />Approve</Button></>}
          {po.can?.receive && <Button onClick={() => setGrn(true)}><PackageCheck />Receive (GRN)</Button>}
          {can('execution.procure', 'execution.store', 'execution.store_manager', ...EXEC_PROC) && <Button variant="outline" loading={up.busy} onClick={up.pick}><Paperclip />Attach</Button>}
          {canCancel && <Button variant="ghost" className="text-bad" onClick={() => setReason({ kind: 'cancel' })}><Ban />Cancel PO</Button>}
        </>} />
      <Card className="mb-5 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Vendor">{po.vendorName}</Fact>
        <Fact label="Deliver to">{po.deliverTo === 'store' ? po.storeName ?? 'Central store' : <Link className="text-brand hover:underline" to={`/execution/sites/${po.projectId}`}>{po.projectName}</Link>}</Fact>
        <Fact label="Raised by">{po.createdByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(po.createdAt)}</span></Fact>
        <Fact label="Approved by">{po.approvedByName ?? '—'}{po.approvedAt && <span className="block text-xs font-normal text-muted">{fmtDateTime(po.approvedAt)}</span>}</Fact>
        <Fact label="Expected">{po.expectedDate ? fmtDate(po.expectedDate) : '—'}</Fact>
        {prices && <Fact label="Value">{money(po.subtotal)} + GST {money(po.gstAmount)} = <b>{money(po.totalAmount)}</b></Fact>}
        {po.terms && <Fact label="Terms">{po.terms}</Fact>}
        {po.notes && <Fact label="Notes">{po.notes}</Fact>}
        {po.rejectionReason && <Fact label="Rejected">{po.rejectionReason}</Fact>}
      </Card>
      <DataTable data={po.lines} empty={{ title: 'No lines' }}
        columns={[
          { header: 'Item', accessorKey: 'itemName', cell: ({ row: { original: l } }: any) => <div><p className="font-medium">{l.itemName}</p>{l.requestId && <Link className="font-mono text-xs text-brand hover:underline" to={`/execution/requests/${l.requestId}`}>{reqNo(l.requestNumber)}</Link>}{l.closedReason && <p className="text-xs text-warn">Closed: {l.closedReason}</p>}</div> },
          { header: 'Ordered', accessorKey: 'qty', meta: { className: 'text-right' }, cell: ({ row: { original: l } }: any) => <span className="tabular">{num(l.qty)} <span className="text-xs text-muted">{l.unit}</span></span> },
          ...(prices ? [
            { header: 'Rate', accessorKey: 'rate', meta: { className: 'text-right' }, cell: ({ row: { original: l } }: any) => <span className="tabular">{money(l.rate)}<span className="block text-xs text-muted">GST {num(l.gstPercent)}%</span></span> },
            { header: 'Amount', accessorKey: 'amount', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{money(getValue())}</span> },
          ] : []),
          { header: 'Received', accessorKey: 'receivedQty', cell: ({ row: { original: l } }: any) => <div className="w-32"><Progress value={(l.receivedQty / l.qty) * 100} /><p className="mt-1 text-xs text-muted tabular">{num(l.receivedQty)} in{l.closedQty > 0 ? ` · ${num(l.closedQty)} closed` : ''} · {num(l.due)} due</p></div> },
          { id: 'a', header: '', enableSorting: false, cell: ({ row: { original: l } }: any) => canClose && l.due > 1e-9 ? <Button size="sm" variant="ghost" onClick={() => setReason({ kind: 'close', line: l })}><Scissors />Close {num(l.due)}</Button> : null },
        ] as any} />
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5"><p className="mb-3 text-sm font-semibold">Goods received (GRN)</p>
          {!po.grns.length ? <p className="text-sm text-muted">Nothing received yet.</p> : <ul className="divide-y text-sm">{po.grns.map((g: any) => (
            <li key={g.id} className="py-2"><p className="font-medium">GRN #{g.number} · {fmtDateTime(g.at)}{g.byName ? ` · ${g.byName}` : ''}</p>
              <p className="text-muted">{g.lines.map((x: any) => { const l = po.lines.find((y: any) => y.id === String(x.lineId)); return `${num(x.qty)} ${l?.unit ?? ''} ${l?.itemName ?? ''}`; }).join(', ')}</p>
              <p className="text-xs text-muted">{g.challanNo && `Challan ${g.challanNo}`}{g.challan && <> · <a className="text-brand hover:underline" target="_blank" rel="noreferrer" href={fileUrl(g.challan.key)}>copy</a></>}{g.note && ` · ${g.note}`}</p></li>
          ))}</ul>}
          {!!po.attachments?.length && <div className="mt-4 space-y-1 border-t pt-3"><p className="text-xs font-medium text-muted">Attachments</p>{po.attachments.map((a: any, i: number) => <a key={i} className="flex items-center gap-1.5 text-sm text-brand hover:underline" target="_blank" rel="noreferrer" href={fileUrl(a.key)}><FileText className="h-3.5 w-3.5" />{a.name}</a>)}</div>}
        </Card>
        <Card className="p-5"><p className="mb-4 text-sm font-semibold">History</p><Timeline items={po.history} /></Card>
      </div>
      {grn && <GrnModal po={po} onClose={() => setGrn(false)} />}
      {reason && <ReasonModal destructive={reason.kind !== 'close'} title={reason.kind === 'reject' ? `Reject ${poNo(po.number)}` : reason.kind === 'cancel' ? `Cancel ${poNo(po.number)}` : `Close ${reason.line.itemName} short`}
        description={reason.kind === 'close' ? `${num(reason.line.due)} ${reason.line.unit} will not be delivered. ${po.deliverTo === 'site' ? 'Procurement can allocate it another way on the request.' : ''}` : undefined}
        action={reason.kind === 'reject' ? 'Reject' : reason.kind === 'cancel' ? 'Cancel PO' : 'Close short'}
        onSubmit={(r) => api.post(reason.kind === 'reject' ? `/execution/pos/${id}/decision` : reason.kind === 'cancel' ? `/execution/pos/${id}/cancel` : `/execution/pos/${id}/lines/${reason.line.id}/close`, reason.kind === 'reject' ? { approve: false, reason: r || undefined } : { reason: r || undefined }).then(refresh)}
        onClose={() => setReason(null)} />}
    </>
  );
}
