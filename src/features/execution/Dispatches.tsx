import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PackageCheck, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { PageHeader } from '@/components/ui/misc';
import { StatusBadge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, num } from '@/lib/format';
import { idOf } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { channelLabel, FULFIL_LABEL, reqNo } from './shared';

export default function DispatchesPage() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const queue = useQuery({ queryKey: ['exec-dispatches'], queryFn: () => api.get<any[]>('/execution/dispatches') });
  const incoming = useQuery({ queryKey: ['exec-incoming'], queryFn: () => api.get<any[]>('/execution/incoming'), enabled: can('execution.request', 'execution.site_supervisor') });
  const go = useMutation({ mutationFn: (id: string) => api.post(`/execution/dispatches/${id}/dispatch`), onSuccess: () => { toast.success('Marked as dispatched'); qc.invalidateQueries({ queryKey: ['exec-dispatches'] }); qc.invalidateQueries({ queryKey: ['exec-request'] }); }, onError: (e) => toast.error(e) });
  const common = [
    { header: 'Request', accessorKey: 'requestNumber', cell: ({ row: { original: f } }: any) => <Link className="font-mono font-semibold text-brand hover:underline" to={`/execution/requests/${f.requestId}`}>{reqNo(f.requestNumber)}</Link> },
    { header: 'Item', accessorKey: 'itemName', cell: ({ row: { original: f } }: any) => <div><p className="font-medium">{f.itemName}</p><p className="text-xs text-muted">{channelLabel(f)}</p></div> },
    { header: 'To site', accessorKey: 'projectName' },
    { header: 'Quantity', accessorKey: 'qty', cell: ({ row: { original: f } }: any) => <span className="tabular font-medium">{num(f.qty - f.received - (f.closedQty ?? 0))} {f.unit}</span> },
  ];
  return (
    <>
      <PageHeader title="Dispatches" description="Material you have to send from the stores and sites you run, and material on its way to your sites." />
      <Tabs defaultValue="send">
        <TabsList><TabsTrigger value="send">To dispatch</TabsTrigger>{can('execution.request', 'execution.site_supervisor') && <TabsTrigger value="incoming">Coming to my sites</TabsTrigger>}</TabsList>
        <TabsContent value="send">
          <DataTable loading={queue.isLoading} data={queue.data ?? []} empty={{ icon: Truck, title: 'Nothing to dispatch', description: 'Approved requests that need you to send material appear here.' }}
            columns={[...common, { header: 'Raised', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="text-muted">{fmtDate(getValue(), 'd MMM')}</span> }, { id: 'a', header: '', enableSorting: false, cell: ({ row: { original: f } }: any) => <Button size="sm" loading={go.isPending && go.variables === idOf(f)} onClick={() => go.mutate(idOf(f))}><Truck />Dispatch</Button> }] as any} />
        </TabsContent>
        <TabsContent value="incoming">
          <DataTable loading={incoming.isLoading} data={incoming.data ?? []} empty={{ icon: PackageCheck, title: 'Nothing on its way', description: 'Open the request to book what arrives.' }}
            columns={[...common, { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue() === 'awaiting_provider' ? 'pending_approval' : getValue()} label={FULFIL_LABEL[getValue()]} /> }] as any} />
        </TabsContent>
      </Tabs>
    </>
  );
}
