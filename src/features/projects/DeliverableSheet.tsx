import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Download, FileText, Gauge, Lock, Paperclip, Send, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox, MultiCombobox } from '@/components/ui/combobox';
import { DatePicker } from '@/components/ui/date-picker';
import { Confirm, Sheet } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { Avatar, Progress, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { ago, fmtDateTime, minutesLabel, money } from '@/lib/format';
import { idOf, useEligible, usePeople, usePlants } from '@/lib/queries';
import { TransactionsTable } from '@/features/inventory/Transactions';
import { lineLabel, lineTone, useLines } from '@/lib/lines';
import { useToast } from '@/lib/toast';

export function StatusPill({ name, color }: { name: string; color?: string }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium" style={color ? { borderColor: `${color}55`, background: `${color}18`, color } : undefined}><span className="h-1.5 w-1.5 rounded-full bg-current" />{name}</span>;
}

/** A comment thread with attachments and inline system entries, for anything served at `${base}/comments`. */
export function Discussion({ base, canPost, onRead }: { base: string; canPost: boolean; onRead?: () => void }) {
  const { me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  // Live-ish thread without sockets: refetch every 6 s while the panel is open.
  const { data, isLoading } = useQuery({ queryKey: ['comments', base], queryFn: () => api.get<any[]>(`${base}/comments`), refetchInterval: 6_000 });
  useEffect(() => { if (onRead) api.post(`${base}/read`).then(onRead).catch(() => undefined); }, [base, data?.length]); // eslint-disable-line
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [data?.length]);
  const send = useMutation({ mutationFn: () => api.post(`${base}/comments`, { body: text, attachments: files }), onSuccess: () => { setText(''); setFiles([]); qc.invalidateQueries({ queryKey: ['comments', base] }); }, onError: (e) => toast.error(e) });
  return (
    <div className="flex h-full min-h-[24rem] flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-5">
        {isLoading ? <Skeleton className="h-20" /> : !data?.length ? <p className="py-10 text-center text-sm text-muted">No messages yet. Start the conversation.</p> : data.map((c) => c.system ? (
          <p key={idOf(c)} className="text-center text-xs text-muted">{c.body} · {ago(c.createdAt)}</p>
        ) : (
          <div key={idOf(c)} className={cn('flex gap-3', String(c.authorId) === me?.user.id && 'flex-row-reverse')}>
            <Avatar name={c.authorName} size={30} />
            <div className={cn('max-w-[80%] rounded-2xl px-4 py-2.5 text-sm', String(c.authorId) === me?.user.id ? 'rounded-tr-sm bg-brand text-brand-fg' : 'rounded-tl-sm bg-surface-2')}>
              <p className={cn('mb-0.5 text-[11px] font-semibold opacity-80')}>{c.authorName} · {ago(c.createdAt)}</p>
              {c.body && <p className="whitespace-pre-wrap break-words">{c.body}</p>}
              {c.attachments?.map((a: any) => (/^image\//.test(a.contentType ?? '') ? <a key={a.key} href={fileUrl(a.key)} target="_blank" rel="noreferrer"><img src={fileUrl(a.key)} alt={a.name} className="mt-2 max-h-48 rounded-lg" /></a> : <a key={a.key} href={fileUrl(a.key)} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-2 rounded-lg bg-black/10 px-2.5 py-1.5 text-xs font-medium"><FileText className="h-4 w-4" />{a.name}<Download className="ml-auto h-3.5 w-3.5" /></a>))}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {canPost && (
        <div className="border-t bg-surface p-3">
          {files.length > 0 && <div className="mb-2 flex flex-wrap gap-2">{files.map((f) => <span key={f.key} className="inline-flex items-center gap-1.5 rounded-md bg-surface-2 px-2 py-1 text-xs"><Paperclip className="h-3 w-3" />{f.name}<button onClick={() => setFiles(files.filter((x) => x.key !== f.key))}><X className="h-3 w-3" /></button></span>)}</div>}
          <div className="flex items-end gap-2">
            <label className="mb-0.5 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-surface-2"><Paperclip className="h-4 w-4" /><input type="file" hidden onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; setUploading(true); try { setFiles([...files, await api.upload(file, 'comments')]); } catch (er) { toast.error(er); } finally { setUploading(false); } }} /></label>
            <Textarea rows={1} className="min-h-9 flex-1 resize-none" placeholder="Write a message…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && (text.trim() || files.length)) send.mutate(); }} />
            <Button size="icon" loading={send.isPending || uploading} disabled={!text.trim() && !files.length} onClick={() => send.mutate()} aria-label="Send"><Send /></Button>
          </div>
          <p className="mt-1.5 px-1 text-[11px] text-subtle">Ctrl/⌘ + Enter to send</p>
        </div>
      )}
    </div>
  );
}

export default function DeliverableSheet({ id, projectId, workflow, siblings, onClose }: { id: string | null; projectId: string; workflow: any; siblings: any[]; onClose: () => void }) {
  const { me, can, hasModule } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { options: people } = usePeople();
  const { data: d, isLoading } = useQuery({ queryKey: ['deliverable', id], queryFn: () => api.get(`/deliverables/${id}`), enabled: !!id });
  const { canManage } = useLines();
  const manage = !!d && canManage(d.kind);
  const furniture = d?.kind === 'furniture'; // material, bill of materials and labour only apply to furniture
  const boms = useQuery({ queryKey: ['boms'], queryFn: () => api.get<any[]>('/inventory/boms'), enabled: !!id && hasModule('inventory') && can('inventory.view', 'inventory.catalog', 'deliverables.manage', 'inventory.request') });
  const [f, setF] = useState<any>(null);
  const plantsOn = furniture && hasModule('inventory') && can('inventory.view', 'inventory.plants_manage', 'inventory.plant_head', 'inventory.store_manager', 'deliverables.manage', 'deliverables.manage_furniture');
  const { plantOptions } = usePlants(plantsOn);
  const incharge = useEligible('production_incharge', f?.plantId || undefined, plantsOn);
  const [del, setDel] = useState(false);
  useEffect(() => { if (d) setF({ name: d.name, description: d.description ?? '', ownerId: d.ownerId ?? '', collaboratorIds: (d.collaboratorIds ?? []).map(String), dependsOn: (d.dependsOn ?? []).map(String), startDate: d.startDate ?? '', dueDate: d.dueDate ?? '', bomId: d.bomId ?? '', bomQuantity: d.bomQuantity ?? '', plantId: d.plantId ?? '' }); }, [d?.id, d?.updatedAt]);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['deliverable', id] }); qc.invalidateQueries({ queryKey: ['deliverables', projectId] }); qc.invalidateQueries({ queryKey: ['projects'] }); };
  const dirty = !!d && !!f && (f.name !== d.name || f.description !== (d.description ?? '') || f.ownerId !== (d.ownerId ?? '') || (plantsOn && f.plantId !== (d.plantId ?? '')) || f.startDate !== (d.startDate ?? '') || f.dueDate !== (d.dueDate ?? '') || f.bomId !== (d.bomId ?? '') || String(f.bomQuantity) !== String(d.bomQuantity ?? '') || JSON.stringify([...f.collaboratorIds].sort()) !== JSON.stringify([...(d.collaboratorIds ?? []).map(String)].sort()) || JSON.stringify([...f.dependsOn].sort()) !== JSON.stringify([...(d.dependsOn ?? []).map(String)].sort()));
  const save = useMutation({ mutationFn: () => api.patch(`/deliverables/${id}`, { name: f.name, description: f.description, ownerId: f.ownerId || null, ...(plantsOn && f.plantId ? { plantId: f.plantId } : {}), collaboratorIds: f.collaboratorIds, dependsOn: f.dependsOn, startDate: f.startDate || undefined, dueDate: f.dueDate || undefined, bomId: f.bomId || null, bomQuantity: f.bomId && f.bomQuantity !== '' ? +f.bomQuantity : null }), onSuccess: () => { toast.success('Saved'); refresh(); }, onError: (e) => toast.error(e) });
  const setStatus = useMutation({
    mutationFn: ({ status, force }: { status: string; force?: boolean }) => api.post(`/deliverables/${id}/status`, { status, force }),
    onSuccess: refresh,
    onError: (e: any) => { if (e?.code === 'BLOCKED_BY_DEPENDENCY' && manage) { if (confirm(`${e.message}\n\nOverride and continue anyway?`)) setStatus.mutate({ status: (setStatus.variables as any).status, force: true }); } else toast.error(e); },
  });
  const st = workflow?.statuses?.find((s: any) => s.key === d?.status);
  // m of n: kept up by the owner / collaborators (or a manager)
  const involved = !!d && (d.ownerId === me?.user.id || (d.collaboratorIds ?? []).map(String).includes(me?.user.id ?? ''));
  const canProgress = manage || (can('deliverables.update') && involved);
  const [pg, setPg] = useState({ done: '', total: '', unit: '' });
  useEffect(() => { if (d) setPg({ done: d.progressTotal ? String(d.progressDone ?? 0) : '', total: d.progressTotal ? String(d.progressTotal) : '', unit: d.progressUnit ?? '' }); }, [d?.id, d?.progressDone, d?.progressTotal, d?.progressUnit]);
  const pgDirty = !!d && (pg.done !== (d.progressTotal ? String(d.progressDone ?? 0) : '') || pg.total !== (d.progressTotal ? String(d.progressTotal) : '') || pg.unit !== (d.progressUnit ?? ''));
  const pgBad = pg.total !== '' && (!(+pg.total > 0) || +pg.done < 0 || +pg.done > +pg.total);
  const saveProgress = useMutation({
    mutationFn: () => api.put(`/deliverables/${id}/progress`, pg.total === '' ? { done: null, total: null } : { done: +pg.done || 0, total: +pg.total, unit: pg.unit }),
    onSuccess: () => { toast.success('Progress updated'); refresh(); qc.invalidateQueries({ queryKey: ['project', projectId] }); },
    onError: (e) => toast.error(e),
  });
  const doneStatus = workflow?.statuses?.find((s: any) => s.category === 'done');

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()} width="max-w-2xl" title={d?.name ?? 'Deliverable'} description={d ? `${d.project?.name} · ${d.project?.code}` : undefined}
      footer={dirty ? <><Button variant="ghost" onClick={() => d && setF({ name: d.name, description: d.description ?? '', ownerId: d.ownerId ?? '', collaboratorIds: (d.collaboratorIds ?? []).map(String), dependsOn: (d.dependsOn ?? []).map(String), startDate: d.startDate ?? '', dueDate: d.dueDate ?? '', bomId: d.bomId ?? '', bomQuantity: d.bomQuantity ?? '', plantId: d.plantId ?? '' })}>Discard</Button><Button loading={save.isPending} onClick={() => save.mutate()}>Save changes</Button></> : undefined}>
      {isLoading || !d || !f ? <div className="space-y-4 p-5"><Skeleton className="h-10" /><Skeleton className="h-40" /></div> : (
        <Tabs defaultValue="details" className="flex h-full flex-col">
          <div className="border-b px-5 pt-3">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <div className="w-48"><Select size="sm" value={d.status} onChange={(v) => setStatus.mutate({ status: v })} options={(workflow?.statuses ?? []).map((s: any) => ({ value: s.key, label: s.name }))} disabled={!manage && !can('deliverables.update')} /></div>
              {st && <StatusPill name={st.name} color={st.color} />}
              <Badge tone={lineTone(d.kind) as any}>{lineLabel(d.kind)}</Badge>
              {d.isBlocked && <Badge tone="bad"><Lock className="h-3 w-3" />Blocked by {d.blockedBy.length}</Badge>}
              {d.isOverdue && <Badge tone="bad">Overdue</Badge>}
            </div>
            <TabsList className="mb-3 bg-transparent p-0"><TabsTrigger value="details" className="data-[state=active]:shadow-none data-[state=active]:bg-brand-soft">Details</TabsTrigger><TabsTrigger value="discussion" className="data-[state=active]:shadow-none data-[state=active]:bg-brand-soft">Discussion</TabsTrigger>{furniture && <TabsTrigger value="cost" className="data-[state=active]:shadow-none data-[state=active]:bg-brand-soft">Time &amp; cost</TabsTrigger>}</TabsList>
          </div>
          <TabsContent value="details" className="mt-0 flex-1 space-y-5 overflow-y-auto p-5">
            {d.isBlocked && <div className="rounded-xl border border-bad/30 bg-bad-soft/40 p-3 text-sm"><p className="mb-1 font-medium text-bad">Waiting on</p><ul className="space-y-1">{d.dependencies.filter((x: any) => !['done', 'cancelled'].includes(x.statusCategory)).map((x: any) => <li key={x.id} className="flex items-center justify-between"><span>{x.name}</span><span className="text-xs text-muted">{x.statusName}</span></li>)}</ul></div>}
            {d.statusCategory !== 'cancelled' && <div className="rounded-xl border p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm font-semibold"><Gauge className="h-4 w-4 text-muted" />Progress</p><span className="text-xs text-muted">weight {d.weight ?? 1} · {d.share ?? 0}% of the project</span></div>
              <div className="flex items-center gap-3"><Progress className="flex-1" value={d.progress ?? 0} tone={d.progress >= 100 ? 'ok' : 'brand'} /><span className="w-12 text-right text-sm font-semibold tabular">{Math.round(d.progress ?? 0)}%</span></div>
              <p className="mt-1 text-xs text-muted">{d.statusCategory === 'done' ? 'Done - counts as 100%.' : d.progressTotal ? `${d.progressDone ?? 0} of ${d.progressTotal}${d.progressUnit ? ` ${d.progressUnit}` : ''} done` : 'No count set - it counts 0% until it is done. Set "m of n" to show how far along it is.'}</p>
              {canProgress && d.statusCategory !== 'done' && <div className="mt-3 flex flex-wrap items-end gap-2">
                <Field label="Done (m)"><Input className="w-24 text-right" type="number" min="0" step="any" value={pg.done} onChange={(e) => setPg({ ...pg, done: e.target.value })} /></Field>
                <span className="pb-2.5 text-sm text-muted">of</span>
                <Field label="Total (n)"><Input className="w-24 text-right" type="number" min="0" step="any" value={pg.total} onChange={(e) => setPg({ ...pg, total: e.target.value })} /></Field>
                <Field label="Unit"><Input className="w-32" placeholder="e.g. panels" value={pg.unit} onChange={(e) => setPg({ ...pg, unit: e.target.value })} /></Field>
                <Button size="sm" className="mb-0.5" disabled={!pgDirty || pgBad} loading={saveProgress.isPending} onClick={() => saveProgress.mutate()}>{pg.total === '' && d.progressTotal ? 'Clear' : 'Update'}</Button>
              </div>}
              {pgBad && <p className="mt-1 text-xs text-bad">Total must be above 0, and done between 0 and the total.</p>}
              {d.readyToMarkDone && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-ok-soft p-2.5 text-sm text-ok"><span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" />All {d.progressTotal} done - ready to mark it done.</span>{doneStatus && (manage || can('deliverables.update')) && <Button size="sm" variant="outline" onClick={() => setStatus.mutate({ status: doneStatus.key })}>Mark {doneStatus.name.toLowerCase()}</Button>}</div>}
            </div>}
            <Field label="Name"><Input disabled={!manage} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Description"><Textarea disabled={!manage} rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
            {plantsOn && <div className="grid gap-4 sm:grid-cols-2"><Field label="Plant" hint="Where this is produced. Its material is requested for, and approved by, this plant."><Select disabled={!manage} value={f.plantId} onChange={(v) => setF({ ...f, plantId: v, ownerId: v !== f.plantId ? '' : f.ownerId })} options={plantOptions} placeholder="Choose plant" /></Field></div>}
            <div className="grid gap-4 sm:grid-cols-2"><Field label={plantsOn ? 'Production in-charge' : 'Owner'} hint={plantsOn ? 'Produces this and requests its material. Needs the production in-charge permission and must work at the plant.' : undefined}><Combobox clearable disabled={!manage} value={f.ownerId} onChange={(v) => setF({ ...f, ownerId: v })} options={plantsOn ? incharge.options : people} placeholder="Unassigned" /></Field><Field label="Collaborators"><MultiCombobox disabled={!manage} value={f.collaboratorIds} onChange={(v) => setF({ ...f, collaboratorIds: v })} options={people} placeholder="Add people" /></Field></div>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Start"><DatePicker clearable disabled={!manage} value={f.startDate} onChange={(v) => setF({ ...f, startDate: v })} /></Field><Field label="Due"><DatePicker clearable disabled={!manage} value={f.dueDate} onChange={(v) => setF({ ...f, dueDate: v })} /></Field></div>
            <Field label="Depends on" hint="Cannot start until all of these are done (or not required)."><MultiCombobox disabled={!manage} value={f.dependsOn} onChange={(v) => setF({ ...f, dependsOn: v })} options={siblings.filter((s) => s.id !== id).map((s) => ({ value: s.id, label: s.name, hint: s.statusName }))} placeholder="No dependencies" /></Field>
            {furniture && hasModule('inventory') && boms.data && (
              <div className="grid gap-4 rounded-xl border bg-surface-2/40 p-4 sm:grid-cols-2"><Field label="Bill of materials"><Combobox clearable disabled={!manage} value={f.bomId} onChange={(v) => setF({ ...f, bomId: v })} options={boms.data.map((b) => ({ value: idOf(b), label: b.name }))} placeholder="None" /></Field><Field label="Quantity to build"><Input type="number" min="0" disabled={!manage || !f.bomId} value={f.bomQuantity} onChange={(e) => setF({ ...f, bomQuantity: e.target.value })} /></Field></div>
            )}
            {manage && <div className="border-t pt-4"><Button variant="ghost" className="text-bad" onClick={() => setDel(true)}><Trash2 />Delete deliverable</Button></div>}
          </TabsContent>
          <TabsContent value="discussion" className="mt-0 min-h-0 flex-1"><Discussion base={`/deliverables/${id}`} canPost={can('projects.comment')} onRead={() => qc.invalidateQueries({ queryKey: ['unread', projectId] })} /></TabsContent>
          {furniture && <TabsContent value="cost" className="mt-0 flex-1 space-y-5 overflow-y-auto p-5">
            <div className="grid gap-3 sm:grid-cols-3">{[['Material', d.materialCost], ['Labour', d.laborCost], ['Total', d.totalCost]].map(([k, v]) => <div key={k as string} className="rounded-xl bg-surface-2 p-4"><p className="text-xs text-muted">{k}</p><p className="mt-1 text-xl font-semibold tabular">{money(v as number)}</p></div>)}</div>
            <div className="flex items-center gap-3 rounded-xl border p-4 text-sm"><Clock className="h-5 w-5 text-muted" /><span>Tracked time <b className="ml-1 tabular">{minutesLabel(d.trackedMinutes ?? 0)}</b></span></div>
            {hasModule('costing') && can('reports.cost') && <Button asChild variant="outline"><Link to={`/reports?deliverable=${id}`}>Open full cost report</Link></Button>}
            {hasModule('inventory') && can('inventory.request') && <Button asChild variant="outline"><Link to={`/inventory/requests?new=1&deliverable=${id}`}>Request material</Link></Button>}
            {hasModule('inventory') && (can('inventory.view') || d.ownerId === me?.user.id) && <div><p className="mb-2 text-sm font-semibold">Material transactions</p><TransactionsTable deliverableId={id!} compact limit={15} /></div>}
            <p className="text-xs text-muted">Last updated {fmtDateTime(d.updatedAt)}</p>
          </TabsContent>}
        </Tabs>
      )}
      <Confirm open={del} onOpenChange={setDel} destructive title="Delete this deliverable?" description="Anything with cost or tracked time is archived instead, so the books stay correct." confirmLabel="Delete" onConfirm={async () => { try { await api.del(`/deliverables/${id}`); refresh(); onClose(); } catch (e) { toast.error(e); throw e; } }} />
    </Sheet>
  );
}
