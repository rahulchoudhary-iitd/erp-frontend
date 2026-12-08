import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Confirm, Modal, Sheet } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { PageHeader, Skeleton, Stat } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime, money, num, titleCase } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { useDepartments, useProjects } from '@/lib/queries';
import { useToast } from '@/lib/toast';

const RATE_LABEL: Record<string, string> = { hourly: 'per hour', daily: 'per day', monthly: 'per month' };
/** an ISO time as the value of a datetime-local input */
const localInput = (iso?: string | null) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
const Unassigned = () => <Badge tone="warn">Not assigned</Badge>;

function WorkerSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data } = useQuery({ queryKey: ['worker', id], queryFn: () => api.get(`/labour/workers/${id}`), enabled: !!id });
  const logs = useQuery({ queryKey: ['labour-logs', id], queryFn: () => api.get('/labour/logs', { workerId: id }), enabled: !!id });
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()} width="max-w-xl" title={data?.worker.name ?? 'Worker'} description={data ? `${data.worker.designation ?? 'Worker'} · ${money(data.worker.rate)} ${RATE_LABEL[data.worker.salaryType]}` : undefined}>
      {!data ? <div className="p-5"><Skeleton className="h-40" /></div> : (
        <div className="space-y-6 p-5">
          <div className="grid grid-cols-3 gap-3"><Stat label="Hours" value={num(data.totals.hours, 1)} /><Stat label="Units" value={num(data.totals.units, 0)} /><Stat label="Cost" value={money(data.totals.cost, { compact: true })} /></div>
          <div><p className="mb-2 text-sm font-semibold">By deliverable</p><ul className="divide-y rounded-xl border">{data.deliverables.map((d: any) => <li key={d.deliverableId ?? 'none'} className="flex items-center gap-3 px-4 py-2.5 text-sm"><div className="min-w-0 flex-1"><p className="truncate font-medium">{d.deliverableId ? d.name ?? 'Deleted' : <Unassigned />}</p>{d.projectName && <p className="truncate text-xs text-muted">{d.projectName}</p>}</div><span className="text-muted tabular">{num(d.hours, 1)}h</span><span className="w-24 text-right tabular">{money(d.cost)}</span></li>)}{!data.deliverables.length && <li className="p-4 text-sm text-muted">No work logged yet.</li>}</ul></div>
          <div><p className="mb-2 text-sm font-semibold">Recent logs</p><ul className="divide-y rounded-xl border">{logs.data?.items.map((l: any) => <li key={l.id} className="flex items-center gap-3 px-4 py-2.5 text-sm"><div className="min-w-0 flex-1"><p className="truncate font-medium">{l.deliverableId ? l.deliverableName ?? 'Deleted' : <Unassigned />}</p><p className="text-xs text-muted">{l.projectName ? `${l.projectName} · ` : ''}{fmtDateTime(l.startTime)}{l.note ? ` · ${l.note}` : ''}</p></div><span className="tabular text-muted">{l.hours != null ? `${num(l.hours, 1)}h` : l.unitsCompleted != null ? `${l.unitsCompleted} units` : ''}</span><span className="w-20 text-right tabular">{money(l.cost)}</span></li>)}</ul></div>
        </div>
      )}
    </Sheet>
  );
}

