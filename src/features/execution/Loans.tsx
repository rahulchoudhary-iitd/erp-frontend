import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, PackageCheck, Repeat, Stamp, Undo2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/menus';
import { PageHeader } from '@/components/ui/misc';
import { Timeline } from '@/components/Timeline';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, money, num } from '@/lib/format';
import { useToast } from '@/lib/toast';
import { loanNo, reqNo } from './shared';

type Action = { kind: 'send' | 'receive' | 'permanent'; loan: any };

function QtyModal({ a, onClose }: { a: Action; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const l = a.loan;
  const max = a.kind === 'receive' ? l.returningQty : a.kind === 'send' ? l.outstanding - l.returningQty - (l.permanentRequest?.qty ?? 0) : l.outstanding - l.returningQty;
  const [qty, setQty] = useState(String(max));
  const [note, setNote] = useState('');
  const path = { send: 'send-back', receive: 'receive-back', permanent: 'permanent' }[a.kind];
  const m = useMutation({ mutationFn: () => api.post(`/execution/loans/${l.id}/${path}`, { qty: +qty, note: note || undefined }), onSuccess: () => { toast.success('Done'); qc.invalidateQueries({ queryKey: ['exec-loans'] }); onClose(); }, onError: (e) => toast.error(e) });
  const title = { send: `Send ${l.itemName} back to ${l.fromName}`, receive: `Receive ${l.itemName} back from ${l.toName}`, permanent: `Keep ${l.itemName} for good` }[a.kind];
  const desc = {
    send: 'The lending site confirms when it arrives; stock and cost move back then.',
    receive: `Stock and cost move back at the loan's cost${l.unitCost !== undefined ? ` (${money(l.unitCost)} per ${l.unit})` : ''}.`,
    permanent: "Needs the lending site's project manager and procurement to approve. The cost already sits with the borrowing site, so it does not change.",
  }[a.kind];
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="sm" title={title} description={desc}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!(+qty > 0 && +qty <= max + 1e-9)} onClick={() => m.mutate()}>Confirm</Button></>}>
      <div className="space-y-4">
        <Field label={`Quantity (${l.unit})`} hint={`Up to ${num(max)}`}><Input type="number" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        {a.kind !== 'receive' && <Field label={a.kind === 'permanent' ? 'Reason' : 'Note'}><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
      </div>
    </Modal>
  );
}

function DecideModal({ loan, as, onClose }: { loan: any; as: 'provider' | 'procurement'; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const m = useMutation({ mutationFn: (approve: boolean) => api.post(`/execution/loans/${loan.id}/permanent/decision`, { as, approve, note: note || undefined }), onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['exec-loans'] }); onClose(); }, onError: (e) => toast.error(e) });
  const r = loan.permanentRequest;
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="sm" title={`Make ${num(r.qty)} ${loan.unit} ${loan.itemName} permanent?`} description={`${loan.toName} asked to keep it${r.reason ? `: "${r.reason}"` : ''}. You approve as ${as === 'provider' ? `${loan.fromName}'s project manager` : 'procurement'}.`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="outline" className="text-bad" loading={m.isPending && m.variables === false} onClick={() => m.mutate(false)}><X />Refuse</Button><Button loading={m.isPending && m.variables === true} onClick={() => m.mutate(true)}><Check />Approve</Button></>}>
      <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Modal>
  );
}

