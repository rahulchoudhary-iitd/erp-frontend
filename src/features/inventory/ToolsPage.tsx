import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ClipboardList, Hourglass, PackageCheck, Plus, Search, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { PageHeader, Stat } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useDebounced } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime, money, num } from '@/lib/format';
import { usePeople, usePlants, useProjects } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { TransactionsTable } from './Transactions';

/** Where a tool stands on a deliverable: waiting to be accepted, being returned, lost. */
function ToolState({ t }: { t: any }) {
  return (
    <span className="flex flex-wrap gap-1">
      {t.awaitingQty > 0 && <Badge tone="warn"><Hourglass className="h-3 w-3" />{num(t.awaitingQty)} to accept</Badge>}
      {t.returningQty > 0 && <Badge tone="info">{num(t.returningQty)} being returned</Badge>}
      {t.lostQty > 0 && <Badge tone="bad">{num(t.lostQty)} lost</Badge>}
      {t.outQty <= 0 && !t.lostQty && <Badge tone="ok">All back</Badge>}
    </span>
  );
}

/** Tools used on a project / deliverable: shown on their own - never part of its cost. */
export function ToolsUsed({ rows, showDeliverable }: { rows: any[]; showDeliverable?: boolean }) {
  if (!rows?.length) return null;
  const out = rows.reduce((a, t) => a + t.outValue, 0);
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div><p className="text-sm font-semibold">Tools used</p><p className="text-xs text-muted">Requested like material, returned to the store - not part of the cost above.</p></div>
        {out > 0 && <span className="text-xs text-muted">still out: <b className="tabular text-fg">{money(out)}</b></span>}
      </div>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-surface-2 text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2">Tool</th>{showDeliverable && <th className="px-4 py-2">Deliverable</th>}<th className="px-4 py-2">With</th><th className="px-4 py-2 text-right">Issued</th><th className="px-4 py-2 text-right">Back</th><th className="px-4 py-2 text-right">Out</th><th className="px-4 py-2" /></tr></thead>
        <tbody className="divide-y">{rows.map((t) => <tr key={`${t.deliverableId}|${t.itemId}`}><td className="px-4 py-2 font-medium">{t.name}</td>{showDeliverable && <td className="px-4 py-2 text-muted">{t.deliverableName ?? '—'}</td>}<td className="px-4 py-2">{t.inCharge ?? '—'}</td><td className="px-4 py-2 text-right tabular">{num(t.issuedQty)} {t.unit}</td><td className="px-4 py-2 text-right tabular">{num(t.returnedQty)}</td><td className="px-4 py-2 text-right tabular font-medium">{num(t.outQty)}</td><td className="px-4 py-2"><ToolState t={t} /></td></tr>)}</tbody></table></div>
    </div>
  );
}


/** Hand a tool straight to a person for a deliverable of a project - no material request needed. */
function AllocateModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { options: projects } = useProjects();
  const { options: people } = usePeople();
  const { storeOptions } = usePlants(open);
  const empty = { projectId: '', deliverableId: '', itemId: '', qty: '1', receiverId: '', storeId: '', comment: '' };
  const [f, setF] = useState(empty);
  const [s, setS] = useState('');
  const dq = useDebounced(s, 250);
  useEffect(() => { if (open) setF(empty); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const dels = useQuery({ queryKey: ['deliverables', f.projectId], queryFn: () => api.get(`/projects/${f.projectId}/deliverables`), enabled: open && !!f.projectId });
  const tools = useQuery({ queryKey: ['tool-search', dq], queryFn: () => api.get('/inventory/stock', { kind: 'tools', q: dq || undefined, limit: 30 }), enabled: open, staleTime: 15_000 });
  const factory = (dels.data?.deliverables ?? []).filter((d: any) => d.kind === 'furniture');
  const toolOpts = (tools.data?.items ?? []).map((i: any) => ({ value: i.id, label: i.name, hint: `${num(i.qty)} ${i.unit} in stock` }));
  const m = useMutation({
    mutationFn: () => api.post('/inventory/tools/allocate', { deliverableId: f.deliverableId, itemId: f.itemId, qty: +f.qty, receiverId: f.receiverId, storeId: f.storeId || undefined, comment: f.comment.trim() || undefined }),
    onSuccess: () => { toast.success('Tool allocated - waiting for the receiver to accept'); for (const k of ['tools', 'tool-allocations', 'stock', 'item-search']) qc.invalidateQueries({ queryKey: [k] }); onClose(); },
    onError: (e) => toast.error(e),
  });
  const valid = !!f.deliverableId && !!f.itemId && +f.qty > 0 && !!f.receiverId;
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Allocate a tool" description="Give a tool to a person for a deliverable. They confirm when they receive it; it comes back through a return."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!valid} onClick={() => m.mutate()}>Allocate</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project"><Combobox value={f.projectId} onChange={(v) => setF({ ...f, projectId: v, deliverableId: '' })} options={projects} placeholder="Choose a project" /></Field>
          <Field label="Deliverable"><Combobox disabled={!f.projectId} value={f.deliverableId} onChange={(v) => setF({ ...f, deliverableId: v })} options={factory.map((d: any) => ({ value: d.id, label: d.name }))} placeholder={f.projectId ? 'Choose a deliverable' : 'Choose a project first'} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
          <Field label="Tool"><Combobox value={f.itemId} onChange={(v) => setF({ ...f, itemId: v })} options={toolOpts} onSearch={setS} loading={tools.isFetching} placeholder="Find a tool…" emptyText="No matching tools - mark the item as a tool in the catalog" /></Field>
          <Field label="Quantity"><Input type="number" min="0" step="any" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Received by" hint="Only this person can accept it"><Combobox value={f.receiverId} onChange={(v) => setF({ ...f, receiverId: v })} options={people} placeholder="Choose a person" /></Field>
          {storeOptions.length > 1 && <Field label="From store" hint="Default: the plant's main store"><Combobox clearable value={f.storeId} onChange={(v) => setF({ ...f, storeId: v })} options={storeOptions} placeholder="Main store" /></Field>}
        </div>
        <Field label="Comment" hint="Optional"><Textarea rows={2} value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} placeholder="What it is for, condition, expected return date…" /></Field>
      </div>
    </Modal>
  );
}

