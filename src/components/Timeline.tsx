import { Ban, Check, CircleDot, Clock, PackageCheck, Plus, RotateCcw, Truck, X } from 'lucide-react';
import { Avatar } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { fmtDateTime, money, num } from '@/lib/format';

/** The few structured extras worth showing under an entry: invoice / PO / vendor / value, and per-line quantities. */
function Extras({ data }: { data?: Record<string, any> }) {
  if (!data) return null;
  const chips: string[] = [];
  if (data.invoiceNo) chips.push(`Invoice ${data.invoiceNo}`);
  if (data.po) chips.push(String(data.po));
  if (data.vendor && !data.po) chips.push(String(data.vendor));
  if (typeof data.value === 'number' && data.value) chips.push(`Value ${money(data.value)}`);
  if (typeof data.total === 'number') chips.push(`Total ${money(data.total)}`);
  if (typeof data.valueImpact === 'number' && data.valueImpact) chips.push(`Stock value ${money(data.valueImpact)}`);
  if (typeof data.unitPrice === 'number') chips.push(`@ ${money(data.unitPrice)}`);
  if (data.leadTimeDays != null) chips.push(`${data.leadTimeDays}d lead time`);
  const lines: any[] = Array.isArray(data.lines) ? data.lines : [];
  if (!chips.length && !lines.length) return null;
  return (
    <div className="mt-1.5 space-y-1">
      {chips.length > 0 && <div className="flex flex-wrap gap-1.5">{chips.map((c) => <span key={c} className="rounded-md bg-surface-2 px-2 py-0.5 text-xs text-muted">{c}</span>)}</div>}
      {lines.length > 0 && <ul className="text-xs text-muted">{lines.map((l, i) => <li key={i}>{l.item}: {l.approved !== undefined ? `${num(l.approved)} of ${num(l.requested)} ${l.unit ?? ''} approved` : `${num(l.qty)} ${l.unit ?? ''}`}</li>)}</ul>}
    </div>
  );
}

export interface HistoryItem { at: string; by?: string; byName?: string; action: string; label: string; note?: string; data?: Record<string, any> }

const TONE: Record<string, { icon: any; cls: string }> = {
  created: { icon: Plus, cls: 'bg-info-soft text-info' },
  approved: { icon: Check, cls: 'bg-ok-soft text-ok' },
  rejected: { icon: X, cls: 'bg-bad-soft text-bad' },
  declined: { icon: X, cls: 'bg-bad-soft text-bad' },
  cancelled: { icon: X, cls: 'bg-surface-2 text-muted' },
  dispatched: { icon: Truck, cls: 'bg-warn-soft text-warn' },
  received: { icon: PackageCheck, cls: 'bg-ok-soft text-ok' },
  balance_closed: { icon: Ban, cls: 'bg-surface-2 text-muted' },
  line_closed: { icon: Ban, cls: 'bg-surface-2 text-muted' },
  reopened: { icon: RotateCcw, cls: 'bg-info-soft text-info' },
};

/** A document's story, newest last: who did what and when. Shared by every request / return / dispatch screen. */
export function Timeline({ items, className }: { items?: HistoryItem[]; className?: string }) {
  if (!items?.length) return <p className="text-sm text-muted">No history recorded yet.</p>;
  return (
    <ol className={cn('relative space-y-4', className)}>
      {items.map((h, i) => {
        const t = TONE[h.action] ?? { icon: CircleDot, cls: 'bg-surface-2 text-muted' };
        const I = t.icon;
        return (
          <li key={i} className="relative flex gap-3">
            {i < items.length - 1 && <span className="absolute left-[15px] top-8 h-[calc(100%-8px)] w-px bg-border" />}
            <span className={cn('z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', t.cls)}><I className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1 pb-1">
              <p className="text-sm font-medium">{h.label}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                {h.byName && <span className="inline-flex items-center gap-1"><Avatar name={h.byName} size={16} />{h.byName}</span>}
                <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{fmtDateTime(h.at)}</span>
              </p>
              <Extras data={h.data} />
              {h.note && <p className="mt-1 rounded-lg bg-surface-2 px-2.5 py-1.5 text-sm">{h.note}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** A small labelled fact (who / when / where) used in the "Details" grids of document screens. */
export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0"><p className="text-xs text-muted">{label}</p><div className="mt-0.5 text-sm font-medium">{children ?? '—'}</div></div>;
}
