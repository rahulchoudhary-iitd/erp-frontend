import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, PackageCheck, ShoppingCart, Truck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { PageHeader, Skeleton } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Fact, Timeline } from '@/components/Timeline';
import { fmtDate, fmtDateTime, money, num } from '@/lib/format';
import { TransactionsTable } from './Transactions';
import { useToast } from '@/lib/toast';
import { REQ_STATUS_LABEL } from './shared';

type Action = { kind: 'provide' | 'purchase'; line: any } | null;

function LineActionModal({ req, action, onClose }: { req: any; action: Action; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const line = action?.line;
  const remaining = line ? Math.max(0, (line.approvedQty ?? 0) - line.providedQty) : 0;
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
  const [action, setAction] = useState<Action>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  useEffect(() => { if (r) setQtys(Object.fromEntries(r.lines.map((l: any) => [l.id, String(l.approvedQty ?? l.requestedQty)]))); }, [r]);
  const done = { onSuccess: () => { qc.invalidateQueries({ queryKey: ['mreq'] }); }, onError: (e: any) => toast.error(e) };
  const approve = useMutation({ mutationFn: () => api.post(`/inventory/requests/${id}/approve`, { lines: r.lines.map((l: any) => ({ lineId: l.id, approvedQty: +qtys[l.id] || 0 })) }), ...done, onSuccess: () => { toast.success('Request approved'); done.onSuccess(); } });
  const reject = useMutation({ mutationFn: () => api.post(`/inventory/requests/${id}/reject`, { reason }), ...done, onSuccess: () => { setRejecting(false); done.onSuccess(); } });
  const cancel = useMutation({ mutationFn: () => api.post(`/inventory/requests/${id}/cancel`), ...done });
  const receive = useMutation({ mutationFn: (mid: string) => api.post(`/inventory/movements/${mid}/receive`), ...done, onSuccess: () => { toast.success('Marked as received'); done.onSuccess(); } });
  if (isLoading || !r) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
  const pending = r.status === 'pending';
  const isMine = r.requestedBy === me?.user.id;
  return (
    <>
      <PageHeader back={<Link to="/inventory/requests" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Requests</Link>} title={<span className="flex items-center gap-3">Request #{r.number}<StatusBadge status={r.status} label={REQ_STATUS_LABEL[r.status]} /></span>}
        description={<>By {r.requestedByName} · {fmtDateTime(r.createdAt)}{r.projectId && <> · <Link className="text-brand hover:underline" to={`/projects/${r.projectId}`}>{r.deliverableName ?? r.projectName}</Link></>}</>}
        actions={pending && <>
          {isMine && <Button variant="outline" loading={cancel.isPending} onClick={() => cancel.mutate()}>Cancel request</Button>}
          {can('inventory.approve') && <><Button variant="outline" className="text-bad" onClick={() => setRejecting(true)}><X />Reject</Button><Button loading={approve.isPending} onClick={() => approve.mutate()}><Check />Approve</Button></>}
        </>} />
      <Card className="mb-5 p-5">
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <Fact label="For">{r.deliverableId ? <Link className="text-brand hover:underline" to={`/projects/${r.projectId}?d=${r.deliverableId}`}>{r.deliverableName}</Link> : r.deliverableName ?? r.projectName}{r.deliverableName && r.projectName && <span className="block text-xs font-normal text-muted">{r.projectName}</span>}</Fact>
          <Fact label="Requested by"><span>{r.requestedByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(r.createdAt)}</span></span></Fact>
          <Fact label="Needed by">{r.neededBy ? fmtDate(r.neededBy) : '—'}</Fact>
          <Fact label={r.status === 'rejected' ? 'Rejected by' : r.status === 'cancelled' ? 'Cancelled by' : 'Approved by'}>{r.status === 'cancelled' ? (r.cancelledByName ? <span>{r.cancelledByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(r.cancelledAt)}</span></span> : '—') : r.decidedByName ? <span>{r.decidedByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(r.decidedAt)}</span></span> : <span className="font-normal text-muted">Awaiting decision</span>}</Fact>
          <Fact label="Items">{r.lines.length}</Fact>
          <Fact label="Issued value">{money(r.movements.filter((m: any) => m.type === 'issue').reduce((a: number, m: any) => a + m.qty * m.unitCost, 0))}</Fact>
          <Fact label="Fully received">{r.lines.filter((l: any) => l.status === 'fully_received').length} of {r.lines.filter((l: any) => l.status !== 'cancelled').length} lines</Fact>
          <Fact label="Last activity">{r.history?.length ? fmtDateTime(r.history[r.history.length - 1].at) : fmtDateTime(r.updatedAt)}</Fact>
        </div>
        {r.rejectionReason && <p className="mt-4 rounded-lg bg-bad-soft p-3 text-sm text-bad"><b>Rejected:</b> {r.rejectionReason}</p>}
      </Card>
      {r.notes && <Card className="mb-5 p-4 text-sm">{r.notes}</Card>}
      <Card className="mb-5 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2.5">Item</th><th className="px-4 py-2.5 text-right">Requested</th><th className="px-4 py-2.5 text-right">Approved</th><th className="px-4 py-2.5 text-right">Provided</th><th className="px-4 py-2.5 text-right">Received</th><th className="px-4 py-2.5">Status</th><th /></tr></thead>
          <tbody className="divide-y">{r.lines.map((l: any) => {
            const remaining = (l.approvedQty ?? 0) - l.providedQty;
            return (
              <tr key={l.id}>
                <td className="px-4 py-3 font-medium">{l.itemName}<span className="ml-1 text-xs font-normal text-muted">{l.unit}</span></td>
                <td className="px-4 py-3 text-right tabular">{num(l.requestedQty)}</td>
                <td className="px-4 py-3 text-right tabular">{pending && can('inventory.approve') ? <Input className="ml-auto h-8 w-24 text-right" type="number" min="0" step="any" value={qtys[l.id] ?? ''} onChange={(e) => setQtys({ ...qtys, [l.id]: e.target.value })} /> : l.approvedQty === null ? '—' : num(l.approvedQty)}</td>
                <td className="px-4 py-3 text-right tabular">{num(l.providedQty)}</td>
                <td className="px-4 py-3 text-right tabular">{num(l.receivedQty)}</td>
                <td className="px-4 py-3"><StatusBadge status={l.status} label={REQ_STATUS_LABEL[l.status]} />{l.purchaseRequestedQty > 0 && <Badge className="ml-1" tone="warn">{num(l.purchaseRequestedQty)} on order</Badge>}</td>
                <td className="px-4 py-3"><div className="flex justify-end gap-1.5">{r.status === 'approved' && remaining > 1e-9 && <>
                  {can('inventory.issue') && <Button size="sm" variant="outline" onClick={() => setAction({ kind: 'provide', line: l })}><Truck />Provide</Button>}
                  {can('procurement.request') && <Button size="sm" variant="ghost" onClick={() => setAction({ kind: 'purchase', line: l })}><ShoppingCart />Purchase</Button>}
                </>}</div></td>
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
      <Modal open={rejecting} onOpenChange={setRejecting} title="Reject request" footer={<><Button variant="ghost" onClick={() => setRejecting(false)}>Back</Button><Button variant="destructive" loading={reject.isPending} onClick={() => reject.mutate()}>Reject</Button></>}>
        <Field label="Reason"><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Modal>
    </>
  );
}
