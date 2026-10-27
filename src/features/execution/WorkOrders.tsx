import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Check, CheckCheck, FileSignature, FileText, Hammer, Paperclip, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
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
import { BOQ_KIND_LABEL, useExecVendors, useUpload, WO_LABEL, woNo } from './shared';

const TERMS: Array<[string, string, string]> = [
  ['payment', 'Payment terms', 'e.g. Running bills every 15 days, paid within 7 days of certification'],
  ['advance', 'Advance', 'e.g. 10% mobilisation advance, recovered from running bills'],
  ['penalty', 'Penalty / delay', 'e.g. 0.5% per week of delay, capped at 5%'],
  ['defectLiability', 'Defect liability', 'e.g. 12 months from completion'],
  ['materials', 'Materials', 'e.g. Cement and steel by the company; everything else by the contractor'],
  ['safety', 'Safety', 'e.g. PPE mandatory; contractor responsible for labour insurance'],
  ['termination', 'Termination', 'e.g. 7 days notice on non-performance'],
  ['other', 'Other terms', ''],
];

const useSites = () => useQuery({ queryKey: ['exec-sites', false], queryFn: () => api.get<any[]>('/execution/sites', { mine: false }), staleTime: 60_000 });

function WoForm({ wo, projectId: fixedProject, onClose }: { wo?: any; projectId?: string; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const sites = useSites();
  const vendors = useExecVendors();
  const [f, setF] = useState<any>({
    projectId: wo?.projectId ?? fixedProject ?? '', type: wo?.type ?? 'work', contractorId: wo?.contractorId ?? '', title: wo?.title ?? '', scope: wo?.scope ?? '', gstPercent: String(wo?.gstPercent ?? 18),
    startDate: wo?.startDate ?? '', endDate: wo?.endDate ?? '', terms: { ...(wo?.terms ?? {}) },
  });
  const blank = { boqLineId: '', description: '', unit: '', qty: '', rate: '' };
  const [lines, setLines] = useState<any[]>(wo?.lines?.map((l: any) => ({ boqLineId: l.boqLineId ?? '', description: l.description, unit: l.unit, qty: String(l.qty), rate: String(l.rate ?? '') })) ?? [blank]);
  const [files, setFiles] = useState<any[]>([]);
  const up = useUpload((x) => setFiles((fs) => [...fs, x]));
  const boq = useQuery({ queryKey: ['exec-boq', f.projectId], queryFn: () => api.get<any>(`/execution/sites/${f.projectId}/boq`), enabled: !!f.projectId });
  const boqLines = (boq.data?.version ? boq.data.lines : []).filter((l: any) => l.kind !== 'material');
  const set = (i: number, p: any) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const filled = lines.filter((l) => l.description || l.qty);
  const sub = filled.reduce((a, l) => a + (+l.qty || 0) * (+l.rate || 0), 0);
  const ok = !!f.projectId && !!f.contractorId && !!f.title.trim() && filled.length > 0 && filled.every((l) => l.description.trim() && l.unit.trim() && +l.qty > 0 && l.rate !== '' && +l.rate >= 0);
  const contractors = (vendors.data ?? []).filter((v) => v.active && (v.contractor || idOf(v) === f.contractorId));
  const m = useMutation({
    mutationFn: () => {
      const terms = Object.fromEntries(Object.entries(f.terms).filter(([, v]) => v !== '' && v !== undefined).map(([k, v]) => [k, k === 'retentionPercent' ? +(v as string) : v]));
      const body = { type: f.type, title: f.title, scope: f.scope || undefined, gstPercent: f.gstPercent === '' ? 0 : +f.gstPercent, startDate: f.startDate || undefined, endDate: f.endDate || undefined, terms, lines: filled.map((l) => ({ boqLineId: l.boqLineId || null, description: l.description, unit: l.unit, qty: +l.qty, rate: +l.rate })) };
      return wo ? api.patch(`/execution/work-orders/${wo.id}`, body) : api.post('/execution/work-orders', { ...body, projectId: f.projectId, contractorId: f.contractorId, attachments: files });
    },
    onSuccess: (r) => { toast.success(wo ? 'Saved - waiting for approval again' : 'Work order sent for approval'); qc.invalidateQueries({ queryKey: ['exec-wos'] }); qc.invalidateQueries({ queryKey: ['exec-wo'] }); onClose(); if (!wo) nav(`/execution/work-orders/${idOf(r)}`); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="xl" title={wo ? `Edit ${woNo(wo.number)}` : 'New work order'} description="Scope, quantities, prices and terms agreed with the contractor. Lines tied to a BOQ line cannot exceed what is left of it. An approver (not you) signs it off."
      footer={<><span className="mr-auto text-sm text-muted">{money(sub)} + GST {num(+f.gstPercent || 0)}% = <b className="text-fg">{money(sub * (1 + (+f.gstPercent || 0) / 100))}</b></span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!ok} onClick={() => m.mutate()}>{wo ? 'Save' : 'Send for approval'}</Button></>}>
      {up.input}
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project" required><Combobox disabled={!!wo || !!fixedProject} value={f.projectId} onChange={(v) => setF({ ...f, projectId: v })} options={(sites.data ?? []).map((s) => ({ value: s.projectId, label: s.name }))} placeholder="Choose project" /></Field>
          <Field label="Type"><Select value={f.type} onChange={(v) => setF({ ...f, type: v })} options={[{ value: 'work', label: 'Work (item rate / lump sum)' }, { value: 'labour', label: 'Labour supply' }]} /></Field>
          <Field label="Contractor" required hint={!contractors.length ? 'Mark a vendor as a contractor in Central store → Vendors' : undefined}><Select disabled={!!wo} value={f.contractorId} onChange={(v) => setF({ ...f, contractorId: v })} options={contractors.map((v) => ({ value: idOf(v), label: v.name }))} placeholder="Choose contractor" /></Field>
          <Field label="Title" required><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Brickwork, ground and first floor" /></Field>
          <Field label="Scope of work" className="sm:col-span-2"><Textarea rows={3} value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })} /></Field>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold">Lines</p>
          <div className="hidden grid-cols-[12rem_minmax(0,1fr)_5rem_6rem_7rem_auto] gap-2 px-1 text-xs font-medium text-muted sm:grid"><span>BOQ line</span><span>Description</span><span>Unit</span><span>Qty</span><span>Rate</span><span /></div>
          {lines.map((l, i) => {
            const bl = boqLines.find((b: any) => b.id === l.boqLineId);
            const left = bl ? bl.remaining + (wo?.lines?.filter((x: any) => x.boqLineId === bl.id).reduce((a: number, x: any) => a + x.qty, 0) ?? 0) : null;
            return (
              <div key={i} className="space-y-1">
                <div className="grid items-center gap-2 sm:grid-cols-[12rem_minmax(0,1fr)_5rem_6rem_7rem_auto]">
                  <Select allowEmpty emptyLabel="Not in BOQ" value={l.boqLineId} onChange={(v) => { const b = boqLines.find((x: any) => x.id === v); set(i, { boqLineId: v, ...(b ? { description: b.description, unit: b.unit } : {}) }); }} options={boqLines.map((b: any) => ({ value: b.id, label: b.description, hint: `${BOQ_KIND_LABEL[b.kind]} · ${num(b.remaining)} ${b.unit} left` }))} />
                  <Input placeholder="Description" value={l.description} onChange={(e) => set(i, { description: e.target.value })} />
                  <Input placeholder="Unit" value={l.unit} onChange={(e) => set(i, { unit: e.target.value })} />
                  <Input type="number" min="0" step="any" placeholder="Qty" value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} />
                  <Input type="number" min="0" step="any" placeholder="Rate" value={l.rate} onChange={(e) => set(i, { rate: e.target.value })} />
                  <Button variant="ghost" size="icon-sm" className="text-bad" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 /></Button>
                </div>
                {left !== null && <p className={`px-1 text-xs ${+l.qty > left + 1e-9 ? 'text-bad' : 'text-muted'}`}>{num(left)} {bl.unit} left in the BOQ{bl.rate !== undefined ? ` · BOQ rate ${money(bl.rate)}` : ''}</p>}
              </div>
            );
          })}
          <Button variant="outline" size="sm" onClick={() => setLines([...lines, blank])}><Plus />Add line</Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="GST %"><Input type="number" min="0" max="100" step="any" value={f.gstPercent} onChange={(e) => setF({ ...f, gstPercent: e.target.value })} /></Field>
          <Field label="Retention %"><Input type="number" min="0" max="100" step="any" value={f.terms.retentionPercent ?? ''} onChange={(e) => setF({ ...f, terms: { ...f.terms, retentionPercent: e.target.value } })} /></Field>
          <Field label="Start"><Input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
          <Field label="Finish"><Input type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">{TERMS.map(([k, label, ph]) => <Field key={k} label={label}><Textarea rows={2} placeholder={ph} value={f.terms[k] ?? ''} onChange={(e) => setF({ ...f, terms: { ...f.terms, [k]: e.target.value } })} /></Field>)}</div>
        {!wo && <div className="flex flex-wrap items-center gap-2">{files.map((x, i) => <Badge key={i}>{x.name}</Badge>)}<Button variant="outline" size="sm" loading={up.busy} onClick={up.pick}><Paperclip />Attach drawings / quote</Button></div>}
      </div>
    </Modal>
  );
}

