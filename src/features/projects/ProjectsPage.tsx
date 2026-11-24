import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, FolderKanban, LayoutGrid, List, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { DatePicker } from '@/components/ui/date-picker';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Avatar, EmptyState, PageHeader, Progress, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { fmtDate, money, todayYmd } from '@/lib/format';
import { useDebounced, useLocalState } from '@/lib/hooks';
import { idOf, usePeople } from '@/lib/queries';
import { useToast } from '@/lib/toast';

export const PROJECT_STATUSES = [{ value: 'planning', label: 'Planning' }, { value: 'active', label: 'Active' }, { value: 'on_hold', label: 'On hold' }, { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' }];

function NewProject({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const { me } = useAuth();
  const { options: people } = usePeople();
  const templates = useQuery({ queryKey: ['project-templates'], queryFn: () => api.get<any[]>('/project-setup/templates'), enabled: open });
  const [f, setF] = useState<any>({});
  useEffect(() => { if (open) setF({ name: '', template: '', customerName: '', customerContact: '', ownerId: me?.user.id, startDate: todayYmd(), dueDate: '', budget: '' }); }, [open]);
  const m = useMutation({
    mutationFn: () => { const body: any = { name: f.name, customer: { name: f.customerName || undefined, contact: f.customerContact || undefined }, ownerId: f.ownerId || undefined, startDate: f.startDate || undefined, dueDate: f.dueDate || undefined, budget: f.budget ? +f.budget : undefined }; return f.template ? api.post(`/projects/from-template/${f.template}`, body) : api.post('/projects', body); },
    onSuccess: (p) => { qc.invalidateQueries({ queryKey: ['projects'] }); onClose(); nav(`/projects/${idOf(p)}`); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} size="lg" title="New project" description="Start blank or from a template that pre-creates deliverables and their dependencies."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.name?.trim()} onClick={() => m.mutate()}>Create project</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Project name" required className="sm:col-span-2"><Input autoFocus value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Villa 1962 interiors" /></Field>
        <Field label="Template" className="sm:col-span-2"><Select allowEmpty emptyLabel="Blank project" value={f.template} onChange={(v) => setF({ ...f, template: v })} options={(templates.data ?? []).map((t) => ({ value: idOf(t), label: t.name, hint: `${t.items.length} deliverables` }))} placeholder="Blank project" /></Field>
        <Field label="Customer"><Input value={f.customerName ?? ''} onChange={(e) => setF({ ...f, customerName: e.target.value })} /></Field><Field label="Customer contact"><Input value={f.customerContact ?? ''} onChange={(e) => setF({ ...f, customerContact: e.target.value })} /></Field>
        <Field label="Owner"><Combobox value={f.ownerId} onChange={(v) => setF({ ...f, ownerId: v })} options={people} /></Field><Field label="Budget"><Input type="number" min="0" value={f.budget ?? ''} onChange={(e) => setF({ ...f, budget: e.target.value })} /></Field>
        <Field label="Start"><DatePicker value={f.startDate} onChange={(v) => setF({ ...f, startDate: v })} clearable /></Field><Field label="Due"><DatePicker value={f.dueDate} min={f.startDate} onChange={(v) => setF({ ...f, dueDate: v })} clearable /></Field>
      </div>
    </Modal>
  );
}

export default function ProjectsPage() {
  const { can } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [status, setStatus] = useState('');
  // archived projects are hidden from every list; this is where they can be found again
  const [archive, setArchive] = useState<'active' | 'archived' | 'all'>('active');
  const [view, setView] = useLocalState<'grid' | 'table'>('erp.projects.view', 'grid');
  const [creating, setCreating] = useState(false);
  const q2 = useQuery({ queryKey: ['projects', dq, status, archive === 'active' ? '' : 'withArchived'], queryFn: () => api.get<any[]>('/projects', { q: dq, status, includeHidden: archive === 'active' ? undefined : true }) });
  const isLoading = q2.isLoading;
  const data = archive === 'archived' ? q2.data?.filter((p: any) => p.isHidden) : q2.data;
  const cols = [
    { header: 'Project', accessorKey: 'name', cell: ({ row: { original: p } }: any) => <div><p className="flex items-center gap-2 font-medium">{p.name}{p.isHidden && <Badge>Archived</Badge>}</p><p className="text-xs text-muted">{p.code}{p.customer?.name ? ` · ${p.customer.name}` : ''}</p></div> },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
    { header: 'Owner', accessorKey: 'owner', enableSorting: false, cell: ({ getValue }: any) => getValue() ? <span className="flex items-center gap-2"><Avatar name={getValue().name} size={24} />{getValue().name}</span> : '—' },
    { header: 'Progress', accessorKey: 'progress', cell: ({ row: { original: p } }: any) => <div className="flex w-36 items-center gap-2"><Progress value={p.progress} tone={p.progress === 100 ? 'ok' : 'brand'} /><span className="tabular text-xs text-muted">{p.progress}%</span></div> },
    { header: 'Due', accessorKey: 'dueDate', cell: ({ getValue }: any) => <span className={cn('text-muted', getValue() && getValue() < todayYmd() && 'text-bad')}>{fmtDate(getValue(), 'd MMM yyyy')}</span> },
  ];
  return (
    <>
      <PageHeader title="Projects" description="Everything you are building, with its deliverables, costs and conversations." actions={can('projects.manage') && <Button onClick={() => setCreating(true)}><Plus />New project</Button>} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="min-w-[14rem] flex-1 sm:max-w-xs"><Input leading={<Search />} placeholder="Search projects…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="w-40"><Select allowEmpty emptyLabel="Any status" placeholder="Any status" value={status} onChange={setStatus} options={PROJECT_STATUSES} /></div>
        <div className="w-40"><Select value={archive} onChange={(v) => setArchive(v as any)} options={[{ value: 'active', label: 'Active projects' }, { value: 'archived', label: 'Archived' }, { value: 'all', label: 'Active & archived' }]} /></div>
        <div className="ml-auto inline-flex rounded-lg border bg-surface p-0.5"><Button size="icon-sm" variant={view === 'grid' ? 'soft' : 'ghost'} onClick={() => setView('grid')} aria-label="Grid"><LayoutGrid /></Button><Button size="icon-sm" variant={view === 'table' ? 'soft' : 'ghost'} onClick={() => setView('table')} aria-label="Table"><List /></Button></div>
      </div>
      {view === 'table' ? <DataTable columns={cols as any} data={data} loading={isLoading} onRowClick={(p: any) => nav(`/projects/${idOf(p)}`)} empty={{ icon: FolderKanban, title: archive === 'archived' ? 'No archived projects' : 'No projects yet' }} /> : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-xl" />)}</div>
      ) : !data?.length ? <Card>{archive === 'archived' ? <EmptyState icon={FolderKanban} title="No archived projects" description="Archive a project from its page to hide it from lists; it shows up here." /> : <EmptyState icon={FolderKanban} title="No projects yet" description="Create your first project to start tracking deliverables." action={can('projects.manage') && <Button onClick={() => setCreating(true)}><Plus />New project</Button>} />}</Card> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((p) => (
            <button key={idOf(p)} onClick={() => nav(`/projects/${idOf(p)}`)} className={cn('card group flex flex-col p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-pop', p.isHidden && 'opacity-75')}>
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-medium text-muted">{p.code}</p><h3 className="mt-0.5 truncate text-[15px] font-semibold group-hover:text-brand">{p.name}</h3>{p.isHidden && <Badge className="mt-1">Archived</Badge>}{p.customer?.name && <p className="truncate text-sm text-muted">{p.customer.name}</p>}</div><StatusBadge status={p.status} /></div>
              <div className="mt-5"><div className="mb-1.5 flex items-center justify-between text-xs text-muted"><span>{p.counts?.done ?? 0} of {p.total - (p.counts?.cancelled ?? 0)} deliverables done</span><span className="tabular font-medium text-fg">{p.progress}%</span></div><Progress value={p.progress} tone={p.progress === 100 ? 'ok' : 'brand'} /></div>
              <div className="mt-5 flex items-center justify-between text-sm">{p.owner ? <span className="flex items-center gap-2 text-muted"><Avatar name={p.owner.name} size={24} />{p.owner.name}</span> : <span />}<span className={cn('flex items-center gap-1.5 text-xs', p.dueDate && p.dueDate < todayYmd() && p.progress < 100 ? 'text-bad' : 'text-muted')}><CalendarDays className="h-3.5 w-3.5" />{fmtDate(p.dueDate, 'd MMM')}</span></div>
              {p.budget > 0 && <p className="mt-3 border-t pt-3 text-xs text-muted">Budget {money(p.budget, { compact: true })}</p>}
            </button>
          ))}
        </div>
      )}
      <NewProject open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
