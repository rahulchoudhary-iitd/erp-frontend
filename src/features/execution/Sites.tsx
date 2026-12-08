import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, HardHat, UserCog } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Combobox, MultiCombobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { PageHeader, Skeleton } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { money, num } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/lib/toast';
import { BoqTab } from './Boq';
import { AnalysisTab } from './BoqAnalysis';
import { CostTab, ReconciliationTab } from './ProjectCost';
import { TxnTable } from './shared';

function StockTab({ projectId, costs }: { projectId: string; costs: boolean }) {
  const { data } = useQuery({ queryKey: ['exec-site-stock', projectId], queryFn: () => api.get<any[]>(`/execution/sites/${projectId}/stock`) });
  if (!data) return <Skeleton className="h-32" />;
  if (!data.length) return <p className="py-4 text-sm text-muted">Nothing on site yet.</p>;
  const total = data.reduce((a, i) => a + (i.value ?? 0), 0);
  return (
    <DataTable data={data} dense columns={[
      { header: 'Item', accessorKey: 'name', cell: ({ getValue }: any) => <span className="font-medium">{getValue()}</span> },
      { header: 'On site', accessorKey: 'qty', meta: { className: 'text-right' }, cell: ({ row: { original: i } }: any) => <span className="tabular font-semibold">{num(i.qty)} <span className="text-xs font-normal text-muted">{i.unit}</span></span> },
      ...(costs ? [
        { header: 'Avg cost', accessorKey: 'avgCost', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular text-muted">{money(getValue())}</span> },
        { header: 'Value', accessorKey: 'value', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{money(getValue())}</span> },
      ] : []),
    ] as any} footer={costs ? <tr><td colSpan={4} className="px-4 py-2 text-right text-sm">Total value <b className="ml-2 tabular">{money(total)}</b></td></tr> : undefined} />
  );
}

/** One site: its stock, BOQ, cost, material reconciliation and stock trail. */
export function SiteDetail() {
  const { projectId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const { can } = useAuth();
  const { data } = useQuery({ queryKey: ['exec-sites', false], queryFn: () => api.get<any[]>('/execution/sites', { mine: false }) });
  const site = data?.find((s) => s.projectId === projectId);
  const costs = can('execution.view_costs');
  const tab = params.get('tab') ?? 'stock';
  return (
    <>
      <PageHeader back={<Link to="/execution" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Sites & stock</Link>} title={site?.name ?? 'Site'}
        description={site ? `${(site.supervisors ?? []).length > 1 ? 'Supervisors' : 'Supervisor'}: ${(site.supervisors ?? []).map((p: any) => p.name).join(', ') || 'unassigned'} · Project manager: ${site.manager?.name ?? 'unassigned'} · Procurement manager: ${site.procurementManager?.name ?? 'unassigned'}` : undefined}
        actions={<Button variant="outline" asChild><Link to={`/execution/work-orders?projectId=${projectId}`}>Work orders</Link></Button>} />
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="stock">On site now</TabsTrigger>
          <TabsTrigger value="boq">BOQ</TabsTrigger>
          {costs && <TabsTrigger value="analysis">BOQ vs actual</TabsTrigger>}
          {costs && <TabsTrigger value="cost">Cost</TabsTrigger>}
          <TabsTrigger value="recon">Reconciliation</TabsTrigger>
          <TabsTrigger value="txns">Transactions</TabsTrigger>
        </TabsList>
        <TabsContent value="stock"><StockTab projectId={projectId} costs={costs} /></TabsContent>
        <TabsContent value="boq"><BoqTab projectId={projectId} /></TabsContent>
        {costs && <TabsContent value="analysis"><AnalysisTab projectId={projectId} /></TabsContent>}
        {costs && <TabsContent value="cost"><CostTab projectId={projectId} /></TabsContent>}
        <TabsContent value="recon"><ReconciliationTab projectId={projectId} costs={costs} /></TabsContent>
        <TabsContent value="txns"><TxnTable scope="site" projectId={projectId} /></TabsContent>
      </Tabs>
    </>
  );
}

function AssignModal({ site, onClose }: { site: any | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  // only people whose role says they can do the job are offered
  const eligible = (role: string) => useQuery({ queryKey: ['exec-eligible', role], queryFn: () => api.get<any[]>('/execution/eligible', { role }), staleTime: 30_000 });
  const opts = (q: { data?: any[] }, current?: string | null, currentName?: string) => {
    const o = (q.data ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.designation ?? undefined }));
    if (current && !o.some((x) => x.value === current)) o.unshift({ value: current, label: `${currentName ?? 'Current'} (not eligible any more)`, hint: undefined });
    return o;
  };
  const sup = eligible('supervisor'), pm = eligible('project_manager'), proc = eligible('procurement_manager');
  const supOpts = (() => {
    const o = opts(sup);
    for (const p of [...(site?.supervisors ?? [])].reverse()) if (!o.some((x) => x.value === p.id)) o.unshift({ value: p.id, label: `${p.name} (not eligible any more)`, hint: undefined });
    return o;
  })();
  const [f, setF] = useState({ supervisorIds: (site?.supervisorIds ?? []) as string[], managerId: site?.managerId ?? '', procurementManagerId: site?.procurementManagerId ?? '' });
  const m = useMutation({ mutationFn: () => api.put(`/execution/sites/${site.projectId}/assignment`, { supervisorIds: f.supervisorIds, managerId: f.managerId || null, procurementManagerId: f.procurementManagerId || null }), onSuccess: () => { toast.success('Assignment saved'); qc.invalidateQueries({ queryKey: ['exec-sites'] }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={!!site} onOpenChange={(o) => !o && onClose()} title={`Assign people to ${site?.name ?? ''}`} description="Each person must have the matching “Can be a …” permission in their role."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()}>Save</Button></>}>
      <div className="space-y-4">
        <Field label="Site supervisors" hint="Any of them raises the site's material requests and returns, dispatches from the site and receives what arrives."><MultiCombobox value={f.supervisorIds} onChange={(v) => setF({ ...f, supervisorIds: v })} options={supOpts} placeholder="Unassigned" /></Field>
        <Field label="Project manager (level 1)" hint="Approves the site's requests first. A request cannot be raised without one."><Combobox clearable value={f.managerId} onChange={(v) => setF({ ...f, managerId: v })} options={opts(pm, site?.managerId, site?.manager?.name)} placeholder="Unassigned" /></Field>
        <Field label="Procurement manager (level 2)" hint="Approves next and decides how, and from which store, each request is provided."><Combobox clearable value={f.procurementManagerId} onChange={(v) => setF({ ...f, procurementManagerId: v })} options={opts(proc, site?.procurementManagerId, site?.procurementManager?.name)} placeholder="Unassigned" /></Field>
      </div>
    </Modal>
  );
}

export default function SitesPage() {
  const { can, me } = useAuth();
  const [mine, setMine] = useState(!can('execution.view_all', 'execution.approve_procurement', 'execution.allocate', 'execution.assign', 'execution.boq_prepare', 'execution.boq_approve', 'execution.view_costs'));
  const nav = useNavigate();
  const [assign, setAssign] = useState<any | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['exec-sites', mine], queryFn: () => api.get<any[]>('/execution/sites', { mine }) });
  const cols = [
    { header: 'Site', accessorKey: 'name', cell: ({ row: { original: s } }: any) => <div><p className="font-medium">{s.name}</p><p className="text-xs text-muted">{s.code}</p></div> },
    { header: 'Supervisors', accessorFn: (s: any) => (s.supervisors ?? []).map((p: any) => p.name).join(', '), cell: ({ row: { original: s } }: any) => (s.supervisors ?? []).length ? <span>{s.supervisors.map((p: any, i: number) => <span key={p.id}>{i > 0 && ', '}<span className={p.id === me?.user.id ? 'font-medium text-brand' : ''}>{p.name}{p.id === me?.user.id ? ' (you)' : ''}</span></span>)}</span> : <span className="text-muted">Unassigned</span> },
    { header: 'Project manager', accessorFn: (s: any) => s.manager?.name ?? '', cell: ({ row: { original: s } }: any) => s.manager?.name ?? <span className="text-muted">Unassigned</span> },
    { header: 'Procurement manager', accessorFn: (s: any) => s.procurementManager?.name ?? '', cell: ({ row: { original: s } }: any) => s.procurementManager ? <span className={s.procurementManagerId === me?.user.id ? 'font-medium text-brand' : ''}>{s.procurementManager.name}{s.procurementManagerId === me?.user.id ? ' (you)' : ''}</span> : <Badge tone="warn"><AlertTriangle className="h-3 w-3" />Unassigned</Badge> },
    { header: 'Items on site', accessorKey: 'stockedItems', cell: ({ getValue }: any) => <span className="tabular">{getValue()}</span> },
    { id: 'a', header: '', enableSorting: false, cell: ({ row: { original: s } }: any) => can('execution.assign') ? <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setAssign(s); }}><UserCog />Assign</Button> : null },
  ];
  return (
    <>
      <PageHeader title="Sites & stock" description="Every project run as a site, who runs it and what is on it." actions={can('execution.view_all', 'execution.approve_procurement', 'execution.allocate', 'execution.assign', 'execution.boq_prepare', 'execution.boq_approve', 'execution.view_costs') && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />My sites only</label>} />
      <DataTable loading={isLoading} data={data ?? []} onRowClick={(s: any) => nav(`/execution/sites/${s.projectId}`)} columns={cols as any} empty={{ icon: HardHat, title: mine ? 'You are not assigned to any site' : 'No projects yet', description: mine ? 'An administrator assigns site supervisors and project managers.' : 'Create a project first, then assign its supervisor here.' }} />
      {assign && <AssignModal key={assign.projectId} site={assign} onClose={() => setAssign(null)} />}
    </>
  );
}
