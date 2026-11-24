import { DndContext, DragOverlay, PointerSensor, closestCenter, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Archive, ArchiveRestore, CalendarDays, Scale, ClipboardList, GripVertical, KanbanSquare, LayoutTemplate, List, Lock, Pencil, Plus, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox, MultiCombobox } from '@/components/ui/combobox';
import { DatePicker } from '@/components/ui/date-picker';
import { Confirm, Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger, Tooltip } from '@/components/ui/menus';
import { Avatar, EmptyState, PageHeader, Progress, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { fmtDate, money } from '@/lib/format';
import { useLocalState } from '@/lib/hooks';
import { LineChips } from '@/components/LineChips';
import { lineLabel, noLinesMessage, useLines, type LineKey } from '@/lib/lines';
import { idOf, usePeople, usePlants } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import DeliverableSheet from './DeliverableSheet';
import { PROJECT_STATUSES } from './ProjectsPage';
import TrackerEditor, { type TrackerData } from './Tracker';
import { ProjectTasks } from '@/features/tasks/Tasks';

function DueLabel({ d }: { d: any }) {
  if (!d.dueDate) return <span className="text-xs text-subtle">No date</span>;
  return <span className={cn('flex items-center gap-1 text-xs', d.isOverdue ? 'font-medium text-bad' : 'text-muted')}><CalendarDays className="h-3 w-3" />{fmtDate(d.dueDate, 'd MMM')}</span>;
}

function Row({ d, workflow, unread, onOpen, onStatus, canDrag }: { d: any; workflow: any; unread: boolean; onOpen: () => void; onStatus: (s: string) => void; canDrag: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: d.id, disabled: !canDrag });
  const cat = workflow.statuses.find((s: any) => s.key === d.status);
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn('group flex items-center gap-3 border-b bg-surface px-3 py-2.5 last:border-0 hover:bg-surface-2/50', isDragging && 'relative z-10 shadow-pop')}>
      <button className={cn('cursor-grab touch-none text-subtle opacity-0 transition-opacity group-hover:opacity-100', !canDrag && 'invisible')} {...attributes} {...listeners} aria-label="Drag to reorder"><GripVertical className="h-4 w-4" /></button>
      <div className="w-36 shrink-0" onClick={(e) => e.stopPropagation()}><Select size="sm" value={d.status} onChange={onStatus} options={workflow.statuses.map((s: any) => ({ value: s.key, label: s.name }))} className="border-transparent bg-transparent shadow-none hover:border-border" /></div>
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2 text-left">
        <span className={cn('truncate text-sm font-medium', ['done', 'cancelled'].includes(d.statusCategory) && 'text-muted line-through')}>{d.name}</span>
        {(d.weight ?? 1) !== 1 && d.statusCategory !== 'cancelled' && <span className="shrink-0 rounded bg-surface-2 px-1.5 text-[11px] text-muted" title={`Weight ${d.weight} - ${d.share}% of the project`}>×{d.weight}</span>}
        {d.isBlocked && <Tooltip content={`Waiting on ${d.blockedBy.length} deliverable(s)`}><span className="text-bad"><Lock className="h-3.5 w-3.5" /></span></Tooltip>}
        {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-brand" title="New messages" />}
      </button>
      <div className="hidden w-28 items-center gap-2 md:flex" title={d.progressTotal ? `${d.progressDone ?? 0} of ${d.progressTotal}${d.progressUnit ? ` ${d.progressUnit}` : ''}` : undefined}>{d.progress !== null && d.progress !== undefined && <><Progress className="h-1.5 flex-1" value={d.progress} tone={d.progress >= 100 ? 'ok' : 'brand'} /><span className="w-9 text-right text-xs tabular text-muted">{Math.round(d.progress)}%</span></>}</div>
      <div className="hidden w-24 sm:block"><DueLabel d={d} /></div>
      <div className="flex w-24 shrink-0 -space-x-1.5">{d.owner && <Avatar name={d.owner.name} size={24} className="ring-2 ring-surface" />}{d.collaborators?.slice(0, 2).map((c: any) => <Avatar key={c.id} name={c.name} size={24} className="ring-2 ring-surface" />)}{d.collaborators?.length > 2 && <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-2 text-[10px] font-medium ring-2 ring-surface">+{d.collaborators.length - 2}</span>}</div>
      <span style={{ background: cat?.color }} className="hidden h-6 w-1 rounded-full sm:block" />
    </div>
  );
}

