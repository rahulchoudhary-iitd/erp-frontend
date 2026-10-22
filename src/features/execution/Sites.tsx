import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HardHat, UserCog } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Modal, Sheet } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { PageHeader, Skeleton } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { num } from '@/lib/format';
import { usePeople } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { TxnTable } from './shared';

function StockSheet({ site, onClose }: { site: any | null; onClose: () => void }) {
  const { data } = useQuery({ queryKey: ['exec-site-stock', site?.projectId], queryFn: () => api.get<any[]>(`/execution/sites/${site.projectId}/stock`), enabled: !!site });
  return (
    <Sheet open={!!site} onOpenChange={(o) => !o && onClose()} width="max-w-4xl" title={site?.name ?? 'Site'} description={site ? `Supervisor: ${site.supervisor?.name ?? 'unassigned'} · Project manager: ${site.manager?.name ?? 'unassigned'}` : undefined}>
      {site && (
        <Tabs defaultValue="stock" className="p-5">
          <TabsList><TabsTrigger value="stock">On site now</TabsTrigger><TabsTrigger value="txns">Transactions</TabsTrigger></TabsList>
          <TabsContent value="stock">
            {!data ? <Skeleton className="h-32" /> : !data.length ? <p className="py-4 text-sm text-muted">Nothing on site yet.</p> : (
              <ul className="divide-y">{data.map((i) => <li key={i.itemId} className="flex items-center justify-between px-1 py-3 text-sm"><span className="font-medium">{i.name}</span><span className="tabular">{num(i.qty)} <span className="text-muted">{i.unit}</span></span></li>)}</ul>
            )}
          </TabsContent>
          <TabsContent value="txns"><TxnTable scope="site" projectId={site.projectId} /></TabsContent>
        </Tabs>
      )}
    </Sheet>
  );
}

function AssignModal({ site, onClose }: { site: any | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { options } = usePeople();
  const [f, setF] = useState({ supervisorId: site?.supervisorId ?? '', managerId: site?.managerId ?? '' });
  const m = useMutation({ mutationFn: () => api.put(`/execution/sites/${site.projectId}/assignment`, { supervisorId: f.supervisorId || null, managerId: f.managerId || null }), onSuccess: () => { toast.success('Assignment saved'); qc.invalidateQueries({ queryKey: ['exec-sites'] }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={!!site} onOpenChange={(o) => !o && onClose()} title={`Assign people to ${site?.name ?? ''}`} description="The site supervisor raises requests and receives material. The project manager oversees the site."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()}>Save</Button></>}>
      <div className="space-y-4">
        <Field label="Site supervisor"><Combobox clearable value={f.supervisorId} onChange={(v) => setF({ ...f, supervisorId: v })} options={options} placeholder="Unassigned" /></Field>
        <Field label="Project manager"><Combobox clearable value={f.managerId} onChange={(v) => setF({ ...f, managerId: v })} options={options} placeholder="Unassigned" /></Field>
      </div>
    </Modal>
  );
}

export default function SitesPage() {
  const { can, me } = useAuth();
  const [mine, setMine] = useState(!can('execution.view_all', 'execution.allocate', 'execution.assign'));
  const [stock, setStock] = useState<any | null>(null);
  const [assign, setAssign] = useState<any | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['exec-sites', mine], queryFn: () => api.get<any[]>('/execution/sites', { mine }) });
  const cols = [
    { header: 'Site', accessorKey: 'name', cell: ({ row: { original: s } }: any) => <div><p className="font-medium">{s.name}</p><p className="text-xs text-muted">{s.code}</p></div> },
    { header: 'Supervisor', accessorFn: (s: any) => s.supervisor?.name ?? '', cell: ({ row: { original: s } }: any) => s.supervisor ? <span className={s.supervisorId === me?.user.id ? 'font-medium text-brand' : ''}>{s.supervisor.name}{s.supervisorId === me?.user.id ? ' (you)' : ''}</span> : <span className="text-muted">Unassigned</span> },
    { header: 'Project manager', accessorFn: (s: any) => s.manager?.name ?? '', cell: ({ row: { original: s } }: any) => s.manager?.name ?? <span className="text-muted">Unassigned</span> },
    { header: 'Items on site', accessorKey: 'stockedItems', cell: ({ getValue }: any) => <span className="tabular">{getValue()}</span> },
    { id: 'a', header: '', enableSorting: false, cell: ({ row: { original: s } }: any) => can('execution.assign') ? <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setAssign(s); }}><UserCog />Assign</Button> : null },
  ];
  return (
    <>
      <PageHeader title="Sites & stock" description="Every project run as a site, who runs it and what is on it." actions={can('execution.view_all', 'execution.allocate', 'execution.assign') && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />My sites only</label>} />
      <DataTable loading={isLoading} data={data ?? []} onRowClick={(s: any) => setStock(s)} columns={cols as any} empty={{ icon: HardHat, title: mine ? 'You are not assigned to any site' : 'No projects yet', description: mine ? 'An administrator assigns site supervisors and project managers.' : 'Create a project first, then assign its supervisor here.' }} />
      <StockSheet site={stock} onClose={() => setStock(null)} />
      {assign && <AssignModal key={assign.projectId} site={assign} onClose={() => setAssign(null)} />}
    </>
  );
}
