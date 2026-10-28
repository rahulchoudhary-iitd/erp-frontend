import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CornerDownRight, Play, Plus, Timer, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox, MultiCombobox } from '@/components/ui/combobox';
import { DatePicker } from '@/components/ui/date-picker';
import { Confirm, Sheet } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { Avatar, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { fmtDate, minutesLabel, todayYmd } from '@/lib/format';
import { idOf, usePeople, useProjects } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { Discussion, StatusPill } from '@/features/projects/DeliverableSheet';
import { CLOSED, PriorityIcon, TimeBar, TypeIcon, durationText, parseDuration, priorityOptions, useTaskSettings } from './shared';

const formOf = (t: any) => ({
  title: t.title, description: t.description ?? '', type: t.type, priority: t.priority, assigneeId: t.assigneeId ?? '', watcherIds: (t.watcherIds ?? []).map(String),
  labels: (t.labels ?? []).join(', '), startDate: t.startDate ?? '', dueDate: t.dueDate ?? '', estimate: durationText(t.estimateMinutes), projectId: t.projectId ?? '', deliverableId: t.deliverableId ?? '',
});
const labelsOf = (s: string) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))];

/** Deliverables of a project, for the "link to a deliverable" picker. */
export function useDeliverableOptions(projectId?: string) {
  const q = useQuery({ queryKey: ['deliverables', projectId], queryFn: () => api.get<any>(`/projects/${projectId}/deliverables`), enabled: !!projectId });
  return (q.data?.deliverables ?? []).map((d: any) => ({ value: d.id, label: d.name, hint: d.statusName }));
}

function WorkLog({ task, refresh }: { task: any; refresh: () => void }) {
  const { me, can, hasModule } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState({ spent: '', date: todayYmd(), note: '' });
  const logs = useQuery({ queryKey: ['task-worklogs', task.id], queryFn: () => api.get<any[]>(`/tasks/${task.id}/worklogs`) });
  const minutes = parseDuration(f.spent);
  const done = () => { qc.invalidateQueries({ queryKey: ['task-worklogs', task.id] }); refresh(); };
  const add = useMutation({ mutationFn: () => api.post(`/tasks/${task.id}/worklogs`, { minutes, date: f.date, note: f.note || undefined }), onSuccess: () => { setF({ ...f, spent: '', note: '' }); done(); }, onError: (e) => toast.error(e) });
  const del = useMutation({ mutationFn: (id: string) => api.del(`/tasks/worklogs/${id}`), onSuccess: done, onError: (e) => toast.error(e) });
  const timer = useMutation({ mutationFn: () => api.post('/time/timers', { taskId: task.id }), onSuccess: () => { toast.success('Timer started', 'It is running in the time tracker.'); qc.invalidateQueries({ queryKey: ['time'] }); }, onError: (e) => toast.error(e) });
  return (
    <div className="space-y-5 p-5">
      <div className="rounded-xl border p-4"><p className="mb-2 text-sm font-semibold">Time tracking</p><TimeBar logged={task.loggedMinutes ?? 0} estimate={task.estimateMinutes} /></div>
      {hasModule('timetracking') && can('time.self') && task.assigneeId === me?.user.id && <Button variant="outline" loading={timer.isPending} onClick={() => timer.mutate()}><Play />Start a timer on this task</Button>}
      <form className="grid gap-3 rounded-xl bg-surface-2/50 p-4 sm:grid-cols-[8rem_10rem_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); if (minutes) add.mutate(); }}>
        <Field label="Time spent" error={f.spent && !minutes ? 'Try 1h 30m' : undefined}><Input value={f.spent} placeholder="1h 30m" onChange={(e) => setF({ ...f, spent: e.target.value })} /></Field>
        <Field label="Date"><DatePicker value={f.date} max={todayYmd()} onChange={(v) => setF({ ...f, date: v })} /></Field>
        <Field label="What was done"><Input value={f.note} placeholder="Optional" onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        <Button type="submit" loading={add.isPending} disabled={!minutes}>Log time</Button>
      </form>
      {logs.isLoading ? <Skeleton className="h-24" /> : !logs.data?.length ? <p className="py-6 text-center text-sm text-muted">No time logged yet.</p> : (
        <ul className="divide-y rounded-xl border">{logs.data.map((w) => (
          <li key={idOf(w)} className="flex items-center gap-3 px-4 py-2.5 text-sm">
            <Avatar name={w.userName} size={26} />
            <div className="min-w-0 flex-1"><p className="font-medium">{w.userName} <span className="font-normal text-muted">· {fmtDate(w.date, 'd MMM yyyy')}</span></p>{(w.note || w.source === 'timer') && <p className="truncate text-xs text-muted">{w.source === 'timer' ? <span className="inline-flex items-center gap-1"><Timer className="h-3 w-3" />From the time tracker</span> : w.note}</p>}</div>
            <span className="tabular">{minutesLabel(w.minutes)}</span>
            {w.source === 'manual' && (String(w.userId) === me?.user.id || can('tasks.manage')) && <Button size="icon-sm" variant="ghost" aria-label="Remove" onClick={() => del.mutate(idOf(w))}><Trash2 /></Button>}
          </li>
        ))}</ul>
      )}
    </div>
  );
}

