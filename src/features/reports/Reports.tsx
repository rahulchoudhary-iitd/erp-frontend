import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { EmptyState, PageHeader, Skeleton, Stat } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { fmtDate, money, num, toYmd } from '@/lib/format';
import { lineLabel, useLines } from '@/lib/lines';
import { useProjects } from '@/lib/queries';
import { downloadCsv } from '@/lib/csv';
import { cn } from '@/lib/cn';
import { useToast } from '@/lib/toast';
import { useSearchParams } from 'react-router-dom';
import { ToolsUsed } from '@/features/inventory/ToolsPage';

const MONEY_COLS = /cost|amount|value|price|rate/i;

function TableView({ data, loading }: { data?: { columns: string[]; rows: any[][]; totals?: Record<string, number> }; loading?: boolean }) {
  if (loading || !data) return <Skeleton className="h-48" />;
  if (!data.rows.length) return <EmptyState title="Nothing to show for this period" />;
  return (
    <Card className="overflow-auto">
      <table className="w-full text-sm"><thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr>{data.columns.map((c) => <th key={c} className={`px-4 py-2.5 ${MONEY_COLS.test(c) || c === 'Qty' ? 'text-right' : ''}`}>{c}</th>)}</tr></thead>
        <tbody className="divide-y">{data.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={`px-4 py-2.5 ${typeof v === 'number' ? 'text-right tabular' : ''}`}>{typeof v === 'number' ? (MONEY_COLS.test(data.columns[j]) ? money(v) : num(v)) : v ?? '—'}</td>)}</tr>)}</tbody>
        {data.totals && <tfoot className="border-t font-semibold"><tr><td className="px-4 py-3" colSpan={data.columns.length - 1}>Total</td><td className="px-4 py-3 text-right tabular">{money(Object.values(data.totals)[0])}</td></tr></tfoot>}</table>
    </Card>
  );
}

/** Inventory items of one deliverable (or of the whole project): what was issued, sent back and wasted, and what it cost. */
function MaterialsTable({ items, total, showUsedIn }: { items: any[]; total?: number; showUsedIn?: boolean }) {
  if (!items.length) return <p className="px-4 py-4 text-sm text-muted">No inventory items issued yet.</p>;
  const sum = total ?? items.reduce((a, m) => a + m.netValue, 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr>
          <th className="px-4 py-2.5">Item</th>{showUsedIn && <th className="px-4 py-2.5">Used in</th>}
          {['Issued', 'Returned', 'Wasted', 'Net qty', 'Net cost', 'Share'].map((h) => <th key={h} className="px-4 py-2.5 text-right">{h}</th>)}
        </tr></thead>
        <tbody className="divide-y">{items.map((m) => (
          <tr key={m.itemId}>
            <td className="px-4 py-2.5"><p className="font-medium">{m.name}</p><p className="text-xs text-muted">{[m.category, m.sku].filter(Boolean).join(' · ')}</p></td>
            {showUsedIn && <td className="max-w-[14rem] px-4 py-2.5 text-xs text-muted">{m.usedIn.length > 3 ? `${m.usedIn.slice(0, 3).join(', ')} +${m.usedIn.length - 3}` : m.usedIn.join(', ')}</td>}
            <td className="px-4 py-2.5 text-right tabular">{num(m.issuedQty)} <span className="text-xs text-muted">{m.unit}</span></td>
            <td className="px-4 py-2.5 text-right tabular text-muted">{m.returnedQty ? num(m.returnedQty) : '—'}</td>
            <td className={cn('px-4 py-2.5 text-right tabular', m.wastedQty ? 'text-bad' : 'text-muted')}>{m.wastedQty ? `${num(m.wastedQty)} (${money(m.wastedValue)})` : '—'}</td>
            <td className="px-4 py-2.5 text-right tabular font-medium">{num(m.netQty)} <span className="text-xs font-normal text-muted">{m.unit}</span></td>
            <td className="px-4 py-2.5 text-right tabular font-medium">{money(m.netValue)}</td>
            <td className="px-4 py-2.5 text-right tabular text-muted">{sum > 0 ? `${Math.round((m.netValue / sum) * 100)}%` : '—'}</td>
          </tr>
        ))}</tbody>
        <tfoot className="border-t font-semibold"><tr><td className="px-4 py-3" colSpan={showUsedIn ? 5 : 4}>{items.length} item{items.length === 1 ? '' : 's'}</td><td className="px-4 py-3 text-right tabular" /><td className="px-4 py-3 text-right tabular">{money(items.reduce((a, m) => a + m.netValue, 0))}</td><td /></tr></tfoot>
      </table>
    </div>
  );
}

