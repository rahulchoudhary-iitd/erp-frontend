import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Fact, Timeline } from '@/components/Timeline';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal, Sheet } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime, num } from '@/lib/format';
import { idOf } from '@/lib/queries';
import { Select } from '@/components/ui/select';
import { EXEC_SUPERVISOR } from './perms';
import { useExecStores } from './shared';
import { useToast } from '@/lib/toast';

function NewReturn({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const sites = useQuery({ queryKey: ['exec-sites', true], queryFn: () => api.get<any[]>('/execution/sites', { mine: true }), enabled: open });
  const mine = (sites.data ?? []).filter((s) => (s.supervisorIds ?? []).includes(me?.user.id));
  const [f, setF] = useState({ projectId: '', itemId: '', qty: '', reason: '' });
  const projectId = f.projectId || (mine.length === 1 ? mine[0].projectId : '');
  const stock = useQuery({ queryKey: ['exec-site-stock', projectId], queryFn: () => api.get<any[]>(`/execution/sites/${projectId}/stock`), enabled: !!projectId });
  const item = stock.data?.find((i) => i.itemId === f.itemId);
  const m = useMutation({ mutationFn: () => api.post('/execution/returns', { projectId, itemId: f.itemId, qty: +f.qty, reason: f.reason || undefined }), onSuccess: () => { toast.success('Return requested'); qc.invalidateQueries({ queryKey: ['exec-returns'] }); setF({ projectId: '', itemId: '', qty: '', reason: '' }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Return surplus material" description="Send unused material back. The project manager decides whether it goes to the store or the vendor."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!projectId || !f.itemId || !+f.qty} onClick={() => m.mutate()}>Request return</Button></>}>
      <div className="space-y-4">
        <Field label="Site"><Combobox value={projectId} onChange={(v) => setF({ ...f, projectId: v, itemId: '' })} options={mine.map((s) => ({ value: s.projectId, label: s.name }))} placeholder="Choose site" /></Field>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]"><Field label="Item"><Combobox disabled={!projectId} value={f.itemId} onChange={(v) => setF({ ...f, itemId: v })} options={(stock.data ?? []).map((i) => ({ value: i.itemId, label: i.name, hint: `${num(i.qty)} ${i.unit} on site` }))} placeholder="What is on site" /></Field><Field label="Quantity" hint={item ? `${num(item.qty)} on site` : undefined}><Input type="number" min="0" step="any" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field></div>
        <Field label="Reason"><Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function VendorQty({ ret, onDone }: { ret: any; onDone: () => void }) {
  const toast = useToast();
  const [qty, setQty] = useState(String(ret.qty));
  const m = useMutation({ mutationFn: () => api.post(`/execution/returns/${idOf(ret)}/receive`, { qty: +qty }), onSuccess: onDone, onError: (e) => toast.error(e) });
  return <div className="flex items-center gap-1.5"><Input className="h-8 w-20" type="number" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} /><Button size="sm" loading={m.isPending} onClick={() => m.mutate()}>Vendor took</Button></div>;
}

function ReturnSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data: r } = useQuery({ queryKey: ['exec-return', id], queryFn: () => api.get(`/execution/returns/${id}`), enabled: !!id });
  const dest = r?.returnedTo ?? (r?.status === 'approved_vendor' ? 'vendor' : r?.status === 'approved_store' ? 'store' : null);
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()} width="max-w-xl" title={r ? `Return RT-${String(r.number).padStart(4, '0')}` : 'Return'} description={r ? `${num(r.finalQty ?? r.qty)} ${r.unit} ${r.itemName} from ${r.projectName}` : undefined}>
      {r && (
        <div className="space-y-6 p-5">
          <StatusBadge status={r.status} />
          <div className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <Fact label="Raised by">{r.requestedByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(r.createdAt)}</span></Fact>
            <Fact label="From site">{r.projectName}</Fact>
            <Fact label="Quantity returned">{num(r.qty)} {r.unit}{r.finalQty !== undefined && r.finalQty !== r.qty && <span className="block text-xs font-normal text-warn">Accepted: {num(r.finalQty)} {r.unit}</span>}</Fact>
            <Fact label="Goes to">{dest === 'vendor' ? 'The vendor' : dest === 'store' ? r.storeName ?? 'The store' : 'To be decided'}</Fact>
            <Fact label={r.status === 'rejected' ? 'Rejected by' : 'Decided by'}>{r.decidedByName ? <>{r.decidedByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(r.decidedAt)}</span></> : 'Awaiting decision'}</Fact>
            <Fact label="Received by">{r.receivedByName ? <>{r.receivedByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(r.receivedAt)}</span></> : 'Not received yet'}</Fact>
            {r.cancelledByName && <Fact label="Cancelled by">{r.cancelledByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(r.cancelledAt)}</span></Fact>}
            <Fact label="Reason">{r.reason || '—'}</Fact>
          </div>
          <p className="text-xs text-muted">Stock movements for this return are in <Link className="text-brand hover:underline" to="/execution/store">Stores → Transactions</Link> and on the site's Transactions tab.</p>
          <section><p className="mb-3 text-sm font-semibold">History</p><Timeline items={r.history} /></section>
        </div>
      )}
    </Sheet>
  );
}

