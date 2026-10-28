import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, Plane, Plus, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { DatePicker } from '@/components/ui/date-picker';
import { Modal, Sheet } from '@/components/ui/dialog';
import { Fact, Timeline } from '@/components/Timeline';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { Avatar, EmptyState, PageHeader, Progress, Skeleton, Switch } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { fmtDate, fmtDateTime, toYmd } from '@/lib/format';
import { idOf, usePeople } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { addDays } from 'date-fns';
import { ReportsToNote, useManager } from '@/components/ReportsTo';

function ApplyModal({ open, onClose, balances }: { open: boolean; onClose: () => void; balances: any[] }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState<any>({ leaveTypeId: '', startDate: toYmd(new Date()), endDate: toYmd(new Date()), half: '', reason: '' });
  useEffect(() => { if (open) setF({ leaveTypeId: balances[0]?.leaveTypeId ?? '', startDate: toYmd(new Date()), endDate: toYmd(new Date()), half: '', reason: '' }); }, [open]);
  const bal = balances.find((b) => b.leaveTypeId === f.leaveTypeId);
  const { ok: hasManager } = useManager();
  // leave that is approved automatically does not need anyone; everything else goes to the person you report to
  const needsManager = bal?.requiresApproval !== false;
  const blocked = needsManager && !hasManager;
  const m = useMutation({ mutationFn: () => api.post('/leave/requests', { leaveTypeId: f.leaveTypeId, startDate: f.startDate, endDate: f.half ? f.startDate : f.endDate, halfDay: f.half || undefined, reason: f.reason }), onSuccess: () => { toast.success('Leave requested', needsManager ? 'The person you report to has been notified.' : undefined); qc.invalidateQueries({ queryKey: ['leave'] }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Request leave" description="Weekly offs and holidays inside the range are not counted."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.leaveTypeId || !f.reason.trim() || blocked} onClick={() => m.mutate()}>Submit request</Button></>}>
      <div className="space-y-4">
        <Field label="Leave type"><Select value={f.leaveTypeId} onChange={(v) => setF({ ...f, leaveTypeId: v })} options={balances.map((b) => ({ value: b.leaveTypeId, label: b.name, hint: b.unlimited ? 'unlimited' : `${b.available} left` }))} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label={f.half ? 'Date' : 'From'}><DatePicker value={f.startDate} onChange={(v) => setF({ ...f, startDate: v, endDate: f.endDate < v ? v : f.endDate })} /></Field>{!f.half && <Field label="To"><DatePicker value={f.endDate} min={f.startDate} onChange={(v) => setF({ ...f, endDate: v })} /></Field>}</div>
        <label className="flex items-center gap-3 text-sm"><Switch checked={!!f.half} onCheckedChange={(v) => setF({ ...f, half: v ? 'first' : '' })} />Half day</label>
        {f.half && <Field label="Which half"><Select value={f.half} onChange={(v) => setF({ ...f, half: v })} options={[{ value: 'first', label: 'First half' }, { value: 'second', label: 'Second half' }]} /></Field>}
        {bal && !bal.unlimited && <p className="rounded-lg bg-surface-2 p-3 text-sm text-muted">You have <b className="text-fg">{bal.available}</b> day(s) of {bal.name} available.</p>}
        <Field label="Reason" required><Textarea rows={3} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
        {needsManager ? <ReportsToNote what="a leave request" /> : <p className="text-sm text-muted">{bal?.name} is approved automatically.</p>}
      </div>
    </Modal>
  );
}

const who = (name?: string | null, at?: string | null) => (name || at ? <span>{name ?? '—'}{at && <span className="block text-xs font-normal text-muted">{fmtDateTime(at)}</span>}</span> : <span className="font-normal text-muted">—</span>);

/** One leave request in full: who asked and when, who should decide, the balance it draws on, who else is away, and every step so far. */
function LeaveSheet({ r, canDecide, note, setNote, deciding, onDecide, onClose }: { r: any | null; canDecide: boolean; note: string; setNote: (v: string) => void; deciding: boolean; onDecide: (approve: boolean) => void; onClose: () => void }) {
  const id = r ? idOf(r) : null;
  const { data: d } = useQuery({ queryKey: ['leave', 'request', id], queryFn: () => api.get<any>(`/leave/requests/${id}`), enabled: !!id });
  const x = d ?? r;
  const pending = x?.status === 'pending';
  const days = x?.breakdown ? Object.entries(x.breakdown as Record<string, number>).sort(([a], [b]) => a.localeCompare(b)) : [];
  return (
    <Sheet open={!!r} onOpenChange={(o) => !o && onClose()} width="max-w-xl" title="Leave request" description={x && `${x.user?.name} · ${x.leaveTypeName}`}
      footer={canDecide && pending ? <><Button variant="outline" className="text-bad" loading={deciding} onClick={() => onDecide(false)}><X />Reject</Button><Button loading={deciding} onClick={() => onDecide(true)}><Check />Approve</Button></> : undefined}>
      {x && (
        <div className="space-y-6 p-5">
          <div className="flex flex-wrap items-center gap-2"><StatusBadge status={x.status} />{x.paid === false && <Badge tone="outline">Unpaid</Badge>}{x.halfDay && <Badge tone="outline">{x.halfDay} half</Badge>}</div>
          <div className="grid grid-cols-2 gap-4">
            <Fact label="Person"><span className="flex items-center gap-2"><Avatar name={x.user?.name} size={24} />{x.user?.name}{x.user?.designation && <span className="text-xs font-normal text-muted">{x.user.designation}</span>}</span></Fact>
            <Fact label="Applied on">{fmtDateTime(x.createdAt)}</Fact>
            <Fact label="Dates">{fmtDate(x.startDate)}{x.endDate !== x.startDate && ` → ${fmtDate(x.endDate)}`}</Fact>
            <Fact label="Working days counted">{x.days}</Fact>
            <Fact label="Reports to">{x.managerName ?? '—'}</Fact>
            <Fact label="Approver assigned">{x.approverName ?? 'Anyone with approval rights'}</Fact>
            <Fact label={x.status === 'rejected' ? 'Rejected by' : x.status === 'cancelled' ? 'Cancelled by' : 'Approved by'}>{x.status === 'cancelled' ? who(x.cancelledByName, x.cancelledAt) : x.status === 'pending' ? <span className="font-normal text-muted">Awaiting decision</span> : who(x.decidedByName, x.decidedAt)}</Fact>
            {x.decisionNote && <Fact label="Decision note">{x.decisionNote}</Fact>}
          </div>
          <div><p className="text-xs text-muted">Reason</p><p className="mt-0.5 text-sm">{x.reason}</p></div>
          {days.length > 0 && <div><p className="mb-2 text-xs text-muted">Day by day</p><div className="flex flex-wrap gap-1.5">{days.map(([date, v]) => <span key={date} className="rounded-md bg-surface-2 px-2 py-1 text-xs tabular">{fmtDate(date, 'EEE d MMM')}{v === 0.5 ? ' · ½' : ''}</span>)}</div></div>}
          {x.balance && !x.balance.unlimited && (
            <div className="rounded-xl border p-4"><p className="mb-2 text-sm font-semibold">{x.leaveTypeName} balance ({x.startDate.slice(0, 4)})</p>
              <div className="grid grid-cols-4 gap-3 text-center">{[['Entitled', x.balance.allocated + x.balance.carriedForward + x.balance.adjustment], ['Used', x.balance.used], ['Pending', x.balance.pending], ['Available', x.balance.available]].map(([k, v]) => <div key={k as string}><p className="text-lg font-semibold tabular">{v}</p><p className="text-xs text-muted">{k}</p></div>)}</div></div>
          )}
          {x.clashes?.length > 0 && (
            <div><p className="mb-2 text-sm font-semibold">Also away on these dates (same manager)</p>
              <ul className="divide-y rounded-xl border">{x.clashes.map((c: any) => <li key={c.id} className="flex items-center gap-3 px-4 py-2 text-sm"><Avatar name={c.name} size={22} /><span className="flex-1 font-medium">{c.name}</span><span className="text-xs text-muted">{fmtDate(c.startDate, 'd MMM')}{c.endDate !== c.startDate && ` → ${fmtDate(c.endDate, 'd MMM')}`} · {c.type}</span><StatusBadge status={c.status} /></li>)}</ul></div>
          )}
          {canDecide && pending && <Field label="Note (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Shown to the employee" /></Field>}
          <div><p className="mb-3 text-sm font-semibold">History</p><Timeline items={x.history} /></div>
        </div>
      )}
    </Sheet>
  );
}

function Requests({ scope }: { scope: 'mine' | 'approvals' | 'team' | 'all' }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState(scope === 'approvals' ? 'pending' : '');
  const [sel, setSel] = useState<any>(null);
  const [note, setNote] = useState('');
  const { data, isLoading } = useQuery({ queryKey: ['leave', 'requests', scope, status], queryFn: () => api.get<any[]>('/leave/requests', { scope, status }) });
  const done = () => { qc.invalidateQueries({ queryKey: ['leave'] }); qc.invalidateQueries({ queryKey: ['attendance'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); setSel(null); setNote(''); };
  const decide = useMutation({ mutationFn: (a: boolean) => api.post(`/leave/requests/${idOf(sel)}/${a ? 'approve' : 'reject'}`, { note: note || undefined }), onSuccess: done, onError: (e) => toast.error(e) });
  const cancel = useMutation({ mutationFn: (id: string) => api.post(`/leave/requests/${id}/cancel`), onSuccess: done, onError: (e) => toast.error(e) });
  const cols = [
    ...(scope !== 'mine' ? [{ header: 'Person', accessorKey: 'user', cell: ({ row: { original: r } }: any) => <div className="flex items-center gap-2.5"><Avatar name={r.user.name} size={28} /><span className="font-medium">{r.user.name}</span></div> }] : []),
    { header: 'Type', accessorKey: 'leaveTypeName', cell: ({ getValue, row: { original: r } }: any) => <span>{getValue()}{r.paid === false && <Badge tone="outline" className="ml-2">Unpaid</Badge>}</span> },
    { header: 'Dates', accessorKey: 'startDate', cell: ({ row: { original: r } }: any) => <span className="whitespace-nowrap">{fmtDate(r.startDate, 'd MMM')}{r.endDate !== r.startDate && ` → ${fmtDate(r.endDate, 'd MMM')}`}{r.halfDay && <span className="text-muted"> ({r.halfDay} half)</span>}</span> },
    { header: 'Days', accessorKey: 'days', cell: ({ getValue }: any) => <span className="tabular font-medium">{getValue()}</span> },
    { header: 'Reason', accessorKey: 'reason', enableSorting: false, cell: ({ getValue }: any) => <span className="line-clamp-1 max-w-xs text-muted">{getValue()}</span> },
    { header: 'Applied', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="whitespace-nowrap text-muted">{fmtDate(getValue(), 'd MMM, h:mm a')}</span> },
    { header: 'Decided by', accessorKey: 'decidedByName', enableSorting: false, cell: ({ row: { original: r } }: any) => r.status === 'pending' ? <span className="text-muted">{r.approverName ? `Waiting for ${r.approverName}` : 'Waiting'}</span> : <span className="text-muted">{r.cancelledByName ?? r.decidedByName ?? '—'}</span> },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
    { header: '', id: 'a', enableSorting: false, cell: ({ row: { original: r } }: any) => scope === 'mine' ? (['pending', 'approved'].includes(r.status) && r.startDate > toYmd(new Date()) ? <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); cancel.mutate(idOf(r)); }}>Cancel</Button> : null) : r.status === 'pending' && <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setSel(r); }}>Review</Button> },
  ];
  return (
    <>
      <div className="mb-4 w-44"><Select allowEmpty emptyLabel="Any status" placeholder="Any status" value={status} onChange={setStatus} options={['pending', 'approved', 'rejected', 'cancelled'].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} /></div>
      <DataTable columns={cols as any} data={data} loading={isLoading} onRowClick={setSel} empty={{ icon: Plane, title: 'No leave requests' }} />
      <LeaveSheet r={sel} canDecide={scope === 'approvals'} note={note} setNote={setNote} deciding={decide.isPending} onDecide={(a) => decide.mutate(a)} onClose={() => { setSel(null); setNote(''); }} />
    </>
  );
}