function DeliverableCostRow({ d, open, onToggle, maxCost, showLine }: { d: any; open: boolean; onToggle: () => void; maxCost: number; showLine: boolean }) {
  const labourPct = d.totalCost ? Math.round((d.laborCost / d.totalCost) * 100) : 0;
  return (
    <div>
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2/60">
        <ChevronRight className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-90')} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-medium">{d.name}{showLine && <span className="text-xs font-normal text-muted">{lineLabel(d.kind)}</span>}<StatusBadge status={d.status} /></p>
          <div className="mt-1.5 h-1.5 max-w-md overflow-hidden rounded-full bg-surface-2"><div className="flex h-full" style={{ width: `${maxCost ? Math.max(2, (d.totalCost / maxCost) * 100) : 0}%` }}><div className="bg-brand" style={{ width: `${100 - labourPct}%` }} /><div className="bg-info" style={{ width: `${labourPct}%` }} /></div></div>
        </div>
        <div className="hidden w-28 text-right text-xs text-muted sm:block"><p>Material</p><p className="tabular text-sm font-medium text-fg">{money(d.materialCost)}</p></div>
        <div className="hidden w-28 text-right text-xs text-muted sm:block"><p>Labour</p><p className="tabular text-sm font-medium text-fg">{money(d.laborCost)}</p></div>
        <div className="w-28 text-right text-xs text-muted"><p>Total</p><p className="tabular text-sm font-semibold text-fg">{money(d.totalCost)}</p></div>
        <div className="hidden w-16 text-right text-xs text-muted md:block"><p>Items</p><p className="tabular text-sm font-medium text-fg">{d.materials.length}</p></div>
      </button>
      {open && <div className="border-t bg-surface-2/30"><MaterialsTable items={d.materials} total={d.materialCost} /></div>}
    </div>
  );
}

