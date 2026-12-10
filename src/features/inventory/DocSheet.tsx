import { Link } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Sheet } from '@/components/ui/dialog';
import { Fact, Timeline } from '@/components/Timeline';
import { fmtDateTime, money, num } from '@/lib/format';

const who = (name?: string | null, at?: string | null) => (name || at ? <span>{name ?? '—'}{at && <span className="block text-xs font-normal text-muted">{fmtDateTime(at)}</span>}</span> : <span className="font-normal text-muted">—</span>);

/** Everything known about one stock return or adjustment: the facts, who did each step and when, and the timeline. */
export function ReturnSheet({ r, onClose }: { r: any | null; onClose: () => void }) {
  return (
    <Sheet open={!!r} onOpenChange={(o) => !o && onClose()} width="max-w-xl" title={r ? `Return RET-${String(r.number).padStart(4, '0')}` : 'Return'} description={r ? `${r.lines.length} item${r.lines.length === 1 ? '' : 's'} · ${r.summary}` : undefined}>
      {r && (
        <div className="space-y-6 p-5">
          <div className="flex items-center gap-2"><StatusBadge status={r.status} />{r.value != null && <Badge tone="info">Credited {money(r.value)}</Badge>}</div>
          <div className="grid grid-cols-2 gap-4">
            <Fact label="Returned from">{r.deliverableName ? <>{r.deliverableName}{r.projectName && <span className="block text-xs font-normal text-muted">{r.projectName}</span>}</> : r.projectName ?? '—'}</Fact>
            <Fact label="Going to">{r.toName ?? 'Main store'}</Fact>
            <Fact label="Requested by">{who(r.requestedByName ?? r.requestedByUser?.name, r.createdAt)}</Fact>
            <Fact label={r.status === 'rejected' ? 'Rejected by' : 'Approved by'}>{who(r.decidedByName, r.decidedAt)}</Fact>
            <Fact label="Sent back by">{who(r.dispatchedByName, r.dispatchedAt)}</Fact>
            <Fact label="Received by">{who(r.receivedByName, r.receivedAt)}</Fact>
            {r.status === 'cancelled' && <Fact label="Cancelled by">{who(r.cancelledByName, r.cancelledAt)}</Fact>}
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">Items</p>
            <ul className="divide-y rounded-xl border">{r.lines.map((l: any) => (
              <li key={l.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <div className="min-w-0 flex-1"><p className="flex flex-wrap items-center gap-1.5 font-medium">{l.itemName}{l.isTool && <Badge tone={l.condition === 'lost' ? 'bad' : l.condition === 'damaged' ? 'warn' : 'info'}>{l.condition === 'lost' ? (l.writtenOff ? 'Tool · written off' : 'Tool · lost') : l.condition === 'damaged' ? 'Tool · damaged' : 'Tool'}</Badge>}</p>{l.unitCost != null && <p className="text-xs text-muted">{money(l.unitCost)} per {l.unit ?? 'unit'}</p>}</div>
                <span className="tabular text-muted">{num(l.qty)} {l.unit}</span>
                <span className="w-24 text-right tabular">{l.value != null ? money(l.value) : '—'}</span>
              </li>))}</ul>
          </div>
          {r.reason && <div><p className="text-xs text-muted">Reason</p><p className="mt-0.5 text-sm">{r.reason}</p></div>}
          {r.rejectionReason && <div className="rounded-lg bg-bad-soft p-3 text-sm text-bad"><b>Rejected:</b> {r.rejectionReason}</div>}
          {r.deliverableId && r.projectId && <Link className="text-sm text-brand hover:underline" to={`/projects/${r.projectId}?d=${r.deliverableId}`}>Open the deliverable</Link>}
          <div><p className="mb-3 text-sm font-semibold">History</p><Timeline items={r.history} /></div>
        </div>
      )}
    </Sheet>
  );
}

const KIND: Record<string, string> = { increase: 'Stock increase', decrease: 'Stock decrease', wastage: 'Wastage' };

export function AdjustmentSheet({ a, onClose }: { a: any | null; onClose: () => void }) {
  return (
    <Sheet open={!!a} onOpenChange={(o) => !o && onClose()} width="max-w-xl" title={a ? `Adjustment ADJ-${String(a.number).padStart(4, '0')}` : 'Adjustment'} description={a ? `${KIND[a.kind] ?? a.kind} · ${num(a.qty)} of ${a.itemName}` : undefined}>
      {a && (
        <div className="space-y-6 p-5">
          <div className="flex items-center gap-2"><StatusBadge status={a.status} /><Badge tone={a.kind === 'increase' ? 'ok' : a.kind === 'wastage' ? 'warn' : 'bad'}>{KIND[a.kind] ?? a.kind}</Badge>{!!a.valueImpact && <Badge tone={a.valueImpact < 0 ? 'bad' : 'ok'}>{money(a.valueImpact)}</Badge>}</div>
          <div className="grid grid-cols-2 gap-4">
            <Fact label="Item">{a.itemName}</Fact>
            <Fact label="Quantity">{num(a.qty)}</Fact>
            <Fact label="Location">{a.locationName ?? '—'}</Fact>
            <Fact label="Charged to">{a.deliverableName ?? 'Store stock'}</Fact>
            <Fact label="Requested by">{who(a.requestedByName ?? a.requestedByUser?.name, a.createdAt)}</Fact>
            <Fact label={a.status === 'rejected' ? 'Rejected by' : 'Approved by'}>{who(a.decidedByName, a.decidedAt)}</Fact>
            {a.status === 'cancelled' && <Fact label="Cancelled by">{who(a.cancelledByName, a.cancelledAt)}</Fact>}
          </div>
          <div><p className="text-xs text-muted">Reason</p><p className="mt-0.5 text-sm">{a.reason}</p></div>
          {a.rejectionReason && <div className="rounded-lg bg-bad-soft p-3 text-sm text-bad"><b>Rejected:</b> {a.rejectionReason}</div>}
          <div><p className="mb-3 text-sm font-semibold">History</p><Timeline items={a.history} /></div>
        </div>
      )}
    </Sheet>
  );
}
