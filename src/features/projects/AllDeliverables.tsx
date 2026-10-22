import { useQuery } from '@tanstack/react-query';
import { ListChecks, Lock } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { Avatar, PageHeader } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fmtDate } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { lineLabel, lineTone } from '@/lib/lines';
import { useProjects } from '@/lib/queries';
import { StatusPill } from './DeliverableSheet';

const WHEN = [{ value: 'open', label: 'Open (not done)' }, { value: 'blocked', label: 'Blocked by a dependency' }, { value: 'overdue', label: 'Overdue' }, { value: 'done', label: 'Done' }, { value: 'all', label: 'Everything' }];

/** Every deliverable across projects, grouped by business line. */
export default function AllDeliverablesPage() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [line, setLine] = useState(sp.get('kind') ?? '');
  const [when, setWhen] = useState(sp.get('when') ?? 'open');
  const [q, setQ] = useState('');
  const [project, setProject] = useState('');
  const [mine, setMine] = useState(sp.get('mine') === '1');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { options: projects } = useProjects();
  const params = { kind: line || undefined, q: dq || undefined, projectId: project || undefined, mine: mine || undefined, page, limit: 40, statusCategory: when === 'open' ? 'open' : when === 'done' ? 'done' : undefined, overdue: when === 'overdue' || undefined, blocked: when === 'blocked' || undefined };
  const { data, isLoading } = useQuery({ queryKey: ['all-deliverables', params], queryFn: () => api.get('/deliverables', params), placeholderData: (p) => p });
  const lines: Array<{ key: string; label: string; canManage: boolean }> = data?.lines ?? [];
  const total = data ? Object.values<number>(data.counts).reduce((a, b) => a + b, 0) : 0;
  const reset = (fn: () => void) => { fn(); setPage(1); };
  const chip = (key: string, label: string, n: number | undefined, lock?: boolean) => (
    <button key={key} onClick={() => reset(() => setLine(key))} className={cn('flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition', line === key ? 'border-brand/40 bg-brand-soft text-brand-strong' : 'bg-surface hover:bg-surface-2')}>{label}<span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs tabular text-muted">{n ?? '–'}</span>{lock && <Lock className="h-3 w-3 text-muted" aria-label="View only" />}</button>
  );
  const cols = [
    { header: 'Deliverable', accessorKey: 'name', cell: ({ row: { original: d } }: any) => <div className="min-w-0"><p className="flex items-center gap-2 font-medium">{d.name}{d.isBlocked && <Lock className="h-3.5 w-3.5 text-bad" aria-label="Blocked" />}</p><p className="text-xs text-muted">{d.project.name}</p></div> },
    { header: 'Line', accessorKey: 'kind', cell: ({ getValue }: any) => <Badge tone={lineTone(getValue()) as any}>{lineLabel(getValue())}</Badge> },
    { header: 'Owner', accessorFn: (d: any) => d.owner?.name ?? '', cell: ({ row: { original: d } }: any) => d.owner ? <span className="flex items-center gap-2"><Avatar name={d.owner.name} size={22} />{d.owner.name}</span> : <span className="text-muted">Unassigned</span> },
    { header: 'Status', accessorKey: 'statusName', cell: ({ row: { original: d } }: any) => <StatusPill name={d.statusName} color={d.statusColor} /> },
    { header: 'Due', accessorKey: 'dueDate', cell: ({ row: { original: d } }: any) => <span className={d.isOverdue ? 'font-medium text-bad' : 'text-muted'}>{d.dueDate ? fmtDate(d.dueDate, 'd MMM') : 'No date'}</span> },
  ];
  return (
    <>
      <PageHeader title="All deliverables" description="Everything across your projects, by business line." />
      <div className="mb-4 flex flex-wrap gap-2">{chip('', 'All', total)}{lines.map((l) => chip(l.key, l.label, data?.counts[l.key], !l.canManage))}</div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="w-60"><Input placeholder="Search deliverables…" value={q} onChange={(e) => reset(() => setQ(e.target.value))} /></div>
        <div className="w-52"><Select value={when} onChange={(v) => reset(() => setWhen(v))} options={WHEN} /></div>
        <div className="w-56"><Combobox clearable value={project} onChange={(v) => reset(() => setProject(v))} options={projects} placeholder="All projects" /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mine} onChange={(e) => reset(() => setMine(e.target.checked))} />Mine only</label>
      </div>
      <DataTable loading={isLoading} data={data?.items} columns={cols as any} onRowClick={(d: any) => nav(`/projects/${d.project.id}?d=${d.id}`)} page={data && { page, limit: 40, total: data.total, onChange: setPage }} empty={{ icon: ListChecks, title: 'No deliverables match', description: 'Try another line or a wider status filter.' }} />
    </>
  );
}
