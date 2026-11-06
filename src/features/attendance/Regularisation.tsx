import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, FileClock, X } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Sheet } from '@/components/ui/dialog';
import { Fact, Timeline } from '@/components/Timeline';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { Avatar, PageHeader } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime, hm12 } from '@/lib/format';
import { idOf } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { ExtraHours } from './ExtraHours';

function Decide({ req, canDecide, onClose }: { req: any | null; canDecide: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const id = req ? idOf(req) : null;
  const { data: d } = useQuery({ queryKey: ['regs', 'detail', id], queryFn: () => api.get<any>(`/attendance/regularisations/${id}`), enabled: !!id });
  const x = d ?? req;
  const m = useMutation({ mutationFn: (approve: boolean) => api.post(`/attendance/regularisations/${id}/${approve ? 'approve' : 'reject'}`, { note: note || undefined }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['regs'] }); qc.invalidateQueries({ queryKey: ['attendance'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); setNote(''); onClose(); }, onError: (e) => toast.error(e) });
  const pending = x?.status === 'pending';
  return (
    <Sheet open={!!req} onOpenChange={(o) => !o && onClose()} width="max-w-xl" title="Regularisation request" description={x && `${x.user?.name} · ${fmtDate(x.date, 'EEE, d MMM yyyy')}`}
      footer={canDecide && pending ? <><Button variant="outline" className="text-bad" loading={m.isPending} onClick={() => m.mutate(false)}><X />Reject</Button><Button loading={m.isPending} onClick={() => m.mutate(true)}><Check />Approve</Button></> : undefined}>
      {x && (
        <div className="space-y-6 p-5">
          <StatusBadge status={x.status} />
          <div className="grid grid-cols-2 gap-4">
            <Fact label="Person"><span className="flex items-center gap-2"><Avatar name={x.user?.name} size={24} />{x.user?.name}</span></Fact>
            <Fact label="Asked on">{fmtDateTime(x.createdAt)}</Fact>
            <Fact label="Excuses">{x.type === 'both' ? 'Arrival & departure' : x.type === 'in' ? 'Arrival' : 'Departure'}</Fact>
            <Fact label="Times claimed"><span className="tabular">{x.inTime ? hm12(x.inTime) : '—'} → {x.outTime ? hm12(x.outTime) : '—'}</span></Fact>
            <Fact label="Reports to">{x.managerName ?? '—'}</Fact>
            <Fact label="Approver assigned">{x.approverName ?? 'Anyone with approval rights'}</Fact>
            <Fact label={x.status === 'rejected' ? 'Rejected by' : x.status === 'cancelled' ? 'Cancelled by' : 'Approved by'}>{x.status === 'pending' ? <span className="font-normal text-muted">Awaiting decision</span> : x.status === 'cancelled' ? <span>{x.cancelledByName ?? '—'}<span className="block text-xs font-normal text-muted">{fmtDateTime(x.cancelledAt)}</span></span> : <span>{x.decidedByName ?? '—'}<span className="block text-xs font-normal text-muted">{fmtDateTime(x.decidedAt)}</span></span>}</Fact>
            {x.decisionNote && <Fact label="Decision note">{x.decisionNote}</Fact>}
          </div>
          <div><p className="text-xs text-muted">Reason</p><p className="mt-0.5 text-sm">{x.reason}</p></div>
          {d && (
            <div className="rounded-xl border p-4">
              <p className="mb-2 text-sm font-semibold">What the system recorded that day{d.shift && <span className="ml-2 text-xs font-normal text-muted">{d.shift.name} · {hm12(d.shift.startTime)} – {hm12(d.shift.endTime)}</span>}</p>
              {d.punches.length ? <ul className="divide-y text-sm">{d.punches.map((p: any) => <li key={p.id} className="flex items-center gap-3 py-1.5"><span className="tabular font-medium">{hm12(p.time)}</span><span className="capitalize text-muted">{p.source}</span>{p.note && <span className="text-xs text-muted">{p.note}</span>}{p.rejected && <span className="text-xs text-bad">not counted: {p.rejected}</span>}</li>)}</ul> : <p className="text-sm text-muted">No punches at all on this day.</p>}
            </div>
          )}
          {canDecide && pending && <Field label="Note to requester (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
          <div><p className="mb-3 text-sm font-semibold">History</p><Timeline items={x.history} /></div>
        </div>
      )}
    </Sheet>
  );
}

function List({ scope }: { scope: 'mine' | 'approvals' | 'all' }) {
  const [status, setStatus] = useState(scope === 'approvals' ? 'pending' : '');
  const [sel, setSel] = useState<any>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const { data, isLoading } = useQuery({ queryKey: ['regs', scope, status], queryFn: () => api.get<any[]>('/attendance/regularisations', { scope, status }) });
  const cancel = useMutation({ mutationFn: (id: string) => api.post(`/attendance/regularisations/${id}/cancel`), onSuccess: () => qc.invalidateQueries({ queryKey: ['regs'] }), onError: (e) => toast.error(e) });
  const cols = [
    ...(scope !== 'mine' ? [{ header: 'Person', accessorKey: 'user', cell: ({ row: { original: r } }: any) => <div className="flex items-center gap-2.5"><Avatar name={r.user.name} size={28} /><span className="font-medium">{r.user.name}</span></div> }] : []),
    { header: 'Date', accessorKey: 'date', cell: ({ getValue }: any) => fmtDate(getValue(), 'EEE, d MMM yyyy') },
    { header: 'Type', accessorKey: 'type', cell: ({ getValue }: any) => <span className="capitalize">{getValue()}</span> },
    { header: 'Times', accessorKey: 'inTime', enableSorting: false, cell: ({ row: { original: r } }: any) => <span className="tabular text-muted">{r.inTime ? hm12(r.inTime) : '—'} → {r.outTime ? hm12(r.outTime) : '—'}</span> },
    { header: 'Reason', accessorKey: 'reason', enableSorting: false, cell: ({ getValue }: any) => <span className="line-clamp-1 max-w-xs text-muted">{getValue()}</span> },
    { header: 'Asked', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="whitespace-nowrap text-muted">{fmtDateTime(getValue())}</span> },
    { header: 'Decided by', accessorKey: 'decidedByName', enableSorting: false, cell: ({ row: { original: r } }: any) => r.status === 'pending' ? <span className="text-muted">{r.approverName ? `Waiting for ${r.approverName}` : 'Waiting'}</span> : <span className="text-muted">{r.cancelledByName ?? r.decidedByName ?? '—'}</span> },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
    { header: '', id: 'a', enableSorting: false, cell: ({ row: { original: r } }: any) => r.status === 'pending' && (scope === 'mine' ? <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); cancel.mutate(idOf(r)); }}>Cancel</Button> : <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setSel(r); }}>Review</Button>) },
  ];
  return (
    <>
      <div className="mb-4 w-44"><Select allowEmpty emptyLabel="Any status" placeholder="Any status" value={status} onChange={setStatus} options={['pending', 'approved', 'rejected', 'cancelled'].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} /></div>
      <DataTable columns={cols as any} data={data} loading={isLoading} onRowClick={setSel} empty={{ icon: FileClock, title: 'No requests', description: scope === 'mine' ? 'Open a day in "My attendance" to request a correction.' : 'Nothing to review.' }} />
      <Decide req={sel} canDecide={scope !== 'mine'} onClose={() => setSel(null)} />
    </>
  );
}