function ProjectCost() {
  const { options } = useProjects();
  const { enabled } = useLines();
  const [sp, setSp] = useSearchParams();
  const pid = sp.get('project') ?? '';
  const line = sp.get('line') ?? '';
  const { data, isLoading } = useQuery({ queryKey: ['project-cost', pid, line], queryFn: () => api.get(`/reports/projects/${pid}/cost`, { line: line || undefined }), enabled: !!pid });
  const chart = (data?.deliverables ?? []).map((d: any) => ({ name: d.name.length > 14 ? `${d.name.slice(0, 13)}…` : d.name, Material: d.materialCost, Labour: d.laborCost }));
  const showLine = (data?.lines?.length ?? 0) > 1;
  const [openIds, setOpenIds] = useState<string[]>([]);
  const flip = (id: string) => setOpenIds((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  const ds: any[] = data?.deliverables ?? [];
  const maxCost = Math.max(0, ...ds.map((d) => d.totalCost));
  const items: any[] = data?.items ?? [];
  const wasted = items.reduce((a, m) => a + m.wastedValue, 0);
  const topItem = items[0];
  const topDeliverable = [...ds].sort((a, b) => b.totalCost - a.totalCost)[0];
  const exportItems = () => downloadCsv(`project-material-by-deliverable.csv`, [['Deliverable', 'Item', 'Category', 'SKU', 'Unit', 'Issued', 'Returned', 'Wasted', 'Wasted value', 'Net qty', 'Net cost'], ...ds.flatMap((d) => d.materials.map((m: any) => [d.name, m.name, m.category ?? '', m.sku ?? '', m.unit ?? '', m.issuedQty, m.returnedQty, m.wastedQty, m.wastedValue, m.netQty, m.netValue].map(String))), ...(data?.siteMaterials ?? []).map((m: any) => ['On site (no deliverable)', m.name, m.category ?? '', m.sku ?? '', m.unit ?? '', m.issuedQty, m.returnedQty, m.wastedQty, m.wastedValue, m.netQty, m.netValue].map(String))]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full max-w-sm"><Combobox value={pid} onChange={(v) => setSp({ tab: 'project', project: v, ...(line ? { line } : {}) })} options={options} placeholder="Choose a project" /></div>
        {enabled.length > 1 && <div className="w-44"><Select allowEmpty emptyLabel="All my lines" value={line} onChange={(v) => setSp({ tab: 'project', ...(pid ? { project: pid } : {}), ...(v ? { line: v } : {}) })} options={enabled.map((l) => ({ value: l.key, label: l.label }))} /></div>}
      </div>
      {!pid ? <EmptyState title="Pick a project" description="See where its money went, by business line and deliverable." /> : isLoading || !data ? <Skeleton className="h-64" /> : !data.lines.length ? <EmptyState title="No business line for you" description="Your role does not let you see the cost of any business line." /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-3"><Stat label="Material" value={money(data.totals.materialCost, { compact: true })} hint={data.totals.directMaterialCost ? `incl. ${money(data.totals.directMaterialCost, { compact: true })} consumed on site` : undefined} /><Stat label="Labour & work" value={money(data.totals.laborCost, { compact: true })} /><Stat label="Total cost" value={money(data.totals.totalCost, { compact: true })} hint={data.budgetUsedPct != null ? `${data.budgetUsedPct}% of ${money(data.project.budget, { compact: true })} budget` : undefined} tone={data.budgetUsedPct > 100 ? 'bad' : 'brand'} /></div>
          {showLine && <TableView data={{ columns: ['Business line', 'Deliverables', 'Material cost', 'Labour & work cost', 'Total cost', 'Budget'], rows: data.lines.map((l: any) => [l.label, l.deliverables, l.materialCost, l.laborCost, l.totalCost, l.budget || null]) }} />}
          {data.lines.some((l: any) => l.key === 'execution') && <p className="text-xs text-muted">Execution cost is the real cost booked on the site: material received there and work done on work orders.</p>}
          {!!chart.length && <Card className="p-5"><p className="mb-3 text-sm font-semibold">Cost by deliverable</p>
            <div className="h-64"><ResponsiveContainer><BarChart data={chart}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgb(var(--border))" /><XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} /><YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v) => money(v, { compact: true })} width={56} /><RTooltip formatter={(v) => money(Number(v))} cursor={{ fill: 'rgb(var(--surface-2))' }} /><Bar dataKey="Material" stackId="a" fill="rgb(var(--brand))" radius={[0, 0, 0, 0]} /><Bar dataKey="Labour" stackId="a" fill="rgb(var(--info))" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>}
          {!!ds.length && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Inventory items used" value={String(items.length)} hint={`across ${ds.filter((d) => d.materials.length).length} of ${ds.length} deliverables`} />
                <Stat label="Costliest deliverable" value={topDeliverable ? money(topDeliverable.totalCost, { compact: true }) : '—'} hint={topDeliverable?.name} />
                <Stat label="Biggest material" value={topItem ? money(topItem.netValue, { compact: true }) : '—'} hint={topItem?.name} />
                <Stat label="Wastage" value={money(wasted, { compact: true })} hint={items.length ? 'recorded on these deliverables' : undefined} tone={wasted > 0 ? 'bad' : 'brand'} />
              </div>
              <Card className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                  <div><p className="text-sm font-semibold">Deliverables and their inventory items</p><p className="text-xs text-muted">Open a deliverable to see every item issued to it. Bars split material (green) from labour (blue).</p></div>
                  <div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => setOpenIds(openIds.length ? [] : ds.map((d) => d.id))}>{openIds.length ? 'Collapse all' : 'Expand all'}</Button><Button size="sm" variant="outline" onClick={exportItems}><Download />Export items</Button></div>
                </div>
                <div className="divide-y">
                  {ds.map((d) => <DeliverableCostRow key={d.id} d={d} open={openIds.includes(d.id)} onToggle={() => flip(d.id)} maxCost={maxCost} showLine={showLine} />)}
                  {!!data.siteMaterials?.length && (
                    <div>
                      <button onClick={() => flip('site')} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2/60"><ChevronRight className={cn('h-4 w-4 text-muted transition-transform', openIds.includes('site') && 'rotate-90')} /><div className="flex-1"><p className="font-medium">Used on site</p><p className="text-xs text-muted">Material consumed straight on the project, not tied to a deliverable</p></div><p className="tabular text-sm font-semibold">{money(data.siteMaterials.reduce((a: number, m: any) => a + m.netValue, 0))}</p></button>
                      {openIds.includes('site') && <div className="border-t bg-surface-2/30"><MaterialsTable items={data.siteMaterials} /></div>}
                    </div>
                  )}
                </div>
              </Card>
              {!!data.tools?.length && <ToolsUsed rows={data.tools} showDeliverable />}
              {!!items.length && <Card className="overflow-hidden"><div className="border-b px-4 py-3"><p className="text-sm font-semibold">All items across the project</p><p className="text-xs text-muted">The same item added up over every deliverable, biggest cost first.</p></div><MaterialsTable items={items} showUsedIn /></Card>}
            </>
          )}
        </>
      )}
    </div>
  );
}

