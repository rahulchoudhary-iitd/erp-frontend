import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Download, PackageSearch } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { fmtDate, money, num } from '@/lib/format';
import { useToast } from '@/lib/toast';

export const STAGE_LABEL: Record<string, string> = {
  awaiting_pm: 'Awaiting project manager', awaiting_procurement: 'Awaiting procurement', to_reallocate: 'Approved, not allocated', awaiting_provider_pm: 'Transfer awaiting providing site',
  not_dispatched: 'Allocated, not dispatched', in_transit: 'Dispatched, not received', local_purchase_open: 'Local purchase not received', po_awaiting_approval: 'PO awaiting approval',
  po_not_delivered: 'PO not delivered', loan_outstanding: 'Loan not returned',
};
const ORDER = Object.keys(STAGE_LABEL);

const link = (r: any) => (r.refType === 'po' ? `/execution/pos/${r.refId}` : r.refType === 'loan' ? '/execution/loans' : `/execution/requests/${r.refId}`);

/** Everything asked for and not yet delivered, by the stage it is stuck at - oldest first. */
export default function UndeliveredPage() {
  const toast = useToast();
  const { can } = useAuth();
  const [projectId, setProjectId] = useState('');
  const [stage, setStage] = useState('');
  const sites = useQuery({ queryKey: ['exec-sites', false], queryFn: () => api.get<any[]>('/execution/sites', { mine: false }), staleTime: 60_000 });
  const { data, isLoading } = useQuery({ queryKey: ['exec-undelivered', projectId], queryFn: () => api.get<any>('/execution/reports/undelivered', { projectId: projectId || undefined }) });
  const rows = (data?.rows ?? []).filter((r: any) => !stage || r.stage === stage);
  const costs = can('execution.view_costs');
  return (
    <>
      <PageHeader title="Undelivered" description="Every request, transfer, PO and loan not yet delivered, at the stage it is waiting at."
        actions={<Button variant="outline" onClick={() => api.download('/execution/reports/undelivered', { projectId: projectId || undefined, format: 'xlsx' }, 'undelivered.xlsx').catch((e) => toast.error(e))}><Download />Excel</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <button onClick={() => setStage('')} className={cn('rounded-full border px-3 py-1 text-sm', !stage ? 'border-brand bg-brand-soft text-brand-strong' : 'text-muted hover:bg-surface-2')}>All <b className="tabular">{data?.rows.length ?? 0}</b></button>
        {ORDER.filter((s) => data?.counts?.[s]).map((s) => (
          <button key={s} onClick={() => setStage(s === stage ? '' : s)} className={cn('rounded-full border px-3 py-1 text-sm', stage === s ? 'border-brand bg-brand-soft text-brand-strong' : 'text-muted hover:bg-surface-2')}>{STAGE_LABEL[s]} <b className="tabular">{data.counts[s]}</b></button>
        ))}
      </div>
      <div className="mb-4 w-64"><Combobox clearable value={projectId} onChange={setProjectId} options={(sites.data ?? []).map((s) => ({ value: s.projectId, label: s.name }))} placeholder="Every site" /></div>
      <DataTable loading={isLoading} data={rows} empty={{ icon: PackageSearch, title: 'Nothing is waiting', description: 'Everything asked for has been delivered.' }}
        columns={[
          { header: 'Stage', accessorKey: 'stage', cell: ({ row: { original: r } }: any) => <span className="flex items-center gap-1.5 text-sm">{r.flagged && <AlertTriangle className="h-3.5 w-3.5 text-warn" />}{STAGE_LABEL[r.stage] ?? r.stage}</span> },
          { header: 'Site', accessorKey: 'project', cell: ({ getValue }: any) => <span className="font-medium">{getValue()}</span> },
          { header: 'Item', accessorKey: 'item', cell: ({ row: { original: r } }: any) => <span>{r.item} <span className="text-muted">· {num(r.qty)} {r.unit}</span></span> },
          { header: 'From', accessorKey: 'from', cell: ({ getValue }: any) => <span className="text-muted">{getValue() ?? '—'}</span> },
          { header: 'Document', accessorKey: 'ref', cell: ({ row: { original: r } }: any) => <Link className="font-mono text-brand hover:underline" to={link(r)}>{r.ref}</Link> },
          { header: 'Waiting', accessorKey: 'ageDays', meta: { className: 'text-right' }, cell: ({ row: { original: r } }: any) => <span className={cn('tabular', r.ageDays >= 7 ? 'font-semibold text-bad' : r.ageDays >= 3 ? 'text-warn' : 'text-muted')}>{r.ageDays ?? '—'}d{r.expected && <span className="block text-xs font-normal text-muted">due {fmtDate(r.expected, 'd MMM')}</span>}</span> },
          ...(costs ? [{ header: 'Value', accessorKey: 'value', meta: { className: 'text-right' }, cell: ({ getValue }: any) => <span className="tabular">{getValue() !== undefined ? money(getValue()) : '—'}</span> }] : []),
        ] as any} />
    </>
  );
}