export default function RegularisationPage() {
  const { can } = useAuth();
  const approver = can('attendance.approve');
  return (
    <>
      <PageHeader title="Regularisation" description="Forgot to punch, or the device was down? Ask for the day to be corrected. Worked outside your shift? Log extra hours." />
      <Tabs defaultValue={approver ? 'approvals' : 'mine'}>
        <TabsList>{approver && <TabsTrigger value="approvals">To approve</TabsTrigger>}<TabsTrigger value="mine">My requests</TabsTrigger>{approver && <TabsTrigger value="xapprovals">Extra hours to approve</TabsTrigger>}<TabsTrigger value="xmine">My extra hours</TabsTrigger>{can('attendance.view_all') && <TabsTrigger value="all">Everyone</TabsTrigger>}</TabsList>
        {approver && <TabsContent value="approvals"><List scope="approvals" /></TabsContent>}
        <TabsContent value="mine"><List scope="mine" /></TabsContent>
        {approver && <TabsContent value="xapprovals"><ExtraHours scope="approvals" /></TabsContent>}
        <TabsContent value="xmine"><ExtraHours scope="mine" canLog={can('attendance.self')} /></TabsContent>
        {can('attendance.view_all') && <TabsContent value="all"><List scope="all" /></TabsContent>}
      </Tabs>
    </>
  );
}