/** Procurement chooses which store takes a return back. */
function StorePick({ ret, onClose, onPick }: { ret: any | null; onClose: () => void; onPick: (storeId: string) => void }) {
  const { options } = useExecStores(!!ret);
  const [storeId, setStoreId] = useState('');
  return (
    <Modal open={!!ret} onOpenChange={(o) => !o && onClose()} size="sm" title="Which store takes it back?" description={ret ? `${num(ret.qty)} ${ret.unit} ${ret.itemName} from ${ret.projectName}` : undefined}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!storeId} onClick={() => { onPick(storeId); onClose(); }}>Approve to this store</Button></>}>
      <Field label="Store" required hint="Its store manager receives the material."><Select value={storeId} onChange={setStoreId} options={options} placeholder="Choose store" /></Field>
    </Modal>
  );
}

export default function ReturnsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { options: storeOptions } = useExecStores();
  const [picking, setPicking] = useState<any | null>(null);
  const [creating, setCreating] = useState(false);
  const [sp, setSp] = useSearchParams();
  const [sel, setSelState] = useState<string | null>(sp.get('open'));
  const setSel = (v: string | null) => { setSelState(v); if (!v && sp.has('open')) { sp.delete('open'); setSp(sp, { replace: true }); } };
  const { data, isLoading } = useQuery({ queryKey: ['exec-returns'], queryFn: () => api.get<any[]>('/execution/returns') });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['exec-returns'] }); qc.invalidateQueries({ queryKey: ['exec-return'] }); qc.invalidateQueries({ queryKey: ['exec-txns'] }); qc.invalidateQueries({ queryKey: ['exec-items'] }); qc.invalidateQueries({ queryKey: ['exec-sites'] }); };
  const act = useMutation({ mutationFn: ({ id, a, body }: any) => api.post(`/execution/returns/${id}/${a}`, body), onSuccess: refresh, onError: (e) => toast.error(e) });
  return (
    <>
      <PageHeader title="Site returns" description="Surplus material coming back from sites." actions={can(...EXEC_SUPERVISOR) && <Button onClick={() => setCreating(true)}><Plus />New return</Button>} />
      <DataTable loading={isLoading} data={data ?? []} onRowClick={(r: any) => setSel(idOf(r))} empty={{ icon: Undo2, title: 'No returns' }}
        columns={[
          { header: '#', accessorKey: 'number', cell: ({ getValue }: any) => <span className="font-mono font-semibold">RT-{String(getValue()).padStart(4, '0')}</span> },
          { header: 'Item', accessorKey: 'itemName', cell: ({ row: { original: r } }: any) => <div><p className="font-medium">{r.itemName}</p><p className="text-xs text-muted">{r.projectName}{r.reason ? ` · ${r.reason}` : ''}</p></div> },
          { header: 'Qty', accessorKey: 'qty', cell: ({ row: { original: r } }: any) => <span className="tabular">{num(r.finalQty ?? r.qty)} {r.unit}</span> },
          { header: 'Goes to', accessorKey: 'status', enableSorting: false, cell: ({ row: { original: r } }: any) => <span className="text-muted">{r.status === 'approved_vendor' || r.returnedTo === 'vendor' ? 'Vendor' : ['approved_store', 'received'].includes(r.status) ? r.storeName ?? 'Store' : '—'}</span> },
          { header: 'Raised by', accessorKey: 'requestedByName', cell: ({ row: { original: r } }: any) => <div><p>{r.requestedByName ?? '—'}</p><p className="text-xs text-muted">{fmtDate(r.createdAt, 'd MMM')}</p></div> },
          { header: 'Decided / received by', accessorKey: 'decidedByName', enableSorting: false, cell: ({ row: { original: r } }: any) => <div className="text-sm">{r.decidedByName ? <p>{r.decidedByName}</p> : <p className="text-muted">—</p>}{r.receivedByName && <p className="text-xs text-muted">received: {r.receivedByName}</p>}</div> },
          { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
          { id: 'a', header: '', enableSorting: false, cell: ({ row: { original: r } }: any) => (
            <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
              {r.can?.decide && <><Button size="sm" variant="outline" onClick={() => act.mutate({ id: idOf(r), a: 'reject' })}>Reject</Button><Button size="sm" variant="outline" onClick={() => act.mutate({ id: idOf(r), a: 'approve', body: { toVendor: true } })}>To vendor</Button><Button size="sm" onClick={() => (storeOptions.length > 1 ? setPicking(r) : act.mutate({ id: idOf(r), a: 'approve', body: { toVendor: false } }))}>To store</Button></>}
              {r.can?.cancel && <Button size="sm" variant="ghost" onClick={() => act.mutate({ id: idOf(r), a: 'cancel' })}>Cancel</Button>}
              {r.status === 'approved_store' && r.can?.receive && <Button size="sm" onClick={() => act.mutate({ id: idOf(r), a: 'receive', body: {} })}>Received at store</Button>}
              {r.status === 'approved_vendor' && r.can?.receive && <VendorQty ret={r} onDone={refresh} />}
            </div>) },
        ] as any} />
      <ReturnSheet id={sel} onClose={() => setSel(null)} />
      <StorePick ret={picking} onClose={() => setPicking(null)} onPick={(storeId) => act.mutate({ id: idOf(picking), a: 'approve', body: { toVendor: false, storeId } })} />
      <NewReturn open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
