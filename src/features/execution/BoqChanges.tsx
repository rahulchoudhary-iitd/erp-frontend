import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StatusBadge } from '@/components/ui/badge';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fmtDateTime, money } from '@/lib/format';
import { opText } from './Boq';
import { changeNo } from './shared';

const STATUS = [{ value: '', label: 'Every status' }, { value: 'pending', label: 'Waiting for approval' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: 'cancelled', label: 'Cancelled' }];

/** Every BOQ change request across the sites you can see: what changed, why, who asked and who decided. */
export default function BoqChangesPage() {
  const nav = useNavigate();
  const [projectId, setProjectId] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const sites = useQuery({ queryKey: ['exec-sites', false], queryFn: () => api.get<any[]>('/execution/sites', { mine: false }), staleTime: 60_000 });
  const { data, isLoading } = useQuery({
    queryKey: ['exec-boq-changes-all', projectId, status, q, from, to, page],
    queryFn: () => api.get<any>('/execution/boq-changes', { projectId: projectId || undefined, status: status || undefined, q: q.trim() || undefined, from: from || undefined, to: to || undefined, page, limit: 25 }),
    placeholderData: (p) => p,
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const prices = data?.items?.[0] ? data.items[0].amountDelta !== undefined : true;
  return (
    <>
      <PageHeader title="BOQ changes" description={data?.pending ? `${data.pending} waiting for approval. Every change to an approved BOQ: what changed, why, who asked and who decided. Open one to go to the site's BOQ.` : "Every change to an approved BOQ: what changed, why, who asked and who decided. Open one to go to the site's BOQ."} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-60"><Combobox clearable value={projectId} onChange={reset(setProjectId)} options={(sites.data ?? []).map((s) => ({ value: s.projectId, label: s.name }))} placeholder="Every site" /></div>
        <div className="w-52"><Select value={status} onChange={reset(setStatus)} options={STATUS} /></div>
        <Input className="w-56" placeholder="Search reason, item, number" value={q} onChange={(e) => reset(setQ)(e.target.value)} />
        <label className="flex items-center gap-2 text-sm text-muted">From<Input type="date" className="w-40" value={from} onChange={(e) => reset(setFrom)(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-sm text-muted">To<Input type="date" className="w-40" value={to} onChange={(e) => reset(setTo)(e.target.value)} /></label>
      </div>
      <DataTable loading={isLoading} data={data?.items} onRowClick={(c: any) => nav(`/execution/sites/${c.projectId}?tab=boq`)} page={data && { page, limit: data.limit, total: data.total, onChange: setPage }} empty={{ icon: History, title: 'No BOQ changes', description: 'Changes appear here once someone requests one on an approved BOQ.' }}
        columns={[
          { header: 'Change', accessorKey: 'number', cell: ({ row: { original: c } }: any) => <div><p className="font-mono text-sm font-medium">{changeNo(c.number)}</p><p className="text-xs text-muted">{fmtDateTime(c.createdAt)}</p></div> },
          { header: 'Site', accessorKey: 'projectName' },
          { header: 'What changed', id: 'ops', enableSorting: false, cell: ({ row: { original: c } }: any) => <div className="max-w-md"><ul className="list-disc pl-4 text-sm text-muted">{c.ops.slice(0, 3).map((o: any, i: number) => <li key={i}>{opText(o)}</li>)}</ul>{c.ops.length > 3 && <p className="pl-4 text-xs text-muted">+{c.ops.length - 3} more</p>}<p className="mt-1 text-xs italic text-muted">"{c.reason}"</p></div> },
          ...(prices ? [{ header: 'Amount', accessorKey: 'amountDelta', meta: { className: 'text-right' }, cell: ({ getValue }: any) => { const v = getValue(); return v === undefined ? '—' : <span className={cn('tabular', v >= 0 ? 'text-warn' : 'text-ok')}>{v >= 0 ? '+' : ''}{money(v)}</span>; } }] : []),
          { header: 'Requested by', accessorKey: 'requestedByName' },
          { header: 'Status', accessorKey: 'status', cell: ({ row: { original: c } }: any) => <div><StatusBadge status={c.status} />{c.decidedByName && <p className="mt-1 text-xs text-muted">{c.decidedByName}{c.decidedAt && ` · ${fmtDateTime(c.decidedAt)}`}</p>}{c.decisionNote && <p className="text-xs text-muted">{c.decisionNote}</p>}</div> },
        ] as any} />
    </>
  );
}