function WhoIsOut() {
  const from = toYmd(new Date());
  const to = toYmd(addDays(new Date(), 30));
  const { data, isLoading } = useQuery({ queryKey: ['leave', 'out', from], queryFn: () => api.get<any[]>('/leave/calendar', { from, to }) });
  return (
    <Card className="divide-y overflow-hidden">
      {isLoading ? <div className="p-5"><Skeleton className="h-16" /></div> : !data?.length ? <EmptyState icon={Plane} title="No one is away in the next 30 days" /> : data.map((l) => (
        <div key={l.id} className="flex items-center gap-4 px-5 py-3"><Avatar name={l.name} size={32} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{l.name}</p><p className="text-xs text-muted">{l.type}{l.halfDay ? ` (${l.halfDay} half)` : ''}</p></div><span className="text-sm text-muted">{fmtDate(l.startDate, 'EEE d MMM')}{l.endDate !== l.startDate && ` → ${fmtDate(l.endDate, 'd MMM')}`}</span><Badge>{l.days} d</Badge></div>
      ))}
    </Card>
  );
}

export default function LeavePage() {
  const { can } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [apply, setApply] = useState(false);
  const { data: balances, isLoading } = useQuery({ queryKey: ['leave', 'balances'], queryFn: () => api.get<any[]>('/leave/balances'), enabled: can('leave.self') });
  const approver = can('leave.approve');
  const tab = sp.get('tab') ?? (can('leave.self') ? 'mine' : approver ? 'approvals' : 'all');
  return (
    <>
      <PageHeader title="Leave" description="Your balances, requests and what your team has coming up." actions={can('leave.self') && <Button onClick={() => setApply(true)}><Plus />Request leave</Button>} />
      {can('leave.self') && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {isLoading ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />) : balances?.map((b) => {
            const total = b.allocated + b.carriedForward + b.adjustment;
            return (
              <Card key={b.leaveTypeId} className="p-4"><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-medium"><span className="h-2.5 w-2.5 rounded-full" style={{ background: b.color }} />{b.name}</span><Badge tone="outline">{b.code}</Badge></div>
                <p className="mt-3 text-3xl font-semibold tabular">{b.unlimited ? '∞' : b.available}<span className="ml-1 text-sm font-normal text-muted">{b.unlimited ? 'unlimited' : `of ${total} left`}</span></p>
                {!b.unlimited && <Progress className="mt-3" value={total ? ((b.used + b.pending) / total) * 100 : 0} tone={b.available <= 0 ? 'bad' : 'brand'} />}
                <p className="mt-2 text-xs text-muted">{b.used} used{b.pending ? ` · ${b.pending} pending` : ''}{b.carriedForward ? ` · ${b.carriedForward} carried` : ''}</p></Card>
            );
          })}
        </div>
      )}
      <Tabs value={tab} onValueChange={(t) => setSp({ tab: t })}>
        <TabsList>{can('leave.self') && <TabsTrigger value="mine">My requests</TabsTrigger>}{approver && <TabsTrigger value="approvals">To approve</TabsTrigger>}<TabsTrigger value="out">Who's away</TabsTrigger>{can('leave.view_all') && <TabsTrigger value="all">Everyone</TabsTrigger>}</TabsList>
        {can('leave.self') && <TabsContent value="mine"><Requests scope="mine" /></TabsContent>}
        {approver && <TabsContent value="approvals"><Requests scope="approvals" /></TabsContent>}
        <TabsContent value="out"><WhoIsOut /></TabsContent>
        {can('leave.view_all') && <TabsContent value="all"><Requests scope="all" /></TabsContent>}
      </Tabs>
      <ApplyModal open={apply} onClose={() => setApply(false)} balances={balances ?? []} />
    </>
  );
}