/** Material lent between sites: quantity and cost sit with the borrower until returned or made permanent. */
export default function LoansPage() {
  const { can, me } = useAuth();
  const [status, setStatus] = useState('open');
  const [action, setAction] = useState<Action | null>(null);
  const [deciding, setDeciding] = useState<{ loan: any; as: 'provider' | 'procurement' } | null>(null);
  const [open, setOpen] = useState<any | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['exec-loans', status], queryFn: () => api.get<any[]>('/execution/loans', { status: status || undefined }) });
  // a notification link opens the loan straight away (?open=<id>), whatever its status
  const [sp, setSp] = useSearchParams();
  const want = sp.get('open');
  const all = useQuery({ queryKey: ['exec-loans', ''], queryFn: () => api.get<any[]>('/execution/loans'), enabled: !!want });
  useEffect(() => {
    if (!want || !all.data) return;
    const l = all.data.find((x) => x.id === want);
    if (l) { setOpen(l); if (l.status !== status && status) setStatus(l.status); }
    setSp({}, { replace: true });
  }, [want, all.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const sites = useQuery({ queryKey: ['exec-sites', true], queryFn: () => api.get<any[]>('/execution/sites', { mine: true }) });
  const uid = me?.user.id;
  const site = (pid: string) => sites.data?.find((s) => s.projectId === pid);
  const supervises = (pid: string) => site(pid)?.supervisorId === uid;
  const manages = (pid: string) => site(pid)?.managerId === uid;
  const costs = can('execution.view_costs');
  const actions = (l: any) => {
    if (l.status !== 'open') return null;
    const r = l.permanentRequest;
    const out: React.ReactNode[] = [];
    if (supervises(l.toProjectId) && l.outstanding - l.returningQty - (r?.qty ?? 0) > 1e-9) out.push(<Button key="s" size="sm" variant="outline" onClick={() => setAction({ kind: 'send', loan: l })}><Undo2 />Send back</Button>);
    if (supervises(l.fromProjectId) && l.returningQty > 1e-9) out.push(<Button key="r" size="sm" onClick={() => setAction({ kind: 'receive', loan: l })}><PackageCheck />Receive back</Button>);
    if (!r && (supervises(l.toProjectId) || manages(l.toProjectId) || can('execution.approve_procurement')) && l.outstanding - l.returningQty > 1e-9) out.push(<Button key="p" size="sm" variant="ghost" onClick={() => setAction({ kind: 'permanent', loan: l })}><Stamp />Keep for good</Button>);
    if (r && r.requestedBy !== uid) {
      if (!r.providerApprovedBy && can('execution.approve_pm') && manages(l.fromProjectId) && r.procurementApprovedBy !== uid) out.push(<Button key="dp" size="sm" onClick={() => setDeciding({ loan: l, as: 'provider' })}>Decide as lender PM</Button>);
      if (!r.procurementApprovedBy && can('execution.approve_procurement') && r.providerApprovedBy !== uid) out.push(<Button key="dq" size="sm" onClick={() => setDeciding({ loan: l, as: 'procurement' })}>Decide as procurement</Button>);
    }
    return <div className="flex flex-wrap justify-end gap-1" onClick={(e) => e.stopPropagation()}>{out}</div>;
  };
  return (
    <>
      <PageHeader title="Loans between sites" description="Lent material moves with its cost (at the lender's average cost on delivery) and stays with the borrower until it is returned or made permanent." />
      <Tabs value={status || 'all'} onValueChange={(v) => setStatus(v === 'all' ? '' : v)} className="mb-4"><TabsList><TabsTrigger value="open">Open</TabsTrigger><TabsTrigger value="closed">Settled</TabsTrigger><TabsTrigger value="all">All</TabsTrigger></TabsList></Tabs>
      <DataTable loading={isLoading} data={data ?? []} onRowClick={(l: any) => setOpen(l)} empty={{ icon: Repeat, title: 'No loans', description: 'Loans are made when procurement allocates material from another site as a loan.' }}
        columns={[
          { header: '#', accessorKey: 'number', cell: ({ getValue }: any) => <span className="font-mono font-semibold">{loanNo(getValue())}</span> },
          { header: 'Item', accessorKey: 'itemName', cell: ({ row: { original: l } }: any) => <div><p className="font-medium">{l.itemName}</p><p className="text-xs text-muted">{l.fromName} → {l.toName}</p></div> },
          { header: 'Lent', accessorKey: 'qty', meta: { className: 'text-right' }, cell: ({ row: { original: l } }: any) => <span className="tabular">{num(l.qty)} <span className="text-xs text-muted">{l.unit}</span></span> },
          { header: 'Returned', accessorKey: 'returnedQty', meta: { className: 'text-right' }, cell: ({ row: { original: l } }: any) => <span className="tabular text-muted">{num(l.returnedQty)}{l.returningQty > 0 && <span className="block text-xs text-info">{num(l.returningQty)} on the way</span>}</span> },
          { header: 'Permanent', accessorKey: 'permanentQty', meta: { className: 'text-right' }, cell: ({ row: { original: l } }: any) => <span className="tabular text-muted">{num(l.permanentQty)}{l.permanentRequest && <span className="block text-xs text-warn">{num(l.permanentRequest.qty)} asked</span>}</span> },
          { header: 'Still out', accessorKey: 'outstanding', meta: { className: 'text-right' }, cell: ({ row: { original: l } }: any) => <span className="tabular font-semibold">{num(l.outstanding)}{costs && <span className="block text-xs font-normal text-muted">{money(l.outstandingValue)}</span>}</span> },
          { header: 'Status', accessorKey: 'status', cell: ({ row: { original: l } }: any) => <div className="space-y-1"><StatusBadge status={l.status} label={l.status === 'open' ? 'Open' : 'Settled'} />{l.permanentRequest && <Badge tone="warn">{l.permanentRequest.providerApprovedBy ? 'Lender approved' : l.permanentRequest.procurementApprovedBy ? 'Procurement approved' : 'Permanent asked'}</Badge>}</div> },
          { id: 'a', header: '', enableSorting: false, cell: ({ row: { original: l } }: any) => actions(l) },
        ] as any} />
      {action && <QtyModal a={action} onClose={() => setAction(null)} />}
      {deciding && <DecideModal loan={deciding.loan} as={deciding.as} onClose={() => setDeciding(null)} />}
      <Modal open={!!open} onOpenChange={(o) => !o && setOpen(null)} size="lg" title={open ? `${loanNo(open.number)} · ${open.itemName}` : ''} description={open ? `${open.fromName} → ${open.toName} · lent ${fmtDate(open.createdAt)}${open.requestNumber ? ` on ${reqNo(open.requestNumber)}` : ''}${costs && open.unitCost !== undefined ? ` · ${money(open.unitCost)} per ${open.unit}` : ''}` : undefined}>
        {open && <div className="space-y-4">{open.requestId && <Link className="text-sm text-brand hover:underline" to={`/execution/requests/${open.requestId}`}>Open the request</Link>}<Timeline items={open.history} /></div>}
      </Modal>
    </>
  );
}