function WorkerModal({ worker, onClose }: { worker: any | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const depts = useDepartments();
  const [f, setF] = useState<any>(() => ({ name: worker?.name ?? '', code: worker?.code ?? '', designation: worker?.designation ?? '', phone: worker?.phone ?? '', departmentId: worker?.departmentId ?? '', salaryType: worker?.salaryType ?? 'daily', rate: worker?.rate ?? '', status: worker?.status ?? 'active', joiningDate: worker?.joiningDate ?? '' }));
  const m = useMutation({
    mutationFn: () => worker?.id
      ? api.patch(`/labour/workers/${worker.id}`, { name: f.name, designation: f.designation || undefined, phone: f.phone || undefined, departmentId: f.departmentId || null, salaryType: f.salaryType, rate: +f.rate, status: f.status })
      : api.post('/labour/workers', { name: f.name, code: f.code || undefined, designation: f.designation || undefined, phone: f.phone || undefined, departmentId: f.departmentId || undefined, salaryType: f.salaryType, rate: +f.rate, joiningDate: f.joiningDate || undefined }),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['workers'] }); qc.invalidateQueries({ queryKey: ['worker'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!worker} onOpenChange={(o) => !o && onClose()} title={worker?.id ? 'Edit worker' : 'New worker'} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.name || f.rate === ''} onClick={() => m.mutate()}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Designation"><Input value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="Pay basis"><Select value={f.salaryType} onChange={(v) => setF({ ...f, salaryType: v })} options={['hourly', 'daily', 'monthly'].map((v) => ({ value: v, label: titleCase(v) }))} /></Field>
        <Field label={`Rate (${RATE_LABEL[f.salaryType]})`} required><Input type="number" min="0" step="any" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></Field>
        <Field label="Department"><Select allowEmpty emptyLabel="None" value={f.departmentId} onChange={(v) => setF({ ...f, departmentId: v })} options={(depts.data ?? []).map((d: any) => ({ value: d.id, label: d.name }))} /></Field>
        {worker?.id ? <Field label="Status"><Select value={f.status} onChange={(v) => setF({ ...f, status: v })} options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Disabled (no new work can be logged)' }]} /></Field> : <Field label="Joining date"><Input type="date" value={f.joiningDate} onChange={(e) => setF({ ...f, joiningDate: e.target.value })} /></Field>}
      </div>
    </Modal>
  );
}

/** Logs work, or edits a log: its project and deliverable can be left for later and filled in here afterwards. */
function LogModal({ log, onClose, workers }: { log: any | null; onClose: () => void; workers: any[] }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { options: projects } = useProjects();
  const editing = !!log?.id;
  const [f, setF] = useState<any>(() => ({
    workerId: log?.workerId ? String(log.workerId) : '', projectId: log?.projectId ?? '', deliverableId: log?.deliverableId ?? '',
    start: localInput(log?.startTime), end: localInput(log?.endTime), units: log?.unitsCompleted ?? '', pieceRate: log?.pieceRate ?? '', note: log?.note ?? '',
  }));
  const dels = useQuery({ queryKey: ['deliverables', f.projectId], queryFn: () => api.get(`/projects/${f.projectId}/deliverables`), enabled: !!log && !!f.projectId });
  const m = useMutation({
    mutationFn: () => {
      // the target is sent only when it changed, so editing the times of a log whose deliverable was deleted still works
      const moved = !editing || (f.projectId || null) !== (log.projectId ?? null) || (f.deliverableId || null) !== (log.deliverableId ?? null);
      const body = { ...(moved ? { projectId: f.projectId || null, deliverableId: f.deliverableId || null } : {}), startTime: new Date(f.start).toISOString(), endTime: f.end ? new Date(f.end).toISOString() : undefined, unitsCompleted: f.units === '' ? undefined : +f.units, pieceRate: f.pieceRate === '' ? undefined : +f.pieceRate, note: f.note || undefined };
      return editing ? api.put(`/labour/logs/${log.id}`, body) : api.post('/labour/logs', { workerId: f.workerId, ...body });
    },
    onSuccess: () => { toast.success(editing ? 'Log updated' : 'Work logged'); qc.invalidateQueries({ queryKey: ['labour-logs'] }); qc.invalidateQueries({ queryKey: ['worker'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  const workerOpts = workers.filter((w) => w.status === 'active' || w.id === f.workerId).map((w) => ({ value: w.id, label: w.name, hint: w.designation }));
  if (editing && !workerOpts.some((o) => o.value === f.workerId)) workerOpts.unshift({ value: f.workerId, label: log.workerName ?? 'Worker', hint: undefined });
  return (
    <Modal open={!!log} onOpenChange={(o) => !o && onClose()} title={editing ? 'Edit work log' : 'Log work'}
      description="Project and deliverable can be chosen later. The cost is booked to the deliverable once it has one."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.workerId || !f.start} onClick={() => m.mutate()}>{editing ? 'Save' : 'Log'}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Worker" required className="sm:col-span-2"><Combobox disabled={editing} value={f.workerId} onChange={(v) => setF({ ...f, workerId: v })} options={workerOpts} placeholder="Choose worker" /></Field>
        <Field label="Project"><Combobox clearable value={f.projectId} onChange={(v) => setF({ ...f, projectId: v, deliverableId: '' })} options={projects} placeholder="Decide later" /></Field>
        <Field label="Deliverable"><Combobox clearable disabled={!f.projectId} value={f.deliverableId} onChange={(v) => setF({ ...f, deliverableId: v })} options={(dels.data?.deliverables ?? []).filter((d: any) => d.kind === 'furniture').map((d: any) => ({ value: d.id, label: d.name }))} placeholder="Decide later" /></Field>
        <Field label="Start" required><Input type="datetime-local" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
        <Field label="End"><Input type="datetime-local" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
        <Field label="Units completed" hint="For piece-rate work"><Input type="number" min="0" step="any" value={f.units} onChange={(e) => setF({ ...f, units: e.target.value })} /></Field>
        <Field label="Piece rate"><Input type="number" min="0" step="any" value={f.pieceRate} onChange={(e) => setF({ ...f, pieceRate: e.target.value })} /></Field>
        <Field label="Note" className="sm:col-span-2"><Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

export default function LabourPage() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('active');
  const [toggle, setToggle] = useState<any | null>(null);
  const setActive = (w: any) => api.patch(`/labour/workers/${w.id}`, { status: w.status === 'active' ? 'inactive' : 'active' })
    .then(() => { toast.success(w.status === 'active' ? `${w.name} disabled` : `${w.name} enabled`); qc.invalidateQueries({ queryKey: ['workers'] }); qc.invalidateQueries({ queryKey: ['worker'] }); })
    .catch((e) => toast.error(e));
  const dq = useDebounced(q);
  const [sel, setSel] = useState<string | null>(null);
  const [edit, setEdit] = useState<any | null>(null);
  const [logging, setLogging] = useState<any | null>(null);
  const [unassigned, setUnassigned] = useState(false);
  const workers = useQuery({ queryKey: ['workers', dq, status], queryFn: () => api.get<any[]>('/labour/workers', { q: dq || undefined, status: status || undefined }) });
  // the log form needs every active worker, whatever the list above is filtered to
  const active = useQuery({ queryKey: ['workers', '', 'active'], queryFn: () => api.get<any[]>('/labour/workers', { status: 'active' }), enabled: can('labour.log') });
  const logs = useQuery({ queryKey: ['labour-logs', 'all', unassigned], queryFn: () => api.get('/labour/logs', { unassigned: unassigned || undefined }), enabled: can('labour.view') });
  return (
    <>
      <PageHeader title="Workers" description="Labour on your jobs, with cost booked to each deliverable." actions={<>{can('labour.log') && <Button variant="outline" onClick={() => setLogging({})}>Log work</Button>}{can('labour.manage') && <Button onClick={() => setEdit({})}><Plus />New worker</Button>}</>} />
      <Tabs defaultValue="workers">
        <TabsList><TabsTrigger value="workers">Workers</TabsTrigger>{can('labour.view') && <TabsTrigger value="logs">Work logs</TabsTrigger>}</TabsList>
        <TabsContent value="workers">
          <div className="mb-3 flex flex-wrap items-center gap-2"><div className="w-64"><Input placeholder="Search workers…" value={q} onChange={(e) => setQ(e.target.value)} /></div><div className="w-40"><Select allowEmpty emptyLabel="All workers" value={status} onChange={setStatus} options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Disabled' }]} /></div></div>
          <DataTable loading={workers.isLoading} data={workers.data ?? []} onRowClick={can('labour.view') ? (w: any) => setSel(w.id) : undefined} empty={{ title: status === 'inactive' ? 'No disabled workers' : q || status ? 'No workers match' : 'No workers yet' }}
            columns={[
              { header: 'Name', accessorKey: 'name', cell: ({ row: { original: w } }: any) => <div><p className="font-medium">{w.name}</p><p className="text-xs text-muted">{w.code}{w.designation ? ` · ${w.designation}` : ''}</p></div> },
              { header: 'Phone', accessorKey: 'phone', cell: ({ getValue }: any) => <span className="text-muted">{getValue() ?? '—'}</span> },
              { header: 'Rate', accessorKey: 'rate', cell: ({ row: { original: w } }: any) => <span className="tabular">{money(w.rate)} <span className="text-xs text-muted">{RATE_LABEL[w.salaryType]}</span></span> },
              { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue() === 'active' ? 'active' : 'disabled'} label={getValue() === 'active' ? 'Active' : 'Disabled'} /> },
              { id: 'e', header: '', enableSorting: false, cell: ({ row: { original: w } }: any) => can('labour.manage') ? <div className="flex justify-end gap-1"><Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setEdit(w); }}>Edit</Button><Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setToggle(w); }}>{w.status === 'active' ? 'Disable' : 'Enable'}</Button></div> : null },
            ] as any} />
        </TabsContent>
        <TabsContent value="logs">
          <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={unassigned} onChange={(e) => setUnassigned(e.target.checked)} />Only logs without a deliverable</label>
          <DataTable loading={logs.isLoading} data={logs.data?.items ?? []} onRowClick={can('labour.log') ? (l: any) => setLogging(l) : undefined} empty={{ title: unassigned ? 'Every log has its deliverable' : 'No work logged' }}
            columns={[
              { header: 'Date', accessorKey: 'date', cell: ({ getValue }: any) => fmtDate(getValue()) },
              { header: 'Worker', accessorKey: 'workerName' },
              { header: 'Project', accessorKey: 'projectName', cell: ({ getValue }: any) => getValue() ?? <span className="text-muted">—</span> },
              { header: 'Deliverable', accessorKey: 'deliverableName', cell: ({ row: { original: l } }: any) => !l.deliverableId ? <Unassigned /> : l.deliverableName ?? <span className="text-muted">Deleted</span> },
              { header: 'Hours', accessorKey: 'hours', cell: ({ getValue }: any) => <span className="tabular">{getValue() == null ? '—' : num(getValue(), 1)}</span> },
              { header: 'Cost', accessorKey: 'cost', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-medium">{money(getValue())}</span> },
            ] as any} />
        </TabsContent>
      </Tabs>
      <WorkerSheet id={sel} onClose={() => setSel(null)} />
      {edit && <WorkerModal key={edit.id ?? 'new'} worker={edit} onClose={() => setEdit(null)} />}
      {logging && <LogModal key={logging.id ?? 'new'} log={logging} onClose={() => setLogging(null)} workers={active.data ?? []} />}
      <Confirm open={!!toggle} onOpenChange={(o) => !o && setToggle(null)} destructive={toggle?.status === 'active'}
        title={toggle?.status === 'active' ? `Disable ${toggle?.name}?` : `Enable ${toggle?.name}?`}
        description={toggle?.status === 'active' ? 'No new work can be logged for a disabled worker. Their existing logs and costs stay, and can still be edited.' : 'Work can be logged for them again.'}
        confirmLabel={toggle?.status === 'active' ? 'Disable' : 'Enable'} onConfirm={() => setActive(toggle)} />
    </>
  );
}