function DeliverableCost() {
  const { options: projects } = useProjects();
  const [sp, setSp] = useSearchParams();
  const id = sp.get('deliverable') ?? '';
  const [project, setProject] = useState(sp.get('project') ?? '');
  // opened from a deliverable: take its project so the pickers show where we are
  const one = useQuery({ queryKey: ['deliverable-cost', id], queryFn: () => api.get(`/reports/deliverables/${id}/cost`), enabled: !!id });
  // opened from a deliverable (link carries only its id): find its project for the pickers
  const owner = useQuery({ queryKey: ['deliverable-project', id], queryFn: () => api.get<any>(`/deliverables/${id}`), enabled: !!id && !project });
  useEffect(() => { if (!project && owner.data?.project?.id) setProject(owner.data.project.id); }, [project, owner.data]);
  const list = useQuery({ queryKey: ['deliverables', project], queryFn: () => api.get(`/projects/${project}/deliverables`), enabled: !!project });
  const options = (list.data?.deliverables ?? []).map((x: any) => ({ value: x.id, label: x.name, hint: lineLabel(x.kind ?? 'studio') }));
  const data = one.data;
  const isLoading = !!id && one.isLoading;
  const pick = (
    <div className="flex flex-wrap items-center gap-3">
      <div className="w-full max-w-xs"><Combobox value={project} onChange={(v) => { setProject(v); setSp({ tab: 'deliverable' }); }} options={projects} placeholder="Choose a project" /></div>
      <div className="w-full max-w-sm"><Combobox value={id} onChange={(v) => setSp({ tab: 'deliverable', deliverable: v, ...(project ? { project } : {}) })} options={options} placeholder={project ? 'Choose a deliverable' : 'Choose a project first'} disabled={!project} /></div>
    </div>
  );
  if (!id) return <div className="space-y-5">{pick}<EmptyState title="Pick a deliverable" description="See its material and labour cost, item by item and stage by stage." /></div>;
  if (isLoading || !data) return <div className="space-y-5">{pick}<Skeleton className="h-64" /></div>;
  const d = data.deliverable;
  return (
    <div className="space-y-5">
      {pick}
      <div className="grid gap-4 sm:grid-cols-3"><Stat label="Material" value={money(d.materialCost)} /><Stat label="Labour" value={money(d.laborCost)} /><Stat label="Total" value={money(d.totalCost)} /></div>
      <p className="text-sm font-semibold">{d.name} — materials</p>
      <TableView data={{ columns: ['Item', 'Issued', 'Returned', 'Wasted', 'Net value'], rows: data.materials.map((m: any) => [m.name, `${num(m.issuedQty)} ${m.unit}`, `${num(m.returnedQty)} ${m.unit}`, `${num(m.wastedQty)} ${m.unit}`, m.netValue]) }} />
      {!!data.tools?.length && <ToolsUsed rows={data.tools} />}
      <p className="text-sm font-semibold">Labour by stage</p>
      <TableView data={{ columns: ['Stage', 'Hours', 'Labour cost'], rows: data.labourByStage.map((s: any) => [s.stage, s.hours, s.cost]) }} />
    </div>
  );
}