// ------------------------------------------------------------------------------ setup
function TypeForm({ t, onClose }: { t: any | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState<any>({});
  useEffect(() => { if (t) setF(t.id ? { ...t } : { name: '', code: '', paid: true, annualQuota: 12, unlimited: false, carryForwardMax: 0, allowHalfDay: true, requiresApproval: true, minNoticeDays: 0, color: '#6366f1', active: true }); }, [t]);
  const save = useMutation({ mutationFn: () => { const b = { name: f.name, code: f.code, paid: !!f.paid, annualQuota: +f.annualQuota, unlimited: !!f.unlimited, carryForwardMax: +f.carryForwardMax, allowHalfDay: !!f.allowHalfDay, requiresApproval: !!f.requiresApproval, minNoticeDays: +f.minNoticeDays, color: f.color, active: f.active !== false }; return f.id ? api.put(`/leave/types/${f.id}`, b) : api.post('/leave/types', b); }, onSuccess: () => { qc.invalidateQueries({ queryKey: ['leave'] }); onClose(); }, onError: (e) => toast.error(e) });
  const sw = (k: string, label: string, hint?: string) => <label className="flex items-start gap-3 text-sm"><Switch className="mt-0.5" checked={!!f[k]} onCheckedChange={(v) => setF({ ...f, [k]: v })} /><span>{label}{hint && <span className="block text-xs text-muted">{hint}</span>}</span></label>;
  return (
    <Modal open={!!t} onOpenChange={(o) => !o && onClose()} size="lg" title={f.id ? 'Edit leave type' : 'New leave type'} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.isPending} disabled={!f.name?.trim() || !f.code?.trim()} onClick={() => save.mutate()}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required><Input value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Code" required><Input value={f.code ?? ''} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} maxLength={6} /></Field>
        <Field label="Days per year"><Input type="number" min="0" disabled={f.unlimited} value={f.annualQuota ?? 0} onChange={(e) => setF({ ...f, annualQuota: e.target.value })} /></Field><Field label="Carry forward up to (days)"><Input type="number" min="0" value={f.carryForwardMax ?? 0} onChange={(e) => setF({ ...f, carryForwardMax: e.target.value })} /></Field>
        <Field label="Notice required (days)"><Input type="number" min="0" value={f.minNoticeDays ?? 0} onChange={(e) => setF({ ...f, minNoticeDays: e.target.value })} /></Field><Field label="Colour"><Input type="color" className="h-9 p-1" value={f.color ?? '#6366f1'} onChange={(e) => setF({ ...f, color: e.target.value })} /></Field>
        <div className="space-y-3 sm:col-span-2">{sw('paid', 'Paid leave', 'Unpaid leave counts as a full-day deduction in attendance')}{sw('unlimited', 'No limit', 'e.g. loss of pay')}{sw('allowHalfDay', 'Allow half days')}{sw('requiresApproval', 'Needs approval', 'Off = approved instantly')}{f.id && sw('active', 'Active')}</div>
      </div>
    </Modal>
  );
}

