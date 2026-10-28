import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, Download, Factory, Pencil, Plus, Star, Store, UserCog } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { Avatar, PageHeader, Skeleton, Stat } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { money, num } from '@/lib/format';
import { useEligible, usePlants } from '@/lib/queries';
import { useToast } from '@/lib/toast';

const Person = ({ p, none }: { p?: { name: string } | null; none: string }) => (p ? <span className="flex items-center gap-1.5"><Avatar name={p.name} size={20} />{p.name}</span> : <span className="text-muted">{none}</span>);

// ----------------------------------------------------------------------------- plant form
function PlantModal({ plant, open, onClose }: { plant: any | null; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { can } = useAuth();
  const manage = can('inventory.plants_manage');
  const assign = can('inventory.assign_plant_roles');
  const [f, setF] = useState<any>({});
  useEffect(() => { if (open) setF({ name: plant?.name ?? '', code: plant?.code ?? '', address: plant?.address ?? '', primaryStoreId: plant?.primaryStoreId ?? '', headId: plant?.head?.id ?? '', purchaseManagerId: plant?.purchaseManager?.id ?? '' }); }, [open, plant]);
  const heads = useEligible('plant_head', plant?.id, open && !!plant && assign);
  const buyers = useEligible('purchase_manager', plant?.id, open && !!plant && assign);
  const m = useMutation({
    mutationFn: () => {
      const body: any = {};
      if (manage) Object.assign(body, { name: f.name, code: f.code, address: f.address, ...(plant ? { primaryStoreId: f.primaryStoreId || null } : {}) });
      if (assign && plant) Object.assign(body, { headId: f.headId || null, purchaseManagerId: f.purchaseManagerId || null });
      return plant ? api.patch(`/inventory/plants/${plant.id}`, body) : api.post('/inventory/plants', body);
    },
    onSuccess: () => { toast.success(plant ? 'Plant updated' : 'Plant added'); qc.invalidateQueries({ queryKey: ['plants'] }); onClose(); },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title={plant ? `Edit ${plant.name}` : 'Add a plant'} description="A plant has a head who approves its requests, a purchase manager who buys for it, and stores that supply it."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={manage && !f.name?.trim()} onClick={() => m.mutate()}>{plant ? 'Save' : 'Add plant'}</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_9rem]"><Field label="Name" required><Input disabled={!manage} value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Plant 1 - Noida" /></Field><Field label="Code"><Input disabled={!manage} value={f.code ?? ''} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field></div>
        <Field label="Address"><Input disabled={!manage} value={f.address ?? ''} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        {plant ? <>
          <Field label="Primary store" hint="Where this plant's requests are served from unless a line names another store."><Combobox clearable disabled={!manage} value={f.primaryStoreId} onChange={(v) => setF({ ...f, primaryStoreId: v })} options={plant.stores.filter((s: any) => s.active).map((s: any) => ({ value: s.id, label: s.name }))} placeholder="Choose a store of this plant" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Plant head" hint='Needs the "Can be a plant head" permission and must work at this plant.'><Combobox clearable disabled={!assign} value={f.headId} onChange={(v) => setF({ ...f, headId: v })} options={heads.options} placeholder="Choose" /></Field>
            <Field label="Purchase manager" hint='Needs the "Can be a purchase manager" permission.'><Combobox clearable disabled={!assign} value={f.purchaseManagerId} onChange={(v) => setF({ ...f, purchaseManagerId: v })} options={buyers.options} placeholder="Choose" /></Field>
          </div>
        </> : <p className="text-xs text-muted">Add the plant first, then add its stores and choose its head and purchase manager.</p>}
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- store form
function StoreModal({ store, plantId, open, onClose, plants }: { store: any | null; plantId?: string; open: boolean; onClose: () => void; plants: any[] }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { can } = useAuth();
  const manage = can('inventory.plants_manage');
  const assign = can('inventory.assign_store_managers');
  const [f, setF] = useState<any>({});
  useEffect(() => { if (open) setF({ name: store?.name ?? '', code: store?.code ?? '', address: store?.address ?? '', plantId: store?.plantId ?? plantId ?? '', managerId: store?.manager?.id ?? '' }); }, [open, store, plantId]);
  const managers = useEligible('store_manager', f.plantId || undefined, open && !!store && assign);
  const m = useMutation({
    mutationFn: () => {
      const body: any = {};
      if (manage) Object.assign(body, { name: f.name, code: f.code, address: f.address, plantId: f.plantId });
      if (assign && store) body.managerId = f.managerId || null;
      return store ? api.patch(`/inventory/stores/${store.id}`, body) : api.post('/inventory/stores', body);
    },
    onSuccess: () => { toast.success(store ? 'Store updated' : 'Store added'); qc.invalidateQueries({ queryKey: ['plants'] }); onClose(); },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title={store ? `Edit ${store.name}` : 'Add a store'} description="A store belongs to one plant and has one store manager, who issues from it, receives into it and counts it."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={manage && (!f.name?.trim() || !f.plantId)} onClick={() => m.mutate()}>{store ? 'Save' : 'Add store'}</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_9rem]"><Field label="Name" required><Input disabled={!manage} value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Main store" /></Field><Field label="Code"><Input disabled={!manage} value={f.code ?? ''} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field></div>
        <Field label="Plant" required><Select disabled={!manage} value={f.plantId} onChange={(v) => setF({ ...f, plantId: v })} options={plants.filter((p) => p.active).map((p) => ({ value: p.id, label: p.name }))} placeholder="Choose plant" /></Field>
        <Field label="Address"><Input disabled={!manage} value={f.address ?? ''} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        {store ? <Field label="Store manager" hint='Needs the "Can be a store manager" permission and must work at the store&apos;s plant.'><Combobox clearable disabled={!assign} value={f.managerId} onChange={(v) => setF({ ...f, managerId: v })} options={managers.options} placeholder="Choose" /></Field> : <p className="text-xs text-muted">Add the store first, then choose its store manager.</p>}
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- the page
function PlantsTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const { can } = useAuth();
  const { plants, unassignedStores: _u, data, isLoading } = usePlants() as any;
  const manage = can('inventory.plants_manage');
  const [plantModal, setPlantModal] = useState<{ plant: any | null } | null>(null);
  const [storeModal, setStoreModal] = useState<{ store: any | null; plantId?: string } | null>(null);
  const toggle = useMutation({
    mutationFn: ({ kind, id, active }: any) => api.patch(`/inventory/${kind}/${id}`, { active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plants'] }), onError: (e) => toast.error(e),
  });
  if (isLoading) return <Skeleton className="h-64" />;
  const loose: any[] = data?.unassignedStores ?? [];
  const value = plants.reduce((a: number, p: any) => a + p.stockValue, 0) + loose.reduce((a, s) => a + s.stockValue, 0);
  return (
    <>
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Stat label="Plants" value={plants.filter((p: any) => p.active).length} icon={Factory} />
        <Stat label="Stores" value={plants.reduce((a: number, p: any) => a + p.stores.filter((s: any) => s.active).length, 0) + loose.length} icon={Store} />
        <Stat label="Stock value" value={money(value, { compact: true })} icon={Boxes} />
      </div>
      <div className="mb-4 flex justify-end">{manage && <Button onClick={() => setPlantModal({ plant: null })}><Plus />Add plant</Button>}</div>
      {!plants.length && !loose.length && <Card className="p-8 text-center text-sm text-muted">No plants yet. {manage ? 'Add your first plant, then its stores.' : 'Ask an administrator to add them.'}</Card>}
      <div className="space-y-5">
        {plants.map((p: any) => (
          <Card key={p.id} className={p.active ? 'p-5' : 'p-5 opacity-60'}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="flex items-center gap-2 text-base font-semibold"><Factory className="h-4 w-4 text-brand" />{p.name}{p.code && <span className="text-xs font-normal text-muted">{p.code}</span>}{!p.active && <Badge tone="neutral">Closed</Badge>}</p>{p.address && <p className="text-xs text-muted">{p.address}</p>}</div>
              <div className="flex items-center gap-1.5">
                {manage && <Button size="sm" variant="outline" onClick={() => setStoreModal({ store: null, plantId: p.id })}><Plus />Store</Button>}
                {(manage || can('inventory.assign_plant_roles')) && <Button size="sm" variant="outline" onClick={() => setPlantModal({ plant: p })}><Pencil />Edit</Button>}
                {manage && <Button size="sm" variant="ghost" onClick={() => toggle.mutate({ kind: 'plants', id: p.id, active: !p.active })}>{p.active ? 'Close' : 'Reopen'}</Button>}
              </div>
            </div>
            <div className="mt-4 grid gap-4 text-sm sm:grid-cols-4">
              <div><p className="mb-1 text-xs uppercase text-muted">Plant head</p><Person p={p.head} none="Not assigned" /></div>
              <div><p className="mb-1 text-xs uppercase text-muted">Purchase manager</p><Person p={p.purchaseManager} none="Not assigned" /></div>
              <div><p className="mb-1 text-xs uppercase text-muted">Primary store</p>{p.stores.find((s: any) => s.id === p.primaryStoreId)?.name ?? <span className="text-muted">None</span>}</div>
              <div><p className="mb-1 text-xs uppercase text-muted">Stock value</p><span className="tabular font-medium">{money(p.stockValue)}</span></div>
            </div>
            <div className="mt-4 divide-y rounded-xl border">
              {!p.stores.length && <p className="px-4 py-3 text-sm text-muted">No stores yet.</p>}
              {p.stores.map((s: any) => (
                <div key={s.id} className={`flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm ${s.active ? '' : 'opacity-60'}`}>
                  <div className="min-w-0 flex-1"><p className="flex items-center gap-1.5 font-medium"><Store className="h-3.5 w-3.5 text-muted" />{s.name}{s.code && <span className="text-xs font-normal text-muted">{s.code}</span>}{s.id === p.primaryStoreId && <Badge tone="info"><Star className="h-3 w-3" />Primary</Badge>}{!s.active && <Badge tone="neutral">Closed</Badge>}</p></div>
                  <div className="w-44"><Person p={s.manager} none="No store manager" /></div>
                  <div className="w-28 text-right tabular text-muted">{money(s.stockValue, { compact: true })} · {num(s.items)} items</div>
                  <div className="flex gap-1">
                    {(manage || can('inventory.assign_store_managers')) && <Button size="icon-sm" variant="ghost" title="Edit store / set store manager" onClick={() => setStoreModal({ store: s })}>{manage ? <Pencil /> : <UserCog />}</Button>}
                    {manage && <Button size="sm" variant="ghost" onClick={() => toggle.mutate({ kind: 'stores', id: s.id, active: !s.active })}>{s.active ? 'Close' : 'Reopen'}</Button>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))}
        {!!loose.length && <Card className="p-5"><p className="mb-2 text-sm font-semibold">Stores without a plant</p><p className="mb-3 text-xs text-muted">Give each one a plant so its stock can be requested from and reported.</p>
          <div className="divide-y rounded-xl border">{loose.map((s) => <div key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"><span className="font-medium">{s.name}</span><span className="tabular text-muted">{money(s.stockValue, { compact: true })}</span>{manage && <Button size="sm" variant="outline" onClick={() => setStoreModal({ store: s })}>Assign plant</Button>}</div>)}</div></Card>}
      </div>
      <PlantModal plant={plantModal?.plant ?? null} open={!!plantModal} onClose={() => setPlantModal(null)} />
      <StoreModal store={storeModal?.store ?? null} plantId={storeModal?.plantId} open={!!storeModal} onClose={() => setStoreModal(null)} plants={plants} />
    </>
  );
}

// ----------------------------------------------------------------------------- store -> plant report
function ReportTab() {
  const toast = useToast();
  const { plants, stores } = usePlants();
  const [f, setF] = useState({ from: '', to: '', plantId: '', storeId: '' });
  const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
  const { data, isLoading } = useQuery({ queryKey: ['store-to-plant', params], queryFn: () => api.get<any>('/inventory/reports/store-to-plant', params), placeholderData: (p) => p });
  const [view, setView] = useState<'pairs' | 'items' | 'deliverables'>('pairs');
  const cols: Record<string, any[]> = {
    pairs: [
      { header: 'Store', accessorKey: 'store' }, { header: 'Plant', accessorKey: 'plant' },
      { header: 'Items', accessorKey: 'items', cell: ({ getValue }: any) => <span className="tabular">{getValue()}</span> },
      { header: 'Issued', accessorKey: 'issuedValue', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{money(getValue())}</span> },
      { header: 'Returned', accessorKey: 'returnedValue', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular text-muted">{money(getValue())}</span> },
      { header: 'Net', accessorKey: 'netValue', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-semibold">{money(getValue())}</span> },
    ],
    items: [
      { header: 'Store', accessorKey: 'store' }, { header: 'Plant', accessorKey: 'plant' }, { header: 'Item', accessorKey: 'item' },
      { header: 'Issued', accessorKey: 'issuedQty', cell: ({ row: { original: r } }: any) => <span className="tabular">{num(r.issuedQty)} {r.unit}</span> },
      { header: 'Returned', accessorKey: 'returnedQty', cell: ({ row: { original: r } }: any) => <span className="tabular text-muted">{num(r.returnedQty)} {r.unit}</span> },
      { header: 'Net qty', accessorKey: 'netQty', cell: ({ row: { original: r } }: any) => <span className="tabular font-medium">{num(r.netQty)} {r.unit}</span> },
      { header: 'Net value', accessorKey: 'netValue', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-semibold">{money(getValue())}</span> },
    ],
    deliverables: [
      { header: 'Store', accessorKey: 'store' }, { header: 'Plant', accessorKey: 'plant' },
      { header: 'Deliverable', accessorKey: 'deliverable', cell: ({ row: { original: r } }: any) => <div><p className="font-medium">{r.deliverable}</p>{r.project && <p className="text-xs text-muted">{r.project}</p>}</div> },
      { header: 'Net value', accessorKey: 'netValue', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular font-semibold">{money(getValue())}</span> },
    ],
  };
  const download = async (format: 'xlsx' | 'csv') => { try { await api.download('/inventory/reports/store-to-plant', { ...params, format }); } catch (e) { toast.error(e); } };
  return (
    <>
      <p className="mb-4 text-sm text-muted">What each store sent to each plant: material issued against requests, less what came back. Values are at the cost when issued.</p>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="Plant"><div className="w-48"><Select allowEmpty emptyLabel="All plants" placeholder="All plants" value={f.plantId} onChange={(v) => setF({ ...f, plantId: v })} options={plants.map((p: any) => ({ value: p.id, label: p.name }))} /></div></Field>
        <Field label="Store"><div className="w-48"><Select allowEmpty emptyLabel="All stores" placeholder="All stores" value={f.storeId} onChange={(v) => setF({ ...f, storeId: v })} options={stores.map((s: any) => ({ value: s.id, label: s.name, hint: s.plantName }))} /></div></Field>
        <Field label="From"><Input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
        <Field label="To"><Input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
        <div className="ml-auto flex gap-2"><Button variant="outline" onClick={() => download('xlsx')}><Download />Excel</Button><Button variant="outline" onClick={() => download('csv')}><Download />CSV</Button></div>
      </div>
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Stat label="Issued" value={data ? money(data.totals.issuedValue, { compact: true }) : '–'} />
        <Stat label="Returned" value={data ? money(data.totals.returnedValue, { compact: true }) : '–'} />
        <Stat label="Net to plants" value={data ? money(data.totals.netValue, { compact: true }) : '–'} tone="info" />
      </div>
      <Tabs value={view} onValueChange={(v) => setView(v as any)}>
        <TabsList className="mb-3"><TabsTrigger value="pairs">Store → plant</TabsTrigger><TabsTrigger value="items">By item</TabsTrigger><TabsTrigger value="deliverables">By deliverable</TabsTrigger></TabsList>
      </Tabs>
      <DataTable columns={cols[view] as any} data={data?.[view === 'pairs' ? 'pairs' : view]} loading={isLoading} empty={{ icon: Factory, title: 'Nothing issued yet', description: 'Issues against plant requests show up here.' }} />
    </>
  );
}

export default function PlantsPage() {
  const { can } = useAuth();
  return (
    <>
      <PageHeader title="Plants & stores" description="Your plants, who runs them, and the stores that supply them." />
      <Tabs defaultValue="plants">
        <TabsList className="mb-4"><TabsTrigger value="plants">Plants & stores</TabsTrigger>{can('inventory.view', 'inventory.plant_head', 'inventory.store_manager', 'reports.cost') && <TabsTrigger value="report">Store → plant report</TabsTrigger>}</TabsList>
        <TabsContent value="plants"><PlantsTab /></TabsContent>
        <TabsContent value="report"><ReportTab /></TabsContent>
      </Tabs>
    </>
  );
}