function RangeReport({ path, name }: { path: string; name: string }) {
  const toast = useToast();
  const today = new Date();
  const [from, setFrom] = useState(toYmd(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [to, setTo] = useState(toYmd(today));
  const { data, isLoading } = useQuery({ queryKey: ['report', path, from, to], queryFn: () => api.get(`/reports/${path}`, { from, to }) });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3"><Input className="w-40" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><span className="text-muted">to</span><Input className="w-40" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <Button variant="outline" onClick={async () => { try { await api.download(`/reports/${path}`, { from, to, format: 'xlsx' }); } catch (e) { toast.error(e); } }}><Download />Export</Button></div>
      <TableView data={data} loading={isLoading} />
    </div>
  );
}

function DailyProgress() {
  const toast = useToast();
  const { options: projects } = useProjects();
  const [date, setDate] = useState(toYmd(new Date()));
  const [projectId, setProjectId] = useState('');
  const { data, isLoading } = useQuery({ queryKey: ['report', 'daily-progress', date, projectId], queryFn: () => api.get<any>('/reports/daily-progress', { date, projectId: projectId || undefined }), enabled: !!date, placeholderData: (p) => p });
  const sm = data?.summary;
  const step = (n: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + n); setDate(toYmd(d)); };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => step(-1)}>‹ Previous day</Button>
        <Input className="w-40" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <Button variant="outline" size="sm" onClick={() => step(1)}>Next day ›</Button>
        <div className="w-64"><Combobox clearable value={projectId} onChange={setProjectId} options={projects} placeholder="All projects" /></div>
        <Button variant="outline" onClick={async () => { try { await api.download('/reports/daily-progress', { date, projectId: projectId || undefined, format: 'xlsx' }); } catch (e) { toast.error(e); } }}><Download />Export</Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Deliverables worked on" value={sm ? sm.deliverables : '–'} hint={sm ? `${sm.projects} project${sm.projects === 1 ? '' : 's'}` : undefined} tone="brand" />
        <Stat label="Progress updated" value={sm ? sm.progressed : '–'} hint="deliverables" tone="ok" />
        <Stat label="Hours logged" value={sm ? num(sm.hours) : '–'} hint={sm ? `${sm.workers} worker${sm.workers === 1 ? '' : 's'}` : undefined} tone="info" />
        <Stat label="Material issued" value={sm ? money(sm.materialIssued, { compact: true }) : '–'} tone="info" />
      </div>
      {isLoading || !data ? <Skeleton className="h-48" /> : !data.rows.length ? <EmptyState title="No factory activity on this day" description="Nothing was logged, issued or updated on any deliverable." /> : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2.5">Project · deliverable</th><th className="px-4 py-2.5">Stage</th><th className="px-4 py-2.5">Progress today</th><th className="px-4 py-2.5 text-right">Now</th><th className="px-4 py-2.5">Work done</th><th className="px-4 py-2.5 text-right">Material</th><th className="px-4 py-2.5">Notes</th></tr></thead>
            <tbody className="divide-y">{data.rows.map((r: any) => (
              <tr key={r.deliverableId} className="align-top">
                <td className="px-4 py-2.5"><p className="font-medium">{r.deliverable}</p><p className="text-xs text-muted">{r.project}</p></td>
                <td className="px-4 py-2.5"><p>{r.stage}</p>{r.stageChanges.map((c: string, i: number) => <p key={i} className="text-xs text-muted">{c}</p>)}</td>
                <td className="px-4 py-2.5">{r.progressMoved ? <><p className="tabular">{r.progressMoved}</p><p className={cn('text-xs tabular', r.progressPoints > 0 ? 'text-ok' : r.progressPoints < 0 ? 'text-bad' : 'text-muted')}>{r.progressPoints > 0 ? '+' : ''}{r.progressPoints} pts</p></> : <span className="text-muted">—</span>}</td>
                <td className="px-4 py-2.5 text-right tabular font-medium">{r.progressNow === null ? '—' : `${num(r.progressNow)}%`}</td>
                <td className="px-4 py-2.5">{r.hours > 0 || r.unitsDone > 0 ? <><p className="tabular">{num(r.hours)} h{r.unitsDone > 0 ? ` · ${num(r.unitsDone)} units` : ''}</p><p className="text-xs text-muted">{r.workers.join(', ')}</p></> : <span className="text-muted">—</span>}</td>
                <td className="px-4 py-2.5 text-right tabular">{r.materialIssued > 0 ? money(r.materialIssued) : <span className="text-muted">—</span>}</td>
                <td className="max-w-xs px-4 py-2.5 text-xs text-muted">{r.notes.map((n: string, i: number) => <p key={i} className="mb-0.5">{n}</p>)}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Valuation() {
  const toast = useToast();
  const { data, isLoading } = useQuery({ queryKey: ['report', 'valuation'], queryFn: () => api.get('/reports/stock-valuation') });
  return <div className="space-y-4"><Button variant="outline" onClick={async () => { try { await api.download('/reports/stock-valuation', { format: 'xlsx' }); } catch (e) { toast.error(e); } }}><Download />Export</Button><TableView data={data} loading={isLoading} /></div>;
}

function Pending() {
  const { data, isLoading } = useQuery({ queryKey: ['report', 'pending'], queryFn: () => api.get('/reports/pending-receipts') });
  if (isLoading || !data) return <Skeleton className="h-48" />;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2"><Stat label="Due from vendors" value={money(data.totals.vendorDueValue, { compact: true })} tone="warn" /><Stat label="In transit internally" value={money(data.totals.inTransitValue, { compact: true })} tone="info" /></div>
      <p className="text-sm font-semibold">Awaiting from vendors</p>
      <TableView data={{ columns: ['PO', 'Vendor', 'Item', 'Due qty', 'Value'], rows: data.vendorDue.map((r: any) => [r.poNumber, r.vendor, r.item, r.due, r.value]) }} />
      <p className="text-sm font-semibold">Dispatched, not yet received</p>
      <TableView data={{ columns: ['Item', 'Qty', 'From', 'To', 'Value'], rows: data.inTransit.map((r: any) => [r.item, r.qty, r.from, r.to, r.value]) }} />
    </div>
  );
}

function Wastage() {
  const { data, isLoading } = useQuery({ queryKey: ['report', 'wastage'], queryFn: () => api.get('/reports/wastage') });
  return <TableView loading={isLoading} data={data && { columns: ['Date', 'Item', 'Qty', 'Deliverable', 'Reason', 'Value'], rows: data.items.map((r: any) => [fmtDate(r.date), r.item, r.qty, r.deliverable, r.reason, r.value]) }} />;
}

export default function ReportsPage() {
  const [sp, setSp] = useSearchParams();
  const { enabled } = useLines();
  // purchases, stock, pending receipts and wastage are furniture inventory
  const furniture = enabled.some((l) => l.key === 'furniture');
  const deliverable = sp.get('deliverable');
  const tab = sp.get('tab') ?? (deliverable ? 'deliverable' : 'project');
  return (
    <>
      <PageHeader title="Reports" description="Where the money went, what is owed and what is on the shelf." />
      <Tabs value={tab} onValueChange={(t) => setSp({ tab: t })}>
        <TabsList className="flex-wrap"><TabsTrigger value="project">Project cost</TabsTrigger><TabsTrigger value="deliverable">Deliverable cost</TabsTrigger>{furniture && <><TabsTrigger value="daily">Daily progress</TabsTrigger><TabsTrigger value="purchases">Purchases</TabsTrigger><TabsTrigger value="vendors">Vendor-wise POs</TabsTrigger><TabsTrigger value="valuation">Stock valuation</TabsTrigger><TabsTrigger value="pending">Pending receipts</TabsTrigger><TabsTrigger value="wastage">Wastage</TabsTrigger></>}</TabsList>
        <TabsContent value="project"><ProjectCost /></TabsContent>
        <TabsContent value="deliverable"><DeliverableCost /></TabsContent>
        {furniture && <>
          <TabsContent value="daily"><DailyProgress /></TabsContent>
          <TabsContent value="purchases"><RangeReport path="purchases" name="Purchases" /></TabsContent>
          <TabsContent value="vendors"><RangeReport path="vendor-orders" name="Vendor-wise POs" /></TabsContent>
          <TabsContent value="valuation"><Valuation /></TabsContent>
          <TabsContent value="pending"><Pending /></TabsContent>
          <TabsContent value="wastage"><Wastage /></TabsContent>
        </>}
      </Tabs>
    </>
  );
}
