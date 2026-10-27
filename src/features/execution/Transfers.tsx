import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Check, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { fmtDateTime, num } from '@/lib/format';
import { useToast } from '@/lib/toast';
import { ReasonModal } from './Requests';
import { reqNo } from './shared';

/** Material other sites want from the sites I manage: only the providing site's project manager approves it. */
export default function TransfersPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['exec-transfers'], queryFn: () => api.get<any[]>('/execution/transfers/awaiting') });
  const [refusing, setRefusing] = useState<any | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['exec-transfers'] }); qc.invalidateQueries({ queryKey: ['exec-request'] }); };
  const approve = useMutation({ mutationFn: (id: string) => api.post(`/execution/transfers/${id}/decision`, { approve: true }), onSuccess: () => { toast.success('Approved - the site supervisor can dispatch it'); refresh(); }, onError: (e) => toast.error(e) });
  return (
    <>
      <PageHeader title="Transfers to approve" description="Procurement asked the sites you manage to give material to other sites. Approve it to let your supervisor dispatch it." />
      <DataTable loading={isLoading} data={data ?? []} empty={{ icon: ArrowLeftRight, title: 'Nothing to approve', description: 'Transfers from your sites appear here.' }}
        columns={[
          { header: 'Request', accessorKey: 'requestNumber', cell: ({ row: { original: f } }: any) => <Link className="font-mono font-semibold text-brand hover:underline" to={`/execution/requests/${f.requestId}`}>{reqNo(f.requestNumber)}</Link> },
          { header: 'Item', accessorKey: 'itemName', cell: ({ row: { original: f } }: any) => <span className="font-medium">{f.itemName} <span className="font-normal text-muted">· {num(f.qty)} {f.unit}</span></span> },
          { header: 'From → to', id: 'route', cell: ({ row: { original: f } }: any) => <span>{f.fromSiteName} → <b className="font-medium">{f.projectName}</b></span> },
          { header: 'Type', accessorKey: 'transferType', cell: ({ getValue }: any) => getValue() === 'loan' ? <Badge tone="info">Loan - comes back</Badge> : <Badge>Permanent</Badge> },
          { header: 'Asked', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="text-muted">{fmtDateTime(getValue())}</span> },
          { id: 'a', header: '', enableSorting: false, cell: ({ row: { original: f } }: any) => <div className="flex justify-end gap-2"><Button size="sm" variant="outline" className="text-bad" onClick={() => setRefusing(f)}><X />Refuse</Button><Button size="sm" loading={approve.isPending && approve.variables === f.id} onClick={() => approve.mutate(f.id)}><Check />Approve</Button></div> },
        ] as any} />
      {refusing && <ReasonModal destructive title={`Refuse ${num(refusing.qty)} ${refusing.unit} ${refusing.itemName}`} description="Procurement is told to provide it another way." action="Refuse"
        onSubmit={(note) => api.post(`/execution/transfers/${refusing.id}/decision`, { approve: false, note: note || undefined }).then(refresh)} onClose={() => setRefusing(null)} />}
    </>
  );
}