/**
 * Relative weights of a project's deliverables in its progress: only the ratios matter (default 1). Each row shows the
 * share of the project it would get, live, so the balance can be seen before saving. Cancelled ones carry no weight.
 */
function WeightsModal({ projectId, deliverables, open, onClose }: { projectId: string; deliverables: any[]; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [w, setW] = useState<Record<string, string>>({});
  useEffect(() => { if (open) setW(Object.fromEntries(deliverables.map((d) => [d.id, String(d.weight ?? 1)]))); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = deliverables.filter((d) => d.statusCategory !== 'cancelled');
  const val = (id: string) => (+w[id] > 0 ? +w[id] : 0);
  const total = live.reduce((a, d) => a + val(d.id), 0);
  const pct = total ? Math.round(live.reduce((a, d) => a + val(d.id) * (d.progress ?? 0), 0) / total) : 0;
  const bad = live.some((d) => !(+w[d.id] > 0));
  const changed = deliverables.filter((d) => w[d.id] !== undefined && +w[d.id] !== (d.weight ?? 1));
  const m = useMutation({
    mutationFn: () => api.put(`/projects/${projectId}/weights`, { weights: changed.map((d) => ({ deliverableId: d.id, weight: +w[d.id] })) }),
    onSuccess: () => { toast.success('Weights saved'); qc.invalidateQueries({ queryKey: ['deliverables', projectId] }); qc.invalidateQueries({ queryKey: ['project', projectId] }); qc.invalidateQueries({ queryKey: ['projects'] }); onClose(); },
    onError: (e) => toast.error(e),
  });
  const multiLine = new Set(deliverables.map((d) => d.kind ?? 'studio')).size > 1;
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} size="lg" title="Weights in the project's progress" description="Give bigger pieces of work more weight. Only the ratios matter: a deliverable with weight 5 counts five times one with weight 1. Each deliverable's progress (its m of n, or 100% when done) is averaged by these weights."
      footer={<><span className="mr-auto text-sm text-muted">Project progress with these weights: <b className="tabular text-fg">{pct}%</b></span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={bad || !changed.length} onClick={() => m.mutate()}>Save weights</Button></>}>
      <div className="max-h-[60vh] overflow-y-auto">
        <table className="w-full text-sm"><thead className="sticky top-0 bg-surface text-left text-xs uppercase text-muted"><tr><th className="py-2">Deliverable</th><th className="py-2 text-right">Progress</th><th className="py-2 text-right">Weight</th><th className="py-2 text-right">Share</th></tr></thead>
          <tbody className="divide-y">{deliverables.map((d) => {
            const cancelled = d.statusCategory === 'cancelled';
            return <tr key={d.id} className={cancelled ? 'text-muted' : ''}>
              <td className="py-2 pr-3"><span className={cn('font-medium', cancelled && 'line-through')}>{d.name}</span>{multiLine && <span className="ml-2 text-xs text-muted">{lineLabel(d.kind ?? 'studio')}</span>}</td>
              <td className="py-2 text-right tabular">{cancelled ? '—' : `${Math.round(d.progress ?? 0)}%`}</td>
              <td className="py-2 text-right">{cancelled ? <span className="text-xs">not counted</span> : <Input className="ml-auto h-8 w-20 text-right" type="number" min="0.01" step="any" aria-label={`Weight of ${d.name}`} value={w[d.id] ?? ''} onChange={(e) => setW({ ...w, [d.id]: e.target.value })} aria-invalid={!(+w[d.id] > 0)} />}</td>
              <td className="py-2 pl-3 text-right tabular">{cancelled || !total ? '—' : `${Math.round((val(d.id) / total) * 1000) / 10}%`}</td>
            </tr>;
          })}</tbody></table>
      </div>
      {bad && <p className="mt-2 text-xs text-bad">Every weight must be above 0.</p>}
    </Modal>
  );
}

function Card2({ d, onOpen, overlay }: { d: any; onOpen?: () => void; overlay?: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: d.id });
  return (
    <div ref={overlay ? undefined : setNodeRef} {...(overlay ? {} : { ...attributes, ...listeners })} onClick={onOpen} className={cn('card cursor-grab touch-none p-3 text-left transition-shadow hover:shadow-pop active:cursor-grabbing', isDragging && 'opacity-40', overlay && 'rotate-2 shadow-pop')}>
      <p className="text-sm font-medium leading-snug">{d.name}</p>
      {d.progressTotal > 0 && d.statusCategory !== 'done' && <div className="mt-2 flex items-center gap-2"><Progress className="h-1.5 flex-1" value={d.progress} /><span className="text-[11px] tabular text-muted">{d.progressDone ?? 0}/{d.progressTotal}</span></div>}
      <div className="mt-2.5 flex items-center justify-between"><DueLabel d={d} /><div className="flex items-center gap-1.5">{d.isBlocked && <Lock className="h-3.5 w-3.5 text-bad" />}{d.owner && <Avatar name={d.owner.name} size={22} />}</div></div>
    </div>
  );
}

