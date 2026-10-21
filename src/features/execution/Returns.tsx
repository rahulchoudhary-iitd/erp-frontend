import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, num } from '@/lib/format';
import { idOf } from '@/lib/queries';
import { useToast } from '@/lib/toast';

function NewReturn({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const sites = useQuery({ queryKey: ['exec-sites', true], queryFn: () => api.get<any[]>('/execution/sites', { mine: true }), enabled: open });
  const mine = (sites.data ?? []).filter((s) => s.supervisorId);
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

export default function ReturnsPage() {
  const { can, me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['exec-returns'], queryFn: () => api.get<any[]>('/execution/returns') });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['exec-returns'] }); qc.invalidateQueries({ queryKey: ['exec-items'] }); qc.invalidateQueries({ queryKey: ['exec-sites'] }); };
  const act = useMutation({ mutationFn: ({ id, a, body }: any) => api.post(`/execution/returns/${id}/${a}`, body), onSuccess: refresh, onError: (e) => toast.error(e) });
  return (
    <>
      <PageHeader title="Site returns" description="Surplus material coming back from sites." actions={can('execution.request') && <Button onClick={() => setCreating(true)}><Plus />New return</Button>} />
      <DataTable loading={isLoading} data={data ?? []} empty={{ icon: Undo2, title: 'No returns' }}
        columns={[
          { header: '#', accessorKey: 'number', cell: ({ getValue }: any) => <span className="font-mono font-semibold">RT-{String(getValue()).padStart(4, '0')}</span> },
          { header: 'Item', accessorKey: 'itemName', cell: ({ row: { original: r } }: any) => <div><p className="font-medium">{r.itemName}</p><p className="text-xs text-muted">{r.projectName}{r.reason ? ` · ${r.reason}` : ''}</p></div> },
          { header: 'Qty', accessorKey: 'qty', cell: ({ row: { original: r } }: any) => <span className="tabular">{num(r.finalQty ?? r.qty)} {r.unit}</span> },
          { header: 'Goes to', accessorKey: 'status', enableSorting: false, cell: ({ row: { original: r } }: any) => <span className="text-muted">{r.status === 'approved_vendor' || r.returnedTo === 'vendor' ? 'Vendor' : ['approved_store', 'received'].includes(r.status) ? 'Store' : '—'}</span> },
          { header: 'Raised', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="text-muted">{fmtDate(getValue(), 'd MMM')}</span> },
          { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
          { id: 'a', header: '', enableSorting: false, cell: ({ row: { original: r } }: any) => (
            <div className="flex justify-end gap-1.5">
              {r.status === 'created' && can('execution.allocate') && <><Button size="sm" variant="outline" onClick={() => act.mutate({ id: idOf(r), a: 'reject' })}>Reject</Button><Button size="sm" variant="outline" onClick={() => act.mutate({ id: idOf(r), a: 'approve', body: { toVendor: true } })}>To vendor</Button><Button size="sm" onClick={() => act.mutate({ id: idOf(r), a: 'approve', body: { toVendor: false } })}>To store</Button></>}
              {r.status === 'created' && r.requestedBy === me?.user.id && <Button size="sm" variant="ghost" onClick={() => act.mutate({ id: idOf(r), a: 'cancel' })}>Cancel</Button>}
              {r.status === 'approved_store' && can('execution.store') && <Button size="sm" onClick={() => act.mutate({ id: idOf(r), a: 'receive', body: {} })}>Received at store</Button>}
              {r.status === 'approved_vendor' && can('execution.procure') && <VendorQty ret={r} onDone={refresh} />}
            </div>) },
        ] as any} />
      <NewReturn open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
