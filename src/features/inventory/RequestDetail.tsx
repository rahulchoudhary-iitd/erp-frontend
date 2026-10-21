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
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDateTime, money, num } from '@/lib/format';
import { useLocations } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { REQ_STATUS_LABEL } from './shared';

type Action = { kind: 'provide' | 'local' | 'purchase'; line: any } | null;

function LineActionModal({ req, action, onClose }: { req: any; action: Action; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const locs = useLocations();
  const line = action?.line;
  const remaining = line ? Math.max(0, (line.approvedQty ?? 0) - line.providedQty - line.directQty) : 0;
  const [f, setF] = useState<any>({ qty: '', from: '', unitCost: '', vendorName: '', billNo: '' });
  useEffect(() => { if (action) setF({ qty: String(remaining), from: '', unitCost: '', vendorName: '', billNo: '' }); }, [action]); // eslint-disable-line
  const m = useMutation({
    mutationFn: () => {
      const base = `/inventory/requests/${req.id}/lines/${line.id}`;
      if (action!.kind === 'provide') return api.post(`${base}/provide`, { qty: +f.qty, fromLocationId: f.from || undefined });
      if (action!.kind === 'local') return api.post(`${base}/local-purchase`, { qty: +f.qty, unitCost: +f.unitCost, vendorName: f.vendorName || undefined, billNo: f.billNo || undefined });
      return api.post('/procurement/requests/from-material-request', { requestId: req.id, lineId: line.id, qty: +f.qty, deliverToLocationId: req.destination.locationId || undefined });
    },
    onSuccess: () => { toast.success('Done'); qc.invalidateQueries({ queryKey: ['mreq'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  const title = { provide: 'Provide from stock', local: 'Record local purchase', purchase: 'Raise purchase request' }[action?.kind ?? 'provide'];
  return (
    <Modal open={!!action} onOpenChange={(o) => !o && onClose()} title={title} description={line ? `${line.itemName} · ${num(remaining)} ${line.unit} still needed` : undefined}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!(+f.qty > 0) || (action?.kind === 'local' && f.unitCost === '')} onClick={() => m.mutate()}>Confirm</Button></>}>
      <div className="space-y-4">
        <Field label={`Quantity (${line?.unit ?? ''})`}><Input type="number" min="0" step="any" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field>
        {action?.kind === 'provide' && <Field label="Take from" hint="Defaults to the main store"><Select allowEmpty emptyLabel="Main store" value={f.from} onChange={(v) => setF({ ...f, from: v })} options={locs.options} /></Field>}
        {action?.kind === 'local' && <>
          <Field label="Unit cost" required><Input type="number" min="0" step="any" value={f.unitCost} onChange={(e) => setF({ ...f, unitCost: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Vendor"><Input value={f.vendorName} onChange={(e) => setF({ ...f, vendorName: e.target.value })} /></Field><Field label="Bill no."><Input value={f.billNo} onChange={(e) => setF({ ...f, billNo: e.target.value })} /></Field></div>
        </>}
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
  const dest = r.destination.kind === 'work' ? 'The work (consumed on dispatch)' : r.destinationName;
  return (
    <>
      <PageHeader back={<Link to="/inventory/requests" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Requests</Link>} title={<span className="flex items-center gap-3">Request #{r.number}<StatusBadge status={r.status} label={REQ_STATUS_LABEL[r.status]} /></span>}
        description={<>By {r.requestedByName} · {fmtDateTime(r.createdAt)}{r.projectId && <> · <Link className="text-brand hover:underline" to={`/projects/${r.projectId}`}>{r.deliverableName ?? r.projectName}</Link></>}</>}
        actions={pending && <>
          {isMine && <Button variant="outline" loading={cancel.isPending} onClick={() => cancel.mutate()}>Cancel request</Button>}
          {can('inventory.approve') && <><Button variant="outline" className="text-bad" onClick={() => setRejecting(true)}><X />Reject</Button><Button loading={approve.isPending} onClick={() => approve.mutate()}><Check />Approve</Button></>}
        </>} />
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Card className="p-4"><p className="text-xs text-muted">Deliver to</p><p className="mt-1 font-medium">{dest}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted">Needed by</p><p className="mt-1 font-medium">{r.neededBy || '—'}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted">Decision</p><p className="mt-1 font-medium">{r.decidedByName ? `${r.status === 'rejected' ? 'Rejected' : 'Approved'} by ${r.decidedByName}` : 'Awaiting decision'}</p>{r.rejectionReason && <p className="text-xs text-bad">{r.rejectionReason}</p>}</Card>
      </div>
      {r.notes && <Card className="mb-5 p-4 text-sm">{r.notes}</Card>}
      <Card className="mb-5 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2.5">Item</th><th className="px-4 py-2.5 text-right">Requested</th><th className="px-4 py-2.5 text-right">Approved</th><th className="px-4 py-2.5 text-right">Provided</th><th className="px-4 py-2.5 text-right">Received</th><th className="px-4 py-2.5">Status</th><th /></tr></thead>
          <tbody className="divide-y">{r.lines.map((l: any) => {
            const remaining = (l.approvedQty ?? 0) - l.providedQty - l.directQty;
            return (
              <tr key={l.id}>
                <td className="px-4 py-3 font-medium">{l.itemName}<span className="ml-1 text-xs font-normal text-muted">{l.unit}</span></td>
                <td className="px-4 py-3 text-right tabular">{num(l.requestedQty)}</td>
                <td className="px-4 py-3 text-right tabular">{pending && can('inventory.approve') ? <Input className="ml-auto h-8 w-24 text-right" type="number" min="0" step="any" value={qtys[l.id] ?? ''} onChange={(e) => setQtys({ ...qtys, [l.id]: e.target.value })} /> : l.approvedQty === null ? '—' : num(l.approvedQty)}</td>
                <td className="px-4 py-3 text-right tabular">{num(l.providedQty + l.directQty)}</td>
                <td className="px-4 py-3 text-right tabular">{num(l.receivedQty)}</td>
                <td className="px-4 py-3"><StatusBadge status={l.status} label={REQ_STATUS_LABEL[l.status]} />{l.purchaseRequestedQty > 0 && <Badge className="ml-1" tone="warn">{num(l.purchaseRequestedQty)} on order</Badge>}</td>
                <td className="px-4 py-3"><div className="flex justify-end gap-1.5">{r.status === 'approved' && remaining > 1e-9 && <>
                  {can('inventory.issue') && <Button size="sm" variant="outline" onClick={() => setAction({ kind: 'provide', line: l })}><Truck />Provide</Button>}
                  {can('procurement.request') && <Button size="sm" variant="ghost" onClick={() => setAction({ kind: 'purchase', line: l })}><ShoppingCart />Purchase</Button>}
                  {r.destination.kind === 'location' && (isMine || can('inventory.receive')) && <Button size="sm" variant="ghost" onClick={() => setAction({ kind: 'local', line: l })}>Local buy</Button>}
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
            <div className="min-w-0 flex-1"><p className="font-medium">{num(m.qty)} × {r.lines.find((l: any) => l.itemId === m.itemId)?.itemName}</p><p className="text-xs text-muted">{m.fromName ?? 'Supplier'} → {m.toName ?? 'work'} · {m.sourceType?.replace('_', ' ')} · {money(m.qty * m.unitCost)}</p></div>
            {m.status === 'received' ? <Badge tone="ok"><PackageCheck className="h-3 w-3" />Received {m.receivedByName ? `by ${m.receivedByName}` : ''}</Badge>
              : (isMine || can('inventory.receive')) ? <Button size="sm" loading={receive.isPending} onClick={() => receive.mutate(m.id)}><PackageCheck />Confirm receipt</Button> : <Badge tone="info">In transit</Badge>}
          </li>
        ))}</ul>
      </Card>}
      <LineActionModal req={r} action={action} onClose={() => setAction(null)} />
      <Modal open={rejecting} onOpenChange={setRejecting} title="Reject request" footer={<><Button variant="ghost" onClick={() => setRejecting(false)}>Back</Button><Button variant="destructive" loading={reject.isPending} onClick={() => reject.mutate()}>Reject</Button></>}>
        <Field label="Reason"><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Modal>
    </>
  );
}