/** A task's full page in a side sheet: fields, subtasks, discussion with history, and time. */
export default function TaskSheet({ id, onClose, onOpen }: { id: string | null; onClose: () => void; onOpen: (id: string) => void }) {
  const { can, hasModule } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { options: people } = usePeople();
  const { statuses, types } = useTaskSettings();
  const projectsOn = hasModule('projects') && can('projects.view_all', 'projects.view_assigned');
  const { options: projects } = useProjects(projectsOn);
  const { data: t, isLoading } = useQuery({ queryKey: ['task', id], queryFn: () => api.get<any>(`/tasks/${id}`), enabled: !!id });
  const [f, setF] = useState<any>(null);
  const [sub, setSub] = useState('');
  const [del, setDel] = useState(false);
  const [tab, setTab] = useState('details');
  useEffect(() => { if (t) setF(formOf(t)); }, [t?.id, t?.updatedAt]); // eslint-disable-line
  useEffect(() => setTab('details'), [id]);
  const deliverables = useDeliverableOptions(f?.projectId || undefined);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['task'] }); qc.invalidateQueries({ queryKey: ['tasks'] }); qc.invalidateQueries({ queryKey: ['task-workload'] }); };
  const edit = !!t?.can?.edit;
  const estimate = f ? parseDuration(f.estimate) : null;
  const badEstimate = !!f?.estimate && estimate === null;
  const dirty = !!t && !!f && JSON.stringify(f) !== JSON.stringify(formOf(t));
  const save = useMutation({
    mutationFn: () => api.patch(`/tasks/${id}`, { title: f.title, description: f.description, type: f.type, priority: f.priority, assigneeId: f.assigneeId || null, watcherIds: f.watcherIds, labels: labelsOf(f.labels), startDate: f.startDate, dueDate: f.dueDate, estimateMinutes: estimate, ...(projectsOn ? { projectId: f.projectId || null, deliverableId: f.deliverableId || null } : {}) }),
    onSuccess: () => { toast.success('Saved'); refresh(); qc.invalidateQueries({ queryKey: ['comments', `/tasks/${id}`] }); },
    onError: (e) => toast.error(e),
  });
  const status = useMutation({ mutationFn: (s: string) => api.post(`/tasks/${id}/status`, { status: s }), onSuccess: () => { refresh(); qc.invalidateQueries({ queryKey: ['comments', `/tasks/${id}`] }); }, onError: (e) => toast.error(e) });
  const addSub = useMutation({ mutationFn: () => api.post('/tasks', { title: sub.trim(), parentId: id, assigneeId: t.assigneeId ?? undefined, projectId: t.projectId ?? undefined }), onSuccess: () => { setSub(''); refresh(); }, onError: (e) => toast.error(e) });
  const st = statuses.find((s) => s.key === t?.status);

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()} width="max-w-2xl" title={t ? <span className="flex min-w-0 items-center gap-2"><TypeIcon type={t.type} /><span className="shrink-0 text-muted">{t.key}</span><span className="truncate">{t.title}</span></span> : 'Task'} description={t?.parent ? undefined : t?.project ? `${t.project.name}${t.deliverable ? ` · ${t.deliverable.name}` : ''}` : undefined}
      footer={dirty && edit ? <><Button variant="ghost" onClick={() => setF(formOf(t))}>Discard</Button><Button loading={save.isPending} disabled={!f.title.trim() || badEstimate} onClick={() => save.mutate()}>Save changes</Button></> : undefined}>
      {isLoading || !t || !f ? <div className="space-y-4 p-5"><Skeleton className="h-10" /><Skeleton className="h-40" /></div> : (
        <Tabs value={tab} onValueChange={setTab} className="flex h-full flex-col">
          <div className="border-b px-5 pt-3">
            {t.parent && <button onClick={() => onOpen(t.parent.id)} className="mb-2 flex items-center gap-1.5 text-xs text-muted hover:text-fg"><CornerDownRight className="h-3.5 w-3.5" />Subtask of <span className="font-medium">{t.parent.key}</span> {t.parent.title}</button>}
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <div className="w-44"><Select size="sm" value={t.status} onChange={(v) => status.mutate(v)} options={statuses.map((s) => ({ value: s.key, label: s.name }))} disabled={!edit} /></div>
              {st && <StatusPill name={st.name} color={st.color} />}
              <PriorityIcon value={t.priority} withLabel />
              {t.isOverdue && <Badge tone="bad">Overdue</Badge>}
              {t.overEstimate && <Badge tone="warn">Over estimate</Badge>}
            </div>
            <TabsList className="mb-3 bg-transparent p-0">{[['details', 'Details'], ['discussion', 'Comments & history'], ['time', `Time${t.loggedMinutes ? ` · ${durationText(t.loggedMinutes)}` : ''}`]].map(([v, l]) => <TabsTrigger key={v} value={v} className="data-[state=active]:bg-brand-soft data-[state=active]:shadow-none">{l}</TabsTrigger>)}</TabsList>
          </div>
          <TabsContent value="details" className="mt-0 flex-1 space-y-5 overflow-y-auto p-5">
            <Field label="Title"><Input disabled={!edit} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
            <Field label="Description"><Textarea disabled={!edit} rows={4} value={f.description} placeholder="What needs doing, and how will we know it is done?" onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Assignee"><Combobox clearable disabled={!edit} value={f.assigneeId} onChange={(v) => setF({ ...f, assigneeId: v })} options={people} placeholder="Unassigned" /></Field>
              <Field label="Reporter"><div className="flex h-9 items-center gap-2 text-sm">{t.reporter && <Avatar name={t.reporter.name} size={22} />}{t.reporter?.name ?? '—'}</div></Field>
              <Field label="Type"><Select disabled={!edit} value={f.type} onChange={(v) => setF({ ...f, type: v })} options={[...new Set([...types, f.type])].map((x) => ({ value: x, label: x }))} /></Field>
              <Field label="Priority"><Select disabled={!edit} value={f.priority} onChange={(v) => setF({ ...f, priority: v })} options={priorityOptions} /></Field>
              <Field label="Estimate" hint="Projected time, e.g. 2h 30m or 1d" error={badEstimate ? 'Try 2h 30m' : undefined}><Input disabled={!edit} value={f.estimate} placeholder="Not estimated" onChange={(e) => setF({ ...f, estimate: e.target.value })} /></Field>
              <Field label="Labels" hint="Comma separated"><Input disabled={!edit} value={f.labels} placeholder="e.g. urgent, client" onChange={(e) => setF({ ...f, labels: e.target.value })} /></Field>
              <Field label="Start"><DatePicker clearable disabled={!edit} value={f.startDate} onChange={(v) => setF({ ...f, startDate: v })} /></Field>
              <Field label="Due"><DatePicker clearable disabled={!edit} value={f.dueDate} onChange={(v) => setF({ ...f, dueDate: v })} /></Field>
            </div>
            <Field label="Watchers" hint="They see the task and hear about every change."><MultiCombobox disabled={!edit} value={f.watcherIds} onChange={(v) => setF({ ...f, watcherIds: v })} options={people} placeholder="Add people" /></Field>
            {projectsOn && !t.parent && (
              <div className="grid gap-4 rounded-xl border bg-surface-2/40 p-4 sm:grid-cols-2">
                <Field label="Project"><Combobox clearable disabled={!edit} value={f.projectId} onChange={(v) => setF({ ...f, projectId: v, deliverableId: '' })} options={projects} placeholder="Not linked" /></Field>
                <Field label="Deliverable"><Combobox clearable disabled={!edit || !f.projectId} value={f.deliverableId} onChange={(v) => setF({ ...f, deliverableId: v })} options={deliverables} placeholder="Not linked" /></Field>
                {t.project && <p className="text-xs text-muted sm:col-span-2">Members of the project see this task. {t.deliverable && 'Time logged here also counts as the deliverable\'s time and labour cost. '}<Link className="text-brand hover:underline" to={`/projects/${t.project.id}`}>Open project</Link></p>}
              </div>
            )}
            {!t.parent && (
              <div>
                <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Subtasks</p>{t.subtasks.total > 0 && <span className="text-xs text-muted tabular">{t.subtasks.done} of {t.subtasks.total} done</span>}</div>
                <ul className="divide-y rounded-xl border">
                  {t.children.map((c: any) => (
                    <li key={c.id}><button onClick={() => onOpen(c.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-surface-2/50">
                      <TypeIcon type={c.type} /><span className="text-xs text-muted">{c.key}</span>
                      <span className={cn('min-w-0 flex-1 truncate', CLOSED.includes(c.statusCategory) && 'text-muted line-through')}>{c.title}</span>
                      <StatusPill name={c.statusName} color={c.statusColor} />{c.assignee ? <Avatar name={c.assignee.name} size={22} /> : <span className="w-[22px]" />}
                    </button></li>
                  ))}
                  {can('tasks.create', 'tasks.manage') && <li><form className="flex gap-2 p-2" onSubmit={(e) => { e.preventDefault(); if (sub.trim()) addSub.mutate(); }}><Input className="h-8" placeholder="Add a subtask…" value={sub} onChange={(e) => setSub(e.target.value)} /><Button size="sm" type="submit" loading={addSub.isPending} disabled={!sub.trim()}><Plus />Add</Button></form></li>}
                </ul>
              </div>
            )}
            {t.can.delete && <div className="border-t pt-4"><Button variant="ghost" className="text-bad" onClick={() => setDel(true)}><Trash2 />Delete task</Button></div>}
          </TabsContent>
          <TabsContent value="discussion" className="mt-0 min-h-0 flex-1"><Discussion base={`/tasks/${id}`} canPost /></TabsContent>
          <TabsContent value="time" className="mt-0 flex-1 overflow-y-auto"><WorkLog task={t} refresh={refresh} /></TabsContent>
        </Tabs>
      )}
      <Confirm open={del} onOpenChange={setDel} destructive title={`Delete ${t?.key}?`} description="Its comments and history go with it. A task with logged time cannot be deleted - set it to a cancelled status instead." confirmLabel="Delete" onConfirm={async () => { try { await api.del(`/tasks/${id}`); refresh(); onClose(); } catch (e) { toast.error(e); throw e; } }} />
    </Sheet>
  );
}
