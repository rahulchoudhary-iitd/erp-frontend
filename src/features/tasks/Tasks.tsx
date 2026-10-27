import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, endOfMonth, format, startOfMonth, startOfWeek } from 'date-fns';
import { CalendarDays, KanbanSquare, List, Plus, Settings2, SquareCheckBig, Users2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { DatePicker } from '@/components/ui/date-picker';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Avatar, EmptyState, PageHeader, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { fmtDate, minutesLabel } from '@/lib/format';
import { useDebounced, useLocalState } from '@/lib/hooks';
import { usePeople, useProjects } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { StatusPill } from '@/features/projects/DeliverableSheet';
import { StatusesEditor } from '@/features/projects/ProjectSetup';
import TaskSheet, { useDeliverableOptions } from './TaskSheet';
import { CLOSED, PriorityIcon, TimeBar, TypeIcon, parseDuration, priorityOptions, useTaskSettings } from './shared';

const VIEWS = [{ key: 'mine', label: 'Assigned to me' }, { key: 'reported', label: 'Reported by me' }, { key: 'watching', label: 'Watching' }, { key: 'all', label: 'All I can see' }];

function DueLabel({ t }: { t: any }) {
  if (!t.dueDate) return <span className="text-xs text-subtle">No date</span>;
  return <span className={cn('flex items-center gap-1 text-xs', t.isOverdue ? 'font-medium text-bad' : 'text-muted')}><CalendarDays className="h-3 w-3" />{fmtDate(t.dueDate, 'd MMM')}</span>;
}

// ----------------------------------------------------------------------------- create

export function CreateTaskModal({ open, onClose, defaults = {}, onCreated }: { open: boolean; onClose: () => void; defaults?: { projectId?: string; assigneeId?: string }; onCreated?: (t: any) => void }) {
  const { me, can, hasModule } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { options: people } = usePeople();
  const { types } = useTaskSettings();
  const projectsOn = hasModule('projects') && can('projects.view_all', 'projects.view_assigned');
  const { options: projects } = useProjects(projectsOn && open);
  const blank = () => ({ title: '', description: '', type: '', priority: 'medium', assigneeId: defaults.assigneeId ?? '', estimate: '', dueDate: '', projectId: defaults.projectId ?? '', deliverableId: '' });
  const [f, setF] = useState<any>(blank);
  useEffect(() => { if (open) setF(blank()); }, [open]); // eslint-disable-line
  const deliverables = useDeliverableOptions(f.projectId || undefined);
  const estimate = parseDuration(f.estimate);
  const bad = !!f.estimate && estimate === null;
  const create = useMutation({
    mutationFn: () => api.post<any>('/tasks', { title: f.title.trim(), description: f.description || undefined, type: f.type || undefined, priority: f.priority, assigneeId: f.assigneeId || undefined, estimateMinutes: estimate ?? undefined, dueDate: f.dueDate || undefined, projectId: f.projectId || undefined, deliverableId: f.deliverableId || undefined }),
    onSuccess: (t) => { toast.success(`${t.key} created`); qc.invalidateQueries({ queryKey: ['tasks'] }); qc.invalidateQueries({ queryKey: ['task-workload'] }); onClose(); onCreated?.(t); },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} size="lg" title="Create task"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={create.isPending} disabled={!f.title.trim() || bad} onClick={() => create.mutate()}>Create</Button></>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (f.title.trim() && !bad) create.mutate(); }}>
        <Field label="Title" required><Input autoFocus value={f.title} placeholder="What needs to be done?" onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Type"><Select value={f.type || types[0]} onChange={(v) => setF({ ...f, type: v })} options={types.map((x) => ({ value: x, label: x }))} /></Field>
          <Field label="Priority"><Select value={f.priority} onChange={(v) => setF({ ...f, priority: v })} options={priorityOptions} /></Field>
          <Field label="Estimate" error={bad ? 'Try 2h 30m' : undefined}><Input value={f.estimate} placeholder="e.g. 4h" onChange={(e) => setF({ ...f, estimate: e.target.value })} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Assignee"><Combobox clearable value={f.assigneeId} onChange={(v) => setF({ ...f, assigneeId: v })} options={people} placeholder="Unassigned" /></Field>
          <Field label="Due"><DatePicker clearable value={f.dueDate} onChange={(v) => setF({ ...f, dueDate: v })} /></Field>
        </div>
        {f.assigneeId !== me?.user.id && <button type="button" className="-mt-2 text-xs text-brand hover:underline" onClick={() => setF({ ...f, assigneeId: me?.user.id })}>Assign to me</button>}
        {projectsOn && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project" hint="Optional"><Combobox clearable value={f.projectId} onChange={(v) => setF({ ...f, projectId: v, deliverableId: '' })} options={projects} placeholder="Not linked" /></Field>
          <Field label="Deliverable" hint="Optional"><Combobox clearable disabled={!f.projectId} value={f.deliverableId} onChange={(v) => setF({ ...f, deliverableId: v })} options={deliverables} placeholder="Not linked" /></Field>
        </div>}
        <Field label="Description"><Textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      </form>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- board

function BoardCard({ t, onOpen, overlay }: { t: any; onOpen?: () => void; overlay?: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: t.id, disabled: overlay });
  return (
    <div ref={overlay ? undefined : setNodeRef} {...(overlay ? {} : { ...attributes, ...listeners })} onClick={onOpen} className={cn('card cursor-grab touch-none space-y-2.5 p-3 text-left transition-shadow hover:shadow-pop active:cursor-grabbing', isDragging && 'opacity-40', overlay && 'rotate-2 shadow-pop')}>
      <p className="text-sm font-medium leading-snug">{t.title}</p>
      {(t.project || t.labels?.length > 0) && <div className="flex flex-wrap gap-1">{t.project && <Badge tone="outline">{t.project.name}</Badge>}{t.labels?.slice(0, 2).map((l: string) => <Badge key={l}>{l}</Badge>)}</div>}
      {t.estimateMinutes != null && <TimeBar compact logged={t.loggedMinutes} estimate={t.estimateMinutes} />}
      <div className="flex items-center gap-2"><TypeIcon type={t.type} /><span className="text-xs text-muted">{t.key}</span><PriorityIcon value={t.priority} /><span className="ml-auto"><DueLabel t={t} /></span>{t.assignee && <Avatar name={t.assignee.name} size={22} />}</div>
    </div>
  );
}