function Column({ s, items, onOpen }: { s: any; items: any[]; onOpen: (id: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${s.key}` });
  return (
    <div ref={setNodeRef} className={cn('flex w-72 shrink-0 flex-col rounded-xl bg-surface-2/70 p-2 transition-colors', isOver && 'bg-brand-soft ring-2 ring-brand/40')}>
      <div className="mb-2 flex items-center gap-2 px-2 py-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} /><span className="text-sm font-semibold">{s.name}</span><span className="ml-auto rounded-full bg-surface px-2 text-xs font-medium text-muted tabular">{items.length}</span></div>
      <div className="min-h-[4rem] space-y-2">{items.map((d) => <Card2 key={d.id} d={d} onOpen={() => onOpen(d.id)} />)}</div>
    </div>
  );
}

function Deliverables({ projectId }: { projectId: string }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [sp, setSp] = useSearchParams();
  const [view, setView] = useLocalState<'list' | 'board'>('erp.deliverables.view', 'list');
  const [adding, setAdding] = useState('');
  const [addPlant, setAddPlant] = useState('');
  const [active, setActive] = useState<string | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['deliverables', projectId], queryFn: () => api.get(`/projects/${projectId}/deliverables`) });
  const unread = useQuery({ queryKey: ['unread', projectId], queryFn: () => api.get<Record<string, boolean>>(`/projects/${projectId}/unread`), refetchInterval: 30_000 });
  const sel = sp.get('d');
  const [applying, setApplying] = useState(false);
  const [lineSel, setLineSel] = useState<string | null>(null);
  const [weighing, setWeighing] = useState(false);
  const { can } = useAuth();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const all: any[] = data?.deliverables ?? [];
  const lines: Array<{ key: string; label: string; canManage: boolean }> = data?.lines ?? [];
  const { anyOn } = useLines();
  // open on the line the person works in: first one they manage that has items, else any with items, else the first
  const cur = lineSel && lines.some((l) => l.key === lineSel) ? lineSel : (lines.find((l) => l.canManage && all.some((d) => d.kind === l.key)) ?? lines.find((l) => all.some((d) => d.kind === l.key)) ?? lines.find((l) => l.canManage) ?? lines[0])?.key ?? 'studio';
  const { plantOptions } = usePlants(cur === 'furniture');
  const manage = !!lines.find((l) => l.key === cur)?.canManage;
  const list: any[] = all.filter((d) => (d.kind ?? 'studio') === cur);
  const wf = data?.workflow;
  const [order, setOrder] = useState<string[] | null>(null);
  useEffect(() => setOrder(null), [data]);
  const ordered = useMemo(() => (order ? order.map((id) => list.find((d) => d.id === id)).filter(Boolean) : list), [order, list]);

  const status = useMutation({
    mutationFn: ({ id, status: s, force }: { id: string; status: string; force?: boolean }) => api.post(`/deliverables/${id}/status`, { status: s, force }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['deliverables', projectId] }); qc.invalidateQueries({ queryKey: ['projects'] }); },
    onError: (e: any, v) => { if (e?.code === 'BLOCKED_BY_DEPENDENCY' && manage) { if (confirm(`${e.message}\n\nOverride and continue anyway?`)) status.mutate({ ...v, force: true }); } else toast.error(e); },
  });
  const add = useMutation({ mutationFn: () => api.post(`/projects/${projectId}/deliverables`, { name: adding.trim(), kind: cur, ...(cur === 'furniture' && addPlant ? { plantId: addPlant } : {}) }), onSuccess: () => { setAdding(''); qc.invalidateQueries({ queryKey: ['deliverables', projectId] }); qc.invalidateQueries({ queryKey: ['projects'] }); }, onError: (e) => toast.error(e) });
  const reorder = useMutation({ mutationFn: (ids: string[]) => api.put(`/projects/${projectId}/deliverables/order`, { ids }), onError: (e) => { toast.error(e); setOrder(null); } });

  const onListEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = ordered.map((d) => d.id);
    const next = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
    setOrder(next); reorder.mutate(next);
  };
  const onBoardEnd = (e: DragEndEvent) => {
    setActive(null);
    const over = String(e.over?.id ?? '');
    if (!over.startsWith('col:')) return;
    const d = list.find((x) => x.id === e.active.id);
    const key = over.slice(4);
    if (d && d.status !== key) status.mutate({ id: d.id, status: key });
  };
  if (isLoading) return <Skeleton className="h-64" />;
  const live = list.filter((d) => d.statusCategory !== 'cancelled');
  const done = live.filter((d) => d.statusCategory === 'done').length;
  // this line's progress: weighted like the project's, cancelled ones left out
  const wsum = live.reduce((a, d) => a + (d.weight ?? 1), 0);
  const linePct = wsum ? Math.round(live.reduce((a, d) => a + (d.weight ?? 1) * (d.progress ?? 0), 0) / wsum) : 0;

  return (
    <>
      {lines.length > 1 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">{lines.map((l) => {
          const n = all.filter((d) => (d.kind ?? 'studio') === l.key);
          return <button key={l.key} onClick={() => setLineSel(l.key)} className={cn('flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition', cur === l.key ? 'border-brand/40 bg-brand-soft text-brand-strong' : 'bg-surface hover:bg-surface-2')}>{l.label}<span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs tabular text-muted">{n.filter((d) => ['done', 'cancelled'].includes(d.statusCategory)).length}/{n.length}</span>{!l.canManage && <Lock className="h-3 w-3 text-muted" aria-label="View only" />}</button>;
        })}</div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex min-w-[14rem] flex-1 items-center gap-3"><Progress className="max-w-xs" value={linePct} tone="ok" /><span className="text-sm text-muted tabular"><b className="text-fg">{linePct}%</b> · {done} / {live.length} done</span></div>
        {can('projects.manage') && all.length > 0 && <Button size="sm" variant="outline" onClick={() => setWeighing(true)}><Scale />Weights</Button>}
        <div className="inline-flex rounded-lg border bg-surface p-0.5"><Button size="sm" variant={view === 'list' ? 'soft' : 'ghost'} onClick={() => setView('list')}><List />List</Button><Button size="sm" variant={view === 'board' ? 'soft' : 'ghost'} onClick={() => setView('board')}><KanbanSquare />Board</Button></div>
        {lines.some((l) => l.canManage) && <Button size="sm" variant="outline" onClick={() => setApplying(true)}><LayoutTemplate />Apply template</Button>}
      </div>
      {view === 'list' ? (
        <Card className="overflow-hidden">
          {!lines.length ? <EmptyState icon={ClipboardList} {...noLinesMessage(anyOn)} /> : !ordered.length ? <EmptyState icon={ClipboardList} title={`No ${lineLabel(cur).toLowerCase()} deliverables yet`} description={manage ? 'Add them below, or apply a template.' : `Only people who manage ${lineLabel(cur).toLowerCase()} deliverables can add them.`} /> : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onListEnd}>
              <SortableContext items={ordered.map((d) => d.id)} strategy={verticalListSortingStrategy}>
                {ordered.map((d) => <Row key={d.id} d={d} workflow={wf} canDrag={manage} unread={!!unread.data?.[d.id]} onOpen={() => setSp({ d: d.id })} onStatus={(s) => status.mutate({ id: d.id, status: s })} />)}
              </SortableContext>
            </DndContext>
          )}
          {manage && <form className="flex gap-2 border-t bg-surface-2/40 p-3" onSubmit={(e) => { e.preventDefault(); if (adding.trim()) add.mutate(); }}><Input placeholder="Add a deliverable and press Enter…" value={adding} onChange={(e) => setAdding(e.target.value)} />{cur === 'furniture' && plantOptions.length > 1 && <div className="w-48 shrink-0"><Select value={addPlant} onChange={setAddPlant} options={plantOptions} placeholder="Plant" /></div>}<Button type="submit" loading={add.isPending} disabled={!adding.trim() || (cur === 'furniture' && plantOptions.length > 1 && !addPlant)}><Plus />Add</Button></form>}
        </Card>
      ) : (
        <DndContext sensors={sensors} onDragStart={(e: DragStartEvent) => setActive(String(e.active.id))} onDragEnd={onBoardEnd} onDragCancel={() => setActive(null)}>
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-4">{wf.statuses.map((s: any) => <Column key={s.key} s={s} items={list.filter((d) => d.status === s.key)} onOpen={(id) => setSp({ d: id })} />)}</div>
          <DragOverlay>{active ? <Card2 d={list.find((d) => d.id === active)} overlay /> : null}</DragOverlay>
        </DndContext>
      )}
      <DeliverableSheet id={sel} projectId={projectId} workflow={wf} siblings={list} onClose={() => setSp({})} />
      <ApplyTemplateModal projectId={projectId} open={applying} onClose={() => setApplying(false)} />
      <WeightsModal projectId={projectId} deliverables={all} open={weighing} onClose={() => setWeighing(false)} />
    </>
  );
}

function TrackerTab({ projectId }: { projectId: string }) {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { enabled, canManage, anyOn } = useLines();
  const [kind, setKind] = useState<LineKey>(enabled[0]?.key ?? 'studio');
  const edit = can('projects.manage', 'deliverables.update') || canManage(kind);
  const { data, isLoading } = useQuery({ queryKey: ['tracker', projectId, kind], queryFn: () => api.get<TrackerData>(`/projects/${projectId}/tracker?kind=${kind}`), enabled: !!enabled.length });
  const tpls = useQuery({ queryKey: ['tracker-templates', kind], queryFn: () => api.get<any[]>(`/project-setup/tracker-templates?kind=${kind}`), enabled: !!enabled.length });
  const [v, setV] = useState<TrackerData | null>(null);
  useEffect(() => { if (data) setV({ statusOptions: data.statusOptions ?? [], stages: data.stages ?? [] }); }, [data]);
  const save = useMutation({ mutationFn: () => api.put(`/projects/${projectId}/tracker`, { ...v, kind }), onSuccess: () => { toast.success('Tracker saved'); qc.invalidateQueries({ queryKey: ['tracker', projectId] }); }, onError: (e) => toast.error(e) });
  const apply = useMutation({ mutationFn: (id: string) => api.post(`/projects/${projectId}/tracker/apply/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['tracker', projectId] }), onError: (e) => toast.error(e) });
  const chips = <LineChips lines={enabled.map((l) => l.key)} value={kind} onChange={(k) => { setV(null); setKind(k); }} locked={(k) => !canManage(k) && !can('projects.manage', 'deliverables.update')} />;
  if (!enabled.length) return <Card><EmptyState icon={ClipboardList} {...noLinesMessage(anyOn)} /></Card>;
  if (isLoading || !v) return <div className="space-y-5">{chips}<Skeleton className="h-64" /></div>;
  const empty = !v.stages.length;
  return (
    <div className="space-y-5">
      {chips}
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted">The {lineLabel(kind).toLowerCase()} tracker: a checklist of stages of work - tick the phases each item has reached.</p>
        <div className="flex items-center gap-2">{can('projects.manage') && tpls.data && tpls.data.length > 0 && <div className="w-52"><Select size="sm" value="" allowEmpty emptyLabel="Apply template…" placeholder="Apply template…" onChange={(id) => id && confirm('Replace the current tracker with this template?') && apply.mutate(id)} options={tpls.data.map((t) => ({ value: idOf(t), label: t.name }))} /></div>}{edit && <Button size="sm" loading={save.isPending} onClick={() => save.mutate()}><Save />Save</Button>}</div></div>
      {empty && !edit ? <Card><EmptyState icon={ClipboardList} title={`No ${lineLabel(kind).toLowerCase()} tracker set up`} /></Card> : <TrackerEditor value={v} onChange={setV} readOnly={!edit} />}
    </div>
  );
}

