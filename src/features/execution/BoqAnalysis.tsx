import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, Coins, Gauge, Info, Layers, ReceiptText, Scale, Search, Target, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { Sheet } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/menus';
import { EmptyState, PageHeader, Progress, Skeleton, Stat } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fmtDate, money, num } from '@/lib/format';
import { BOQ_KIND_LABEL, COST_SOURCE_LABEL } from './shared';

// series colours are theme tokens (validated categorical order); text always stays in ink colours
const S = (n: number) => `rgb(var(--series-${n}))`;
const KIND_COLOR: Record<string, string> = { material: S(1), labour: S(2), work: S(3), equipment: S(4), other: S(5) };
const POS = 'rgb(var(--div-pos))', NEG = 'rgb(var(--div-neg))';
const AXIS = { fontSize: 11, fill: 'rgb(var(--muted))' };
const GRID = <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgb(var(--border))" />;
const compact = (v: number) => money(v, { compact: true });
const pct = (v: number) => `${num(v, 0)}%`;
const monthLabel = (m: string) => fmtDate(`${m}-01`, 'MMM yy');

function ChartTip({ active, payload, label, fmt = money }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-surface px-3 py-2 text-xs shadow-lg">
      {label !== undefined && <p className="mb-1 font-semibold text-fg">{label}</p>}
      {payload.map((p: any) => <p key={p.dataKey} className="flex items-center gap-2 text-muted"><span className="h-2 w-2 rounded-full" style={{ background: p.color ?? p.fill }} />{p.name}<b className="ml-auto pl-3 tabular text-fg">{fmt(p.value)}</b></p>)}
    </div>
  );
}

/** A chart card that can switch to the same numbers as a table. */
function ChartCard({ title, hint, table, children, className }: { title: string; hint?: string; table: { columns: string[]; rows: Array<Array<string | number>> }; children: React.ReactNode; className?: string }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card className={cn('p-5', className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div><p className="text-sm font-semibold">{title}</p>{hint && <p className="text-xs text-muted">{hint}</p>}</div>
        <button className="shrink-0 text-xs text-brand hover:underline" onClick={() => setAsTable(!asTable)}>{asTable ? 'Chart' : 'Table'}</button>
      </div>
      {asTable ? (
        <div className="max-h-72 overflow-auto"><table className="w-full text-xs"><thead className="text-left text-muted"><tr>{table.columns.map((c, i) => <th key={c} className={cn('py-1.5 pr-3 font-medium', i > 0 && 'text-right')}>{c}</th>)}</tr></thead>
          <tbody className="divide-y">{table.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={cn('py-1.5 pr-3', j > 0 && 'text-right tabular')}>{typeof v === 'number' ? money(v) : v}</td>)}</tr>)}</tbody></table></div>
      ) : children}
    </Card>
  );
}

const needsAttention = (l: any) => l.eacVariance < -0.5 || (l.qtyPct > 0 && l.costPct - l.qtyPct > 10) || l.qtyPct > 100;

