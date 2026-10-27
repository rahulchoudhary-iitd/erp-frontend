import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Pencil, Plus, Trash2, Workflow } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { MultiCombobox } from '@/components/ui/combobox';
import { Confirm, Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { EmptyState, PageHeader, Switch } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { idOf } from '@/lib/queries';
import { LineChips } from '@/components/LineChips';
import { lineLabel, lineTone, noLinesMessage, useLines, type LineKey } from '@/lib/lines';
import { useToast } from '@/lib/toast';
import TrackerEditor, { type TrackerData } from './Tracker';

const CATS = [{ value: 'todo', label: 'To do (start)' }, { value: 'active', label: 'In progress' }, { value: 'blocked', label: 'Blocked' }, { value: 'done', label: 'Done (finish)' }, { value: 'cancelled', label: 'Not required' }];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'status';

/** Ordered statuses with colour and category. Statuses already saved keep their key when renamed (records point at it). */
export function StatusesEditor({ value, onChange, saved = [] }: { value: any[]; onChange: (v: any[]) => void; saved?: string[] }) {
  const set = (i: number, p: any) => onChange(value.map((s, j) => (j === i ? { ...s, ...p } : s)));
  return (
    <>
      <div className="space-y-2">{value.map((s, i) => (
        <div key={i} className="flex items-center gap-2"><input type="color" value={s.color} onChange={(e) => set(i, { color: e.target.value })} className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border bg-surface p-1" aria-label="Colour" />
          <Input className="flex-1" value={s.name} placeholder="Status name" onChange={(e) => set(i, { name: e.target.value, key: saved.includes(s.key) ? s.key : slug(e.target.value) })} />
          <div className="w-44 shrink-0"><Select value={s.category} onChange={(v) => set(i, { category: v })} options={CATS} /></div>
          <Button variant="ghost" size="icon-sm" className="text-bad" disabled={value.length <= 2} onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 /></Button></div>
      ))}</div>
      <Button variant="outline" size="sm" onClick={() => onChange([...value, { key: `status_${value.length + 1}`, name: '', color: '#64748b', category: 'active' }])}><Plus />Add status</Button>
    </>
  );
}

function WorkflowEditor({ w, onClose }: { w: any | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState<any>({ name: '', statuses: [], isDefault: false });
  useEffect(() => { if (w) setF(w.id ? { id: w.id, name: w.name, isDefault: w.isDefault, statuses: w.statuses.map((s: any) => ({ ...s })) } : { name: '', isDefault: false, statuses: [{ key: 'todo', name: 'To do', color: '#94a3b8', category: 'todo' }, { key: 'in_progress', name: 'In progress', color: '#3b82f6', category: 'active' }, { key: 'done', name: 'Done', color: '#10b981', category: 'done' }] }); }, [w]);
  const save = useMutation({ mutationFn: () => { const b = { name: f.name, isDefault: f.isDefault, statuses: f.statuses.map((s: any) => ({ key: s.key, name: s.name, color: s.color, category: s.category })) }; return f.id ? api.put(`/project-setup/workflows/${f.id}`, b) : api.post('/project-setup/workflows', b); }, onSuccess: () => { qc.invalidateQueries({ queryKey: ['workflows'] }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={!!w} onOpenChange={(o) => !o && onClose()} size="lg" title={f.id ? 'Edit workflow' : 'New workflow'} description="Statuses a deliverable moves through. The category tells the system how to treat each one."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.isPending} disabled={!f.name.trim() || f.statuses.length < 2} onClick={() => save.mutate()}>Save workflow</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]"><Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><label className="flex items-end gap-3 pb-2 text-sm"><Switch checked={f.isDefault} onCheckedChange={(v) => setF({ ...f, isDefault: v })} />Default</label></div>
        <StatusesEditor value={f.statuses} onChange={(statuses) => setF({ ...f, statuses })} saved={f.id ? (w?.statuses ?? []).map((x: any) => x.key) : []} />
        <p className="text-xs text-muted">"Done" and "Not required" statuses unblock deliverables that depend on this one. Every workflow needs one starting and one finishing status.</p>
      </div>
    </Modal>
  );
}

function TemplateEditor({ t, onClose }: { t: any | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const wfs = useQuery({ queryKey: ['workflows'], queryFn: () => api.get<any[]>('/project-setup/workflows') });
  const trkAll = useQuery({ queryKey: ['tracker-templates'], queryFn: () => api.get<any[]>('/project-setup/tracker-templates') });
  const { enabled } = useLines();
  const [f, setF] = useState<any>({ kind: 'studio', name: '', description: '', workflowId: '', trackerTemplateId: '', items: [] });
  useEffect(() => { if (t) setF(t.id ?? t._id ? { id: idOf(t), kind: t.kind ?? 'studio', name: t.name, description: t.description ?? '', workflowId: t.workflowId ?? '', trackerTemplateId: t.trackerTemplateId ?? '', items: t.items.map((i: any) => ({ ...i })) } : { kind: t.kind ?? enabled[0]?.key ?? 'studio', name: '', description: '', workflowId: '', trackerTemplateId: '', items: [{ key: 'step1', name: '', dependsOn: [], offsetDays: 0 }] }); }, [t]);
  const save = useMutation({ mutationFn: () => { const b = { kind: f.kind, name: f.name, description: f.description || undefined, workflowId: f.workflowId || undefined, trackerTemplateId: f.trackerTemplateId || undefined, items: f.items.map((i: any) => ({ key: i.key, name: i.name, dependsOn: i.dependsOn ?? [], offsetDays: i.offsetDays === '' || i.offsetDays === undefined ? undefined : +i.offsetDays })) }; return f.id ? api.put(`/project-setup/templates/${f.id}`, b) : api.post('/project-setup/templates', b); }, onSuccess: () => { qc.invalidateQueries({ queryKey: ['project-templates'] }); onClose(); }, onError: (e) => toast.error(e) });
  const set = (i: number, p: any) => setF({ ...f, items: f.items.map((it: any, j: number) => (j === i ? { ...it, ...p } : it)) });
  const remove = (i: number) => { const key = f.items[i].key; setF({ ...f, items: f.items.filter((_: any, j: number) => j !== i).map((it: any) => ({ ...it, dependsOn: it.dependsOn.filter((d: string) => d !== key) })) }); };
  return (
    <Modal open={!!t} onOpenChange={(o) => !o && onClose()} size="xl" title={f.id ? 'Edit template' : 'New project template'} description="Deliverables and their dependencies, created automatically for each new project."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.isPending} disabled={!f.name.trim() || f.items.some((i: any) => !i.name.trim())} onClick={() => save.mutate()}>Save template</Button></>}>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3"><Field label="Name" className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Business line" hint="Whose deliverables these are"><Select value={f.kind} onChange={(v) => setF({ ...f, kind: v, trackerTemplateId: '' })} options={enabled.map((l) => ({ value: l.key, label: l.label }))} /></Field><Field label="Workflow"><Select allowEmpty emptyLabel="Default" value={f.workflowId} onChange={(v) => setF({ ...f, workflowId: v })} options={(wfs.data ?? []).map((w) => ({ value: idOf(w), label: w.name }))} placeholder="Default" /></Field><Field label="Tracker"><Select allowEmpty emptyLabel="None" value={f.trackerTemplateId} onChange={(v) => setF({ ...f, trackerTemplateId: v })} options={(trkAll.data ?? []).filter((x) => (x.kind ?? 'studio') === f.kind).map((w) => ({ value: idOf(w), label: w.name }))} placeholder="None" /></Field></div>
        <Field label="Description"><Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <div>
          <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Deliverables ({f.items.length})</p><Button size="sm" variant="outline" onClick={() => setF({ ...f, items: [...f.items, { key: `step${f.items.length + 1}_${Math.random().toString(36).slice(2, 5)}`, name: '', dependsOn: [], offsetDays: '' }] })}><Plus />Add</Button></div>
          <div className="space-y-2">{f.items.map((it: any, i: number) => (
            <div key={it.key} className="grid items-start gap-2 rounded-xl border p-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_6rem_auto]">
              <Input placeholder="Deliverable name" value={it.name} onChange={(e) => set(i, { name: e.target.value })} />
              <MultiCombobox value={it.dependsOn} onChange={(v) => set(i, { dependsOn: v })} options={f.items.filter((_: any, j: number) => j !== i).map((x: any) => ({ value: x.key, label: x.name || x.key }))} placeholder="Depends on…" />
              <Input type="number" placeholder="Day +" title="Due this many days after the project start" value={it.offsetDays ?? ''} onChange={(e) => set(i, { offsetDays: e.target.value })} />
              <Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => remove(i)}><Trash2 /></Button>
            </div>
          ))}</div>
        </div>
      </div>
    </Modal>
  );
}

function TrackerTemplates() {
  const toast = useToast();
  const qc = useQueryClient();
  const { enabled, anyOn } = useLines();
  const [kind, setKind] = useState<LineKey>(enabled[0]?.key ?? 'studio');
  const all = useQuery({ queryKey: ['tracker-templates'], queryFn: () => api.get<any[]>('/project-setup/tracker-templates') });
  const data = (all.data ?? []).filter((t) => (t.kind ?? 'studio') === kind);
  const library = useQuery({ queryKey: ['tracker-library'], queryFn: () => api.get<any[]>('/project-setup/tracker-library') });
  const install = useMutation({ mutationFn: (key: string) => api.post(`/project-setup/tracker-library/${key}/install`), onSuccess: () => { toast.success('Tracker template installed'); qc.invalidateQueries({ queryKey: ['tracker-templates'] }); qc.invalidateQueries({ queryKey: ['project-templates'] }); }, onError: (e) => toast.error(e) });
  const have = new Set(data.map((t) => t.name));
  const [edit, setEdit] = useState<any | null>(null);
  const [name, setName] = useState('');
  const [v, setV] = useState<TrackerData>({ statusOptions: [], stages: [] });
  const [del, setDel] = useState<any | null>(null);
  useEffect(() => { if (edit) { setName(edit.name ?? ''); setV({ statusOptions: edit.statusOptions ?? [], stages: edit.stages ?? [] }); } }, [edit]);
  const save = useMutation({ mutationFn: () => (edit.id ?? edit._id ? api.put(`/project-setup/tracker-templates/${idOf(edit)}`, { name, kind, ...v }) : api.post('/project-setup/tracker-templates', { name, kind, ...v })), onSuccess: () => { qc.invalidateQueries({ queryKey: ['tracker-templates'] }); setEdit(null); }, onError: (e) => toast.error(e) });
  if (!enabled.length) return <Card><EmptyState icon={ClipboardList} {...noLinesMessage(anyOn)} /></Card>;
  return (
    <>
      <div className="mb-4"><LineChips lines={enabled.map((l) => l.key)} value={kind} onChange={setKind} /></div>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">{library.data?.filter((l) => l.kind === kind && !have.has(l.name)).map((l) => <Button key={l.key} variant="outline" title={l.description} loading={install.isPending && install.variables === l.key} onClick={() => install.mutate(l.key)}><Plus />Install “{l.name}” ({l.itemCount} items)</Button>)}<Button onClick={() => setEdit({ statusOptions: ['Design', 'Drawing', 'Selection', 'Procurement', 'Execution'], stages: [] })}><Plus />New tracker template</Button></div>
      {!data.length ? <Card><EmptyState icon={ClipboardList} title={`No ${lineLabel(kind).toLowerCase()} tracker templates`} description="Define a reusable checklist of stages and items, then apply it to a project's tracker for this business line." /></Card> : (
        <div className="grid gap-4 md:grid-cols-2">{data.map((t) => <Card key={idOf(t)} className="flex items-center gap-4 p-4"><div className="min-w-0 flex-1"><p className="font-medium">{t.name}</p><p className="text-xs text-muted">{t.stages.length} stages · {t.statusOptions.length} phases</p></div><Button variant="ghost" size="icon-sm" onClick={() => setEdit(t)}><Pencil /></Button><Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => setDel(t)}><Trash2 /></Button></Card>)}</div>
      )}
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} size="xl" title="Tracker template" footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={save.isPending} disabled={!name.trim()} onClick={() => save.mutate()}>Save</Button></>}>
        <div className="space-y-4"><Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field><TrackerEditor value={v} onChange={setV} templateMode /></div>
      </Modal>
      <Confirm open={!!del} onOpenChange={(o) => !o && setDel(null)} destructive title={`Delete ${del?.name}?`} confirmLabel="Delete" onConfirm={async () => { await api.del(`/project-setup/tracker-templates/${idOf(del)}`); qc.invalidateQueries({ queryKey: ['tracker-templates'] }); }} />
    </>
  );
}

