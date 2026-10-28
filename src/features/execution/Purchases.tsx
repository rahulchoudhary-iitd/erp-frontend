import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Download, FileText, PackageCheck, Plus, ShoppingCart, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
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
import { Select } from '@/components/ui/select';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime, money, num } from '@/lib/format';
import { idOf } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { ExecItemPicker, useExecVendors } from './shared';

function NewPurchase({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const vendors = useExecVendors();
  const [f, setF] = useState({ itemId: '', qty: '', vendorId: '' });
  const m = useMutation({ mutationFn: () => api.post('/execution/purchases', { itemId: f.itemId, qty: +f.qty, vendorId: f.vendorId || undefined }), onSuccess: () => { toast.success('Purchase request created'); qc.invalidateQueries({ queryKey: ['exec-purchases'] }); setF({ itemId: '', qty: '', vendorId: '' }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Restock the store" description="Raise a purchase to bring more of an item into the central store."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.itemId || !+f.qty} onClick={() => m.mutate()}>Create</Button></>}>
      <div className="space-y-4"><Field label="Item"><ExecItemPicker value={f.itemId} onChange={(id) => setF({ ...f, itemId: id })} /></Field><Field label="Quantity"><Input type="number" min="0" step="any" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field>
        <Field label="Vendor" hint="Can be chosen later"><Select allowEmpty emptyLabel="Decide later" value={f.vendorId} onChange={(v) => setF({ ...f, vendorId: v })} options={(vendors.data ?? []).filter((v) => v.active).map((v) => ({ value: idOf(v), label: v.name }))} /></Field></div>
    </Modal>
  );
}

function PurchaseSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const vendors = useExecVendors();
  const fileRef = useRef<HTMLInputElement>(null);
  const { data: p } = useQuery({ queryKey: ['exec-purchase', id], queryFn: () => api.get(`/execution/purchases/${id}`), enabled: !!id });
  const [quote, setQuote] = useState({ vendorName: '', price: '' });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['exec-purchases'] }); qc.invalidateQueries({ queryKey: ['exec-purchase'] }); qc.invalidateQueries({ queryKey: ['exec-items'] }); qc.invalidateQueries({ queryKey: ['exec-txns'] }); };
  const act = useMutation({ mutationFn: ({ method, path, body }: any) => (api as any)[method](path, body), onSuccess: refresh, onError: (e) => toast.error(e) });
  const open = p && ['created', 'quoted'].includes(p.status);
  const upload = async (file?: File) => { if (!file) return; try { const a = await api.upload(file, 'execution'); act.mutate({ method: 'post', path: `/execution/purchases/${id}/invoices`, body: { key: a.key, name: a.name } }); } catch (e) { toast.error(e); } };
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()} width="max-w-2xl" title={p ? `Purchase #${p.number}` : 'Purchase'} description={p ? `${num(p.qty)} ${p.unit} ${p.itemName}${p.projectName ? ` · for ${p.projectName}` : ' · for the store'}` : undefined}>
      {p && (
        <div className="space-y-6 p-5">
          <div className="flex items-center justify-between"><StatusBadge status={p.status} />{p.vendorName && <span className="text-sm font-medium">{p.vendorName}</span>}</div>
          <div className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <Fact label="Type">{p.type === 'store' ? 'Restocks the central store' : 'Bought for a site request'}</Fact>
            <Fact label="Quantity">{num(p.qty)} {p.unit} {p.itemName}</Fact>
            <Fact label="Requested by">{p.requestedByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(p.createdAt)}</span></Fact>
            <Fact label="For">{p.projectName ? <>{p.projectName}{p.requestNumber && <Link className="ml-1 text-brand hover:underline" to={`/execution/requests/${p.requestId}`}>(SR-{String(p.requestNumber).padStart(4, '0')})</Link>}</> : 'The central store'}</Fact>
            <Fact label="Vendor">{p.vendorName ?? 'Not chosen yet'}</Fact>
            <Fact label="Best quote">{p.quotes.length ? `${money(Math.min(...p.quotes.map((q: any) => q.price)))} (${p.quotes.length} quote${p.quotes.length === 1 ? '' : 's'})` : 'No quotes'}</Fact>
            <Fact label={p.status === 'declined' ? 'Declined by' : 'Decided by'}>{p.decidedByName ? <>{p.decidedByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(p.decidedAt)}</span></> : 'Awaiting decision'}</Fact>
            <Fact label="Received by">{p.receivedByName ? <>{p.receivedByName}<span className="block text-xs font-normal text-muted">{fmtDateTime(p.receivedAt)}</span></> : 'Not received yet'}</Fact>
          </div>
          {open && can('execution.procure', 'execution.allocate', 'execution.procurement_manager') && <Field label="Vendor"><Combobox value={p.vendorId ?? ''} onChange={(v) => act.mutate({ method: 'put', path: `/execution/purchases/${id}/vendor`, body: { vendorId: v } })} options={(vendors.data ?? []).filter((v) => v.active).map((v) => ({ value: idOf(v), label: v.name }))} placeholder="Choose vendor" /></Field>}
          <section><p className="mb-2 text-sm font-semibold">Quotes</p>
            <ul className="divide-y rounded-xl border">{p.quotes.map((q: any) => <li key={q.id} className="flex items-center justify-between px-4 py-2.5 text-sm"><span>{q.vendorName}<span className="block text-xs text-muted">{q.userName} · {fmtDate(q.at, 'd MMM')}</span></span><span className="tabular font-medium">{money(q.price)}</span></li>)}{!p.quotes.length && <li className="p-4 text-sm text-muted">No quotes yet.</li>}</ul>
            {open && can('execution.procure') && <div className="mt-2 grid grid-cols-[1fr_7rem_auto] gap-2"><Input placeholder="Vendor" value={quote.vendorName} onChange={(e) => setQuote({ ...quote, vendorName: e.target.value })} /><Input type="number" min="0" step="any" placeholder="Price" value={quote.price} onChange={(e) => setQuote({ ...quote, price: e.target.value })} /><Button variant="outline" disabled={!quote.vendorName || quote.price === ''} onClick={() => { act.mutate({ method: 'post', path: `/execution/purchases/${id}/quotes`, body: { vendorName: quote.vendorName, price: +quote.price } }); setQuote({ vendorName: '', price: '' }); }}>Add</Button></div>}</section>
          <section><div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Invoices</p>{can('execution.procure', 'execution.store', 'execution.store_manager') && <><input ref={fileRef} hidden type="file" onChange={(e) => upload(e.target.files?.[0])} /><Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}><Upload />Upload</Button></>}</div>
            <ul className="space-y-1.5">{p.invoices.map((i: any) => <li key={i.key}><a className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-brand hover:underline" target="_blank" rel="noreferrer" href={fileUrl(i.key)}><FileText className="h-4 w-4 text-muted" />{i.name}<span className="ml-auto text-xs text-muted">{i.uploadedByName}{i.at ? ` · ${fmtDate(i.at, 'd MMM')}` : ''}</span></a></li>)}{!p.invoices.length && <li className="text-sm text-muted">None attached.</li>}</ul></section>
          <section><p className="mb-3 text-sm font-semibold">History</p><Timeline items={p.history} /></section>
          <div className="flex flex-wrap gap-2">
            {open && can('execution.allocate', 'execution.approve_procurement', 'execution.procurement_manager') && <><Button onClick={() => act.mutate({ method: 'post', path: `/execution/purchases/${id}/decision`, body: { approve: true } })}><Check />Approve</Button><Button variant="outline" className="text-bad" onClick={() => act.mutate({ method: 'post', path: `/execution/purchases/${id}/decision`, body: { approve: false } })}><X />Decline</Button></>}
            {p.status === 'approved' && p.type === 'store' && can('execution.store', 'execution.store_manager') && <Button onClick={() => act.mutate({ method: 'post', path: `/execution/purchases/${id}/receive` })}><PackageCheck />Goods received into the store</Button>}
            {p.status === 'approved' && p.type === 'site' && <p className="text-sm text-muted">The site supervisor books this on the site request when it arrives.</p>}
          </div>
        </div>
      )}
    </Sheet>
  );
}