function Adjust({ open, onClose, types }: { open: boolean; onClose: () => void; types: any[] }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { options } = usePeople();
  const [f, setF] = useState<any>({ userId: '', leaveTypeId: '', delta: '1', note: '' });
  const m = useMutation({ mutationFn: () => api.post('/leave/balances/adjust', { userId: f.userId, leaveTypeId: f.leaveTypeId, year: new Date().getFullYear(), delta: +f.delta, note: f.note }), onSuccess: () => { toast.success('Balance adjusted'); qc.invalidateQueries({ queryKey: ['leave'] }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Adjust leave balance" description="Add (positive) or remove (negative) days for this year."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.userId || !f.leaveTypeId || !f.note.trim() || !+f.delta} onClick={() => m.mutate()}>Apply</Button></>}>
      <div className="space-y-4"><Field label="Person"><Combobox value={f.userId} onChange={(v) => setF({ ...f, userId: v })} options={options} placeholder="Choose person…" /></Field><Field label="Leave type"><Select value={f.leaveTypeId} onChange={(v) => setF({ ...f, leaveTypeId: v })} options={types.map((t) => ({ value: t.id, label: t.name }))} /></Field><Field label="Days (+/−)"><Input type="number" step="0.5" value={f.delta} onChange={(e) => setF({ ...f, delta: e.target.value })} /></Field><Field label="Reason" required><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field></div>
    </Modal>
  );
}

export function LeaveSetup() {
  const { can } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ['leave', 'types', 'all'], queryFn: () => api.get<any[]>('/leave/types', { all: true }) });
  const [edit, setEdit] = useState<any | null>(null);
  const [adj, setAdj] = useState(false);
  return (
    <>
      <PageHeader title="Leave setup" description="Define the kinds of leave your company offers." actions={<>{can('leave.adjust') && <Button variant="outline" onClick={() => setAdj(true)}><SlidersHorizontal />Adjust a balance</Button>}<Button onClick={() => setEdit({})}><Plus />New type</Button></>} />
      {isLoading ? <Skeleton className="h-48" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data?.map((t) => (
            <Card key={t.id} className={cn('p-5', !t.active && 'opacity-60')}><div className="flex items-start justify-between"><div className="flex items-center gap-3"><span className="h-10 w-1.5 rounded-full" style={{ background: t.color }} /><div><h3 className="font-semibold">{t.name}</h3><p className="text-xs text-muted">{t.code} · {t.paid ? 'Paid' : 'Unpaid'}</p></div></div><Button variant="ghost" size="icon-sm" onClick={() => setEdit(t)}><Pencil /></Button></div>
              <div className="mt-4 flex flex-wrap gap-1.5"><Badge>{t.unlimited ? 'No limit' : `${t.annualQuota} days / year`}</Badge>{t.carryForwardMax > 0 && <Badge tone="outline">carry {t.carryForwardMax}</Badge>}{t.allowHalfDay && <Badge tone="outline">half days</Badge>}{!t.requiresApproval && <Badge tone="info">auto-approved</Badge>}{t.minNoticeDays > 0 && <Badge tone="outline">{t.minNoticeDays}d notice</Badge>}{!t.active && <Badge tone="warn">inactive</Badge>}</div></Card>
          ))}
        </div>
      )}
      <TypeForm t={edit} onClose={() => setEdit(null)} /><Adjust open={adj} onClose={() => setAdj(false)} types={data ?? []} />
    </>
  );
}