/** The person it was handed to confirms they have it, optionally with a comment. */
function AcceptModal({ row, onClose }: { row: any | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [comment, setComment] = useState('');
  useEffect(() => { setComment(''); }, [row?.id]);
  const m = useMutation({
    mutationFn: () => api.post(`/inventory/movements/${row.id}/receive`, { comment: comment.trim() || undefined }),
    onSuccess: () => { toast.success('Marked as received'); for (const k of ['tools', 'tool-allocations', 'pending-receipts', 'stock']) qc.invalidateQueries({ queryKey: [k] }); onClose(); },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!row} onOpenChange={(o) => !o && onClose()} title="Accept tool" description={row ? `${num(row.qty)} ${row.unit ?? ''} ${row.itemName} for ${row.deliverableName ?? 'the deliverable'}` : undefined}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()}><PackageCheck />Received</Button></>}>
      {row?.comment && <p className="mb-3 rounded-lg bg-surface-2 p-3 text-sm"><span className="text-xs text-muted">{row.allocatedBy} wrote:</span><br />{row.comment}</p>}
      <Field label="Comment" hint="Optional - e.g. its condition on arrival"><Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
    </Modal>
  );
}

function AllocationsTab() {
  const { can } = useAuth();
  const [open, setOpen] = useState(false);
  const [accepting, setAccepting] = useState<any>(null);
  const { data, isLoading } = useQuery({ queryKey: ['tool-allocations'], queryFn: () => api.get<any[]>('/inventory/tools/allocations'), placeholderData: (p) => p });
  const cols = [
    { header: 'Tool', accessorKey: 'itemName', cell: ({ row: { original: r } }: any) => <div><p className="font-medium">{r.itemName}</p><p className="text-xs text-muted">{num(r.qty)} {r.unit}{r.storeName ? ` · from ${r.storeName}` : ''}</p></div> },
    { header: 'Project · deliverable', accessorKey: 'deliverableName', cell: ({ row: { original: r } }: any) => <div><p>{r.deliverableName ?? '—'}</p><p className="text-xs text-muted">{r.projectName}</p></div> },
    { header: 'Allocated', accessorKey: 'allocatedAt', cell: ({ row: { original: r } }: any) => <div><p>{r.allocatedBy ?? '—'}</p><p className="text-xs text-muted">{fmtDateTime(r.allocatedAt)}</p>{r.comment && <p className="mt-1 max-w-xs text-xs italic text-muted">“{r.comment}”</p>}</div> },
    { header: 'Received by', accessorKey: 'receiverName', cell: ({ row: { original: r } }: any) => r.status === 'received'
      ? <div><p>{r.receivedByName}</p><p className="text-xs text-muted">{fmtDateTime(r.receivedAt)}</p>{r.receiveComment && <p className="mt-1 max-w-xs text-xs italic text-muted">“{r.receiveComment}”</p>}</div>
      : <div><p>{r.receiverName ?? '—'}</p><Badge tone="warn"><Hourglass className="h-3 w-3" />Waiting to accept</Badge></div> },
    { header: '', id: 'a', enableSorting: false, cell: ({ row: { original: r } }: any) => r.canReceive && <Button size="sm" onClick={() => setAccepting(r)}><PackageCheck />Received</Button> },
  ];
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Tools handed straight to a person for a deliverable. The receiver confirms it, and either side can leave a comment.</p>
        {(can('inventory.issue') || can('inventory.store_manager')) && <Button onClick={() => setOpen(true)}><Plus />Allocate tool</Button>}
      </div>
      <DataTable columns={cols as any} data={data} loading={isLoading} empty={{ icon: Wrench, title: 'No tools allocated yet', description: 'Allocate a tool to a person for a deliverable and it shows here.' }} />
      <AllocateModal open={open} onClose={() => setOpen(false)} />
      <AcceptModal row={accepting} onClose={() => setAccepting(null)} />
    </>
  );
}