function CostTab({ projectId }: { projectId: string }) {
  const { data, isLoading } = useQuery({ queryKey: ['project-cost', projectId, ''], queryFn: () => api.get(`/reports/projects/${projectId}/cost`) });
  if (isLoading || !data) return <Skeleton className="h-48" />;
  const t = data.totals;
  const budget = data.project.budget;
  const multi = data.lines.length > 1;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">{[['Material', t.materialCost], ['Labour & work', t.laborCost], ['Total cost', t.totalCost]].map(([k, v], i) => <Card key={k as string} className={cn('p-4', i === 2 && 'bg-brand-soft/50')}><p className="text-xs text-muted">{k}</p><p className="mt-1 text-xl font-semibold tabular">{money(v as number)}</p></Card>)}</div>
      {budget > 0 && <Card className="p-4"><div className="mb-2 flex justify-between text-sm"><span className="text-muted">Budget used</span><span className="font-medium tabular">{money(t.totalCost)} of {money(budget)} · {data.budgetUsedPct}%</span></div><Progress value={data.budgetUsedPct} tone={data.budgetUsedPct > 100 ? 'bad' : data.budgetUsedPct > 85 ? 'warn' : 'brand'} /></Card>}
      {multi && <Card className="overflow-hidden"><table className="w-full text-sm"><thead className="bg-surface-2/70 text-xs uppercase tracking-wide text-muted"><tr><th className="px-4 py-2.5 text-left">Business line</th><th className="px-4 py-2.5 text-right">Material</th><th className="px-4 py-2.5 text-right">Labour & work</th><th className="px-4 py-2.5 text-right">Total</th><th className="px-4 py-2.5 text-right">Budget</th></tr></thead>
        <tbody>{data.lines.map((l: any) => <tr key={l.key} className="border-t"><td className="px-4 py-2.5 font-medium">{l.label}</td><td className="px-4 py-2.5 text-right tabular">{money(l.materialCost)}</td><td className="px-4 py-2.5 text-right tabular">{money(l.laborCost)}</td><td className="px-4 py-2.5 text-right font-medium tabular">{money(l.totalCost)}</td><td className="px-4 py-2.5 text-right tabular text-muted">{l.budget ? money(l.budget) : '—'}</td></tr>)}</tbody></table></Card>}
      {!!data.deliverables.length && <Card className="overflow-hidden"><table className="w-full text-sm"><thead className="bg-surface-2/70 text-xs uppercase tracking-wide text-muted"><tr><th className="px-4 py-2.5 text-left">Deliverable</th>{multi && <th className="px-4 py-2.5 text-left">Line</th>}<th className="px-4 py-2.5 text-right">Material</th><th className="px-4 py-2.5 text-right">Labour</th><th className="px-4 py-2.5 text-right">Total</th></tr></thead>
        <tbody>{data.deliverables.map((d: any) => <tr key={d.id} className="border-t"><td className="px-4 py-2.5 font-medium">{d.name}</td>{multi && <td className="px-4 py-2.5 text-muted">{lineLabel(d.kind)}</td>}<td className="px-4 py-2.5 text-right tabular">{money(d.materialCost)}</td><td className="px-4 py-2.5 text-right tabular">{money(d.laborCost)}</td><td className="px-4 py-2.5 text-right font-medium tabular">{money(d.totalCost)}</td></tr>)}</tbody></table></Card>}
    </div>
  );
}