function BoardColumn({ s, items, onOpen }: { s: any; items: any[]; onOpen: (id: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${s.key}` });
  return (
    <div ref={setNodeRef} className={cn('flex w-72 shrink-0 flex-col rounded-xl bg-surface-2/70 p-2 transition-colors', isOver && 'bg-brand-soft ring-2 ring-brand/40')}>
      <div className="mb-2 flex items-center gap-2 px-2 py-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} /><span className="text-sm font-semibold">{s.name}</span><span className="ml-auto rounded-full bg-surface px-2 text-xs font-medium tabular text-muted">{items.length}</span></div>
      <div className="min-h-[4rem] space-y-2">{items.map((t) => <BoardCard key={t.id} t={t} onOpen={() => onOpen(t.id)} />)}</div>
    </div>
  );
}

function Board({ params, onOpen }: { params: any; onOpen: (id: string) => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { statuses } = useTaskSettings();
  const [active, setActive] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const q = { ...params, statusCategory: undefined, status: undefined, subtasks: 'true', limit: 500, page: 1 };
  const { data, isLoading } = useQuery({ queryKey: ['tasks', 'board', q], queryFn: () => api.get<any>('/tasks', q) });
  const items: any[] = data?.items ?? [];
  const [moved, setMoved] = useState<Record<string, string>>({});
  useEffect(() => setMoved({}), [data]);
  const move = useMutation({ mutationFn: ({ id, status }: { id: string; status: string }) => api.post(`/tasks/${id}/status`, { status }), onSettled: () => qc.invalidateQueries({ queryKey: ['tasks'] }), onError: (e, v) => { toast.error(e); setMoved((m) => { const n = { ...m }; delete n[v.id]; return n; }); } });
  const onEnd = (e: DragEndEvent) => {
    setActive(null);
    const over = String(e.over?.id ?? '');
    const t = items.find((x) => x.id === e.active.id);
    if (!t || !over.startsWith('col:') || (moved[t.id] ?? t.status) === over.slice(4)) return;
    setMoved({ ...moved, [t.id]: over.slice(4) });
    move.mutate({ id: t.id, status: over.slice(4) });
  };
  if (isLoading) return <Skeleton className="h-96" />;
  return (
    <DndContext sensors={sensors} onDragStart={(e: DragStartEvent) => setActive(String(e.active.id))} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-4">{statuses.map((s) => <BoardColumn key={s.key} s={s} items={items.filter((t) => (moved[t.id] ?? t.status) === s.key)} onOpen={onOpen} />)}</div>
      {data?.total > items.length && <p className="text-xs text-muted">Showing the {items.length} most recently updated of {data.total} tasks - narrow the filters to see the rest.</p>}
      <DragOverlay>{active ? <BoardCard t={items.find((t) => t.id === active)} overlay /> : null}</DragOverlay>
    </DndContext>
  );
}

// ----------------------------------------------------------------------------- workload

function Workload({ onPick }: { onPick: (userId: string) => void }) {
  const now = new Date();
  const ranges = {
    week: { from: format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'), to: format(addDays(startOfWeek(now, { weekStartsOn: 1 }), 6), 'yyyy-MM-dd'), label: 'This week' },
    month: { from: format(startOfMonth(now), 'yyyy-MM-dd'), to: format(endOfMonth(now), 'yyyy-MM-dd'), label: 'This month' },
  };
  const [range, setRange] = useLocalState<'week' | 'month'>('erp.tasks.workload', 'week');
  const r = ranges[range];
  const { data, isLoading } = useQuery({ queryKey: ['task-workload', r.from, r.to], queryFn: () => api.get<any[]>('/tasks/workload', { from: r.from, to: r.to }) });
  const max = Math.max(60, ...(data ?? []).map((x) => x.remainingMinutes));
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border bg-surface p-0.5">{(Object.keys(ranges) as Array<keyof typeof ranges>).map((k) => <Button key={k} size="sm" variant={range === k ? 'soft' : 'ghost'} onClick={() => setRange(k)}>{ranges[k].label}</Button>)}</div>
        <p className="text-sm text-muted">Open work is as of today; logged time and completed tasks are for {fmtDate(r.from, 'd MMM')} – {fmtDate(r.to, 'd MMM')}.</p>
      </div>
      {isLoading ? <Skeleton className="h-64" /> : !data?.length ? <Card><EmptyState icon={Users2} title="No workload to show" description="Assign tasks with estimates to see who has how much on their plate." /></Card> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-2/70 text-xs uppercase tracking-wide text-muted"><tr><th className="px-4 py-2.5 text-left">Person</th><th className="px-4 py-2.5 text-right">Open</th><th className="px-4 py-2.5 text-right">Overdue</th><th className="px-4 py-2.5 text-left">Remaining estimate</th><th className="px-4 py-2.5 text-right">Logged</th><th className="px-4 py-2.5 text-right">Completed</th></tr></thead>
            <tbody>{data.map((p) => (
              <tr key={p.userId} className="cursor-pointer border-t hover:bg-surface-2/50" onClick={() => onPick(p.userId)}>
                <td className="px-4 py-3"><span className="flex items-center gap-2.5"><Avatar name={p.name} size={28} /><span><span className="block font-medium">{p.name}</span>{p.designation && <span className="text-xs text-muted">{p.designation}</span>}</span></span></td>
                <td className="px-4 py-3 text-right tabular">{p.open}</td>
                <td className={cn('px-4 py-3 text-right tabular', p.overdue && 'font-medium text-bad')}>{p.overdue}</td>
                <td className="w-72 px-4 py-3"><div className="h-2 w-full overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-brand" style={{ width: `${(p.remainingMinutes / max) * 100}%` }} /></div><p className="mt-1 text-xs text-muted tabular">{minutesLabel(p.remainingMinutes)} left of {minutesLabel(p.estimateMinutes)} estimated{p.unestimated ? ` · ${p.unestimated} not estimated` : ''}</p></td>
                <td className="px-4 py-3 text-right tabular">{minutesLabel(p.loggedMinutes)}</td>
                <td className="px-4 py-3 text-right tabular">{p.completed}</td>
              </tr>
            ))}</tbody>
          </table>
        </Card>
      )}
    </>
  );
}

// ----------------------------------------------------------------------------- page

export default function TasksPage() {
  const { can, hasModule } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [mode, setMode] = useLocalState<'list' | 'board' | 'workload'>('erp.tasks.mode', 'list');
  const [view, setView] = useLocalState('erp.tasks.view', 'mine');
  const [q, setQ] = useState('');
  const [when, setWhen] = useState('open');
  const [assignee, setAssignee] = useState('');
  const [priority, setPriority] = useState('');
  const [type, setType] = useState('');
  const [project, setProject] = useState('');
  const [sort, setSort] = useState('updated');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const dq = useDebounced(q);
  const { statuses, types } = useTaskSettings();
  const { options: people } = usePeople();
  const projectsOn = hasModule('projects') && can('projects.view_all', 'projects.view_assigned');
  const { options: projects } = useProjects(projectsOn);
  const open = sp.get('task');
  const setOpen = (id: string | null) => setSp((p) => { const n = new URLSearchParams(p); if (id) n.set('task', id); else n.delete('task'); return n; });
  const reset = (fn: () => void) => { fn(); setPage(1); };
  const statusParam = when === 'open' || when === 'done' ? { statusCategory: when } : when === 'overdue' ? { overdue: 'true' } : when === 'all' ? {} : { status: when };
  const params = { view: assignee ? 'all' : view, q: dq || undefined, assigneeId: assignee || undefined, priority: priority || undefined, type: type || undefined, projectId: project || undefined, sort, page, limit: 50, ...statusParam };
  const list = useQuery({ queryKey: ['tasks', 'list', params], queryFn: () => api.get<any>('/tasks', params), enabled: mode === 'list', placeholderData: (p) => p });
  const filtered = !!(dq || assignee || priority || type || project || when !== 'open');

  const cols = [
    { header: 'Task', accessorKey: 'title', cell: ({ row: { original: t } }: any) => <div className="min-w-0"><p className="flex items-center gap-2"><TypeIcon type={t.type} /><span className="text-xs text-muted">{t.key}</span><span className={cn('truncate font-medium', CLOSED.includes(t.statusCategory) && 'text-muted line-through')}>{t.title}</span>{t.subtasks.total > 0 && <Badge>{t.subtasks.done}/{t.subtasks.total}</Badge>}</p>{(t.project || t.labels?.length > 0) && <p className="mt-0.5 truncate pl-6 text-xs text-muted">{[t.project?.name, t.deliverable?.name, ...(t.labels ?? [])].filter(Boolean).join(' · ')}</p>}</div> },
    { header: 'Status', accessorKey: 'statusName', cell: ({ row: { original: t } }: any) => <StatusPill name={t.statusName} color={t.statusColor} /> },
    { header: 'Priority', accessorKey: 'priorityRank', cell: ({ row: { original: t } }: any) => <PriorityIcon value={t.priority} withLabel /> },
    { header: 'Assignee', accessorFn: (t: any) => t.assignee?.name ?? '', cell: ({ row: { original: t } }: any) => t.assignee ? <span className="flex items-center gap-2"><Avatar name={t.assignee.name} size={22} />{t.assignee.name}</span> : <span className="text-muted">Unassigned</span> },
    { header: 'Due', accessorKey: 'dueDate', cell: ({ row: { original: t } }: any) => <DueLabel t={t} /> },
    { header: 'Time', accessorKey: 'loggedMinutes', cell: ({ row: { original: t } }: any) => <TimeBar compact logged={t.loggedMinutes} estimate={t.estimateMinutes} /> },
  ];

  return (
    <>
      <PageHeader title="Tasks" description="Plan, assign and track work: estimate it, move it along, log the time it takes."
        actions={<>{can('tasks.configure') && <Button asChild variant="ghost"><Link to="/tasks/settings"><Settings2 />Settings</Link></Button>}{can('tasks.create', 'tasks.manage') && <Button onClick={() => setCreating(true)}><Plus />Create task</Button>}</>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border bg-surface p-0.5"><Button size="sm" variant={mode === 'list' ? 'soft' : 'ghost'} onClick={() => setMode('list')}><List />List</Button><Button size="sm" variant={mode === 'board' ? 'soft' : 'ghost'} onClick={() => setMode('board')}><KanbanSquare />Board</Button><Button size="sm" variant={mode === 'workload' ? 'soft' : 'ghost'} onClick={() => setMode('workload')}><Users2 />Workload</Button></div>
        {mode !== 'workload' && <div className="flex flex-wrap gap-1.5">{VIEWS.map((v) => <button key={v.key} onClick={() => reset(() => { setView(v.key); setAssignee(''); })} className={cn('rounded-full border px-3 py-1 text-sm font-medium transition', view === v.key && !assignee ? 'border-brand/40 bg-brand-soft text-brand-strong' : 'bg-surface text-muted hover:bg-surface-2')}>{v.label}</button>)}</div>}
      </div>
      {mode !== 'workload' && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="w-60"><Input placeholder="Search title or key…" value={q} onChange={(e) => reset(() => setQ(e.target.value))} /></div>
          {mode === 'list' && <div className="w-44"><Select value={when} onChange={(v) => reset(() => setWhen(v))} options={[{ value: 'open', label: 'Open' }, { value: 'overdue', label: 'Overdue' }, { value: 'done', label: 'Done' }, { value: 'all', label: 'Everything' }, ...statuses.map((s) => ({ value: s.key, label: `Status: ${s.name}` }))]} /></div>}
          <div className="w-48"><Combobox clearable value={assignee} onChange={(v) => reset(() => setAssignee(v))} options={[{ value: 'none', label: 'Unassigned' }, ...people]} placeholder="Any assignee" /></div>
          <div className="w-36"><Select allowEmpty emptyLabel="Any priority" value={priority} onChange={(v) => reset(() => setPriority(v))} options={priorityOptions} placeholder="Any priority" /></div>
          {types.length > 1 && <div className="w-36"><Select allowEmpty emptyLabel="Any type" value={type} onChange={(v) => reset(() => setType(v))} options={types.map((x) => ({ value: x, label: x }))} placeholder="Any type" /></div>}
          {projectsOn && <div className="w-52"><Combobox clearable value={project} onChange={(v) => reset(() => setProject(v))} options={projects} placeholder="Any project" /></div>}
          {mode === 'list' && <div className="w-40"><Select value={sort} onChange={(v) => reset(() => setSort(v))} options={[{ value: 'updated', label: 'Recently updated' }, { value: 'created', label: 'Newest first' }, { value: 'priority', label: 'Highest priority' }, { value: 'due', label: 'Due soonest' }]} /></div>}
          {filtered && <Button size="sm" variant="ghost" onClick={() => reset(() => { setQ(''); setWhen('open'); setAssignee(''); setPriority(''); setType(''); setProject(''); })}><X />Clear</Button>}
        </div>
      )}
      {mode === 'list' && <DataTable loading={list.isLoading} data={list.data?.items} columns={cols as any} onRowClick={(t: any) => setOpen(t.id)} page={list.data && { page, limit: 50, total: list.data.total, onChange: setPage }}
        empty={{ icon: SquareCheckBig, title: filtered ? 'No tasks match' : view === 'mine' ? 'Nothing assigned to you' : 'No tasks here yet', description: filtered ? 'Try clearing a filter.' : can('tasks.create', 'tasks.manage') ? 'Create a task to get started.' : undefined }} />}
      {mode === 'board' && <Board params={params} onOpen={setOpen} />}
      {mode === 'workload' && <Workload onPick={(u) => { setAssignee(u); setWhen('open'); setMode('list'); setPage(1); }} />}
      <TaskSheet id={open} onClose={() => setOpen(null)} onOpen={setOpen} />
      <CreateTaskModal open={creating} onClose={() => setCreating(false)} onCreated={(t) => setOpen(t.id)} />
    </>
  );
}

// ----------------------------------------------------------------------------- settings

export function TaskSettingsPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useTaskSettings();
  const [f, setF] = useState<any>(null);
  const [newType, setNewType] = useState('');
  useEffect(() => { if (data) setF({ statuses: data.statuses.map((s) => ({ ...s })), types: [...data.types], keyPrefix: data.keyPrefix }); }, [data]);
  const save = useMutation({ mutationFn: () => api.put('/tasks/settings', { statuses: f.statuses.map((s: any) => ({ key: s.key, name: s.name, color: s.color, category: s.category })), types: f.types, keyPrefix: f.keyPrefix }), onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['task-settings'] }); qc.invalidateQueries({ queryKey: ['tasks'] }); }, onError: (e) => toast.error(e) });
  const addType = () => { const t = newType.trim(); if (t && !f.types.includes(t)) setF({ ...f, types: [...f.types, t] }); setNewType(''); };
  return (
    <>
      <PageHeader title="Task settings" description="The statuses every task moves through, the kinds of work you track, and how tasks are numbered." back={<Link to="/tasks" className="mb-1 inline-block text-sm text-muted hover:text-fg">← Tasks</Link>}
        actions={<Button loading={save.isPending} disabled={!f || !f.statuses.every((s: any) => s.name.trim()) || !f.types.length} onClick={() => save.mutate()}>Save settings</Button>} />
      {isLoading || !f ? <Skeleton className="h-64" /> : (
        <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
          <Card className="space-y-4 p-5">
            <div><p className="font-semibold">Statuses</p><p className="text-sm text-muted">Board columns, in this order. The category tells the system what each status means: work not started, in progress, blocked, finished or dropped.</p></div>
            <StatusesEditor value={f.statuses} onChange={(statuses) => setF({ ...f, statuses })} saved={data!.statuses.map((s) => s.key)} />
          </Card>
          <div className="space-y-6">
            <Card className="space-y-3 p-5">
              <p className="font-semibold">Task types</p>
              <div className="flex flex-wrap gap-2">{f.types.map((t: string) => <span key={t} className="inline-flex items-center gap-1.5 rounded-full border bg-surface px-2.5 py-1 text-sm"><TypeIcon type={t} />{t}<button disabled={f.types.length <= 1} className="text-muted hover:text-bad disabled:opacity-30" onClick={() => setF({ ...f, types: f.types.filter((x: string) => x !== t) })} aria-label={`Remove ${t}`}><X className="h-3.5 w-3.5" /></button></span>)}</div>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addType(); }}><Input placeholder="Add a type, e.g. Chore" value={newType} onChange={(e) => setNewType(e.target.value)} /><Button type="submit" variant="outline" disabled={!newType.trim()}><Plus />Add</Button></form>
              <p className="text-xs text-muted">Removing a type does not change existing tasks.</p>
            </Card>
            <Card className="space-y-3 p-5">
              <Field label="Task key prefix" hint={`New tasks are numbered ${f.keyPrefix || 'TSK'}-1, ${f.keyPrefix || 'TSK'}-2… Existing keys stay as they are.`}><Input value={f.keyPrefix} maxLength={10} onChange={(e) => setF({ ...f, keyPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} /></Field>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

// ----------------------------------------------------------------------------- on a project's page

/** The tasks linked to a project (subtasks included), shown as a tab on the project. */
export function ProjectTasks({ projectId }: { projectId: string }) {
  const { can } = useAuth();
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [all, setAll] = useState(false);
  const params = { view: 'all', projectId, subtasks: 'true', limit: 200, sort: 'priority', ...(all ? {} : { statusCategory: 'open' }) };
  const { data, isLoading } = useQuery({ queryKey: ['tasks', 'project', params], queryFn: () => api.get<any>('/tasks', params) });
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />Include finished tasks</label>
        {can('tasks.create', 'tasks.manage') && <Button size="sm" className="ml-auto" onClick={() => setCreating(true)}><Plus />Create task</Button>}
      </div>
      <Card className="overflow-hidden">
        {isLoading ? <Skeleton className="m-5 h-32" /> : !data?.items.length ? <EmptyState icon={SquareCheckBig} title={all ? 'No tasks linked to this project' : 'No open tasks on this project'} description="Tasks linked to the project (or one of its deliverables) show up here." /> : (
          <ul className="divide-y">{data.items.map((t: any) => (
            <li key={t.id}><button onClick={() => setOpen(t.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2/50">
              <TypeIcon type={t.type} /><span className="text-xs text-muted">{t.key}</span>
              <span className={cn('min-w-0 flex-1 truncate text-sm font-medium', CLOSED.includes(t.statusCategory) && 'text-muted line-through')}>{t.title}{t.deliverable && <span className="ml-2 text-xs font-normal text-muted">{t.deliverable.name}</span>}</span>
              <PriorityIcon value={t.priority} /><StatusPill name={t.statusName} color={t.statusColor} />
              <span className="hidden w-20 sm:block"><DueLabel t={t} /></span>
              {t.assignee ? <Avatar name={t.assignee.name} size={24} /> : <span className="w-6" />}
            </button></li>
          ))}</ul>
        )}
      </Card>
      <TaskSheet id={open} onClose={() => setOpen(null)} onOpen={setOpen} />
      <CreateTaskModal open={creating} onClose={() => setCreating(false)} defaults={{ projectId }} onCreated={(t) => setOpen(t.id)} />
    </>
  );
}
