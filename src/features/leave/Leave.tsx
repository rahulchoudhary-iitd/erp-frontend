import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, Plane, Plus, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { DatePicker } from '@/components/ui/date-picker';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { Avatar, EmptyState, PageHeader, Progress, Skeleton, Switch } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { fmtDate, toYmd } from '@/lib/format';
import { idOf, usePeople } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { addDays } from 'date-fns';

function ApplyModal({ open, onClose, balances }: { open: boolean; onClose: () => void; balances: any[] }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState<any>({ leaveTypeId: '', startDate: toYmd(new Date()), endDate: toYmd(new Date()), half: '', reason: '' });
  useEffect(() => { if (open) setF({ leaveTypeId: balances[0]?.leaveTypeId ?? '', startDate: toYmd(new Date()), endDate: toYmd(new Date()), half: '', reason: '' }); }, [open]);
  const bal = balances.find((b) => b.leaveTypeId === f.leaveTypeId);
  const m = useMutation({ mutationFn: () => api.post('/leave/requests', { leaveTypeId: f.leaveTypeId, startDate: f.startDate, endDate: f.half ? f.startDate : f.endDate, halfDay: f.half || undefined, reason: f.reason }), onSuccess: () => { toast.success('Leave requested', 'Your manager has been notified.'); qc.invalidateQueries({ queryKey: ['leave'] }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Request leave" description="Weekly offs and holidays inside the range are not counted."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.leaveTypeId || !f.reason.trim()} onClick={() => m.mutate()}>Submit request</Button></>}>
      <div className="space-y-4">
        <Field label="Leave type"><Select value={f.leaveTypeId} onChange={(v) => setF({ ...f, leaveTypeId: v })} options={balances.map((b) => ({ value: b.leaveTypeId, label: b.name, hint: b.unlimited ? 'unlimited' : `${b.available} left` }))} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label={f.half ? 'Date' : 'From'}><DatePicker value={f.startDate} onChange={(v) => setF({ ...f, startDate: v, endDate: f.endDate < v ? v : f.endDate })} /></Field>{!f.half && <Field label="To"><DatePicker value={f.endDate} min={f.startDate} onChange={(v) => setF({ ...f, endDate: v })} /></Field>}</div>
        <label className="flex items-center gap-3 text-sm"><Switch checked={!!f.half} onCheckedChange={(v) => setF({ ...f, half: v ? 'first' : '' })} />Half day</label>
        {f.half && <Field label="Which half"><Select value={f.half} onChange={(v) => setF({ ...f, half: v })} options={[{ value: 'first', label: 'First half' }, { value: 'second', label: 'Second half' }]} /></Field>}
        {bal && !bal.unlimited && <p className="rounded-lg bg-surface-2 p-3 text-sm text-muted">You have <b className="text-fg">{bal.available}</b> day(s) of {bal.name} available.</p>}
        <Field label="Reason" required><Textarea rows={3} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      </div>
    </Modal>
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
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
    { header: '', id: 'a', enableSorting: false, cell: ({ row: { original: r } }: any) => scope === 'mine' ? (['pending', 'approved'].includes(r.status) && r.startDate > toYmd(new Date()) ? <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); cancel.mutate(idOf(r)); }}>Cancel</Button> : null) : r.status === 'pending' && <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setSel(r); }}>Review</Button> },
  ];
  return (
    <>
      <div className="mb-4 w-44"><Select allowEmpty emptyLabel="Any status" placeholder="Any status" value={status} onChange={setStatus} options={['pending', 'approved', 'rejected', 'cancelled'].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} /></div>
      <DataTable columns={cols as any} data={data} loading={isLoading} empty={{ icon: Plane, title: 'No leave requests' }} />
      <Modal open={!!sel} onOpenChange={(o) => !o && setSel(null)} title="Leave request" description={sel && `${sel.user.name} · ${sel.leaveTypeName}`}
        footer={<><Button variant="outline" className="text-bad" loading={decide.isPending} onClick={() => decide.mutate(false)}><X />Reject</Button><Button loading={decide.isPending} onClick={() => decide.mutate(true)}><Check />Approve</Button></>}>
        {sel && <div className="space-y-4 text-sm"><div className="grid grid-cols-2 gap-3"><div className="rounded-lg bg-surface-2 p-3"><p className="text-xs text-muted">Dates</p><p className="mt-0.5 font-medium">{fmtDate(sel.startDate)} → {fmtDate(sel.endDate)}</p></div><div className="rounded-lg bg-surface-2 p-3"><p className="text-xs text-muted">Working days</p><p className="mt-0.5 font-medium">{sel.days}</p></div></div><div><p className="text-xs text-muted">Reason</p><p className="mt-1">{sel.reason}</p></div><Field label="Note (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>}
      </Modal>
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
      <span hidden>{String(CardBody)}</span>
    </>
  );
}
