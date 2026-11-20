import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, HandHelping, Search, Undo2, Wrench, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal, Sheet } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { PageHeader, Skeleton, Stat } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { Fact, Timeline } from '@/components/Timeline';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime, money, num } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { usePeople, usePlants, useProjects } from '@/lib/queries';
import { useToast } from '@/lib/toast';

const STATUS: Record<string, { label: string; tone: 'info' | 'warn' | 'ok' | 'bad' }> = {
  out: { label: 'Out', tone: 'info' }, partially_returned: { label: 'Partly back', tone: 'warn' }, returned: { label: 'Returned', tone: 'ok' }, closed: { label: 'Closed (lost)', tone: 'bad' },
};
const CONDITION: Record<string, string> = { good: 'Good', damaged: 'Damaged', lost: 'Lost' };

export const ToolStatus = ({ t }: { t: any }) => (
  <span className="flex flex-wrap items-center gap-1"><Badge tone={STATUS[t.status]?.tone ?? 'neutral'} dot>{STATUS[t.status]?.label ?? t.status}</Badge>{t.overdue && <Badge tone="bad"><AlertTriangle className="h-3 w-3" />Overdue</Badge>}</span>
);

/** Tools used on a project / deliverable: shown on their own - never part of its cost. */
export function ToolsUsed({ rows, showDeliverable }: { rows: any[]; showDeliverable?: boolean }) {
  if (!rows?.length) return null;
  const out = rows.reduce((a, t) => a + t.outValue, 0);
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div><p className="text-sm font-semibold">Tools used</p><p className="text-xs text-muted">Issued to people and returned to the store - not part of the cost above.</p></div>
        {out > 0 && <span className="text-xs text-muted">still out: <b className="tabular text-fg">{money(out)}</b></span>}
      </div>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2">Tool</th>{showDeliverable && <th className="px-4 py-2">Deliverable</th>}<th className="px-4 py-2">With</th><th className="px-4 py-2 text-right">Issued</th><th className="px-4 py-2 text-right">Back</th><th className="px-4 py-2 text-right">Lost</th><th className="px-4 py-2 text-right">Out</th><th className="px-4 py-2">Status</th></tr></thead>
        <tbody className="divide-y">{rows.map((t) => <tr key={t.id}><td className="px-4 py-2"><span className="font-medium">{t.name}</span><span className="block text-xs text-muted">#{t.number} · {fmtDate(t.issuedAt)}</span></td>{showDeliverable && <td className="px-4 py-2 text-muted">{t.deliverableName ?? '—'}</td>}<td className="px-4 py-2">{t.issuedTo ?? '—'}</td><td className="px-4 py-2 text-right tabular">{num(t.qty)} {t.unit}</td><td className="px-4 py-2 text-right tabular">{num(t.returnedQty)}</td><td className="px-4 py-2 text-right tabular">{t.lostQty ? <span className="text-bad">{num(t.lostQty)}</span> : '—'}</td><td className="px-4 py-2 text-right tabular font-medium">{num(t.outQty)}</td><td className="px-4 py-2"><ToolStatus t={{ ...t, overdue: t.outQty > 0 && t.expectedReturn && t.expectedReturn < new Date().toISOString().slice(0, 10) }} /></td></tr>)}</tbody></table></div>
    </div>
  );
}

function ToolPicker({ value, onChange }: { value: string; onChange: (id: string, item?: any) => void }) {
  const [s, setS] = useState('');
  const dq = useDebounced(s, 250);
  const { data, isFetching } = useQuery({ queryKey: ['tool-search', dq], queryFn: () => api.get('/inventory/stock', { q: dq, kind: 'tools', limit: 30 }), staleTime: 15_000 });
  const items: any[] = data?.items ?? [];
  return <Combobox value={value} onChange={(v) => onChange(v, items.find((i) => i.id === v))} onSearch={setS} loading={isFetching} placeholder="Find a tool…" emptyText="No tools - mark an item as a tool in the catalog"
    options={items.map((i) => ({ value: i.id, label: i.name, hint: `${num(i.qty)} ${i.unit} on the shelf` }))} />;
}

function IssueModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const blank = { itemId: '', item: null as any, qty: '1', issuedToId: '', projectId: '', deliverableId: '', storeId: '', expectedReturn: '', note: '' };
  const [f, setF] = useState(blank);
  useEffect(() => { if (open) setF(blank); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const { options: people } = usePeople();
  const { options: projects } = useProjects(open);
  const { storeOptions } = usePlants(open);
  const dels = useQuery({ queryKey: ['deliverables', f.projectId], queryFn: () => api.get(`/projects/${f.projectId}/deliverables`), enabled: open && !!f.projectId });
  const delOptions = (dels.data?.deliverables ?? []).map((d: any) => ({ value: d.id, label: d.name }));
  const store = f.item?.locations?.find((l: any) => l.locationId === f.storeId);
  const onShelf = f.storeId ? store?.qty ?? 0 : f.item?.qty;
  const m = useMutation({
    mutationFn: () => api.post('/inventory/tools/issues', { itemId: f.itemId, qty: +f.qty, issuedToId: f.issuedToId, storeId: f.storeId || undefined, projectId: f.projectId || undefined, deliverableId: f.deliverableId || undefined, expectedReturn: f.expectedReturn || undefined, note: f.note.trim() || undefined }),
    onSuccess: () => { toast.success('Tool issued'); qc.invalidateQueries({ queryKey: ['tools'] }); qc.invalidateQueries({ queryKey: ['stock'] }); onClose(); },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Issue a tool" description="The tool leaves the store for the person and comes back later. It is never part of a project's or deliverable's cost." size="lg"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.itemId || !(+f.qty > 0) || !f.issuedToId} onClick={() => m.mutate()}><HandHelping />Issue</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tool" required className="sm:col-span-2"><ToolPicker value={f.itemId} onChange={(id, item) => setF({ ...f, itemId: id, item })} /></Field>
        <Field label="Quantity" required hint={f.item ? `${num(onShelf ?? 0)} ${f.item.unit} on the shelf${f.storeId ? ' here' : ''}` : undefined}><Input type="number" min="0" step="any" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field>
        <Field label="Issued to" required><Combobox value={f.issuedToId} onChange={(v) => setF({ ...f, issuedToId: v })} options={people} placeholder="Choose a person" /></Field>
        <Field label="From store" hint="Default: the plant's primary store"><Select allowEmpty emptyLabel="Primary store" value={f.storeId} onChange={(v) => setF({ ...f, storeId: v })} options={storeOptions} /></Field>
        <Field label="Return by"><Input type="date" value={f.expectedReturn} onChange={(e) => setF({ ...f, expectedReturn: e.target.value })} /></Field>
        <Field label="For project" hint="Optional - only to see where tools are"><Combobox clearable value={f.projectId} onChange={(v) => setF({ ...f, projectId: v, deliverableId: '' })} options={projects} placeholder="Any / none" /></Field>
        <Field label="Deliverable"><Combobox clearable value={f.deliverableId} onChange={(v) => setF({ ...f, deliverableId: v })} options={delOptions} disabled={!f.projectId} placeholder={f.projectId ? 'Any / none' : 'Choose a project first'} /></Field>
        <Field label="Note" className="sm:col-span-2"><Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function ReturnModal({ t, onClose }: { t: any | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [qty, setQty] = useState('');
  const [condition, setCondition] = useState<'good' | 'damaged' | 'lost'>('good');
  const [note, setNote] = useState('');
  useEffect(() => { if (t) { setQty(String(t.outQty)); setCondition('good'); setNote(''); } }, [t]);
  const m = useMutation({
    mutationFn: () => api.post(`/inventory/tools/issues/${t.id}/return`, { qty: +qty, condition, note: note.trim() || undefined }),
    onSuccess: () => { toast.success(condition === 'lost' ? 'Recorded as lost' : 'Taken back into the store'); ['tools', 'tool', 'stock'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); onClose(); },
    onError: (e) => toast.error(e),
  });
  const over = t && +qty > t.outQty + 1e-9;
  return (
    <Modal open={!!t} onOpenChange={(o) => !o && onClose()} title="Take back" description={t ? `${t.itemName}: ${num(t.outQty)} ${t.unit} still with ${t.issuedToName} (issue #${t.number}).` : undefined}
      footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button loading={m.isPending} disabled={!(+qty > 0) || over || (condition === 'lost' && !note.trim())} onClick={() => m.mutate()}>{condition === 'lost' ? 'Record lost' : 'Take back'}</Button></>}>
      {t && <div className="space-y-4 text-sm">
        <Field label="Quantity" hint={over ? `At most ${num(t.outQty)}` : 'Any part of what is out'}><Input type="number" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        <div className="grid gap-2" role="radiogroup" aria-label="Condition">
          {([['good', CheckCircle2, 'Good', 'Back on the shelf.'], ['damaged', AlertTriangle, 'Damaged', 'Back in the store, noted as damaged - repair or adjust it out later.'], ['lost', XCircle, 'Lost', 'Not coming back. Written off at the issue cost; still not charged to the project.']] as const).map(([c, I, title, help]) => (
            <button key={c} type="button" role="radio" aria-checked={condition === c} onClick={() => setCondition(c)} className={`flex gap-3 rounded-lg border p-3 text-left transition-colors ${condition === c ? 'border-brand/40 bg-brand-soft/30' : 'hover:bg-surface-2'}`}>
              <I className={`mt-0.5 h-4 w-4 shrink-0 ${condition === c ? 'text-brand' : 'text-muted'}`} /><span><span className="block font-medium">{title}</span><span className="text-muted">{help}</span></span>
            </button>
          ))}
        </div>
        <Field label="Note" hint={condition === 'lost' ? 'Required: what happened' : undefined}><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>}
    </Modal>
  );
}

function IssueSheet({ id, onClose, onReturn, canTake }: { id: string | null; onClose: () => void; onReturn: (t: any) => void; canTake: boolean }) {
  const { data: t } = useQuery({ queryKey: ['tool', id], queryFn: () => api.get(`/inventory/tools/issues/${id}`), enabled: !!id });
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()} title={t ? `${t.itemName} · issue #${t.number}` : 'Tool issue'} description={t ? `${num(t.qty)} ${t.unit} to ${t.issuedToName}` : undefined}
      footer={t && canTake && t.outQty > 0 ? <Button onClick={() => onReturn(t)}><Undo2 />Take back</Button> : undefined}>
      {!t ? <div className="p-5"><Skeleton className="h-40" /></div> : (
        <div className="space-y-6 p-5">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4">
            <Fact label="Status"><ToolStatus t={t} /></Fact>
            <Fact label="Still out">{num(t.outQty)} {t.unit}<span className="block text-xs font-normal text-muted">{money(t.outValue)}</span></Fact>
            <Fact label="Issued">{fmtDateTime(t.createdAt)}<span className="block text-xs font-normal text-muted">by {t.issuedByName ?? '—'} from {t.storeName}</span></Fact>
            <Fact label="Return by">{t.expectedReturn ? fmtDate(t.expectedReturn) : '—'}</Fact>
            <Fact label="For">{t.deliverableName ?? t.projectName ?? <span className="font-normal text-muted">—</span>}{t.deliverableName && t.projectName && <span className="block text-xs font-normal text-muted">{t.projectName}</span>}</Fact>
            <Fact label="Back / lost">{num(t.returnedQty)} / {num(t.lostQty)}<span className="block text-xs font-normal text-muted">at {money(t.unitCost)} each</span></Fact>
          </div>
          {t.note && <p className="text-sm text-muted">{t.note}</p>}
          {t.returns?.length > 0 && <div><p className="mb-2 text-sm font-semibold">Taken back</p><ul className="divide-y rounded-xl border text-sm">{t.returns.map((r: any) => <li key={r.id} className="flex items-start justify-between gap-3 px-4 py-2"><span><span className="font-medium">{num(r.qty)} {t.unit}</span> · {CONDITION[r.condition]}{r.note && <span className="block text-xs text-muted">{r.note}</span>}</span><span className="text-right text-xs text-muted">{r.receivedByName ?? '—'}<span className="block">{fmtDateTime(r.at)}</span></span></li>)}</ul></div>}
          <div><p className="mb-3 text-sm font-semibold">History</p><Timeline items={t.history} /></div>
        </div>
      )}
    </Sheet>
  );
}

export default function ToolsPage() {
  const { can } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [status, setStatus] = useState('out');
  const [mine, setMine] = useState(false);
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [page, setPage] = useState(1);
  const [issuing, setIssuing] = useState(false);
  const [taking, setTaking] = useState<any | null>(null);
  const canIssue = can('inventory.issue', 'inventory.store_manager');
  const { data, isLoading } = useQuery({ queryKey: ['tools', status, mine, dq, page], queryFn: () => api.get('/inventory/tools/issues', { status, mine: mine || undefined, q: dq || undefined, page, limit: 30 }), placeholderData: (p) => p });
  const outNow = useQuery({ queryKey: ['tools', 'summary', mine], queryFn: () => api.get('/inventory/tools/issues', { status: 'out', mine: mine || undefined, limit: 200 }) });
  const overdue = (outNow.data?.items ?? []).filter((t: any) => t.overdue).length;
  const sel = sp.get('issue');
  const cols = [
    { header: 'Tool', accessorKey: 'itemName', cell: ({ row: { original: t } }: any) => <div><p className="font-medium">{t.itemName}</p><p className="text-xs text-muted">#{t.number} · {t.storeName}</p></div> },
    { header: 'With', accessorKey: 'issuedToName' },
    { header: 'For', id: 'for', enableSorting: false, cell: ({ row: { original: t } }: any) => t.deliverableName || t.projectName ? <div><p>{t.deliverableName ?? t.projectName}</p>{t.deliverableName && <p className="text-xs text-muted">{t.projectName}</p>}</div> : <span className="text-muted">—</span> },
    { header: 'Out', accessorKey: 'outQty', meta: { className: 'text-right' }, cell: ({ row: { original: t } }: any) => <span className="tabular"><b>{num(t.outQty)}</b><span className="text-muted"> / {num(t.qty)} {t.unit}</span></span> },
    { header: 'Issued', accessorKey: 'createdAt', cell: ({ row: { original: t } }: any) => <div className="text-sm">{fmtDate(t.createdAt)}{t.expectedReturn && <p className="text-xs text-muted">return by {fmtDate(t.expectedReturn)}</p>}</div> },
    { header: 'Status', accessorKey: 'status', cell: ({ row: { original: t } }: any) => <ToolStatus t={t} /> },
    { header: '', id: 'act', enableSorting: false, cell: ({ row: { original: t } }: any) => canIssue && t.outQty > 0 ? <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setTaking(t); }}><Undo2 />Take back</Button> : null },
  ];
  return (
    <>
      <PageHeader title="Tools" description="Returnable tools issued to people and taken back. Bought on purchase orders like any item; never part of a project's cost." actions={canIssue && <Button onClick={() => setIssuing(true)}><HandHelping />Issue tool</Button>} />
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Stat label="Out with people" value={outNow.data ? money(outNow.data.totals.outValue, { compact: true }) : '–'} hint={outNow.data ? `${outNow.data.total} issue${outNow.data.total === 1 ? '' : 's'} open` : undefined} icon={Wrench} tone="info" />
        <Stat label="Overdue" value={outNow.data ? String(overdue) : '–'} tone={overdue ? 'bad' : 'ok'} icon={AlertTriangle} />
        <Stat label="Lost (shown)" value={data ? money(data.totals.lostValue, { compact: true }) : '–'} hint="in the current view" tone={data?.totals.lostValue ? 'warn' : 'brand'} />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-[14rem] flex-1 sm:max-w-xs"><Input leading={<Search />} placeholder="Search tool, person, project…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        <div className="w-44"><Select value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: 'out', label: 'Still out' }, { value: 'done', label: 'Returned / closed' }, { value: 'all', label: 'All' }]} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mine} onChange={(e) => { setMine(e.target.checked); setPage(1); }} />Issued to me</label>
      </div>
      <DataTable columns={cols as any} data={data?.items} loading={isLoading} onRowClick={(t: any) => setSp({ issue: t.id })} page={data && { page, limit: 30, total: data.total, onChange: setPage }}
        empty={{ icon: Wrench, title: status === 'out' ? 'No tools out' : 'No tool issues', description: 'Mark items as tools in the catalog, buy them on a purchase order, then issue them here.' }} />
      <IssueModal open={issuing} onClose={() => setIssuing(false)} />
      <ReturnModal t={taking} onClose={() => setTaking(null)} />
      <IssueSheet id={sel} onClose={() => setSp({})} onReturn={(t) => setTaking(t)} canTake={canIssue} />
    </>
  );
}