export default function WorkOrdersPage() {
  const { can } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const sites = useSites();
  const [projectId, setProjectId] = useState(params.get('projectId') ?? '');
  const [status, setStatus] = useState('open');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['exec-wos', projectId, status, page], queryFn: () => api.get('/execution/work-orders', { projectId: projectId || undefined, status: status || undefined, page, limit: 25 }), placeholderData: (p) => p });
  const prices = data?.items?.[0]?.pricesVisible;
  return (
    <>
      <PageHeader title="Work orders" description="Contracts for work and labour: scope, prices and terms, approved before work starts. Work done is booked to the project's cost as it is recorded." actions={can('execution.wo_create') && <Button onClick={() => setCreating(true)}><Plus />New work order</Button>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="w-64"><Combobox clearable value={projectId} onChange={(v) => { setProjectId(v); setPage(1); }} options={(sites.data ?? []).map((s) => ({ value: s.projectId, label: s.name }))} placeholder="Every project" /></div>
        <div className="w-48"><Select allowEmpty emptyLabel="Any status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: 'open', label: 'Open' }, ...Object.entries(WO_LABEL).map(([value, label]) => ({ value, label }))]} /></div>
      </div>
      <DataTable loading={isLoading} data={data?.items} onRowClick={(w: any) => nav(`/execution/work-orders/${idOf(w)}`)} page={data && { page, limit: 25, total: data.total, onChange: setPage }} empty={{ icon: FileSignature, title: 'No work orders' }}
        columns={[
          { header: '#', accessorKey: 'number', cell: ({ getValue }: any) => <span className="font-mono font-semibold">{woNo(getValue())}</span> },
          { header: 'Work', accessorKey: 'title', cell: ({ row: { original: w } }: any) => <div><p className="font-medium">{w.title}</p><p className="text-xs text-muted">{w.projectName} · {w.type === 'labour' ? 'Labour' : 'Work'}</p></div> },
          { header: 'Contractor', accessorKey: 'contractorName' },
          ...(prices ? [
            { header: 'Value', accessorKey: 'totalAmount', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{money(getValue())}</span> },
            { header: 'Done', accessorKey: 'executedAmount', cell: ({ row: { original: w } }: any) => <div className="w-28"><Progress value={w.subtotal ? (w.executedAmount / w.subtotal) * 100 : 0} /><p className="mt-0.5 text-xs text-muted tabular">{money(w.executedAmount)}</p></div> },
          ] : []),
          { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} label={WO_LABEL[getValue()]} /> },
        ] as any} />
      {creating && <WoForm projectId={projectId || undefined} onClose={() => setCreating(false)} />}
    </>
  );
}

