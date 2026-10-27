import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, FileText, Plus, Send, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { LineChips } from '@/components/LineChips';
import { lineLabel, lineTone, type LineKey } from '@/lib/lines';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { PageHeader, Skeleton, Stat } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Fact, Timeline } from '@/components/Timeline';
import { fmtDate, fmtDateTime, money, num, titleCase, todayYmd } from '@/lib/format';
import { idOf, useProjects } from '@/lib/queries';
import { useToast } from '@/lib/toast';

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Same rule as the server: wastage on cost, overhead on cost (not on wastage), profit on cost + wastage + overhead. */
const priceFromCost = (cost: number, w: number, o: number, p: number) => {
  const wastage = r2((cost * w) / 100);
  const overhead = r2((cost * o) / 100);
  const profit = r2(((cost + wastage + overhead) * p) / 100);
  return { cost: r2(cost), wastage, overhead, profit, price: r2(cost + wastage + overhead + profit) };
};

// ----------------------------------------------------------------------------- list
export default function BillingPage() {
  const nav = useNavigate();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [line, setLine] = useState<LineKey | ''>('');
  const rec = useQuery({ queryKey: ['receivables', line], queryFn: () => api.get('/billing/receivables', { kind: line || undefined }) });
  const { data, isLoading } = useQuery({ queryKey: ['invoices', line, status, q, page], queryFn: () => api.get('/billing/invoices', { kind: line || undefined, status: status || undefined, q: q || undefined, page, limit: 30 }), placeholderData: (p) => p });
  const lines: Array<{ key: LineKey; label: string; canManage: boolean }> = data?.lines ?? [];
  const canCreate = lines.some((l) => l.canManage);
  const b = rec.data?.buckets;
  return (
    <>
      <PageHeader title="Billing" description="Invoices, payments and what customers owe you." actions={canCreate && <Button asChild><Link to={`/billing/new${line ? `?kind=${line}` : ''}`}><Plus />New {line ? lineLabel(line).toLowerCase() : ''} invoice</Link></Button>} />
      {lines.length > 1 && <div className="mb-4 flex flex-wrap gap-2">{[{ key: '' as const, label: 'All', n: Object.values<number>(data?.counts ?? {}).reduce((a, b) => a + b, 0) }, ...lines.map((l) => ({ key: l.key, label: l.label, n: data?.counts?.[l.key] ?? 0 }))].map((c) => <button key={c.key} onClick={() => { setLine(c.key); setPage(1); }} className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition ${line === c.key ? 'border-brand/40 bg-brand-soft text-brand-strong' : 'bg-surface hover:bg-surface-2'}`}>{c.label}<span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs tabular text-muted">{c.n}</span></button>)}</div>}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Outstanding" value={money(rec.data?.total ?? 0, { compact: true })} hint={`${rec.data?.openInvoices ?? 0} open invoices`} icon={Banknote} />
        <Stat label="Not yet due" value={money(b?.current ?? 0, { compact: true })} tone="ok" />
        <Stat label="1–30 days late" value={money(b?.d1_30 ?? 0, { compact: true })} tone="warn" />
        <Stat label="Over 30 days late" value={money((b?.d31_60 ?? 0) + (b?.d61_plus ?? 0), { compact: true })} tone="bad" />
      </div>
      <div className="mb-3 flex flex-wrap gap-3"><div className="w-64"><Input placeholder="Search customer or number…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        <div className="w-44"><Select allowEmpty emptyLabel="All statuses" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={['draft', 'issued', 'partially_paid', 'paid', 'cancelled'].map((s) => ({ value: s, label: titleCase(s) }))} /></div></div>
      <DataTable loading={isLoading} data={data?.items ?? []} onRowClick={(r: any) => nav(`/billing/${idOf(r)}`)} page={data && { page, limit: 30, total: data.total, onChange: setPage }} empty={{ title: 'No invoices yet' }}
        columns={[
          { header: 'Invoice', accessorKey: 'invoiceNumber', cell: ({ row: { original: i } }: any) => <div className="flex items-center gap-2"><span className="font-medium">{i.invoiceNumber ?? 'Draft'}</span><Badge tone={lineTone(i.kind) as any}>{lineLabel(i.kind)}</Badge></div> },
          { header: 'Customer', accessorKey: 'customerName', cell: ({ row: { original: i } }: any) => <div><p>{i.customerName}</p><p className="text-xs text-muted">{i.projectName}</p></div> },
          { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
          { header: 'Due', accessorKey: 'dueDate', cell: ({ getValue }: any) => <span className="text-muted">{fmtDate(getValue())}</span> },
          { header: 'Total', accessorKey: 'totalAmount', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{money(getValue())}</span> },
          { header: 'Balance', accessorFn: (i: any) => i.totalAmount - i.paidAmount, meta: { className: 'text-right' }, cell: ({ getValue, row }: any) => <span className="tabular text-muted">{['draft', 'cancelled'].includes(row.original.status) ? '—' : money(getValue())}</span> },
        ] as any} />
    </>
  );
}

// ----------------------------------------------------------------------------- editor
export function InvoiceEditor() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const toast = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const { options: projects } = useProjects();
  const { me } = useAuth();
  const [kind, setKind] = useState<LineKey>((sp.get('kind') as LineKey) || 'studio');
  const lineList = useQuery({ queryKey: ['invoices', 'lines'], queryFn: () => api.get('/billing/invoices', { limit: 1 }), staleTime: 60_000 });
  const manageable: LineKey[] = (lineList.data?.lines ?? []).filter((l: any) => l.canManage).map((l: any) => l.key);
  useEffect(() => { if (!id && manageable.length && !manageable.includes(kind)) setKind(manageable[0]); }, [lineList.data]); // eslint-disable-line
  const existing = useQuery({ queryKey: ['invoice', id], queryFn: () => api.get(`/billing/invoices/${id}`), enabled: !!id });
  const [f, setF] = useState<any>({ projectId: sp.get('project') ?? '', customerName: '', customerContact: '', customerGstin: '', customerAddress: '', taxTreatment: 'intra_state', taxRatePercent: me?.enterprise?.settings.defaultTaxPercent ?? 18, dueDate: '', notes: '', wastagePercent: '0', overheadPercent: '0', profitPercent: '0', lines: [{ description: '', hsn: '', qty: '1', unitPrice: '', taxPercent: '', deliverableId: '' }] });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  useEffect(() => { const i = existing.data; if (i) setKind(i.kind ?? 'studio'); if (i) setF({ projectId: i.projectId, customerName: i.customerName, customerContact: i.customerContact ?? '', customerGstin: i.customerGstin ?? '', customerAddress: i.customerAddress ?? '', taxTreatment: i.taxTreatment, taxRatePercent: i.taxRatePercent, dueDate: i.dueDate ?? '', notes: i.notes ?? '', wastagePercent: String(i.wastagePercent ?? 0), overheadPercent: String(i.overheadPercent ?? 0), profitPercent: String(i.profitPercent ?? 0), lines: i.lines.map((l: any) => ({ description: l.description, hsn: l.hsn ?? '', qty: String(l.qty), unitPrice: String(l.unitPrice), taxPercent: l.taxPercent ?? '', deliverableId: l.deliverableId ?? '', fromCost: !!l.fromCost, costBase: l.costBase ?? 0, projectCost: !!l.projectCost, realCost: l.realCost ?? null, override: l.costOverride !== null && l.costOverride !== undefined })) }); }, [existing.data]);
  const billable = useQuery({ queryKey: ['billable', f.projectId, kind], queryFn: () => api.get(`/billing/billable/${f.projectId}`, { kind }), enabled: !!f.projectId });
  useEffect(() => { const p = billable.data?.project; if (p && !id && !f.customerName && p.customer) setF((x: any) => ({ ...x, customerName: String(p.customer), customerContact: x.customerContact || p.customerContact || '' })); }, [billable.data]); // eslint-disable-line
  const pct = { w: +f.wastagePercent || 0, o: +f.overheadPercent || 0, p: +f.profitPercent || 0 };
  const priced = (l: any) => (l.fromCost ? priceFromCost(+l.costBase || 0, pct.w, pct.o, pct.p) : null);
  const rate = (l: any) => { const pr = priced(l); return pr ? pr.price : +l.unitPrice || 0; };
  const costTotal = f.lines.reduce((a: number, l: any) => a + (l.fromCost ? (+l.costBase || 0) * (+l.qty || 0) : 0), 0);
  const addPicked = () => {
    const add = (billable.data?.deliverables ?? []).filter((d: any) => picked.has(d.id) && !f.lines.some((l: any) => l.deliverableId === d.id)).map((d: any) => ({ description: d.name, hsn: '', qty: '1', unitPrice: '', taxPercent: '', deliverableId: d.id, fromCost: true, costBase: d.totalCost ?? 0 }));
    setF({ ...f, lines: [...f.lines.filter((l: any) => l.description || l.deliverableId), ...add] });
    setPicked(new Set());
  };
  const set = (i: number, p: any) => setF({ ...f, lines: f.lines.map((l: any, j: number) => (j === i ? { ...l, ...p } : l)) });
  const sub = f.lines.reduce((s: number, l: any) => s + (+l.qty || 0) * rate(l), 0);
  const tax = f.lines.reduce((s: number, l: any) => s + (+l.qty || 0) * rate(l) * ((l.taxPercent === '' ? +f.taxRatePercent : +l.taxPercent) / 100), 0);
  const valid = f.projectId && f.customerName && f.lines.some((l: any) => l.description && +l.qty > 0 && (l.fromCost || l.unitPrice !== ''));
  const body = () => ({ ...(id ? {} : { projectId: f.projectId, kind }), customerName: f.customerName, customerContact: f.customerContact || undefined, customerGstin: f.customerGstin || undefined, customerAddress: f.customerAddress || undefined, taxTreatment: f.taxTreatment, taxRatePercent: +f.taxRatePercent, wastagePercent: pct.w, overheadPercent: pct.o, profitPercent: pct.p, dueDate: f.dueDate || undefined, notes: f.notes || undefined, lines: f.lines.filter((l: any) => l.description && +l.qty > 0 && (l.fromCost || l.unitPrice !== '')).map((l: any) => ({ description: l.description, hsn: l.hsn || undefined, qty: +l.qty, unitPrice: l.fromCost ? rate(l) : +l.unitPrice, fromCost: l.fromCost ? true : undefined, projectCost: l.fromCost && l.projectCost ? true : undefined, costOverride: l.fromCost && l.projectCost && l.override ? +l.costBase || 0 : undefined, taxPercent: l.taxPercent === '' ? undefined : +l.taxPercent, deliverableId: l.deliverableId || undefined })) });
  const save = useMutation({ mutationFn: () => (id ? api.patch(`/billing/invoices/${id}`, body()) : api.post('/billing/invoices', body())), onSuccess: (r: any) => { toast.success('Draft saved'); qc.invalidateQueries({ queryKey: ['invoices'] }); qc.invalidateQueries({ queryKey: ['invoice'] }); nav(`/billing/${idOf(r)}`); }, onError: (e) => toast.error(e) });
  return (
    <>
      <PageHeader back={<Link to="/billing" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Billing</Link>} title={id ? `Edit draft ${lineLabel(kind).toLowerCase()} invoice` : `New ${lineLabel(kind).toLowerCase()} invoice`} actions={<Button loading={save.isPending} disabled={!valid} onClick={() => save.mutate()}>Save draft</Button>} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <Card className="grid gap-4 p-5 sm:grid-cols-2">
            {!id && manageable.length > 1 && <Field label="Business line" required hint="Invoices are numbered and tracked separately per line" className="sm:col-span-2"><LineChips lines={manageable} value={kind} onChange={(k) => { setKind(k); setF({ ...f, lines: f.lines.map((l: any) => ({ ...l, deliverableId: '' })) }); }} /></Field>}
            <Field label="Project" required><Combobox disabled={!!id} value={f.projectId} onChange={(v) => setF({ ...f, projectId: v })} options={projects} placeholder="Choose project" /></Field>
            <Field label="Due date"><Input type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></Field>
            <Field label="Customer" required><Input value={f.customerName} onChange={(e) => setF({ ...f, customerName: e.target.value })} /></Field>
            <Field label="GSTIN"><Input value={f.customerGstin} onChange={(e) => setF({ ...f, customerGstin: e.target.value })} /></Field>
            <Field label="Contact"><Input value={f.customerContact} onChange={(e) => setF({ ...f, customerContact: e.target.value })} /></Field>
            <Field label="Address"><Input value={f.customerAddress} onChange={(e) => setF({ ...f, customerAddress: e.target.value })} /></Field>
          </Card>
          {f.projectId && (
            <Card className="p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">Pick deliverables from this project</p><p className="text-xs text-muted">Showing {lineLabel(kind).toLowerCase()} deliverables. Their booked cost becomes the base of the price.</p></div><Button size="sm" disabled={!picked.size} onClick={addPicked}><Plus />Add {picked.size || ''} selected</Button></div>
              {billable.isLoading ? <Skeleton className="h-20" /> : !billable.data?.deliverables.length ? <p className="rounded-xl border border-dashed p-4 text-sm text-muted">This project has no {lineLabel(kind).toLowerCase()} deliverables yet.</p> : (
                <div className="overflow-hidden rounded-xl border"><table className="w-full text-sm"><thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="w-10 px-3 py-2"><input type="checkbox" aria-label="Select all" checked={billable.data.deliverables.every((d: any) => picked.has(d.id) || f.lines.some((l: any) => l.deliverableId === d.id))} onChange={(e) => setPicked(e.target.checked ? new Set(billable.data.deliverables.filter((d: any) => !f.lines.some((l: any) => l.deliverableId === d.id)).map((d: any) => d.id)) : new Set())} /></th><th className="px-3 py-2">Deliverable</th><th className="px-3 py-2 text-right">Material</th><th className="px-3 py-2 text-right">Labour</th><th className="px-3 py-2 text-right">Cost</th><th className="px-3 py-2 text-right">Billed so far</th></tr></thead>
                  <tbody className="divide-y">{billable.data.deliverables.map((d: any) => { const on = f.lines.some((l: any) => l.deliverableId === d.id); return (
                    <tr key={d.id} className={on ? 'opacity-50' : ''}><td className="px-3 py-2"><input type="checkbox" disabled={on} checked={on || picked.has(d.id)} onChange={() => { const n = new Set(picked); n.has(d.id) ? n.delete(d.id) : n.add(d.id); setPicked(n); }} /></td><td className="px-3 py-2 font-medium">{d.name}{on && <span className="ml-2 text-xs font-normal text-muted">on this invoice</span>}</td><td className="px-3 py-2 text-right tabular text-muted">{money(d.materialCost)}</td><td className="px-3 py-2 text-right tabular text-muted">{money(d.laborCost)}</td><td className="px-3 py-2 text-right tabular font-medium">{money(d.totalCost)}</td><td className="px-3 py-2 text-right tabular text-muted">{d.invoicedAmount ? money(d.invoicedAmount) : '—'}</td></tr>); })}</tbody></table></div>
              )}
            </Card>
          )}
          {f.projectId && kind === 'execution' && billable.data?.execution && (() => {
            const e = billable.data.execution;
            const unbilled = r2(Math.max(0, e.realCost - e.billedCost));
            const onInvoice = f.lines.some((l: any) => l.fromCost && l.projectCost);
            return (
              <Card className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><p className="font-semibold">Bill the project's real cost</p><p className="text-xs text-muted">The real purchase cost booked on the project (material received at site, work done on work orders) - not the BOQ. Wastage, overhead and profit are added from the panel on the right. You can edit the cost base on the line.</p></div>
                  <Button size="sm" disabled={onInvoice} onClick={() => setF({ ...f, lines: [...f.lines.filter((l: any) => l.description || l.deliverableId), { description: 'Execution work - cost to date', hsn: '', qty: '1', unitPrice: '', taxPercent: '', deliverableId: '', fromCost: true, projectCost: true, realCost: e.realCost, costBase: unbilled, override: unbilled !== e.realCost }] })}><Plus />Add cost line</Button>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-3 text-sm"><div><dt className="text-xs text-muted">Real cost to date</dt><dd className="tabular font-semibold">{money(e.realCost)}</dd></div><div><dt className="text-xs text-muted">Billed earlier (cost)</dt><dd className="tabular">{money(e.billedCost)}<span className="block text-xs text-muted">invoiced {money(e.billedAmount)}</span></dd></div><div><dt className="text-xs text-muted">Not yet billed</dt><dd className="tabular font-semibold">{money(unbilled)}</dd></div></dl>
              </Card>
            );
          })()}
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between"><p className="font-semibold">Line items</p><div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setF({ ...f, lines: [...f.lines, { description: '', hsn: '', qty: '1', unitPrice: '', taxPercent: '', deliverableId: '' }] })}><Plus />Line</Button></div></div>
            <div className="space-y-2">{f.lines.map((l: any, i: number) => (
              <div key={i} className={`grid grid-cols-[minmax(0,1fr)_5rem_5rem_6rem_4.5rem_auto] items-center gap-2 ${l.fromCost ? 'pb-4' : ''}`}>
                <Input placeholder="Description" value={l.description} onChange={(e) => set(i, { description: e.target.value })} /><Input placeholder="HSN" value={l.hsn} onChange={(e) => set(i, { hsn: e.target.value })} /><Input type="number" min="0" step="any" placeholder="Qty" value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} /><div className="relative"><Input type="number" min="0" step="any" placeholder="Rate" disabled={!!l.fromCost} value={l.fromCost ? String(rate(l)) : l.unitPrice} onChange={(e) => set(i, { unitPrice: e.target.value })} />{l.fromCost && <button type="button" title="Cost-based price. Click to type your own price instead." className="absolute -bottom-4 left-0 whitespace-nowrap text-[10px] text-brand hover:underline" onClick={() => set(i, { fromCost: false, projectCost: false, unitPrice: String(rate(l)) })}>from cost · edit price</button>}</div><Input type="number" min="0" step="any" placeholder={`${f.taxRatePercent}%`} value={l.taxPercent} onChange={(e) => set(i, { taxPercent: e.target.value })} />
                <Button size="icon-sm" variant="ghost" className="text-bad" disabled={f.lines.length === 1} onClick={() => setF({ ...f, lines: f.lines.filter((_: any, j: number) => j !== i) })}><Trash2 /></Button>
                {l.fromCost && l.projectCost && <div className="col-span-full mt-1 flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-xs"><span className="text-muted">Cost base</span><Input className="h-8 w-36" type="number" min="0" step="any" value={l.costBase} onChange={(e) => set(i, { costBase: e.target.value, override: true })} /><span className="text-muted">Real purchase cost of the project: <b className="text-fg">{money(l.realCost ?? billable.data?.execution?.realCost ?? 0)}</b>{l.override && ' · edited'}</span></div>}</div>
            ))}</div>
            <p className="mt-2 text-xs text-muted">Tax % per line is optional; blank uses the invoice rate.</p>
          </Card>
          <Field label="Notes / terms"><Textarea rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        </div>
        <Card className="h-fit space-y-4 p-5">
          <Field label="Tax treatment"><Select value={f.taxTreatment} onChange={(v) => setF({ ...f, taxTreatment: v })} options={[{ value: 'intra_state', label: 'Within state (CGST + SGST)' }, { value: 'inter_state', label: 'Between states (IGST)' }]} /></Field>
          <Field label="Default tax %"><Input type="number" min="0" max="100" step="any" value={f.taxRatePercent} onChange={(e) => setF({ ...f, taxRatePercent: e.target.value })} /></Field>
          <div className="space-y-3 border-t pt-4">
            <div><p className="text-sm font-semibold">Price from cost</p><p className="text-xs text-muted">Applied to every line picked from a deliverable: wastage and overhead on the cost, profit on cost + wastage + overhead.</p></div>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Wastage %"><Input type="number" min="0" step="any" value={f.wastagePercent} onChange={(e) => setF({ ...f, wastagePercent: e.target.value })} /></Field>
              <Field label="Overhead %"><Input type="number" min="0" step="any" value={f.overheadPercent} onChange={(e) => setF({ ...f, overheadPercent: e.target.value })} /></Field>
              <Field label="Profit %"><Input type="number" min="0" step="any" value={f.profitPercent} onChange={(e) => setF({ ...f, profitPercent: e.target.value })} /></Field>
            </div>
            {costTotal > 0 && (() => { const t = f.lines.reduce((a: any, l: any) => { const pr = priced(l); const q = +l.qty || 0; return pr ? { cost: a.cost + pr.cost * q, w: a.w + pr.wastage * q, o: a.o + pr.overhead * q, p: a.p + pr.profit * q } : a; }, { cost: 0, w: 0, o: 0, p: 0 }); return (
              <dl className="space-y-1 rounded-lg bg-surface-2 p-3 text-xs">{[['Cost of selected work', t.cost], ['+ Wastage', t.w], ['+ Overhead', t.o], ['+ Profit', t.p]].map(([k, v]) => <div key={k as string} className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="tabular">{money(r2(v as number))}</dd></div>)}<div className="flex justify-between border-t pt-1 font-semibold"><dt>Selling price</dt><dd className="tabular">{money(r2(t.cost + t.w + t.o + t.p))}</dd></div></dl>); })()}
          </div>
          <dl className="space-y-2 border-t pt-4 text-sm"><div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular">{money(r2(sub))}</dd></div><div className="flex justify-between"><dt className="text-muted">Tax</dt><dd className="tabular">{money(r2(tax))}</dd></div><div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>Total</dt><dd className="tabular">{money(r2(sub + tax))}</dd></div></dl>
        </Card>
      </div>
    </>
  );
}

// ----------------------------------------------------------------------------- view / print
export function InvoiceView() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: i } = useQuery({ queryKey: ['invoice', id], queryFn: () => api.get(`/billing/invoices/${id}`) });
  const [paying, setPaying] = useState(false);
  const [p, setP] = useState<any>({ amount: '', method: 'bank_transfer', reference: '', paidOn: todayYmd(), notes: '' });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['invoice'] }); qc.invalidateQueries({ queryKey: ['invoices'] }); qc.invalidateQueries({ queryKey: ['receivables'] }); };
  const issue = useMutation({ mutationFn: () => api.post(`/billing/invoices/${id}/issue`), onSuccess: () => { toast.success('Invoice issued'); refresh(); }, onError: (e) => toast.error(e) });
  const cancel = useMutation({ mutationFn: () => api.post(`/billing/invoices/${id}/cancel`), onSuccess: refresh, onError: (e) => toast.error(e) });
  const pay = useMutation({ mutationFn: () => api.post(`/billing/invoices/${id}/payments`, { amount: +p.amount, method: p.method, reference: p.reference || undefined, paidOn: p.paidOn, notes: p.notes || undefined }), onSuccess: () => { toast.success('Payment recorded'); setPaying(false); refresh(); }, onError: (e) => toast.error(e) });
  if (!i) return <Skeleton className="h-96" />;
  const s = i.seller ?? {};
  const bal = r2(i.totalAmount - i.paidAmount);
  const canPay = ['issued', 'partially_paid'].includes(i.status) && can('billing.payments');
  return (
    <>
      <div className="print:hidden"><PageHeader back={<Link to="/billing" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Billing</Link>} title={<span className="flex items-center gap-3">{i.invoiceNumber ?? 'Draft invoice'}<Badge tone={lineTone(i.kind) as any}>{lineLabel(i.kind)}</Badge><StatusBadge status={i.status} /></span>}
        actions={<><Button variant="outline" onClick={() => window.print()}><FileText />Print</Button>
          {i.status === 'draft' && i.canManage && <><Button variant="outline" asChild><Link to={`/billing/${id}/edit`}>Edit</Link></Button><Button loading={issue.isPending} onClick={() => issue.mutate()}><Send />Issue</Button></>}
          {['draft', 'issued'].includes(i.status) && i.canManage && <Button variant="ghost" className="text-bad" onClick={() => cancel.mutate()}>Cancel</Button>}
          {canPay && <Button onClick={() => { setP({ ...p, amount: String(bal) }); setPaying(true); }}><Banknote />Record payment</Button>}</>} /></div>
      <Card className="mx-auto max-w-4xl p-8 print:border-0 print:shadow-none">
        <div className="flex justify-between"><div><p className="text-xl font-semibold">{s.legalName || s.name}</p><p className="text-sm text-muted">{[s.addressLine1, s.addressLine2, s.city, s.state, s.pincode].filter(Boolean).join(', ')}</p>{s.gstNumber && <p className="text-sm text-muted">GSTIN {s.gstNumber}</p>}</div><div className="text-right"><p className="text-2xl font-semibold tracking-tight">TAX INVOICE</p><p className="text-sm text-muted">{i.invoiceNumber ?? 'DRAFT'}{i.issueDate ? ` · ${fmtDate(i.issueDate)}` : ''}</p>{i.dueDate && <p className="text-sm text-muted">Due {fmtDate(i.dueDate)}</p>}</div></div>
        <div className="mt-6"><p className="text-xs font-semibold uppercase text-muted">Bill to</p><p className="font-medium">{i.customerName}</p><p className="text-sm text-muted">{i.customerAddress}</p>{i.customerGstin && <p className="text-sm text-muted">GSTIN {i.customerGstin}</p>}</div>
        <table className="mt-6 w-full text-sm"><thead className="border-y text-left text-xs uppercase text-muted"><tr><th className="py-2">Description</th><th className="py-2">HSN</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Rate</th><th className="py-2 text-right">Tax</th><th className="py-2 text-right">Amount</th></tr></thead>
          <tbody className="divide-y">{i.lines.map((l: any, k: number) => <tr key={k}><td className="py-2.5">{l.description}</td><td className="py-2.5 text-muted">{l.hsn}</td><td className="py-2.5 text-right tabular">{num(l.qty)}</td><td className="py-2.5 text-right tabular">{money(l.unitPrice)}</td><td className="py-2.5 text-right tabular text-muted">{l.taxPercent ?? i.taxRatePercent}%</td><td className="py-2.5 text-right tabular">{money(l.lineTotal)}</td></tr>)}</tbody></table>
        <dl className="ml-auto mt-4 w-64 space-y-1.5 text-sm"><div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular">{money(i.subtotal)}</dd></div>
          {i.taxTreatment === 'intra_state' ? <><div className="flex justify-between"><dt className="text-muted">CGST</dt><dd className="tabular">{money(i.cgst)}</dd></div><div className="flex justify-between"><dt className="text-muted">SGST</dt><dd className="tabular">{money(i.sgst)}</dd></div></> : <div className="flex justify-between"><dt className="text-muted">IGST</dt><dd className="tabular">{money(i.igst)}</dd></div>}
          <div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>Total</dt><dd className="tabular">{money(i.totalAmount)}</dd></div>
          {i.paidAmount > 0 && <><div className="flex justify-between text-ok"><dt>Paid</dt><dd className="tabular">{money(i.paidAmount)}</dd></div><div className="flex justify-between font-semibold"><dt>Balance</dt><dd className="tabular">{money(bal)}</dd></div></>}</dl>
        {i.notes && <p className="mt-6 whitespace-pre-line text-sm text-muted">{i.notes}</p>}
        {!!i.payments.length && <div className="mt-6 border-t pt-4 print:hidden"><p className="mb-2 text-sm font-semibold">Payments</p><ul className="divide-y text-sm">{i.payments.map((x: any, k: number) => <li key={k} className="flex justify-between py-2"><span>{fmtDate(x.paidOn)} · {titleCase(x.method)}{x.reference ? ` · ${x.reference}` : ''}</span><span className="tabular font-medium">{money(x.amount)}</span></li>)}</ul></div>}
      </Card>
      <div className="mx-auto mt-5 max-w-4xl space-y-5 print:hidden">
        <Card className="p-5">
          <p className="mb-4 text-sm font-semibold">Invoice details</p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
            <Fact label="Drafted by"><span>{i.createdByName ?? '—'}<span className="block text-xs font-normal text-muted">{fmtDateTime(i.createdAt)}</span></span></Fact>
            <Fact label="Issued by">{i.issuedAt ? <span>{i.issuedByName ?? '—'}<span className="block text-xs font-normal text-muted">{fmtDateTime(i.issuedAt)}</span></span> : <span className="font-normal text-muted">Not issued</span>}</Fact>
            {i.status === 'cancelled' && <Fact label="Cancelled by"><span>{i.cancelledByName ?? '—'}<span className="block text-xs font-normal text-muted">{fmtDateTime(i.cancelledAt)}</span></span></Fact>}
            <Fact label="Project">{i.projectName}</Fact>
            <Fact label="Issue date">{i.issueDate ? fmtDate(i.issueDate) : '—'}</Fact>
            <Fact label="Due date"><span className={i.dueDate && ['issued', 'partially_paid'].includes(i.status) && i.dueDate < todayYmd() ? 'text-bad' : ''}>{i.dueDate ? fmtDate(i.dueDate) : '—'}</span></Fact>
            <Fact label="Paid">{money(i.paidAmount)} of {money(i.totalAmount)}</Fact>
            <Fact label="Balance due">{money(bal)}</Fact>
          </div>
        </Card>
        {i.lines.some((l: any) => l.fromCost) && (
          <Card className="overflow-hidden"><div className="border-b px-4 py-3"><p className="text-sm font-semibold">How the price was built</p><p className="text-xs text-muted">Booked cost per unit, plus wastage {i.wastagePercent}%, overhead {i.overheadPercent}% and profit {i.profitPercent}%. Not shown on the printed invoice.</p></div>
            <table className="w-full text-sm"><thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2.5">Item</th><th className="px-4 py-2.5 text-right">Cost</th><th className="px-4 py-2.5 text-right">Wastage</th><th className="px-4 py-2.5 text-right">Overhead</th><th className="px-4 py-2.5 text-right">Profit</th><th className="px-4 py-2.5 text-right">Price / unit</th></tr></thead>
              <tbody className="divide-y">{i.lines.filter((l: any) => l.fromCost).map((l: any, k: number) => <tr key={k}><td className="px-4 py-2.5 font-medium">{l.description}</td><td className="px-4 py-2.5 text-right tabular">{money(l.costBase)}</td><td className="px-4 py-2.5 text-right tabular text-muted">{money(l.wastageAmount)}</td><td className="px-4 py-2.5 text-right tabular text-muted">{money(l.overheadAmount)}</td><td className="px-4 py-2.5 text-right tabular text-ok">{money(l.profitAmount)}</td><td className="px-4 py-2.5 text-right tabular font-semibold">{money(l.unitPrice)}</td></tr>)}</tbody></table></Card>
        )}
        {!!i.payments.length && (
          <Card className="overflow-hidden"><table className="w-full text-sm"><thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2.5">Paid on</th><th className="px-4 py-2.5">Method</th><th className="px-4 py-2.5">Reference</th><th className="px-4 py-2.5">Recorded by</th><th className="px-4 py-2.5 text-right">Amount</th></tr></thead>
            <tbody className="divide-y">{i.payments.map((x: any, k: number) => <tr key={k}><td className="px-4 py-2.5">{fmtDate(x.paidOn)}</td><td className="px-4 py-2.5">{titleCase(x.method)}</td><td className="px-4 py-2.5 text-muted">{x.reference ?? '—'}{x.notes ? ` · ${x.notes}` : ''}</td><td className="px-4 py-2.5 text-muted">{x.recordedByName ?? '—'}<span className="block text-xs">{fmtDateTime(x.recordedAt)}</span></td><td className="px-4 py-2.5 text-right tabular font-medium">{money(x.amount)}</td></tr>)}</tbody></table></Card>
        )}
        <Card className="p-5"><p className="mb-4 text-sm font-semibold">History</p><Timeline items={i.history} /></Card>
      </div>
      <Modal open={paying} onOpenChange={setPaying} size="sm" title="Record payment" description={`Balance ${money(bal)}`} footer={<><Button variant="ghost" onClick={() => setPaying(false)}>Cancel</Button><Button loading={pay.isPending} disabled={!(+p.amount > 0)} onClick={() => pay.mutate()}>Record</Button></>}>
        <div className="space-y-4"><Field label="Amount"><Input type="number" min="0" step="any" value={p.amount} onChange={(e) => setP({ ...p, amount: e.target.value })} /></Field>
          <Field label="Method"><Select value={p.method} onChange={(v) => setP({ ...p, method: v })} options={['cash', 'bank_transfer', 'upi', 'cheque', 'card', 'other'].map((m) => ({ value: m, label: titleCase(m) }))} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Date"><Input type="date" value={p.paidOn} onChange={(e) => setP({ ...p, paidOn: e.target.value })} /></Field><Field label="Reference"><Input value={p.reference} onChange={(e) => setP({ ...p, reference: e.target.value })} /></Field></div></div>
      </Modal>
    </>
  );
}