export default function ToolsPage() {
  const { options: projects } = useProjects();
  const [sp, setSp] = useSearchParams();
  const [projectId, setProjectId] = useState('');
  const [status, setStatus] = useState('out');
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const { data, isLoading } = useQuery({ queryKey: ['tools', projectId, status, dq], queryFn: () => api.get('/inventory/tools', { projectId: projectId || undefined, status, q: dq || undefined }), placeholderData: (p) => p });
  const t = data?.totals;
  const cols = [
    { header: 'Tool', accessorKey: 'name', cell: ({ row: { original: r } }: any) => <div><p className="font-medium">{r.name}</p>{r.sku && <p className="text-xs text-muted">{r.sku}</p>}</div> },
    { header: 'Project · deliverable', accessorKey: 'deliverableName', cell: ({ row: { original: r } }: any) => <div><p>{r.deliverableName ?? '—'}</p><p className="text-xs text-muted">{r.projectName}</p></div> },
    { header: 'With', accessorKey: 'inCharge', cell: ({ row: { original: r } }: any) => <div><p>{r.inCharge ?? '—'}</p>{r.acceptedBy?.length > 0 && r.acceptedBy.join(', ') !== r.inCharge && <p className="text-xs text-muted">accepted by {r.acceptedBy.join(', ')}</p>}</div> },
    { header: 'Out', accessorKey: 'outQty', meta: { className: 'text-right' }, cell: ({ row: { original: r } }: any) => <span className="tabular"><b>{num(r.outQty)}</b><span className="text-muted"> / {num(r.issuedQty)} {r.unit}</span></span> },
    { header: 'Value out', accessorKey: 'outValue', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{money(getValue())}</span> },
    { header: 'State', id: 'state', enableSorting: false, cell: ({ row: { original: r } }: any) => <ToolState t={r} /> },
    { header: 'Last moved', accessorKey: 'lastMoved', cell: ({ getValue }: any) => <span className="text-muted">{getValue() ? fmtDate(getValue()) : '—'}</span> },
  ];
  return (
    <>
      <PageHeader title="Tools" description="Which tool is with whom, for which project and deliverable. Tools are requested on a material request by the deliverable's in-charge, accepted when issued, and come back through a return - never part of a project's cost." />
      <Tabs value={sp.get('tab') ?? 'where'} onValueChange={(t) => setSp({ tab: t })}>
        <TabsList className="mb-4"><TabsTrigger value="where">Where tools are</TabsTrigger><TabsTrigger value="allocations">Allocations</TabsTrigger><TabsTrigger value="transactions">Transactions</TabsTrigger></TabsList>
        <TabsContent value="where">
          <div className="mb-5 grid gap-4 sm:grid-cols-3">
            <Stat label="Out on deliverables" value={t ? money(t.outValue, { compact: true }) : '–'} hint={t ? `${num(t.outQty)} tool${t.outQty === 1 ? '' : 's'}` : undefined} icon={Wrench} tone="info" />
            <Stat label="Waiting to be accepted" value={t ? num(t.awaitingQty) : '–'} icon={Hourglass} tone={t?.awaitingQty ? 'warn' : 'ok'} />
            <Stat label="Lost" value={t ? money(t.lostValue, { compact: true }) : '–'} hint={status === 'out' ? 'show all to include closed' : undefined} icon={AlertTriangle} tone={t?.lostValue ? 'bad' : 'brand'} />
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="min-w-[14rem] flex-1 sm:max-w-xs"><Input leading={<Search />} placeholder="Search tool, person, deliverable…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="w-64"><Combobox clearable value={projectId} onChange={setProjectId} options={projects} placeholder="All projects" /></div>
            <div className="w-44"><Select value={status} onChange={setStatus} options={[{ value: 'out', label: 'Still out' }, { value: 'all', label: 'All, incl. returned' }]} /></div>
          </div>
          <DataTable columns={cols as any} data={data?.items} loading={isLoading}
            empty={{ icon: Wrench, title: status === 'out' ? 'No tools out' : 'No tools issued yet', description: <>Mark items as tools in the catalog. The deliverable's in-charge asks for them on a <Link className="text-brand hover:underline" to="/inventory/requests"><ClipboardList className="mr-0.5 inline h-3.5 w-3.5" />material request</Link>.</> }} />
        </TabsContent>
        <TabsContent value="allocations"><AllocationsTab /></TabsContent>
        <TabsContent value="transactions"><TransactionsTable types="tool_issue,tool_return" /></TabsContent>
      </Tabs>
    </>
  );
}
