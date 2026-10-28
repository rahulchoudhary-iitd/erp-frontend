import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BookmarkPlus, Check, Download, FilePlus2, LayoutTemplate, Pencil, Plus, Send, Trash2, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { EmptyState, Progress, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { Fact, Timeline } from '@/components/Timeline';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { downloadCsv, readTable, toObjects } from '@/lib/csv';
import { fmtDateTime, money, num } from '@/lib/format';
import { useToast } from '@/lib/toast';
import { ReasonModal } from './Requests';
import { BOQ_KIND_LABEL, changeNo, ExecItemPicker, useExecItems } from './shared';

const KINDS = Object.entries(BOQ_KIND_LABEL).map(([value, label]) => ({ value, label }));
const blank = () => ({ key: Math.random(), kind: 'material', itemId: '', description: '', unit: '', qty: '', rate: '' });
const BOQ_STATUS: Record<string, string> = { draft: 'Draft', submitted: 'Awaiting approval', approved: 'Approved', rejected: 'Sent back' };
const BOQ_TONE: Record<string, string> = { draft: 'draft', submitted: 'pending_approval', approved: 'approved', rejected: 'rejected' };

/** One editable BOQ row: a catalog item for material, a description and unit for anything else. */
function LineEditor({ l, set, onRemove, lockKind }: { l: any; set: (p: any) => void; onRemove?: () => void; lockKind?: boolean }) {
  const material = l.kind === 'material';
  return (
    <div className="grid items-center gap-2 sm:grid-cols-[8rem_minmax(0,1fr)_5rem_6rem_7rem_auto]">
      <Select disabled={lockKind} value={l.kind} onChange={(v) => set({ kind: v, itemId: '', unit: '' })} options={KINDS} />
      {material ? <ExecItemPicker value={l.itemId} onChange={(id, it) => set({ itemId: id, unit: it?.unit ?? '', description: it?.name ?? '' })} /> : <Input placeholder="Description" value={l.description} onChange={(e) => set({ description: e.target.value })} />}
      <Input placeholder="Unit" disabled={material} value={l.unit} onChange={(e) => set({ unit: e.target.value })} />
      <Input type="number" min="0" step="any" placeholder="Qty" value={l.qty} onChange={(e) => set({ qty: e.target.value })} />
      <Input type="number" min="0" step="any" placeholder="Rate" value={l.rate} onChange={(e) => set({ rate: e.target.value })} />
      {onRemove ? <Button variant="ghost" size="icon-sm" className="text-bad" onClick={onRemove}><Trash2 /></Button> : <span />}
    </div>
  );
}
const lineOk = (l: any) => +l.qty > 0 && l.rate !== '' && +l.rate >= 0 && (l.kind === 'material' ? !!l.itemId : !!l.description.trim() && !!l.unit.trim());
const toDto = (l: any) => ({ kind: l.kind, itemId: l.kind === 'material' ? l.itemId : null, description: l.description || undefined, unit: l.kind === 'material' ? undefined : l.unit, qty: +l.qty, rate: +l.rate });

const DEMO = [['Kind', 'Item / description', 'Unit', 'Qty', 'Rate'], ['material', 'Cement 50kg bag', '', '1200', '380'], ['labour', 'Masonry labour', 'day', '300', '750'], ['work', 'Waterproofing of terrace', 'sqft', '4200', '45']];

/** Pick a saved BOQ template and put its lines (quantities scaled) into the draft. */
function TemplatePicker({ onApply, onClose }: { onApply: (lines: any[], skipped: string[]) => void; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['exec-boq-templates'], queryFn: () => api.get<any[]>('/execution/boq-templates') });
  const [id, setId] = useState('');
  const [scale, setScale] = useState('100');
  const apply = useMutation({
    mutationFn: () => api.get<any>(`/execution/boq-templates/${id}`),
    onSuccess: (t) => { const k = (+scale || 100) / 100; onApply(t.lines.map((l: any) => ({ ...l, qty: Math.round(l.qty * k * 10000) / 10000 })), t.skipped); onClose(); },
    onError: (e) => toast.error(e),
  });
  const del = useMutation({
    mutationFn: () => api.del(`/execution/boq-templates/${id}`),
    onSuccess: () => { toast.success('Template deleted'); setId(''); qc.invalidateQueries({ queryKey: ['exec-boq-templates'] }); }, onError: (e) => toast.error(e),
  });
  const t = (data ?? []).find((x) => x.id === id);
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Start from a template" description="The template's lines are added to this draft. Material lines whose item is already in the draft are skipped."
      footer={<><Button variant="ghost" className="mr-auto text-bad" disabled={!id} loading={del.isPending} onClick={() => confirm(`Delete the template "${t?.name}"?`) && del.mutate()}><Trash2 />Delete</Button><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!id || !(+scale > 0)} loading={apply.isPending} onClick={() => apply.mutate()}>Use template</Button></>}>
      {isLoading ? <Skeleton className="h-24" /> : !data?.length ? <p className="text-sm text-muted">No templates yet. Open a site's BOQ and choose "Save as template".</p> : (
        <div className="space-y-4">
          <Field label="Template"><Select value={id} onChange={setId} options={data.map((x) => ({ value: x.id, label: `${x.name} · ${x.lineCount} lines` }))} placeholder="Choose a template" /></Field>
          {t && <p className="text-sm text-muted">{t.description ? `${t.description} · ` : ''}{t.sourceProjectName ? `From ${t.sourceProjectName} · ` : ''}{money(t.totalAmount)} at 100%</p>}
          <Field label="Scale quantities to %" hint="100 keeps them as saved; 150 makes everything one and a half times"><Input type="number" min="1" step="any" value={scale} onChange={(e) => setScale(e.target.value)} /></Field>
        </div>
      )}
    </Modal>
  );
}

