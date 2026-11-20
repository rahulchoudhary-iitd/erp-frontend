import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Check, PackageCheck, ShoppingCart, Truck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PageHeader, Skeleton } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Fact, Timeline } from '@/components/Timeline';
import { fmtDate, fmtDateTime, money, num } from '@/lib/format';
import { TransactionsTable } from './Transactions';
import { useToast } from '@/lib/toast';
import { REQ_STATUS_LABEL, StockHint } from './shared';

type Action = { kind: 'provide' | 'purchase'; line: any } | null;

/** approved less what was closed as not needed - what the line still has to deliver in total */
const target = (l: any) => (l.approvedQty ?? 0) - (l.closedQty ?? 0);
/** approved balance that is neither issued nor out for purchase: what "close balance" closes */
const closable = (l: any) => Math.max(0, target(l) - l.providedQty - (l.directQty ?? 0) - (l.purchaseRequestedQty ?? 0));

/** Close the approved balance that is no longer needed, for one line or every line. Stock and cost are not touched. */
function CloseBalanceModal({ req, scope, onClose }: { req: any; scope: any | 'all' | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  useEffect(() => { if (scope) setReason(''); }, [scope]);
  const lines: any[] = !scope ? [] : scope === 'all' ? req.lines : [scope];
  const toClose = lines.filter((l) => closable(l) > 1e-9);
  const onOrder = lines.filter((l) => (l.purchaseRequestedQty ?? 0) > 0 && l.status !== 'cancelled');
  const m = useMutation({
    mutationFn: () => api.post(scope === 'all' ? `/inventory/requests/${req.id}/close-balance` : `/inventory/requests/${req.id}/lines/${scope.id}/close-balance`, { reason: reason.trim() || undefined }),
    onSuccess: () => { toast.success('Balance closed', 'The store no longer owes this quantity.'); qc.invalidateQueries({ queryKey: ['mreq'] }); onClose(); },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!scope} onOpenChange={(o) => !o && onClose()} title="Close the balance not needed" description="The store stops owing this quantity. Nothing is taken out of stock and the deliverable's cost does not change."
      footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button loading={m.isPending} disabled={!toClose.length} onClick={() => m.mutate()}><Ban />Close balance</Button></>}>
      <div className="space-y-4 text-sm">
        {toClose.length ? <ul className="divide-y rounded-lg border">{toClose.map((l) => (
          <li key={l.id} className="flex justify-between gap-3 px-3 py-2"><span className="font-medium">{l.itemName}</span><span className="tabular">{num(closable(l))} {l.unit} <span className="text-muted">of {num(target(l))} approved · {num(l.providedQty)} issued</span></span></li>
        ))}</ul> : <p className="text-muted">There is no balance left to close.</p>}
        {!!onOrder.length && <p className="rounded-lg bg-warn-soft p-3 text-warn">On a purchase request, so it stays open: {onOrder.map((l) => `${num(l.purchaseRequestedQty)} ${l.unit} of ${l.itemName}`).join(', ')}. Ask procurement to cancel that purchase line if it is not needed - then close it here.</p>}
        <Field label="Reason"><Textarea rows={2} value={reason} placeholder="e.g. design changed, enough material on the floor" onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function LineActionModal({ req, action, onClose }: { req: any; action: Action; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const line = action?.line;
  const remaining = line ? Math.max(0, target(line) - line.providedQty) : 0;
  const [f, setF] = useState<any>({ qty: '' });
  useEffect(() => { if (action) setF({ qty: String(remaining) }); }, [action]); // eslint-disable-line
  const m = useMutation({
    mutationFn: () => {
      const base = `/inventory/requests/${req.id}/lines/${line.id}`;
      if (action!.kind === 'provide') return api.post(`${base}/provide`, { qty: +f.qty });
      return api.post('/procurement/requests/from-material-request', { requestId: req.id, lineId: line.id, qty: +f.qty });
    },
    onSuccess: () => { toast.success('Done'); qc.invalidateQueries({ queryKey: ['mreq'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  const title = { provide: 'Issue from the store', purchase: 'Raise purchase request' }[action?.kind ?? 'provide'];
  return (
    <Modal open={!!action} onOpenChange={(o) => !o && onClose()} title={title} description={line ? `${line.itemName} · ${num(remaining)} ${line.unit} still needed` : undefined}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!(+f.qty > 0)} onClick={() => m.mutate()}>Confirm</Button></>}>
      <div className="space-y-4">
        <Field label={`Quantity (${line?.unit ?? ''})`}><Input type="number" min="0" step="any" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

export default function RequestDetail() {
  const { id } = useParams();
  const { can, me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: r, isLoading } = useQuery({ queryKey: ['mreq', id], queryFn: () => api.get(`/inventory/requests/${id}`) });
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [stores, setStores] = useState<Record<string, string>>({});
  const itemIds = r ? [...new Set(r.lines.map((l: any) => l.itemId))].join(',') : '';
  const avail = useQuery({ queryKey: ['availability', itemIds], queryFn: () => api.get<any>('/inventory/availability', { itemIds }), enabled: !!r && r.status === 'pending' && !!r.can?.approve, staleTime: 10_000 });
  const [action, setAction] = useState<Action>(null);
  const [rejecting, setRejecting] = useState(false);
  const [closing, setClosing] = useState<any | 'all' | null>(null);
  const [reason, setReason] = useState('');
  useEffect(() => { if (r) { setQtys(Object.fromEntries(r.lines.map((l: any) => [l.id, String(l.approvedQty ?? l.requestedQty)]))); setStores(Object.fromEntries(r.lines.map((l: any) => [l.id, l.storeId ?? '']))); } }, [r]);
  const done = { onSuccess: () => { qc.invalidateQueries({ queryKey: ['mreq'] }); }, onError: (e: any) => toast.error(e) };
  const approve = useMutation({ mutationFn: () => api.post(`/inventory/requests/${id}/approve`, { lines: r.lines.map((l: any) => ({ lineId: l.id, approvedQty: +qtys[l.id] || 0, storeId: stores[l.id] && stores[l.id] !== l.storeId ? stores[l.id] : undefined })) }), ...done, onSuccess: () => { toast.success('Request approved'); done.onSuccess(); } });
  const reject = useMutation({ mutationFn: () => api.post(`/inventory/requests/${id}/reject`, { reason }), ...done, onSuccess: () => { setRejecting(false); done.onSuccess(); } });
  const cancel = useMutation({ mutationFn: () => api.post(`/inventory/requests/${id}/cancel`), ...done });
  const receive = useMutation({ mutationFn: (mid: string) => api.post(`/inventory/movements/${mid}/receive`), ...done, onSuccess: () => { toast.success('Marked as received'); done.onSuccess(); } });
  if (isLoading || !r) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
  const pending = r.status === 'pending';
  const isMine = r.requestedBy === me?.user.id;
  const canClose = r.status === 'approved' && (isMine || can('inventory.issue') || !!r.can?.issueLines?.length);
  const canIssue = (l: any) => can('inventory.issue') || (r.can?.issueLines ?? []).includes(l.id);
  const closableLines = r.lines.filter((l: any) => closable(l) > 1e-9);
  return (
    <>
      <PageHeader back={<Link to="/inventory/requests" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Requests</Link>} title={<span className="flex items-center gap-3">Request #{r.number}<StatusBadge status={r.status} label={REQ_STATUS_LABEL[r.status]} /></span>}
        description={<>By {r.requestedByName} · {fmtDateTime(r.createdAt)}{r.projectId && <> · <Link className="text-brand hover:underline" to={`/projects/${r.projectId}`}>{r.deliverableName ?? r.projectName}</Link></>}</>}
        actions={pending ? <>
          {isMine && <Button variant="outline" loading={cancel.isPending} onClick={() => cancel.mutate()}>Cancel request</Button>}
          {r.can?.approve && <><Button variant="outline" className="text-bad" onClick={() => setRejecting(true)}><X />Reject</Button><Button loading={approve.isPending} onClick={() => approve.mutate()}><Check />Approve</Button></>}
        </> : canClose && closableLines.length > 1 && <Button variant="outline" onClick={() => setClosing('all')}><Ban />Close all balances</Button>} />
      <Card className="mb-5 p-5">
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <Fact label="For">{r.deliverableId ? <Link className="text-brand hover:underline" to={`/projects/${r.projectId}?d=${r.deliverableId}`}>{r.deliverableName}</Link> : r.deliverableName ?? r.projectName}{r.deliverableName && r.projectName && <span className="block text-xs font-normal text-muted">{r.projectName}</span>}</Fact>
          <Fact label="Plant">{r.plantName ?? '—'}</Fact>
          <Fact label="Requested by"><span>{r.requestedByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(r.createdAt)}</span></span></Fact>
          <Fact label="Needed by">{r.neededBy ? fmtDate(r.neededBy) : '—'}</Fact>
          <Fact label={r.status === 'rejected' ? 'Rejected by' : r.status === 'cancelled' ? 'Cancelled by' : 'Approved by'}>{r.status === 'cancelled' ? (r.cancelledByName ? <span>{r.cancelledByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(r.cancelledAt)}</span></span> : '—') : r.decidedByName ? <span>{r.decidedByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(r.decidedAt)}</span></span> : <span className="font-normal text-muted">Awaiting decision</span>}</Fact>
          <Fact label="Items">{r.lines.length}</Fact>
          <Fact label="Issued value">{money(r.movements.filter((m: any) => m.type === 'issue').reduce((a: number, m: any) => a + m.qty * m.unitCost, 0))}</Fact>
          <Fact label="Fully received">{r.lines.filter((l: any) => l.status === 'fully_received').length} of {r.lines.filter((l: any) => !['cancelled', 'closed'].includes(l.status)).length} lines</Fact>
          <Fact label="Last activity">{r.history?.length ? fmtDateTime(r.history[r.history.length - 1].at) : fmtDateTime(r.updatedAt)}</Fact>
        </div>
        {r.rejectionReason && <p className="mt-4 rounded-lg bg-bad-soft p-3 text-sm text-bad"><b>Rejected:</b> {r.rejectionReason}</p>}
      </Card>
      {r.notes && <Card className="mb-5 p-4 text-sm">{r.notes}</Card>}
      <Card className="mb-5 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2.5">Item</th><th className="px-4 py-2.5">Store</th><th className="px-4 py-2.5 text-right">Requested</th><th className="px-4 py-2.5 text-right">Approved</th><th className="px-4 py-2.5 text-right">Provided</th><th className="px-4 py-2.5 text-right">Received</th><th className="px-4 py-2.5">Status</th><th /></tr></thead>
          <tbody className="divide-y">{r.lines.map((l: any) => {
            const remaining = target(l) - l.providedQty;
            return (
              <tr key={l.id}>
                <td className="px-4 py-3 font-medium">{l.itemName}<span className="ml-1 text-xs font-normal text-muted">{l.unit}</span>{l.isTool && <Badge tone="info" className="ml-2" title="Returnable tool: issued at no cost to the deliverable, to be returned">Tool</Badge>}</td>
                <td className="px-4 py-3">{pending && r.can?.approve && (avail.data?.stores?.length ?? 0) > 1 ? <div className="w-48"><Select size="sm" value={stores[l.id]} onChange={(v) => setStores({ ...stores, [l.id]: v })} options={avail.data.stores.map((s: any) => ({ value: s.id, label: s.name, hint: `${num(avail.data.items?.[l.itemId]?.[s.id] ?? 0)} ${l.unit}` }))} /><StockHint stores={avail.data.stores} qtys={avail.data.items?.[l.itemId]} unit={l.unit} chosen={stores[l.id]} /></div> : <span className="text-muted">{l.storeName ?? '—'}</span>}</td>
                <td className="px-4 py-3 text-right tabular">{num(l.requestedQty)}</td>
                <td className="px-4 py-3 text-right tabular">{pending && r.can?.approve ? <Input className="ml-auto h-8 w-24 text-right" type="number" min="0" step="any" value={qtys[l.id] ?? ''} onChange={(e) => setQtys({ ...qtys, [l.id]: e.target.value })} /> : l.approvedQty === null ? '—' : <>{num(l.approvedQty)}{l.closedQty > 0 && <span className="block text-xs text-muted" title={l.closedReason ? `Not needed: ${l.closedReason}` : 'Not needed'}>{num(l.closedQty)} closed</span>}</>}</td>
                <td className="px-4 py-3 text-right tabular">{num(l.providedQty)}</td>
                <td className="px-4 py-3 text-right tabular">{num(l.receivedQty)}</td>
                <td className="px-4 py-3"><StatusBadge status={l.status} label={REQ_STATUS_LABEL[l.status]} />{l.purchaseRequestedQty > 0 && <Badge className="ml-1" tone="warn">{num(l.purchaseRequestedQty)} on order</Badge>}</td>
                <td className="px-4 py-3"><div className="flex justify-end gap-1.5">{r.status === 'approved' && remaining > 1e-9 && <>
                  {canIssue(l) && <Button size="sm" variant="outline" onClick={() => setAction({ kind: 'provide', line: l })}><Truck />Provide</Button>}
                  {can('procurement.request') && <Button size="sm" variant="ghost" onClick={() => setAction({ kind: 'purchase', line: l })}><ShoppingCart />Purchase</Button>}
                </>}{canClose && closable(l) > 1e-9 && <Button size="sm" variant="ghost" onClick={() => setClosing(l)} title="The rest of this line is no longer needed"><Ban />Close balance</Button>}</div></td>
              </tr>
            );
          })}</tbody>
        </table>
      </Card>
      {!!r.movements.length && <Card className="p-5">
        <p className="mb-3 text-sm font-semibold">Movements</p>
        <ul className="divide-y">{r.movements.map((m: any) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
            <div className="min-w-0 flex-1"><p className="font-medium">{num(m.qty)} × {r.lines.find((l: any) => l.itemId === m.itemId)?.itemName}</p><p className="text-xs text-muted">{m.fromName ?? 'Supplier'} → {m.toName ?? 'work'}{m.dispatchedByName ? ` · sent by ${m.dispatchedByName}` : ''}{m.dispatchedAt ? ` on ${fmtDateTime(m.dispatchedAt)}` : ''}{m.receivedAt ? ` · received ${fmtDateTime(m.receivedAt)}` : ''} · {m.sourceType?.replace('_', ' ')} · {money(m.qty * m.unitCost)}</p></div>
            {m.status === 'received' ? <Badge tone="ok"><PackageCheck className="h-3 w-3" />Received {m.receivedByName ? `by ${m.receivedByName}` : ''}</Badge>
              : isMine ? <Button size="sm" loading={receive.isPending} onClick={() => receive.mutate(m.id)}><PackageCheck />Confirm receipt</Button> : <Badge tone="info">In transit</Badge>}
          </li>
        ))}</ul>
      </Card>}
      <Card className="mt-5 p-5"><p className="mb-4 text-sm font-semibold">History</p><Timeline items={r.history} /></Card>
      {r.deliverableId && (can('inventory.view') || isMine) && <Card className="mt-5 p-5"><p className="mb-3 text-sm font-semibold">Stock transactions for this deliverable</p><TransactionsTable deliverableId={r.deliverableId} compact limit={10} /></Card>}
      <LineActionModal req={r} action={action} onClose={() => setAction(null)} />
      <CloseBalanceModal req={r} scope={closing} onClose={() => setClosing(null)} />
      <Modal open={rejecting} onOpenChange={setRejecting} title="Reject request" footer={<><Button variant="ghost" onClick={() => setRejecting(false)}>Back</Button><Button variant="destructive" loading={reject.isPending} onClick={() => reject.mutate()}>Reject</Button></>}>
        <Field label="Reason"><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Modal>
    </>
  );
}