function findings(a: any) {
  const out: Array<{ tone: 'bad' | 'warn' | 'ok' | 'info'; text: string }> = [];
  const t = a.totals;
  if (t.eacVariance < 0) out.push({ tone: 'bad', text: `At today's rates the project is heading for ${money(t.eac)}, ${money(-t.eacVariance)} (${num((-t.eacVariance / (t.boqAmount || 1)) * 100, 1)}%) over the BOQ.` });
  else if (t.boqAmount) out.push({ tone: 'ok', text: `At today's rates the project should finish at ${money(t.eac)}, ${money(t.eacVariance)} under the BOQ.` });
  if (t.rateVariance < 0) out.push({ tone: 'warn', text: `Rates paid so far are above the BOQ rates: ${money(-t.rateVariance)} more than the BOQ would have cost for the same quantities.` });
  else if (t.rateVariance > 0) out.push({ tone: 'ok', text: `Rates paid so far are below the BOQ rates, saving ${money(t.rateVariance)} on the same quantities.` });
  const ahead = a.lines.filter((l: any) => l.qtyPct > 0 && l.costPct - l.qtyPct > 10).sort((x: any, y: any) => (y.costPct - y.qtyPct) - (x.costPct - x.qtyPct));
  for (const l of ahead.slice(0, 3)) out.push({ tone: 'warn', text: `${l.description}: ${pct(l.qtyPct)} of the quantity but ${pct(l.costPct)} of its BOQ amount spent (paying ${money(l.avgRate)} vs BOQ ${money(l.boqRate)} per ${l.unit}).` });
  const over = a.lines.filter((l: any) => l.qtyPct > 100);
  if (over.length) out.push({ tone: 'bad', text: `${over.length} line${over.length === 1 ? '' : 's'} already beyond the BOQ quantity: ${over.slice(0, 3).map((l: any) => l.description).join(', ')}.` });
  // local purchases against vendor POs for the same item
  for (const l of a.lines.filter((x: any) => x.kind === 'material')) {
    const local = l.sources.find((s: any) => s.source === 'local_purchase' && s.qty > 0), po = l.sources.find((s: any) => s.source === 'vendor_purchase' && s.qty > 0);
    if (local && po && local.avgRate > po.avgRate * 1.05) out.push({ tone: 'info', text: `${l.description}: local purchases cost ${money(local.avgRate)} per ${l.unit} against ${money(po.avgRate)} on POs (+${num(((local.avgRate - po.avgRate) / po.avgRate) * 100, 0)}%).` });
  }
  const outside = a.outside.materials.reduce((s: number, m: any) => s + m.amount, 0) + a.outside.workOrders.executed;
  if (outside > 0.5) out.push({ tone: 'warn', text: `${money(outside)} has been spent on things that are not in the BOQ.` });
  if (t.originalBoqAmount && t.boqAmount !== t.originalBoqAmount) out.push({ tone: 'info', text: `The BOQ moved from ${money(t.originalBoqAmount)} to ${money(t.boqAmount)} (${t.boqAmount > t.originalBoqAmount ? '+' : ''}${num(((t.boqAmount - t.originalBoqAmount) / t.originalBoqAmount) * 100, 1)}%) through ${a.boq.changes} approved change${a.boq.changes === 1 ? '' : 's'}.` });
  if (t.budget && t.eac > t.budget) out.push({ tone: 'bad', text: `The estimate at completion is above the execution budget of ${money(t.budget)}.` });
  return out;
}
const FIND_ICON = { bad: AlertTriangle, warn: AlertTriangle, ok: CheckCircle2, info: Info };
const FIND_TONE = { bad: 'text-bad', warn: 'text-warn', ok: 'text-ok', info: 'text-info' };

const ANGLES = [
  { key: 'amount', label: 'Amount' },
  { key: 'qty', label: 'Quantity' },
  { key: 'rate', label: 'Rate' },
  { key: 'change', label: 'Original vs current' },
  { key: 'eac', label: 'At completion' },
];

function Variance({ v }: { v: number }) {
  if (Math.abs(v) < 0.5) return <span className="tabular text-muted">—</span>;
  return <span className={cn('inline-flex items-center gap-0.5 tabular font-semibold', v < 0 ? 'text-bad' : 'text-ok')}>{v < 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}{money(Math.abs(v))}</span>;
}

/** Two thin bars: share of the BOQ quantity delivered and share of the BOQ amount spent. */
function QtyCost({ l }: { l: any }) {
  return (
    <div className="w-36 space-y-1 text-[11px] text-muted">
      <div className="flex items-center gap-2"><span className="w-7">Qty</span><div className="flex-1"><Progress value={Math.min(100, l.qtyPct)} /></div><span className="w-9 text-right tabular">{pct(l.qtyPct)}</span></div>
      <div className="flex items-center gap-2"><span className="w-7">Cost</span><div className="flex-1"><Progress value={Math.min(100, l.costPct)} tone={l.costPct - l.qtyPct > 10 ? 'warn' : 'ok'} /></div><span className="w-9 text-right tabular">{pct(l.costPct)}</span></div>
    </div>
  );
}