function ProgressModal({ wo, onClose }: { wo: any; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const lines = wo.lines.map((l: any) => ({ lineId: l.id, qty: +q[l.id] || 0 })).filter((l: any) => l.qty > 0);
  const bad = wo.lines.some((l: any) => (+q[l.id] || 0) > l.remainingQty + 1e-9);
  const m = useMutation({ mutationFn: () => api.post(`/execution/work-orders/${wo.id}/progress`, { lines, note: note || undefined }), onSuccess: () => { toast.success('Work recorded and booked to project cost'); qc.invalidateQueries({ queryKey: ['exec-wo'] }); qc.invalidateQueries({ queryKey: ['exec-wos'] }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="lg" title="Record work done" description="Quantity executed since the last entry (e.g. measured for a running bill)."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!lines.length || bad} onClick={() => m.mutate()}>Record</Button></>}>
      <div className="space-y-3">
        {wo.lines.map((l: any) => (
          <div key={l.id} className="grid grid-cols-[1fr_8rem] items-center gap-3"><div><p className="text-sm font-medium">{l.description}</p><p className="text-xs text-muted">{num(l.executedQty)} of {num(l.qty)} {l.unit} done · {num(l.remainingQty)} left</p></div>
            <Input type="number" min="0" step="any" disabled={l.remainingQty <= 1e-9} value={q[l.id] ?? ''} onChange={(e) => setQ({ ...q, [l.id]: e.target.value })} /></div>
        ))}
        <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. RA bill 3, measured on site" /></Field>
      </div>
    </Modal>
  );
}

export function WorkOrderDetail() {
  const { id } = useParams();
  const { can, me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: w, isLoading } = useQuery({ queryKey: ['exec-wo', id], queryFn: () => api.get(`/execution/work-orders/${id}`) });
  const [editing, setEditing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [reason, setReason] = useState<'reject' | 'cancel' | 'complete' | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['exec-wo'] }); qc.invalidateQueries({ queryKey: ['exec-wos'] }); };
  const act = useMutation({ mutationFn: ({ path, body }: any) => api.post(path, body), onSuccess: () => { toast.success('Done'); refresh(); }, onError: (e) => toast.error(e) });
  const up = useUpload((f) => act.mutate({ path: `/execution/work-orders/${id}/attachments`, body: f }));
  if (isLoading || !w) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
  const mine = w.createdBy === me?.user.id;
  const prices = w.pricesVisible;
  const nothingDone = w.lines.every((l: any) => !l.executedQty);
  return (
    <>
      {up.input}
      <PageHeader back={<Link to="/execution/work-orders" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Work orders</Link>}
        title={<span className="flex items-center gap-3">{woNo(w.number)}<StatusBadge status={w.status} label={WO_LABEL[w.status]} /></span>} description={`${w.title} · ${w.contractorName} · ${w.projectName}`}
        actions={<>
          {w.status === 'pending_approval' && can('execution.wo_approve') && !mine && <><Button variant="outline" className="text-bad" onClick={() => setReason('reject')}><X />Reject</Button><Button loading={act.isPending} onClick={() => act.mutate({ path: `/execution/work-orders/${id}/decision`, body: { approve: true } })}><Check />Approve</Button></>}
          {['pending_approval', 'rejected'].includes(w.status) && mine && <Button variant="outline" onClick={() => setEditing(true)}><Pencil />Edit</Button>}
          {w.status === 'approved' && can('execution.wo_progress', 'execution.wo_create') && <Button onClick={() => setRecording(true)}><Hammer />Record work done</Button>}
          {w.status === 'approved' && can('execution.wo_create', 'execution.wo_approve') && <Button variant="outline" onClick={() => setReason('complete')}><CheckCheck />Close</Button>}
          {can('execution.wo_create', 'execution.wo_approve') && <Button variant="outline" loading={up.busy} onClick={up.pick}><Paperclip />Attach</Button>}
          {['pending_approval', 'rejected', 'approved'].includes(w.status) && nothingDone && (mine || can('execution.wo_approve')) && <Button variant="ghost" className="text-bad" onClick={() => setReason('cancel')}><Ban />Cancel</Button>}
        </>} />
      <Card className="mb-5 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Project"><Link className="text-brand hover:underline" to={`/execution/sites/${w.projectId}`}>{w.projectName}</Link></Fact>
        <Fact label="Type">{w.type === 'labour' ? 'Labour supply' : 'Work'}</Fact>
        <Fact label="Contractor">{w.contractorName}</Fact>
        <Fact label="Period">{w.startDate ? fmtDate(w.startDate) : '—'} → {w.endDate ? fmtDate(w.endDate) : '—'}</Fact>
        <Fact label="Written by">{w.createdByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(w.createdAt)}</span></Fact>
        <Fact label="Approved by">{w.approvedByName ?? '—'}{w.approvedAt && <span className="block text-xs font-normal text-muted">{fmtDateTime(w.approvedAt)}</span>}</Fact>
        {prices && <Fact label="Value">{money(w.subtotal)} + GST {num(w.gstPercent)}% = <b>{money(w.totalAmount)}</b></Fact>}
        {prices && <Fact label="Work done">{money(w.executedAmount)}</Fact>}
        {w.rejectionReason && <Fact label="Rejected">{w.rejectionReason}</Fact>}
      </Card>
      {w.scope && <Card className="mb-5 p-5"><p className="mb-1 text-sm font-semibold">Scope</p><p className="whitespace-pre-wrap text-sm text-muted">{w.scope}</p></Card>}
      <DataTable data={w.lines} empty={{ title: 'No lines' }}
        columns={[
          { header: 'Line', accessorKey: 'description', cell: ({ row: { original: l } }: any) => <div><p className="font-medium">{l.description}</p>{!l.boqLineId && <p className="text-xs text-warn">Not tied to a BOQ line</p>}</div> },
          { header: 'Qty', accessorKey: 'qty', meta: { className: 'text-right' }, cell: ({ row: { original: l } }: any) => <span className="tabular">{num(l.qty)} <span className="text-xs text-muted">{l.unit}</span></span> },
          ...(prices ? [
            { header: 'Rate', accessorKey: 'rate', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{money(getValue())}</span> },
            { header: 'Amount', accessorKey: 'amount', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{money(getValue())}</span> },
          ] : []),
          { header: 'Done', accessorKey: 'executedQty', cell: ({ row: { original: l } }: any) => <div className="w-32"><Progress value={(l.executedQty / l.qty) * 100} /><p className="mt-1 text-xs text-muted tabular">{num(l.executedQty)} done · {num(l.remainingQty)} left</p></div> },
        ] as any} />
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="space-y-3 p-5"><p className="text-sm font-semibold">Terms</p>
          {w.terms?.retentionPercent !== undefined && <Fact label="Retention">{num(w.terms.retentionPercent)}%</Fact>}
          {TERMS.filter(([k]) => w.terms?.[k]).map(([k, label]) => <Fact key={k} label={label}><span className="whitespace-pre-wrap">{w.terms[k]}</span></Fact>)}
          {!Object.keys(w.terms ?? {}).length && <p className="text-sm text-muted">No terms written.</p>}
          {!!w.attachments?.length && <div className="space-y-1 border-t pt-3"><p className="text-xs font-medium text-muted">Attachments</p>{w.attachments.map((a: any, i: number) => <a key={i} className="flex items-center gap-1.5 text-sm text-brand hover:underline" target="_blank" rel="noreferrer" href={fileUrl(a.key)}><FileText className="h-3.5 w-3.5" />{a.name}</a>)}</div>}
        </Card>
        <Card className="p-5"><p className="mb-4 text-sm font-semibold">History</p><Timeline items={w.history} /></Card>
      </div>
      {editing && <WoForm wo={w} onClose={() => setEditing(false)} />}
      {recording && <ProgressModal wo={w} onClose={() => setRecording(false)} />}
      {reason && <ReasonModal destructive={reason !== 'complete'} label={reason === 'complete' ? 'Note' : 'Reason'} title={{ reject: `Reject ${woNo(w.number)}`, cancel: `Cancel ${woNo(w.number)}`, complete: `Close ${woNo(w.number)}` }[reason]}
        description={reason === 'complete' ? 'No more work will be recorded; what is left is no longer committed cost.' : undefined} action={{ reject: 'Reject', cancel: 'Cancel work order', complete: 'Close' }[reason]}
        onSubmit={(r) => api.post(`/execution/work-orders/${id}/${reason === 'reject' ? 'decision' : reason}`, reason === 'reject' ? { approve: false, reason: r || undefined } : { reason: r || undefined }).then(refresh)} onClose={() => setReason(null)} />}
    </>
  );
}