function SaveTemplate({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const m = useMutation({
    mutationFn: () => api.post('/execution/boq-templates', { name: name.trim(), description: description.trim() || undefined, projectId }),
    onSuccess: () => { toast.success('Template saved'); qc.invalidateQueries({ queryKey: ['exec-boq-templates'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Save as template" description="Keeps this BOQ's lines, quantities and rates so another site can start from them."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!name.trim()} onClick={() => m.mutate()}>Save template</Button></>}>
      <div className="space-y-4">
        <Field label="Name" required><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. 2BHK interior" /></Field>
        <Field label="Description"><Input value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function BoqEditor({ projectId, boq, onClose }: { projectId: string; boq: any | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const items = useExecItems();
  const fileRef = useRef<HTMLInputElement>(null);
  const [lines, setLines] = useState<any[]>(boq?.lines?.length ? boq.lines.map((l: any) => ({ key: l.id, kind: l.kind, itemId: l.itemId ?? '', description: l.description, unit: l.unit, qty: String(l.qty), rate: String(l.rate ?? '') })) : [blank()]);
  const [flag, setFlag] = useState('');
  const [picking, setPicking] = useState(false);
  const set = (i: number, p: any) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const filled = lines.filter((l) => l.itemId || l.description || l.qty);
  const dupe = new Set(filled.filter((l) => l.kind === 'material').map((l) => l.itemId)).size !== filled.filter((l) => l.kind === 'material').length;
  const total = filled.reduce((a, l) => a + (+l.qty || 0) * (+l.rate || 0), 0);
  const m = useMutation({
    mutationFn: () => api.put(`/execution/sites/${projectId}/boq`, { lines: filled.map(toDto), flagPercent: flag === '' ? undefined : +flag }),
    onSuccess: () => { toast.success('BOQ saved as draft'); qc.invalidateQueries({ queryKey: ['exec-boq'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  const fromTemplate = (add: any[], skipped: string[]) => {
    const have = new Set(filled.filter((l) => l.kind === 'material').map((l) => l.itemId));
    const fresh = add.filter((l) => l.kind !== 'material' || !have.has(l.itemId));
    setLines([...filled, ...fresh.map((l) => ({ ...blank(), kind: l.kind, itemId: l.itemId ?? '', description: l.description, unit: l.unit, qty: String(l.qty), rate: String(l.rate) }))]);
    const notes = [fresh.length < add.length && `${add.length - fresh.length} already in the draft`, skipped.length && `no longer in the catalog: ${skipped.slice(0, 5).join(', ')}${skipped.length > 5 ? '…' : ''}`].filter(Boolean);
    if (notes.length) toast.error(`Skipped - ${notes.join('; ')}`);
  };
  const importFile = async (file?: File) => {
    if (!file) return;
    try {
      const rows = toObjects(await readTable(file), { kind: ['kind', 'type'], name: ['item / description', 'item', 'description', 'name'], unit: ['unit', 'uom'], qty: ['qty', 'quantity'], rate: ['rate', 'price'] });
      const byName = new Map((items.data ?? []).map((i) => [i.name.toLowerCase(), i]));
      const missing: string[] = [];
      const next = rows.filter((r) => r.name).map((r) => {
        const kind = BOQ_KIND_LABEL[(r.kind || 'material').toLowerCase()] ? (r.kind || 'material').toLowerCase() : 'other';
        const it = kind === 'material' ? byName.get(r.name.toLowerCase()) : undefined;
        if (kind === 'material' && !it) missing.push(r.name);
        return { ...blank(), kind, itemId: it?.id ?? '', description: it?.name ?? r.name, unit: it?.unit ?? r.unit ?? '', qty: r.qty ?? '', rate: r.rate ?? '' };
      });
      setLines([...filled, ...next]);
      if (missing.length) toast.error(`Not in the item catalog: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}. Add them to the store first.`);
    } catch (e) { toast.error(e); }
  };
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="xl" title={boq ? 'Edit BOQ' : 'Prepare BOQ'} description="Every cost of executing the project, item by item. Material lines use catalog items and limit what the site can request; other lines limit work orders."
      footer={<><span className="mr-auto text-sm text-muted">Total <b className="text-fg">{money(total)}</b></span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!filled.length || !filled.every(lineOk) || dupe} onClick={() => m.mutate()}>Save draft</Button></>}>
      <input ref={fileRef} hidden type="file" accept=".csv,.xlsx,.xls" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Flag at % of BOQ" hint={boq ? `Now ${num(boq.flagPercent)}% - leave empty to keep it` : 'Empty uses the company setting'} className="w-56"><Input type="number" min="1" max="1000" value={flag} onChange={(e) => setFlag(e.target.value)} /></Field>
          <div className="ml-auto flex gap-2"><Button variant="outline" onClick={() => setPicking(true)}><LayoutTemplate />Template</Button><Button variant="ghost" onClick={() => downloadCsv('boq-demo.csv', DEMO)}><Download />Demo file</Button><Button variant="outline" onClick={() => fileRef.current?.click()}><Upload />Import</Button></div>
        </div>
        <div className="hidden grid-cols-[8rem_minmax(0,1fr)_5rem_6rem_7rem_auto] gap-2 px-1 text-xs font-medium text-muted sm:grid"><span>Kind</span><span>Item / description</span><span>Unit</span><span>Qty</span><span>Rate</span><span /></div>
        <div className="space-y-2">{lines.map((l, i) => <LineEditor key={l.key} l={l} set={(p) => set(i, p)} onRemove={lines.length > 1 ? () => setLines(lines.filter((_, j) => j !== i)) : undefined} />)}</div>
        {dupe && <p className="text-sm text-bad">Each item can appear only once.</p>}
        {picking && <TemplatePicker onApply={fromTemplate} onClose={() => setPicking(false)} />}
        <Button variant="outline" size="sm" onClick={() => setLines([...lines, blank()])}><Plus />Add line</Button>
      </div>
    </Modal>
  );
}

function ChangeEditor({ projectId, boq, onClose }: { projectId: string; boq: any; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [cur, setCur] = useState<Record<string, { qty: string; rate: string; remove: boolean }>>(Object.fromEntries(boq.lines.map((l: any) => [l.id, { qty: String(l.qty), rate: String(l.rate ?? ''), remove: false }])));
  const [added, setAdded] = useState<any[]>([]);
  const [reason, setReason] = useState('');
  const ops = [
    ...boq.lines.flatMap((l: any) => {
      const c = cur[l.id];
      if (c.remove) return [{ op: 'remove', lineId: l.id }];
      const qty = +c.qty, rate = c.rate === '' ? undefined : +c.rate;
      if (qty !== l.qty || (rate !== undefined && l.rate !== undefined && rate !== l.rate)) return [{ op: 'update', lineId: l.id, qty, ...(rate !== undefined ? { rate } : {}) }];
      return [];
    }),
    ...added.filter(lineOk).map((l) => ({ op: 'add', ...toDto(l) })),
  ];
  const tooLow = boq.lines.some((l: any) => !cur[l.id].remove && +cur[l.id].qty < l.used - 1e-9);
  const m = useMutation({
    mutationFn: () => api.post(`/execution/sites/${projectId}/boq/changes`, { ops, reason }),
    onSuccess: () => { toast.success('Change sent for approval'); qc.invalidateQueries({ queryKey: ['exec-boq'] }); qc.invalidateQueries({ queryKey: ['exec-boq-changes'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  const set = (id: string, p: any) => setCur({ ...cur, [id]: { ...cur[id], ...p } });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="xl" title="Request a BOQ change" description="Change quantities or rates, add or remove lines. A line cannot go below what is already used. The change applies once approved."
      footer={<><span className="mr-auto text-sm text-muted">{ops.length} change{ops.length === 1 ? '' : 's'}</span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!ops.length || !reason.trim() || tooLow || added.some((l) => !lineOk(l))} onClick={() => m.mutate()}>Send for approval</Button></>}>
      <div className="space-y-4">
        <div className="max-h-[45vh] space-y-1 overflow-y-auto rounded-xl border p-2">
          <div className="grid grid-cols-[minmax(0,1fr)_6rem_7rem_7rem_auto] gap-2 px-1 text-xs font-medium text-muted"><span>Line</span><span>Used</span><span>Qty</span><span>Rate</span><span /></div>
          {boq.lines.map((l: any) => {
            const c = cur[l.id];
            const low = !c.remove && +c.qty < l.used - 1e-9;
            return (
              <div key={l.id} className={cn('grid grid-cols-[minmax(0,1fr)_6rem_7rem_7rem_auto] items-center gap-2 rounded-lg px-1 py-1', c.remove && 'opacity-50')}>
                <div className="min-w-0"><p className={cn('truncate text-sm', c.remove && 'line-through')}>{l.description}</p><p className="text-xs text-muted">{BOQ_KIND_LABEL[l.kind]} · {num(l.qty)} {l.unit}</p></div>
                <span className="text-sm tabular text-muted">{num(l.used)}</span>
                <Input type="number" min="0" step="any" disabled={c.remove} className={cn(low && 'border-bad')} value={c.qty} onChange={(e) => set(l.id, { qty: e.target.value })} />
                <Input type="number" min="0" step="any" disabled={c.remove || l.rate === undefined} value={c.rate} onChange={(e) => set(l.id, { rate: e.target.value })} />
                <Button size="icon-sm" variant="ghost" className={c.remove ? '' : 'text-bad'} disabled={l.used > 1e-9} title={l.used > 1e-9 ? 'Already used' : c.remove ? 'Keep' : 'Remove'} onClick={() => set(l.id, { remove: !c.remove })}>{c.remove ? <Plus /> : <Trash2 />}</Button>
              </div>
            );
          })}
        </div>
        {tooLow && <p className="text-sm text-bad">A quantity is below what is already used.</p>}
        <div className="space-y-2"><p className="text-sm font-semibold">New lines</p>
          {added.map((l, i) => <LineEditor key={l.key} l={l} set={(p) => setAdded(added.map((x, j) => (j === i ? { ...x, ...p } : x)))} onRemove={() => setAdded(added.filter((_, j) => j !== i))} />)}
          <Button variant="outline" size="sm" onClick={() => setAdded([...added, blank()])}><Plus />Add line</Button>
        </div>
        <Field label="Reason" required><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Extra floor slab added by the client" /></Field>
      </div>
    </Modal>
  );
}

export const opText = (o: any) => {
  if (o.op === 'add') return `Add ${o.description}: ${num(o.qty)} ${o.unit}${o.rate !== undefined ? ` @ ${money(o.rate)}` : ''}`;
  if (o.op === 'remove') return `Remove ${o.before?.description ?? 'line'}`;
  const b = o.before ?? {};
  const parts = [o.qty !== b.qty && `qty ${num(b.qty)} → ${num(o.qty)}`, o.rate !== undefined && b.rate !== undefined && o.rate !== b.rate && `rate ${money(b.rate)} → ${money(o.rate)}`].filter(Boolean);
  return `${o.description ?? b.description}: ${parts.join(', ') || 'no change'}`;
};

function Changes({ projectId }: { projectId: string }) {
  const { can, me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const { data } = useQuery({ queryKey: ['exec-boq-changes', projectId], queryFn: () => api.get<any[]>(`/execution/sites/${projectId}/boq/changes`) });
  const [rejecting, setRejecting] = useState<any | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['exec-boq'] }); qc.invalidateQueries({ queryKey: ['exec-boq-changes'] }); };
  const act = useMutation({ mutationFn: ({ path, body }: any) => api.post(path, body), onSuccess: () => { toast.success('Done'); refresh(); }, onError: (e) => toast.error(e) });
  if (!data?.length) return null;
  return (
    <Card className="p-5">
      <p className="mb-3 text-sm font-semibold">Change requests</p>
      <ul className="divide-y">{data.map((c) => (
        <li key={c.id} className="flex flex-wrap items-start gap-3 py-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-sm font-medium"><span className="font-mono">{changeNo(c.number)}</span><StatusBadge status={c.status} />{c.amountDelta !== undefined && <span className={cn('text-xs tabular', c.amountDelta >= 0 ? 'text-warn' : 'text-ok')}>{c.amountDelta >= 0 ? '+' : ''}{money(c.amountDelta)}</span>}</p>
            <ul className="mt-1 list-disc pl-5 text-sm text-muted">{c.ops.map((o: any, i: number) => <li key={i}>{opText(o)}</li>)}</ul>
            <p className="mt-1 text-xs text-muted">"{c.reason}" · {c.requestedByName} · {fmtDateTime(c.createdAt)}{c.decidedByName && ` · ${c.status} by ${c.decidedByName}`}{c.decisionNote && `: ${c.decisionNote}`}</p>
          </div>
          {c.status === 'pending' && (
            <div className="flex gap-2">
              {can('execution.boq_approve') && c.requestedBy !== me?.user.id && <><Button size="sm" variant="outline" className="text-bad" onClick={() => setRejecting(c)}><X />Reject</Button><Button size="sm" loading={act.isPending} onClick={() => act.mutate({ path: `/execution/boq-changes/${c.id}/decision`, body: { approve: true } })}><Check />Approve</Button></>}
              {c.requestedBy === me?.user.id && <Button size="sm" variant="ghost" onClick={() => act.mutate({ path: `/execution/boq-changes/${c.id}/cancel` })}>Cancel</Button>}
            </div>
          )}
        </li>
      ))}</ul>
      {rejecting && <ReasonModal destructive title={`Reject ${changeNo(rejecting.number)}`} action="Reject" onSubmit={(reason) => api.post(`/execution/boq-changes/${rejecting.id}/decision`, { approve: false, reason: reason || undefined }).then(refresh)} onClose={() => setRejecting(null)} />}
    </Card>
  );
}

export function BoqTab({ projectId }: { projectId: string }) {
  const { can, me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: b, isLoading } = useQuery({ queryKey: ['exec-boq', projectId], queryFn: () => api.get<any>(`/execution/sites/${projectId}/boq`) });
  const [editing, setEditing] = useState(false);
  const [changing, setChanging] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['exec-boq'] });
  const act = useMutation({ mutationFn: ({ path, body }: any) => api.post(path, body), onSuccess: () => { toast.success('Done'); refresh(); }, onError: (e) => toast.error(e) });
  if (isLoading) return <Skeleton className="h-48" />;
  if (!b) return <><EmptyState icon={FilePlus2} title="No BOQ yet" description="Site requests and work orders need an approved BOQ." action={can('execution.boq_prepare') && <Button onClick={() => setEditing(true)}><Plus />Prepare BOQ</Button>} />{editing && <BoqEditor projectId={projectId} boq={null} onClose={() => setEditing(false)} />}</>;
  const prices = b.pricesVisible;
  const editable = ['draft', 'rejected'].includes(b.status);
  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center gap-5 p-5">
        <Fact label="Status"><StatusBadge status={BOQ_TONE[b.status]} label={BOQ_STATUS[b.status]} /></Fact>
        <Fact label="Version">{b.version || '—'}</Fact>
        {prices && <Fact label="Total">{money(b.totalAmount)}</Fact>}
        <Fact label="Flag at">{num(b.flagPercent)}% used</Fact>
        <Fact label="Prepared by">{b.preparedByName ?? '—'}</Fact>
        <Fact label="Approved by">{b.approvedByName ? `${b.approvedByName} · ${fmtDateTime(b.approvedAt)}` : '—'}</Fact>
        <div className="ml-auto flex flex-wrap gap-2">
          {can('execution.boq_prepare') && <Button variant="ghost" onClick={() => setSaving(true)}><BookmarkPlus />Save as template</Button>}
          {editable && can('execution.boq_prepare') && <><Button variant="outline" onClick={() => setEditing(true)}><Pencil />Edit</Button><Button loading={act.isPending} onClick={() => act.mutate({ path: `/execution/sites/${projectId}/boq/submit` })}><Send />Submit for approval</Button></>}
          {b.status === 'submitted' && can('execution.boq_approve') && b.preparedBy !== me?.user.id && <><Button variant="outline" className="text-bad" onClick={() => setRejecting(true)}><X />Send back</Button><Button loading={act.isPending} onClick={() => act.mutate({ path: `/execution/sites/${projectId}/boq/decision`, body: { approve: true } })}><Check />Approve</Button></>}
          {b.status === 'approved' && can('execution.boq_prepare') && <Button variant="outline" onClick={() => setChanging(true)}><Pencil />Request change</Button>}
        </div>
        {b.status === 'rejected' && b.rejectionReason && <p className="w-full text-sm text-bad">Sent back: {b.rejectionReason}</p>}
        {b.pendingChanges > 0 && <p className="w-full text-sm text-warn">{b.pendingChanges} change request{b.pendingChanges === 1 ? '' : 's'} waiting for approval.</p>}
      </Card>
      <DataTable data={b.lines} dense empty={{ title: 'No lines' }}
        columns={[
          { header: 'Kind', accessorKey: 'kind', cell: ({ getValue }: any) => <Badge tone={getValue() === 'material' ? 'brand' : 'neutral'}>{BOQ_KIND_LABEL[getValue()]}</Badge> },
          { header: 'Item / description', accessorKey: 'description', cell: ({ row: { original: l } }: any) => <span className="flex items-center gap-1.5 font-medium">{l.flagged && <AlertTriangle className="h-3.5 w-3.5 text-warn" />}{l.description}</span> },
          { header: 'BOQ qty', accessorKey: 'qty', meta: { className: 'text-right' }, cell: ({ row: { original: l } }: any) => <span className="tabular">{num(l.qty)} <span className="text-xs text-muted">{l.unit}</span></span> },
          ...(prices ? [
            { header: 'Rate', accessorKey: 'rate', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{money(getValue())}</span> },
            { header: 'Amount', accessorKey: 'amount', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{money(getValue())}</span> },
          ] : []),
          { header: 'Used', accessorKey: 'used', meta: { className: 'text-right' }, cell: ({ row: { original: l } }: any) => <span className="tabular" title={l.kind === 'material' ? `${num(l.held)} on site + ${num(l.pending)} pending` : 'On work orders'}>{num(l.used)}</span> },
          { header: 'Remaining', accessorKey: 'remaining', meta: { className: 'text-right' }, cell: ({ row: { original: l } }: any) => <span className={cn('tabular font-semibold', l.remaining <= 1e-9 ? 'text-bad' : l.flagged ? 'text-warn' : '')}>{num(l.remaining)}</span> },
          { header: 'Usage', accessorKey: 'usagePercent', cell: ({ row: { original: l } }: any) => <div className="w-28"><Progress value={Math.min(100, l.usagePercent)} tone={l.usagePercent >= 100 ? 'bad' : l.flagged ? 'warn' : 'brand'} /><p className="mt-0.5 text-xs text-muted tabular">{num(l.usagePercent, 0)}%</p></div> },
        ] as any} />
      <Changes projectId={projectId} />
      <Card className="p-5"><p className="mb-4 text-sm font-semibold">BOQ history</p><Timeline items={b.history} /></Card>
      {editing && <BoqEditor projectId={projectId} boq={b} onClose={() => setEditing(false)} />}
      {saving && <SaveTemplate projectId={projectId} onClose={() => setSaving(false)} />}
      {changing && <ChangeEditor projectId={projectId} boq={b} onClose={() => setChanging(false)} />}
      {rejecting && <ReasonModal destructive title="Send the BOQ back" action="Send back" onSubmit={(reason) => api.post(`/execution/sites/${projectId}/boq/decision`, { approve: false, reason: reason || undefined }).then(refresh)} onClose={() => setRejecting(false)} />}
    </div>
  );
}