function columnsFor(angle: string) {
  const line = { header: 'Line', accessorKey: 'description', cell: ({ row: { original: l } }: any) => <div className="min-w-0"><p className="flex items-center gap-1.5 font-medium">{needsAttention(l) && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warn" />}<span className="truncate">{l.description}</span></p><p className="flex items-center gap-1.5 text-xs text-muted"><span className="h-2 w-2 rounded-full" style={{ background: KIND_COLOR[l.kind] }} />{BOQ_KIND_LABEL[l.kind]} · {l.unit}</p></div> };
  const r = (header: string, key: string, render: (l: any) => React.ReactNode) => ({ header, accessorKey: key, meta: { className: 'text-right' }, cell: ({ row: { original: l } }: any) => render(l) });
  const q = (v: number, l: any) => <span className="tabular">{num(v)} <span className="text-xs text-muted">{l.unit}</span></span>;
  switch (angle) {
    case 'qty': return [line,
      r('BOQ qty', 'boqQty', (l) => q(l.boqQty, l)),
      r('Delivered / done', 'actualQty', (l) => q(l.actualQty, l)),
      r('On order', 'committedQty', (l) => <span className="tabular text-muted">{num(l.committedQty)}</span>),
      r('Requested, pending', 'pendingQty', (l) => <span className="tabular text-muted">{l.kind === 'material' ? num(l.pendingQty) : '—'}</span>),
      r('Left in BOQ', 'left', (l) => { const left = l.boqQty - l.actualQty - (l.kind === 'material' ? l.pendingQty : l.committedQty); return <span className={cn('tabular font-semibold', left < 0 && 'text-bad')}>{num(left)}</span>; }),
      { header: 'Qty vs cost', id: 'qc', enableSorting: false, cell: ({ row: { original: l } }: any) => <QtyCost l={l} /> }];
    case 'rate': return [line,
      r('BOQ rate', 'boqRate', (l) => <span className="tabular">{money(l.boqRate)}</span>),
      r('Avg paid', 'avgRate', (l) => <span className={cn('tabular font-semibold', l.avgRate > l.boqRate * 1.001 && l.avgRate > 0 && 'text-bad')}>{l.avgRate ? money(l.avgRate) : '—'}</span>),
      r('Range', 'minRate', (l) => <span className="tabular text-xs text-muted">{l.maxRate ? `${money(l.minRate)} – ${money(l.maxRate)}` : '—'}</span>),
      r('Last PO rate', 'lastPoRate', (l) => <span className="tabular text-muted">{l.lastPoRate ? money(l.lastPoRate) : '—'}</span>),
      r('Rate difference', 'rateDiff', (l) => l.avgRate ? <span className={cn('tabular', l.avgRate > l.boqRate ? 'text-bad' : 'text-ok')}>{l.avgRate >= l.boqRate ? '+' : ''}{num(((l.avgRate - l.boqRate) / (l.boqRate || 1)) * 100, 1)}%</span> : <span className="text-muted">—</span>),
      r('Effect', 'rateVariance', (l) => <Variance v={l.rateVariance} />)];
    case 'change': return [line,
      r('Original qty', 'originalQty', (l) => q(l.originalQty, l)),
      r('Current qty', 'boqQty', (l) => q(l.boqQty, l)),
      r('Qty change', 'dq', (l) => { const d = l.boqQty - l.originalQty; return <span className={cn('tabular', d > 0 ? 'text-warn' : d < 0 ? 'text-ok' : 'text-muted')}>{d > 0 ? '+' : ''}{num(d)}{!l.originalQty && l.boqQty ? <Badge className="ml-1" tone="info">added</Badge> : null}</span>; }),
      r('Original amount', 'originalAmount', (l) => <span className="tabular text-muted">{money(l.originalAmount)}</span>),
      r('Current amount', 'boqAmount', (l) => <span className="tabular">{money(l.boqAmount)}</span>),
      r('Amount change', 'da', (l) => { const d = l.boqAmount - l.originalAmount; return <span className={cn('tabular font-semibold', d > 0 ? 'text-warn' : d < 0 ? 'text-ok' : 'text-muted')}>{d > 0 ? '+' : ''}{money(d)}</span>; })];
    case 'eac': return [line,
      r('BOQ amount', 'boqAmount', (l) => <span className="tabular">{money(l.boqAmount)}</span>),
      r('Real so far', 'actualAmount', (l) => <span className="tabular">{money(l.actualAmount)}</span>),
      r('Committed', 'committedAmount', (l) => <span className="tabular text-muted">{money(l.committedAmount)}</span>),
      r('Still to buy / contract', 'rest', (l) => <span className="tabular text-muted">{money(Math.max(0, l.eac - l.actualAmount - l.committedAmount))}</span>),
      r('At completion', 'eac', (l) => <span className="tabular font-semibold">{money(l.eac)}</span>),
      r('vs BOQ', 'eacVariance', (l) => <Variance v={l.eacVariance} />)];
    default: return [line,
      r('BOQ amount', 'boqAmount', (l) => <span className="tabular">{money(l.boqAmount)}</span>),
      r('Real', 'actualAmount', (l) => <span className="tabular font-medium">{money(l.actualAmount)}</span>),
      r('Committed', 'committedAmount', (l) => <span className="tabular text-muted">{money(l.committedAmount)}</span>),
      r('Real + committed', 'forecast', (l) => <span className="tabular">{money(l.actualAmount + l.committedAmount)}</span>),
      r('Left of BOQ', 'leftAmt', (l) => { const v = l.boqAmount - l.actualAmount - l.committedAmount; return <span className={cn('tabular font-semibold', v < 0 && 'text-bad')}>{money(v)}</span>; }),
      { header: 'Qty vs cost', id: 'qc', enableSorting: false, cell: ({ row: { original: l } }: any) => <QtyCost l={l} /> }];
  }
}

function LineSheet({ line: l, onClose }: { line: any; onClose: () => void }) {
  const material = l.kind === 'material';
  const toBuy = Math.max(0, l.boqQty - l.actualQty - (material ? Math.max(l.pendingQty, l.committedQty) : l.committedQty));
  const segs = material
    ? [{ k: 'Delivered (net)', v: Math.max(0, l.actualQty), c: S(1) }, { k: 'Requested, not delivered', v: l.pendingQty, c: S(2) }, { k: 'Left in BOQ', v: Math.max(0, l.boqQty - l.actualQty - l.pendingQty), c: 'rgb(var(--border-strong))' }]
    : [{ k: 'Done', v: l.actualQty, c: S(1) }, { k: 'Contracted, not done', v: l.committedQty, c: S(2) }, { k: 'Not contracted yet', v: Math.max(0, l.boqQty - l.contractedQty), c: 'rgb(var(--border-strong))' }];
  const scale = Math.max(l.boqQty, segs.reduce((a, s) => a + s.v, 0)) || 1;
  const rates = (l.sources ?? []).filter((s: any) => s.qty > 0 && ['store_issue', 'site_transfer_in', 'loan_in', 'local_purchase', 'vendor_purchase'].includes(s.source));
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} width="max-w-2xl" title={l.description} description={`${BOQ_KIND_LABEL[l.kind]} · BOQ ${num(l.boqQty)} ${l.unit} @ ${money(l.boqRate)} = ${money(l.boqAmount)}`}>
      <div className="space-y-6 p-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Real so far" value={money(l.actualAmount)} hint={`${pct(l.costPct)} of BOQ amount`} />
          <Stat label="At completion" value={money(l.eac)} tone={l.eacVariance < 0 ? 'bad' : 'ok'} hint={l.eacVariance < 0 ? `${money(-l.eacVariance)} over` : `${money(l.eacVariance)} under`} />
          <Stat label="Avg rate" value={l.avgRate ? money(l.avgRate) : '—'} tone={l.avgRate > l.boqRate ? 'warn' : 'brand'} hint={`BOQ ${money(l.boqRate)}`} />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">Quantity against the BOQ</p>
          <div className="relative flex h-5 w-full gap-0.5 overflow-hidden rounded-md">{segs.filter((s) => s.v > 0).map((s) => <div key={s.k} title={`${s.k}: ${num(s.v)} ${l.unit}`} style={{ width: `${(s.v / scale) * 100}%`, background: s.c }} />)}
            {scale > l.boqQty && <div className="absolute inset-y-0 w-0.5 bg-fg" style={{ left: `${(l.boqQty / scale) * 100}%` }} title="BOQ quantity" />}</div>
          <ul className="mt-2 grid gap-1 text-xs sm:grid-cols-3">{segs.map((s) => <li key={s.k} className="flex items-center gap-1.5 text-muted"><span className="h-2 w-2 rounded-sm" style={{ background: s.c }} />{s.k}<b className="ml-auto tabular text-fg">{num(s.v)} {l.unit}</b></li>)}</ul>
          {material && <p className="mt-2 text-xs text-muted">On site now {num(l.heldQty)} {l.unit} · on order with vendors {num(l.committedQty)} · still to buy ≈ {num(toBuy)}</p>}
          {!material && <p className="mt-2 text-xs text-muted">{l.workOrders ?? 0} work order{l.workOrders === 1 ? '' : 's'} · contracted {num(l.contractedQty)} {l.unit} for {money(l.contractedAmount)}</p>}
        </div>
        {l.originalQty !== l.boqQty && <div className="rounded-xl bg-surface-2 p-3 text-sm">BOQ changed: {num(l.originalQty)} → <b>{num(l.boqQty)}</b> {l.unit} ({money(l.originalAmount)} → <b>{money(l.boqAmount)}</b>)</div>}
        {material && (
          <div>
            <p className="mb-2 text-sm font-semibold">How it arrived and at what rate</p>
            {!rates.length ? <p className="text-sm text-muted">Nothing received yet.</p> : (
              <>
                <div className="h-44"><ResponsiveContainer><BarChart data={rates.map((s: any) => ({ name: COST_SOURCE_LABEL[s.source] ?? s.source, Rate: s.avgRate }))} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgb(var(--border))" /><XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={compact} /><YAxis type="category" dataKey="name" width={130} tick={AXIS} tickLine={false} axisLine={false} />
                  <Tooltip content={<ChartTip />} cursor={{ fill: 'rgb(var(--surface-2))' }} /><ReferenceLine x={l.boqRate} stroke="rgb(var(--fg))" strokeDasharray="4 3" label={{ value: 'BOQ rate', fontSize: 10, fill: 'rgb(var(--muted))', position: 'top' }} />
                  <Bar dataKey="Rate" name="Average rate" fill={S(1)} barSize={14} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div>
                <table className="mt-2 w-full text-xs"><thead className="text-left text-muted"><tr><th className="py-1">Source</th><th className="py-1 text-right">Qty</th><th className="py-1 text-right">Amount</th><th className="py-1 text-right">Avg</th><th className="py-1 text-right">Min – max</th></tr></thead>
                  <tbody className="divide-y">{l.sources.map((s: any) => <tr key={s.source}><td className="py-1.5">{COST_SOURCE_LABEL[s.source] ?? s.source}</td><td className="py-1.5 text-right tabular">{num(s.qty)}</td><td className={cn('py-1.5 text-right tabular', s.amount < 0 && 'text-ok')}>{money(s.amount)}</td><td className="py-1.5 text-right tabular">{s.qty ? money(s.avgRate) : '—'}</td><td className="py-1.5 text-right tabular text-muted">{money(s.min)} – {money(s.max)}</td></tr>)}</tbody></table>
              </>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

export function AnalysisTab({ projectId }: { projectId: string }) {
  const { data: a, isLoading } = useQuery({ queryKey: ['exec-analysis', projectId], queryFn: () => api.get<any>(`/execution/sites/${projectId}/analysis`) });
  const [angle, setAngle] = useState('amount');
  const [kind, setKind] = useState('');
  const [attention, setAttention] = useState(false);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<any | null>(null);
  const rows = useMemo(() => (a?.lines ?? []).filter((l: any) => (!kind || l.kind === kind) && (!attention || needsAttention(l)) && l.description.toLowerCase().includes(q.toLowerCase())), [a, kind, attention, q]);
  if (isLoading || !a) return <Skeleton className="h-96" />;
  if (!a.boq) return <EmptyState icon={Layers} title="No approved BOQ yet" description="This comparison starts once the project's BOQ is approved." />;
  const t = a.totals;
  const facts = findings(a);
  const cats = a.categories.map((c: any) => ({ name: BOQ_KIND_LABEL[c.key], BOQ: c.boqAmount, Real: c.actual, 'At completion': c.eac }));
  const variances = [...a.lines].filter((l: any) => Math.abs(l.eacVariance) >= 0.5).sort((x: any, y: any) => Math.abs(y.eacVariance) - Math.abs(x.eacVariance)).slice(0, 10).map((l: any) => ({ name: l.description.length > 22 ? `${l.description.slice(0, 21)}…` : l.description, full: l.description, v: l.eacVariance }));
  const inflow = a.sources.filter((s: any) => s.amount > 0).map((s: any) => ({ name: COST_SOURCE_LABEL[s.source] ?? s.source, Amount: s.amount }));
  const credits = a.sources.filter((s: any) => s.amount < 0);
  const kindsInPlay = a.categories.map((c: any) => c.key);
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="BOQ (current)" value={compact(t.boqAmount)} icon={Layers} hint={t.originalBoqAmount !== t.boqAmount ? `Original ${compact(t.originalBoqAmount)} · v${a.boq.version}` : `Version ${a.boq.version}`} />
        <Stat label="Real cost" value={compact(t.actual)} icon={Coins} tone="info" hint={`${pct(t.spentPct)} of BOQ`} />
        <Stat label="Committed" value={compact(t.committed)} icon={ReceiptText} tone="warn" hint="Open POs and work orders" />
        <Stat label="Real + committed" value={compact(t.forecast)} icon={Gauge} hint={t.boqAmount ? `${pct((t.forecast / t.boqAmount) * 100)} of BOQ` : undefined} />
        <Stat label="At completion" value={compact(t.eac)} icon={Target} tone={t.eacVariance < 0 ? 'bad' : 'ok'} hint={t.eacVariance < 0 ? `${compact(-t.eacVariance)} over BOQ` : `${compact(t.eacVariance)} under BOQ`} />
        <Stat label="Rate effect" value={compact(Math.abs(t.rateVariance))} icon={Scale} tone={t.rateVariance < 0 ? 'bad' : 'ok'} hint={t.rateVariance < 0 ? 'Paid above BOQ rates' : 'Saved against BOQ rates'} />
      </div>

      {!!facts.length && (
        <Card className="p-5"><p className="mb-3 text-sm font-semibold">What stands out</p>
          <ul className="space-y-2">{facts.map((f, i) => { const I = FIND_ICON[f.tone]; return <li key={i} className="flex gap-2 text-sm"><I className={cn('mt-0.5 h-4 w-4 shrink-0', FIND_TONE[f.tone])} /><span>{f.text}</span></li>; })}</ul>
          <p className="mt-3 text-xs text-muted">"At completion" = real cost + committed + what is still left in the BOQ, priced at the average rate actually paid (BOQ rate where nothing has been bought yet).</p>
        </Card>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="BOQ, real and at completion by category" hint="Where the money was planned, where it went, where it will end up"
          table={{ columns: ['Category', 'BOQ', 'Real', 'Committed', 'At completion'], rows: a.categories.map((c: any) => [BOQ_KIND_LABEL[c.key], c.boqAmount, c.actual, c.committed, c.eac]) }}>
          <div className="h-64"><ResponsiveContainer><BarChart data={cats} barGap={2} barCategoryGap="25%">{GRID}<XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={false} /><YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={compact} width={56} />
            <Tooltip content={<ChartTip />} cursor={{ fill: 'rgb(var(--surface-2))' }} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, color: 'rgb(var(--muted))' }} />
            <Bar dataKey="BOQ" fill={S(1)} radius={[4, 4, 0, 0]} maxBarSize={28} /><Bar dataKey="Real" fill={S(2)} radius={[4, 4, 0, 0]} maxBarSize={28} /><Bar dataKey="At completion" fill={S(3)} radius={[4, 4, 0, 0]} maxBarSize={28} /></BarChart></ResponsiveContainer></div>
        </ChartCard>

        <ChartCard title="Biggest overruns and savings at completion" hint="Per BOQ line: left of zero = will cost more than the BOQ"
          table={{ columns: ['Line', 'BOQ − at completion'], rows: variances.map((v: any) => [v.full, v.v]) }}>
          {!variances.length ? <p className="py-10 text-center text-sm text-muted">Every line is on its BOQ amount.</p> : (
            <div className="h-64"><ResponsiveContainer><BarChart data={variances} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgb(var(--border))" /><XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={compact} /><YAxis type="category" dataKey="name" width={140} tick={AXIS} tickLine={false} axisLine={false} />
              <ReferenceLine x={0} stroke="rgb(var(--border-strong))" /><Tooltip content={<ChartTip />} cursor={{ fill: 'rgb(var(--surface-2))' }} />
              <Bar dataKey="v" name="Saving (+) / overrun (−)" barSize={12} radius={4}>{variances.map((v: any, i: number) => <Cell key={i} fill={v.v < 0 ? NEG : POS} />)}</Bar></BarChart></ResponsiveContainer></div>
          )}
        </ChartCard>

        <ChartCard title="Cost to date against the BOQ" hint="Running total of real cost, month by month"
          table={{ columns: ['Month', 'In the month', 'Running total'], rows: a.timeline.map((m: any) => [monthLabel(m.month), m.total, m.cumulative]) }}>
          {!a.timeline.length ? <p className="py-10 text-center text-sm text-muted">No cost booked yet.</p> : (
            <div className="h-64"><ResponsiveContainer><AreaChart data={a.timeline.map((m: any) => ({ ...m, label: monthLabel(m.month) }))} margin={{ right: 16 }}>{GRID}<XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} /><YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={compact} width={56} domain={[0, (max: number) => Math.max(max, t.boqAmount) * 1.05]} />
              <Tooltip content={<ChartTip />} /><ReferenceLine y={t.boqAmount} stroke="rgb(var(--fg))" strokeDasharray="4 3" label={{ value: `BOQ ${compact(t.boqAmount)}`, fontSize: 10, fill: 'rgb(var(--muted))', position: 'insideTopLeft' }} />
              {t.eac > 0 && <ReferenceLine y={t.eac} stroke={t.eacVariance < 0 ? NEG : POS} strokeDasharray="2 3" label={{ value: `At completion ${compact(t.eac)}`, fontSize: 10, fill: 'rgb(var(--muted))', position: 'insideBottomLeft' }} />}
              <Area type="monotone" dataKey="cumulative" name="Real cost to date" stroke={S(1)} strokeWidth={2} fill={S(1)} fillOpacity={0.12} dot={{ r: 4, strokeWidth: 2, stroke: 'rgb(var(--surface))' }} /></AreaChart></ResponsiveContainer></div>
          )}
        </ChartCard>

        <ChartCard title="Spending by month and category" hint="Real cost booked in each month"
          table={{ columns: ['Month', ...kindsInPlay.map((k: string) => BOQ_KIND_LABEL[k]), 'Total'], rows: a.timeline.map((m: any) => [monthLabel(m.month), ...kindsInPlay.map((k: string) => m[k]), m.total]) }}>
          {!a.timeline.length ? <p className="py-10 text-center text-sm text-muted">No cost booked yet.</p> : (
            <div className="h-64"><ResponsiveContainer><BarChart data={a.timeline.map((m: any) => ({ ...m, label: monthLabel(m.month) }))}>{GRID}<XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} /><YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={compact} width={56} />
              <Tooltip content={<ChartTip />} cursor={{ fill: 'rgb(var(--surface-2))' }} />{kindsInPlay.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, color: 'rgb(var(--muted))' }} />}
              {kindsInPlay.map((k: string, i: number) => <Bar key={k} dataKey={k} name={BOQ_KIND_LABEL[k]} stackId="m" fill={KIND_COLOR[k]} stroke="rgb(var(--surface))" strokeWidth={2} maxBarSize={36} radius={i === kindsInPlay.length - 1 ? [4, 4, 0, 0] : 0} />)}</BarChart></ResponsiveContainer></div>
          )}
        </ChartCard>

        <ChartCard title="How material reached the site" hint="Real cost by source of supply" className="xl:col-span-2"
          table={{ columns: ['Source', 'Amount', 'Entries'], rows: a.sources.map((s: any) => [COST_SOURCE_LABEL[s.source] ?? s.source, s.amount, String(s.entries)]) }}>
          {!inflow.length ? <p className="py-10 text-center text-sm text-muted">Nothing received yet.</p> : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <div className="h-56"><ResponsiveContainer><BarChart data={inflow} layout="vertical" margin={{ left: 8, right: 24 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgb(var(--border))" /><XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={compact} /><YAxis type="category" dataKey="name" width={150} tick={AXIS} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTip />} cursor={{ fill: 'rgb(var(--surface-2))' }} /><Bar dataKey="Amount" fill={S(1)} barSize={14} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div>
              <div className="space-y-2 text-sm">
                <p className="text-xs font-medium text-muted">Credits (material that left the site)</p>
                {!credits.length ? <p className="text-xs text-muted">None.</p> : credits.map((s: any) => <p key={s.source} className="flex justify-between"><span>{COST_SOURCE_LABEL[s.source] ?? s.source}</span><span className="tabular text-ok">{money(s.amount)}</span></p>)}
                {(() => { const total = inflow.reduce((x: number, s: any) => x + s.Amount, 0); const local = a.sources.find((s: any) => s.source === 'local_purchase')?.amount ?? 0; return total > 0 && <p className="border-t pt-2 text-xs text-muted">Local purchases are {pct((local / total) * 100)} of material received.</p>; })()}
              </div>
            </div>
          )}
        </ChartCard>
      </div>

      <Card className="p-5">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <p className="mr-auto text-sm font-semibold">Line by line</p>
          <Tabs value={angle} onValueChange={setAngle}><TabsList>{ANGLES.map((x) => <TabsTrigger key={x.key} value={x.key}>{x.label}</TabsTrigger>)}</TabsList></Tabs>
        </div>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="w-56"><Input leading={<Search />} placeholder="Search lines…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="w-44"><Select allowEmpty emptyLabel="Every category" value={kind} onChange={setKind} options={kindsInPlay.map((k: string) => ({ value: k, label: BOQ_KIND_LABEL[k] }))} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={attention} onChange={(e) => setAttention(e.target.checked)} />Only lines needing attention</label>
          <span className="ml-auto text-xs text-muted">{rows.length} of {a.lines.length} lines · click a line for its detail</span>
        </div>
        <DataTable data={rows} dense onRowClick={(l: any) => setOpen(l)} columns={columnsFor(angle) as any} empty={{ icon: TrendingUp, title: 'No lines match' }} />
      </Card>

      {(a.outside.materials.length > 0 || a.outside.workOrders.contracted > 0) && (
        <Card className="p-5"><p className="mb-1 text-sm font-semibold text-warn">Outside the BOQ</p><p className="mb-3 text-xs text-muted">Spent or committed on things the BOQ does not have - consider a BOQ change.</p>
          <ul className="divide-y text-sm">
            {a.outside.materials.map((m: any) => <li key={m.itemId} className="flex justify-between py-2"><span>{m.name} · {num(m.qty)} {m.unit}</span><span className="tabular">{money(m.amount)}{m.committedAmount > 0 && <span className="ml-2 text-xs text-muted">+ {money(m.committedAmount)} on order</span>}</span></li>)}
            {a.outside.workOrders.contracted > 0 && <li className="flex justify-between py-2"><span>Work order lines not tied to the BOQ (contracted {money(a.outside.workOrders.contracted)})</span><span className="tabular">{money(a.outside.workOrders.executed)}{a.outside.workOrders.committed > 0 && <span className="ml-2 text-xs text-muted">+ {money(a.outside.workOrders.committed)} open</span>}</span></li>}
          </ul>
        </Card>
      )}
      {open && <LineSheet line={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Every project with an approved BOQ side by side. */
export default function BoqPortfolioPage() {
  const nav = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ['exec-analysis-portfolio'], queryFn: () => api.get<any[]>('/execution/analysis') });
  const rows = data ?? [];
  const sum = (k: string) => rows.reduce((a, r) => a + (r[k] ?? 0), 0);
  const chart = rows.map((r) => ({ name: r.name.length > 16 ? `${r.name.slice(0, 15)}…` : r.name, BOQ: r.boqAmount, Real: r.actual, 'At completion': r.eac }));
  return (
    <>
      <PageHeader title="BOQ vs actual" description="Every project with an approved BOQ: what was planned, what has been spent, what is committed and where it is heading. Open a project for the full comparison." />
      {isLoading ? <Skeleton className="h-96" /> : !rows.length ? <EmptyState icon={Layers} title="No approved BOQs yet" description="Projects appear here once their BOQ is approved." /> : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Stat label="BOQ, all projects" value={compact(sum('boqAmount'))} icon={Layers} hint={`${rows.length} project${rows.length === 1 ? '' : 's'}`} />
            <Stat label="Real cost" value={compact(sum('actual'))} icon={Coins} tone="info" hint={sum('boqAmount') ? `${pct((sum('actual') / sum('boqAmount')) * 100)} of BOQ` : undefined} />
            <Stat label="Committed" value={compact(sum('committed'))} icon={ReceiptText} tone="warn" />
            <Stat label="At completion" value={compact(sum('eac'))} icon={Target} tone={sum('eacVariance') < 0 ? 'bad' : 'ok'} hint={sum('eacVariance') < 0 ? `${compact(-sum('eacVariance'))} over BOQ` : `${compact(sum('eacVariance'))} under BOQ`} />
            <Stat label="Projects heading over" value={rows.filter((r) => r.eacVariance < -0.5).length} icon={AlertTriangle} tone={rows.some((r) => r.eacVariance < -0.5) ? 'bad' : 'ok'} />
          </div>
          <ChartCard title="Projects: BOQ, real and at completion" table={{ columns: ['Project', 'BOQ', 'Real', 'Committed', 'At completion'], rows: rows.map((r) => [r.name, r.boqAmount, r.actual, r.committed, r.eac]) }}>
            <div className="h-72"><ResponsiveContainer><BarChart data={chart} barGap={2} barCategoryGap="25%">{GRID}<XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={false} /><YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={compact} width={56} />
              <Tooltip content={<ChartTip />} cursor={{ fill: 'rgb(var(--surface-2))' }} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, color: 'rgb(var(--muted))' }} />
              <Bar dataKey="BOQ" fill={S(1)} radius={[4, 4, 0, 0]} maxBarSize={28} /><Bar dataKey="Real" fill={S(2)} radius={[4, 4, 0, 0]} maxBarSize={28} /><Bar dataKey="At completion" fill={S(3)} radius={[4, 4, 0, 0]} maxBarSize={28} /></BarChart></ResponsiveContainer></div>
          </ChartCard>
          <DataTable data={rows} onRowClick={(r: any) => nav(`/execution/sites/${r.id}?tab=analysis`)} empty={{ title: 'No projects' }}
            columns={[
              { header: 'Project', accessorKey: 'name', cell: ({ row: { original: r } }: any) => <div><p className="font-medium">{r.name}</p><p className="text-xs text-muted">BOQ v{r.version}{r.changes ? ` · ${r.changes} change${r.changes === 1 ? '' : 's'}` : ''} · {r.lines} lines</p></div> },
              { header: 'BOQ', accessorKey: 'boqAmount', meta: { className: 'text-right' }, cell: ({ row: { original: r } }: any) => <span className="tabular">{money(r.boqAmount)}{r.originalBoqAmount !== r.boqAmount && <span className="block text-xs text-muted">was {money(r.originalBoqAmount)}</span>}</span> },
              { header: 'Real', accessorKey: 'actual', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{money(getValue())}</span> },
              { header: 'Committed', accessorKey: 'committed', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular text-muted">{money(getValue())}</span> },
              { header: 'Spent', accessorKey: 'spentPct', cell: ({ row: { original: r } }: any) => <div className="w-28"><Progress value={Math.min(100, r.spentPct)} tone={r.spentPct > 100 ? 'bad' : 'brand'} /><p className="mt-0.5 text-xs text-muted tabular">{pct(r.spentPct)} of BOQ</p></div> },
              { header: 'At completion', accessorKey: 'eac', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-semibold">{money(getValue())}</span> },
              { header: 'vs BOQ', accessorKey: 'eacVariance', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <Variance v={getValue()} /> },
              { header: 'Rate effect', accessorKey: 'rateVariance', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <Variance v={getValue()} /> },
              { header: 'Flags', id: 'flags', enableSorting: false, cell: ({ row: { original: r } }: any) => <div className="flex flex-wrap gap-1">{r.linesOver > 0 && <Badge tone="bad">{r.linesOver} line{r.linesOver === 1 ? '' : 's'} over</Badge>}{r.linesBeyondQty > 0 && <Badge tone="warn">{r.linesBeyondQty} past BOQ qty</Badge>}{r.outside > 0.5 && <Badge tone="warn">{compact(r.outside)} outside BOQ</Badge>}{r.budget > 0 && r.eac > r.budget && <Badge tone="bad">Over budget</Badge>}</div> },
            ] as any} />
        </div>
      )}
    </>
  );
}