/** business line -> the module that runs it */
const BUDGET_LINES: Array<[string, string, string]> = [['studio', 'Studio budget', 'studio'], ['furniture', 'Furniture budget', 'inventory'], ['execution', 'Execution budget', 'execution']];

function EditProject({ p, open, onClose }: { p: any; open: boolean; onClose: () => void }) {
  const { hasModule } = useAuth();
  const lines = BUDGET_LINES.filter(([, , mod]) => hasModule(mod));
  const toast = useToast();
  const qc = useQueryClient();
  const { options: people } = usePeople();
  const [f, setF] = useState<any>({});
  useEffect(() => { if (open && p) setF({ name: p.name, status: p.status, description: p.description ?? '', customerName: p.customer?.name ?? '', customerContact: p.customer?.contact ?? '', ownerId: p.ownerId ?? '', memberIds: (p.memberIds ?? []).map(String), startDate: p.startDate ?? '', dueDate: p.dueDate ?? '', budget: p.budget ?? '', budgets: { studio: p.budgets?.studio ?? '', furniture: p.budgets?.furniture ?? '', execution: p.budgets?.execution ?? '' }, isHidden: !!p.isHidden }); }, [open, p]);
  const m = useMutation({ mutationFn: () => api.patch(`/projects/${idOf(p)}`, { name: f.name, status: f.status, description: f.description, customer: { name: f.customerName || undefined, contact: f.customerContact || undefined }, ownerId: f.ownerId || null, memberIds: f.memberIds, startDate: f.startDate || undefined, dueDate: f.dueDate || undefined, ...(lines.length ? { budgets: Object.fromEntries(lines.map(([k]) => [k, f.budgets?.[k] === '' || f.budgets?.[k] === undefined ? 0 : +f.budgets[k]])) } : { budget: f.budget === '' ? 0 : +f.budget }) }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['project', idOf(p)] }); qc.invalidateQueries({ queryKey: ['projects'] }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} size="lg" title="Edit project" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.name?.trim()} onClick={() => m.mutate()}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2"><Input value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Status"><Select value={f.status} onChange={(v) => setF({ ...f, status: v })} options={PROJECT_STATUSES} /></Field>
        {!lines.length && <Field label="Budget"><Input type="number" min="0" value={f.budget ?? ''} onChange={(e) => setF({ ...f, budget: e.target.value })} /></Field>}
        {lines.map(([k, label]) => <Field key={k} label={label} hint={k === 'execution' ? 'Set from the approved BOQ total if left at 0' : undefined}><Input type="number" min="0" value={f.budgets?.[k] ?? ''} onChange={(e) => setF({ ...f, budgets: { ...f.budgets, [k]: e.target.value } })} /></Field>)}
        <Field label="Customer"><Input value={f.customerName ?? ''} onChange={(e) => setF({ ...f, customerName: e.target.value })} /></Field><Field label="Customer contact"><Input value={f.customerContact ?? ''} onChange={(e) => setF({ ...f, customerContact: e.target.value })} /></Field>
        <Field label="Owner"><Combobox clearable value={f.ownerId} onChange={(v) => setF({ ...f, ownerId: v })} options={people} /></Field><Field label="Members" hint="Can see the project and request material"><MultiCombobox value={f.memberIds ?? []} onChange={(v) => setF({ ...f, memberIds: v })} options={people} /></Field>
        <Field label="Start"><DatePicker clearable value={f.startDate} onChange={(v) => setF({ ...f, startDate: v })} /></Field><Field label="Due"><DatePicker clearable value={f.dueDate} onChange={(v) => setF({ ...f, dueDate: v })} /></Field>
        <Field label="Description" className="sm:col-span-2"><Textarea rows={3} value={f.description ?? ''} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

/** Adds a template's deliverables to this existing project (names already present are skipped). */
function ApplyTemplateModal({ projectId, open, onClose }: { projectId: string; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [tid, setTid] = useState('');
  const templates = useQuery({ queryKey: ['project-templates'], queryFn: () => api.get<any[]>('/project-setup/templates'), enabled: open });
  const { canManage } = useLines();
  const usable = (templates.data ?? []).filter((t) => canManage(t.kind ?? 'studio'));
  const chosen = usable.find((t) => idOf(t) === tid);
  const m = useMutation({
    mutationFn: () => api.post<{ added: number; skipped: number; tracker?: boolean }>(`/projects/${projectId}/apply-template/${tid}`),
    onSuccess: (r) => { toast.success(r.added ? `Added ${r.added} deliverable${r.added === 1 ? '' : 's'}${r.skipped ? ` (${r.skipped} already there)` : ''}${r.tracker ? ' and set up the tracker' : ''}` : r.tracker ? 'Tracker set up. Every deliverable was already in this project' : 'Nothing new to add - every item is already in this project'); qc.invalidateQueries({ queryKey: ['deliverables'] }); qc.invalidateQueries({ queryKey: ['project'] }); qc.invalidateQueries({ queryKey: ['tracker'] }); qc.invalidateQueries({ queryKey: ['projects'] }); setTid(''); onClose(); }, onError: (e) => toast.error(e),
  });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Apply a template" description="Add a template's deliverables, with their dependencies, to this project. Items the project already has (same name) are left alone. If the template has a tracker and this project has none yet, the tracker is set up too."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!tid} onClick={() => m.mutate()}>Add deliverables</Button></>}>
      <div className="space-y-3">
        <Field label="Template"><Select value={tid} onChange={setTid} options={usable.map((t) => ({ value: idOf(t), label: t.name, hint: `${lineLabel(t.kind)} · ${t.items.length} items` }))} placeholder={templates.isLoading ? 'Loading…' : 'Choose a template'} /></Field>
        {chosen && <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">{chosen.description || 'No description.'} <b className="text-fg">{chosen.items.length} {lineLabel(chosen.kind).toLowerCase()} deliverables</b> will be considered.</p>}
        {templates.data && !usable.length && <p className="text-sm text-muted">No templates for the lines you manage. Install or create one under Workflows & templates.</p>}
      </div>
    </Modal>
  );
}

export default function ProjectDetail() {
  const { id } = useParams();
  const { can, hasModule } = useAuth();
  const [edit, setEdit] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const toast = useToast();
  const qc = useQueryClient();
  const setArchived = async (hidden: boolean) => {
    try {
      await api.patch(`/projects/${id}`, { isHidden: hidden });
      qc.invalidateQueries({ queryKey: ['project', id] }); qc.invalidateQueries({ queryKey: ['projects'] });
      toast.success(hidden ? 'Project archived' : 'Project restored', hidden ? 'Find it again under Projects → Archived.' : 'It is back in the project lists.');
    } catch (e) { toast.error(e); throw e; }
  };
  const showTasks = hasModule('tasks') && can('tasks.use', 'tasks.view_all', 'tasks.manage');
  const { data: p, isLoading, isError } = useQuery({ queryKey: ['project', id], queryFn: () => api.get(`/projects/${id}`) });
  if (isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-96" /></div>;
  if (isError || !p) return <EmptyState icon={AlertCircle} title="Project not found" action={<Button asChild variant="outline"><Link to="/projects">Back to projects</Link></Button>} />;
  return (
    <>
      <PageHeader back={<Link to="/projects" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Projects</Link>}
        title={<span className="flex flex-wrap items-center gap-3">{p.name}<StatusBadge status={p.status} />{p.isHidden && <Badge>Archived</Badge>}</span>}
        description={[p.code, p.customer?.name, p.owner && `Owner ${p.owner.name}`, p.dueDate && `Due ${fmtDate(p.dueDate)}`].filter(Boolean).join(' · ')}
        actions={<>{can('projects.manage') && <><Button variant="outline" onClick={() => setEdit(true)}><Pencil />Edit</Button>{p.isHidden ? <Button variant="outline" onClick={() => setArchived(false).catch(() => undefined)}><ArchiveRestore />Unarchive</Button> : <Button variant="outline" onClick={() => setArchiving(true)}><Archive />Archive</Button>}</>}{hasModule('billing') && can('billing.manage') && <Button asChild variant="outline"><Link to={`/billing/new?project=${id}`}>Invoice</Link></Button>}</>} />
      {p.isHidden && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-surface-2 p-3 text-sm"><span className="flex items-center gap-2 text-muted"><Archive className="h-4 w-4" />This project is archived - it is hidden from project lists and pickers. Its deliverables, costs and history are untouched.</span>{can('projects.manage') && <Button size="sm" onClick={() => setArchived(false).catch(() => undefined)}><ArchiveRestore />Unarchive</Button>}</div>}
      <div className="mb-4 flex max-w-md items-center gap-3" title="Weighted average of its deliverables' progress (cancelled ones left out)"><span className="text-sm text-muted">Progress</span><Progress className="flex-1" value={p.progress ?? 0} tone={p.progress >= 100 ? 'ok' : 'brand'} /><span className="text-sm font-semibold tabular">{p.progress ?? 0}%</span></div>
      <Tabs defaultValue="deliverables">
        <TabsList><TabsTrigger value="deliverables">Deliverables</TabsTrigger>{showTasks && <TabsTrigger value="tasks">Tasks</TabsTrigger>}<TabsTrigger value="tracker">Tracker</TabsTrigger>{hasModule('costing') && can('reports.cost') && <TabsTrigger value="cost">Cost</TabsTrigger>}</TabsList>
        <TabsContent value="deliverables"><Deliverables projectId={id!} /></TabsContent>
        {showTasks && <TabsContent value="tasks"><ProjectTasks projectId={id!} /></TabsContent>}
        <TabsContent value="tracker"><TrackerTab projectId={id!} /></TabsContent>
        {hasModule('costing') && can('reports.cost') && <TabsContent value="cost"><CostTab projectId={id!} /></TabsContent>}
      </Tabs>
      <EditProject p={p} open={edit} onClose={() => setEdit(false)} />
      <Confirm open={archiving} onOpenChange={setArchiving} title="Archive this project?" description="It is hidden from project lists and pickers. Nothing is deleted - deliverables, costs and history stay as they are, and you can unarchive it any time from Projects → Archived." confirmLabel="Archive" onConfirm={() => setArchived(true)} />
    </>
  );
}
