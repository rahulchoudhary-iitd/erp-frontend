import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Avatar } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { ReportsToNote, useManager } from '@/components/ReportsTo';
import { api } from '@/lib/api';
import { fmtDate, fmtDateTime, hm12, todayYmd } from '@/lib/format';
import { idOf } from '@/lib/queries';
import { useToast } from '@/lib/toast';

function LogDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { ok: hasManager } = useManager();
  const [f, setF] = useState({ date: todayYmd(), startTime: '', endTime: '', reason: '' });
  const m = useMutation({
    mutationFn: () => api.post('/attendance/extra-work', f),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['extra'] }); setF({ date: todayYmd(), startTime: '', endTime: '', reason: '' }); onClose(); toast.success('Sent for approval'); },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Log extra hours" description="Time worked outside your shift, or on a day off. It is paid on top of the month once your manager approves."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.date || !f.startTime || !f.endTime || !f.reason.trim() || !hasManager} onClick={() => m.mutate()}>Send request</Button></>}>
      <div className="space-y-4">
        <ReportsToNote what="an extra hours request" />
        <Field label="Date" required><Input type="date" max={todayYmd()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From" required><Input type="time" value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} /></Field>
          <Field label="To" required><Input type="time" value={f.endTime} onChange={(e) => setF({ ...f, endTime: e.target.value })} /></Field>
        </div>
        <p className="text-xs text-muted">These hours cannot overlap your shift on a working day or another extra hours entry.</p>
        <Field label="Reason" required><Textarea rows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Night dispatch" /></Field>
      </div>
    </Modal>
  );
}

function List({ scope }: { scope: 'mine' | 'approvals' | 'all' }) {
  const [status, setStatus] = useState(scope === 'approvals' ? 'pending' : '');
  const qc = useQueryClient();
  const toast = useToast();
  const { data, isLoading } = useQuery({ queryKey: ['extra', scope, status], queryFn: () => api.get<any[]>('/attendance/extra-work', { scope, status }) });
  const done = () => { qc.invalidateQueries({ queryKey: ['extra'] }); qc.invalidateQueries({ queryKey: ['attendance'] }); };
  const act = useMutation({ mutationFn: ({ id, what }: { id: string; what: 'approve' | 'reject' | 'cancel' }) => api.post(`/attendance/extra-work/${id}/${what}`, {}), onSuccess: done, onError: (e) => toast.error(e) });
  const cols = [
    ...(scope !== 'mine' ? [{ header: 'Person', accessorKey: 'user', cell: ({ row: { original: r } }: any) => <div className="flex items-center gap-2.5"><Avatar name={r.user.name} size={28} /><span className="font-medium">{r.user.name}</span></div> }] : []),
    { header: 'Date', accessorKey: 'date', cell: ({ getValue }: any) => fmtDate(getValue(), 'EEE, d MMM yyyy') },
    { header: 'Time', accessorKey: 'startTime', enableSorting: false, cell: ({ row: { original: r } }: any) => <span className="tabular text-muted">{hm12(r.startTime)} → {hm12(r.endTime)}</span> },
    { header: 'Hours', accessorKey: 'hours', cell: ({ getValue }: any) => <span className="tabular">{getValue()}</span> },
    { header: 'Worth (days)', accessorKey: 'days', cell: ({ getValue }: any) => <span className="tabular">{getValue()}</span> },
    { header: 'Reason', accessorKey: 'reason', enableSorting: false, cell: ({ getValue }: any) => <span className="line-clamp-1 max-w-xs text-muted">{getValue()}</span> },
    { header: 'Asked', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="whitespace-nowrap text-muted">{fmtDateTime(getValue())}</span> },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
    { header: '', id: 'a', enableSorting: false, cell: ({ row: { original: r } }: any) => r.status === 'pending' && (scope === 'mine'
      ? <Button size="sm" variant="ghost" onClick={() => act.mutate({ id: idOf(r), what: 'cancel' })}>Cancel</Button>
      : <div className="flex gap-1.5"><Button size="sm" variant="outline" className="text-bad" onClick={() => act.mutate({ id: idOf(r), what: 'reject' })}><X />Reject</Button><Button size="sm" onClick={() => act.mutate({ id: idOf(r), what: 'approve' })}><Check />Approve</Button></div>) },
  ];
  return (
    <>
      <div className="mb-4 w-44"><Select allowEmpty emptyLabel="Any status" placeholder="Any status" value={status} onChange={setStatus} options={['pending', 'approved', 'rejected', 'cancelled'].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} /></div>
      <DataTable columns={cols as any} data={data} loading={isLoading} empty={{ icon: Clock, title: 'No extra hours', description: scope === 'mine' ? 'Log time you worked outside your shift or on a day off.' : 'Nothing to review.' }} />
    </>
  );
}

export function ExtraHours({ scope, canLog }: { scope: 'mine' | 'approvals' | 'all'; canLog?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {canLog && <div className="mb-4"><Button onClick={() => setOpen(true)}><Plus />Log extra hours</Button></div>}
      <List scope={scope} />
      <LogDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