export default function ProjectSetup() {
  const toast = useToast();
  const qc = useQueryClient();
  const wfs = useQuery({ queryKey: ['workflows'], queryFn: () => api.get<any[]>('/project-setup/workflows') });
  const tpls = useQuery({ queryKey: ['project-templates'], queryFn: () => api.get<any[]>('/project-setup/templates') });
  const library = useQuery({ queryKey: ['template-library'], queryFn: () => api.get<any[]>('/project-setup/template-library') });
  const install = useMutation({ mutationFn: (key: string) => api.post(`/project-setup/template-library/${key}/install`), onSuccess: () => { toast.success('Template installed'); qc.invalidateQueries({ queryKey: ['project-templates'] }); }, onError: (e) => toast.error(e) });
  const installed = new Set((tpls.data ?? []).map((t) => t.name));
  const { enabled, anyOn } = useLines();
  const [tkind, setTkind] = useState<LineKey>(enabled[0]?.key ?? 'studio');
  const lineTpls = (tpls.data ?? []).filter((t) => (t.kind ?? 'studio') === tkind);
  const [wf, setWf] = useState<any | null>(null);
  const [tp, setTp] = useState<any | null>(null);
  const [delT, setDelT] = useState<any | null>(null);
  const [delW, setDelW] = useState<any | null>(null);
  return (
    <>
      <PageHeader title="Workflows & templates" description="Shape how work flows: statuses, reusable project blueprints and checklists." />
      <Tabs defaultValue="workflows">
        <TabsList><TabsTrigger value="workflows">Workflows</TabsTrigger><TabsTrigger value="templates">Project templates</TabsTrigger><TabsTrigger value="trackers">Tracker templates</TabsTrigger></TabsList>
        <TabsContent value="workflows">
          <div className="mb-4 flex justify-end"><Button onClick={() => setWf({})}><Plus />New workflow</Button></div>
          <div className="grid gap-4 md:grid-cols-2">{wfs.data?.map((w) => (
            <Card key={idOf(w)} className="p-5"><div className="flex items-start justify-between"><h3 className="flex items-center gap-2 font-semibold">{w.name}{w.isDefault && <Badge tone="brand">Default</Badge>}</h3><div className="flex gap-1"><Button variant="ghost" size="icon-sm" onClick={() => setWf({ ...w, id: idOf(w) })}><Pencil /></Button>{!w.isDefault && <Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => setDelW(w)}><Trash2 /></Button>}</div></div>
              <div className="mt-4 flex flex-wrap gap-2">{w.statuses.map((s: any) => <span key={s.key} className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium" style={{ borderColor: `${s.color}55`, background: `${s.color}18`, color: s.color }}>{s.name}</span>)}</div></Card>
          ))}</div>
        </TabsContent>
        <TabsContent value="templates">
          {!enabled.length ? <Card><EmptyState icon={Workflow} {...noLinesMessage(anyOn)} /></Card> : <>
          <div className="mb-4"><LineChips lines={enabled.map((l) => l.key)} value={tkind} onChange={setTkind} /></div>
          <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
            {library.data?.filter((l) => l.kind === tkind && !installed.has(l.name)).map((l) => <Button key={l.key} variant="outline" title={l.description} loading={install.isPending && install.variables === l.key} onClick={() => install.mutate(l.key)}><Plus />Install “{l.name}” ({l.itemCount})</Button>)}
            <Button onClick={() => setTp({ kind: tkind })}><Plus />New {lineLabel(tkind).toLowerCase()} template</Button></div>
          {!lineTpls.length ? <Card><EmptyState icon={Workflow} title={`No ${lineLabel(tkind).toLowerCase()} templates yet`} description="A template lists the deliverables (and what depends on what) a type of project always needs." /></Card> : (
            <div className="grid gap-4 md:grid-cols-2">{lineTpls.map((t) => (
              <Card key={idOf(t)} className="p-5"><div className="flex items-start justify-between"><div><h3 className="flex items-center gap-2 font-semibold">{t.name}<Badge tone={lineTone(t.kind) as any}>{lineLabel(t.kind)}</Badge></h3>{t.description && <p className="mt-0.5 text-sm text-muted">{t.description}</p>}</div><div className="flex gap-1"><Button variant="ghost" size="icon-sm" onClick={() => setTp(t)}><Pencil /></Button><Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => setDelT(t)}><Trash2 /></Button></div></div><p className="mt-3 text-xs text-muted">{t.items.length} deliverables · {t.items.filter((i: any) => i.dependsOn.length).length} with dependencies</p></Card>
            ))}</div>
          )}
          </>}
        </TabsContent>
        <TabsContent value="trackers"><TrackerTemplates /></TabsContent>
      </Tabs>
      <WorkflowEditor w={wf} onClose={() => setWf(null)} /><TemplateEditor t={tp} onClose={() => setTp(null)} />
      <Confirm open={!!delT} onOpenChange={(o) => !o && setDelT(null)} destructive title={`Delete ${delT?.name}?`} confirmLabel="Delete" onConfirm={async () => { await api.del(`/project-setup/templates/${idOf(delT)}`); qc.invalidateQueries({ queryKey: ['project-templates'] }); }} />
      <Confirm open={!!delW} onOpenChange={(o) => !o && setDelW(null)} destructive title={`Delete ${delW?.name}?`} confirmLabel="Delete" onConfirm={async () => { try { await api.del(`/project-setup/workflows/${idOf(delW)}`); qc.invalidateQueries({ queryKey: ['workflows'] }); } catch (e) { toast.error(e); throw e; } }} />
    </>
  );
}