export default function PurchasesPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [sp, setSp] = useSearchParams();
  const [sel, setSelState] = useState<string | null>(sp.get('open'));
  const setSel = (v: string | null) => { setSelState(v); if (!v && sp.has('open')) { sp.delete('open'); setSp(sp, { replace: true }); } };
  const [creating, setCreating] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['exec-purchases', status, type, page], queryFn: () => api.get('/execution/purchases', { status: status || undefined, type: type || undefined, page, limit: 25 }), placeholderData: (p) => p });
  const dl = async (path: string) => { try { await api.download(path, { format: 'xlsx' }); } catch (e) { toast.error(e); } };
  return (
    <>
      <PageHeader title="Store purchases" description="Restocking the store and buying for sites." actions={<>{can('execution.reports') && <><Button variant="outline" onClick={() => dl('/execution/reports/purchases')}><Download />Purchases</Button><Button variant="outline" onClick={() => dl('/execution/reports/pending')}><Download />Pending</Button></>}{can('execution.procure') && <Button onClick={() => setCreating(true)}><Plus />Restock store</Button>}</>} />
      <div className="mb-4 flex gap-3"><div className="w-44"><Select allowEmpty emptyLabel="Any status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={['created', 'quoted', 'approved', 'declined', 'received'].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} /></div><div className="w-44"><Select allowEmpty emptyLabel="Store & site" value={type} onChange={(v) => { setType(v); setPage(1); }} options={[{ value: 'store', label: 'For the store' }, { value: 'site', label: 'For a site' }]} /></div></div>
      <DataTable loading={isLoading} data={data?.items} onRowClick={(p: any) => setSel(idOf(p))} page={data && { page, limit: 25, total: data.total, onChange: setPage }} empty={{ icon: ShoppingCart, title: 'No purchases' }}
        columns={[
          { header: '#', accessorKey: 'number', cell: ({ getValue }: any) => <span className="font-mono font-semibold">PR-{String(getValue()).padStart(4, '0')}</span> },
          { header: 'Item', accessorKey: 'itemName', cell: ({ row: { original: p } }: any) => <div><p className="font-medium">{p.itemName}</p><p className="text-xs text-muted">{p.type === 'store' ? 'For the store' : `For ${p.projectName}`}</p></div> },
          { header: 'Qty', accessorKey: 'qty', cell: ({ row: { original: p } }: any) => <span className="tabular">{num(p.qty)} {p.unit}</span> },
          { header: 'Requested by', accessorKey: 'requestedByName', cell: ({ row: { original: p } }: any) => <div><p>{p.requestedByName ?? '—'}</p><p className="text-xs text-muted">{fmtDate(p.createdAt, 'd MMM')}</p></div> },
          { header: 'Vendor', accessorKey: 'vendorName', cell: ({ getValue }: any) => <span className="text-muted">{getValue() ?? '—'}</span> },
          { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
        ] as any} />
      <PurchaseSheet id={sel} onClose={() => setSel(null)} />
      <NewPurchase open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
