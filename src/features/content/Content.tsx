import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, format, getDay, startOfMonth } from 'date-fns';
import { AlertTriangle, Check, Download, Paperclip, Plus, Settings2, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { Confirm, Modal, Sheet } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { MonthNav } from '@/components/ui/date-picker';
import { MultiCombobox } from '@/components/ui/combobox';
import { PageHeader, Progress, Skeleton, Switch } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { readTable, toObjects } from '@/lib/csv';
import { fmtDateTime } from '@/lib/format';
import { usePeople } from '@/lib/queries';
import { useToast } from '@/lib/toast';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const localInput = (iso: string) => format(new Date(iso), "yyyy-MM-dd'T'HH:mm");

function PostSheet({ post, settings, onClose }: { post: any | null; settings: any; onClose: () => void }) {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const people = usePeople();
  const fileRef = useRef<HTMLInputElement>(null);
  const [f, setF] = useState<any>(null);
  const [key, setKey] = useState<string>('');
  const [del, setDel] = useState(false);
  if (post && key !== post.id + post.updatedAt) { setKey(post.id + post.updatedAt); setF({ topic: post.topic, scheduledAt: localInput(post.scheduledAt), postType: post.postType ?? '', channels: post.channels, copy: post.copy, assigneeId: post.assigneeId ?? '' }); }
  const refresh = () => qc.invalidateQueries({ queryKey: ['content'] });
  const patch = useMutation({ mutationFn: (b: any) => api.patch(`/content/posts/${post.id}`, b), onSuccess: refresh, onError: (e) => toast.error(e) });
  const remove = useMutation({ mutationFn: () => api.del(`/content/posts/${post.id}`), onSuccess: () => { refresh(); onClose(); }, onError: (e) => toast.error(e) });
  const dirty = post && f && (f.topic !== post.topic || f.scheduledAt !== localInput(post.scheduledAt) || f.postType !== (post.postType ?? '') || f.copy !== post.copy || (f.assigneeId || '') !== (post.assigneeId ?? '') || f.channels.join() !== post.channels.join());
  const manage = can('content.manage');
  const upload = async (file?: File) => { if (!file) return; try { const a = await api.upload(file, 'content'); patch.mutate({ assets: [...post.assets, a] }); } catch (e) { toast.error(e); } };
  return (
    <Sheet open={!!post} onOpenChange={(o) => !o && onClose()} width="max-w-xl" title={post?.topic ?? 'Post'} description={post ? `${post.code} · ${fmtDateTime(post.scheduledAt)}` : undefined}
      footer={dirty && manage ? <><Button variant="ghost" onClick={() => setKey('')}>Discard</Button><Button loading={patch.isPending} onClick={() => patch.mutate({ topic: f.topic, scheduledAt: new Date(f.scheduledAt).toISOString(), postType: f.postType || undefined, channels: f.channels, copy: f.copy, assigneeId: f.assigneeId || null })}>Save changes</Button></> : undefined}>
      {post && f && (
        <div className="space-y-6 p-5">
          <section>
            <p className="mb-2 flex items-center justify-between text-sm font-semibold">Pipeline<span className="text-xs font-normal text-muted">{post.progress}% done</span></p>
            <Progress value={post.progress} className="mb-3" />
            <ul className="space-y-1.5">{settings.pipeline.map((s: any) => {
              const st = post.stages?.[s.key]; const done = !!st?.done;
              const blocked = !done && s.requires.some((r: string) => !post.stages?.[r]?.done);
              const locked = s.approvalRequired && !can('content.approve');
              return (
                <li key={s.key}><button disabled={(!manage && !can('content.approve')) || blocked || locked || patch.isPending} onClick={() => patch.mutate({ stages: { [s.key]: !done } })} className={cn('flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition', done ? 'border-ok/30 bg-ok-soft/50' : 'hover:bg-surface-2', (blocked || locked) && !done && 'opacity-50')}>
                  <span className={cn('flex h-5 w-5 items-center justify-center rounded-full border', done ? 'border-ok bg-ok text-white' : 'border-border-strong')}>{done && <Check className="h-3 w-3" />}</span>
                  <span className="flex-1"><span className="font-medium">{s.label}</span>{s.approvalRequired && <Badge className="ml-2" tone="info">Approval</Badge>}{done && <span className="block text-xs text-muted">{st.byName} · {fmtDateTime(st.at)}</span>}{blocked && <span className="block text-xs text-muted">Needs {s.requires.map((r: string) => settings.pipeline.find((p: any) => p.key === r)?.label).join(', ')}</span>}</span>
                </button></li>
              );
            })}</ul>
          </section>
          <section className="space-y-4">
            <Field label="Topic"><Input disabled={!manage} value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} /></Field>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Scheduled for"><Input disabled={!manage} type="datetime-local" value={f.scheduledAt} onChange={(e) => setF({ ...f, scheduledAt: e.target.value })} /></Field>
              <Field label="Type"><Select disabled={!manage} allowEmpty emptyLabel="—" value={f.postType} onChange={(v) => setF({ ...f, postType: v })} options={settings.postTypes.map((t: string) => ({ value: t, label: t }))} /></Field></div>
            <Field label="Channels"><MultiCombobox disabled={!manage} value={f.channels} onChange={(v) => setF({ ...f, channels: v })} options={settings.channels.map((c: string) => ({ value: c, label: c }))} /></Field>
            <Field label="Assignee"><Combobox clearable disabled={!manage} value={f.assigneeId} onChange={(v) => setF({ ...f, assigneeId: v })} options={(people.data ?? []).map((p) => ({ value: p.id, label: p.name }))} placeholder="Unassigned" /></Field>
            <Field label="Copy / caption"><Textarea disabled={!manage} rows={5} value={f.copy} onChange={(e) => setF({ ...f, copy: e.target.value })} /></Field>
          </section>
          <section>
            <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Assets</p>{manage && <><input ref={fileRef} hidden type="file" onChange={(e) => upload(e.target.files?.[0])} /><Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}><Upload />Upload</Button></>}</div>
            <ul className="space-y-1.5">{post.assets.map((a: any, i: number) => <li key={a.key} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><Paperclip className="h-4 w-4 text-muted" /><a className="flex-1 truncate text-brand hover:underline" target="_blank" rel="noreferrer" href={fileUrl(a.key)}>{a.name}</a>{manage && <Button size="icon-sm" variant="ghost" className="text-bad" onClick={() => patch.mutate({ assets: post.assets.filter((_: any, j: number) => j !== i) })}><Trash2 /></Button>}</li>)}{!post.assets.length && <li className="text-sm text-muted">No files yet.</li>}</ul>
          </section>
          {manage && <Button variant="ghost" className="text-bad" onClick={() => setDel(true)}><Trash2 />Delete post</Button>}
          <Confirm open={del} onOpenChange={setDel} title="Delete this post?" destructive confirmLabel="Delete" onConfirm={() => remove.mutate()} />
        </div>
      )}
    </Sheet>
  );
}

function NewPost({ open, onClose, date, settings, year, month }: { open: boolean; onClose: () => void; date: string; settings: any; year: number; month: number }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState<any>({ topic: '', time: '10:00', postType: '', channels: [] as string[], copy: '' });
  const m = useMutation({ mutationFn: () => api.post('/content/posts', { scheduledAt: `${date}T${f.time}`, topic: f.topic, postType: f.postType || undefined, channels: f.channels, copy: f.copy || undefined }), onSuccess: () => { toast.success('Post added'); qc.invalidateQueries({ queryKey: ['content'] }); setF({ topic: '', time: '10:00', postType: '', channels: [], copy: '' }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="New post" description={date} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.topic} onClick={() => m.mutate()}>Add</Button></>}>
      <div className="space-y-4">
        <Field label="Topic" required><Input autoFocus value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Time"><Input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field><Field label="Type"><Select allowEmpty emptyLabel="—" value={f.postType} onChange={(v) => setF({ ...f, postType: v })} options={settings.postTypes.map((t: string) => ({ value: t, label: t }))} /></Field></div>
        <Field label="Channels"><MultiCombobox value={f.channels} onChange={(v) => setF({ ...f, channels: v })} options={settings.channels.map((c: string) => ({ value: c, label: c }))} /></Field>
        <Field label="Copy"><Textarea rows={3} value={f.copy} onChange={(e) => setF({ ...f, copy: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function BulkImport({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const ref = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<any[]>([]);
  const pick = async (file?: File) => { if (!file) return; try { const o = toObjects(await readTable(file), { date: ['date', 'scheduled', 'scheduled at'], time: ['time'], topic: ['topic', 'title'], postType: ['type', 'post type'], channels: ['channels', 'channel'], copy: ['copy', 'caption'] }).filter((r) => r.date && r.topic); setRows(o.map((r) => ({ scheduledAt: `${r.date.slice(0, 10)}T${r.time || '10:00'}`, topic: r.topic, postType: r.postType || undefined, channels: r.channels ? r.channels.split(/[,;|]/).map((s) => s.trim()).filter(Boolean) : [], copy: r.copy || undefined }))); } catch (e) { toast.error(e); } };
  const m = useMutation({ mutationFn: () => api.post('/content/posts/bulk', { rows }), onSuccess: () => { toast.success(`${rows.length} posts added`); qc.invalidateQueries({ queryKey: ['content'] }); setRows([]); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Import a content plan" description="CSV or Excel with columns: Date (YYYY-MM-DD), Time, Topic, Type, Channels, Copy." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!rows.length} onClick={() => m.mutate()}>Import {rows.length || ''}</Button></>}>
      <input ref={ref} hidden type="file" accept=".csv,.xlsx,.xls" onChange={(e) => pick(e.target.files?.[0])} /><Button variant="outline" onClick={() => ref.current?.click()}><Upload />Choose file</Button><a href="/content-plan-demo.csv" download="content-plan-demo.csv" className="ml-2 inline-flex h-9 items-center gap-2 rounded-lg border bg-surface px-4 text-sm font-medium shadow-sm hover:bg-surface-2"><Download className="h-4 w-4" />Demo file</a>{!!rows.length && <p className="mt-3 text-sm text-muted">{rows.length} posts ready.</p>}
    </Modal>
  );
}

export function ContentSettingsDialog({ open, onClose, settings }: { open: boolean; onClose: () => void; settings: any }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [pipeline, setPipeline] = useState<any[]>(settings.pipeline);
  const [channels, setChannels] = useState(settings.channels.join(', '));
  const [types, setTypes] = useState(settings.postTypes.join(', '));
  const [days, setDays] = useState(String(settings.calendarReminderDays));
  const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
  const set = (i: number, p: any) => setPipeline(pipeline.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const m = useMutation({ mutationFn: () => api.put('/content/settings', { pipeline: pipeline.map((s) => ({ key: s.key, label: s.label, approvalRequired: !!s.approvalRequired, requires: s.requires, slaDaysBeforePublish: +s.slaDaysBeforePublish || 0 })), channels: list(channels), postTypes: list(types), calendarReminderDays: +days || 0 }), onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['content'] }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} size="xl" title="Content settings" description="Design the pipeline every post goes through." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()}>Save</Button></>}>
      <div className="space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between"><p className="text-sm font-semibold">Pipeline stages</p><Button size="sm" variant="outline" onClick={() => setPipeline([...pipeline, { key: `stage_${pipeline.length + 1}`, label: 'New stage', approvalRequired: false, requires: [], slaDaysBeforePublish: 0 }])}><Plus />Stage</Button></div>
          {pipeline.map((s, i) => (
            <div key={s.key} className="grid items-center gap-2 rounded-xl border p-3 md:grid-cols-[1fr_9rem_auto_auto]">
              <div className="space-y-2"><Input value={s.label} onChange={(e) => set(i, { label: e.target.value })} /><MultiCombobox value={s.requires} onChange={(v) => set(i, { requires: v })} options={pipeline.filter((x) => x.key !== s.key).map((x) => ({ value: x.key, label: x.label }))} placeholder="Requires…" /></div>
              <Field label="Due (days before)"><Input type="number" min="0" value={s.slaDaysBeforePublish} onChange={(e) => set(i, { slaDaysBeforePublish: e.target.value })} /></Field>
              <label className="flex items-center gap-2 text-xs"><Switch checked={s.approvalRequired} onCheckedChange={(v) => set(i, { approvalRequired: v })} />Approver only</label>
              <Button size="icon-sm" variant="ghost" className="text-bad" onClick={() => setPipeline(pipeline.filter((_, j) => j !== i).map((x) => ({ ...x, requires: x.requires.filter((r: string) => r !== s.key) })))}><Trash2 /></Button>
            </div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Channels" hint="Comma separated"><Input value={channels} onChange={(e) => setChannels(e.target.value)} /></Field><Field label="Post types"><Input value={types} onChange={(e) => setTypes(e.target.value)} /></Field></div>
        <Field label="Remind planners if next month is empty (days before month end)"><Input className="w-28" type="number" min="0" max="28" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

export default function ContentPage() {
  const { can } = useAuth();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() + 1 });
  const [sel, setSel] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [bulk, setBulk] = useState(false);
  const [cfg, setCfg] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['content', ym.y, ym.m], queryFn: () => api.get('/content/calendar', { year: ym.y, month: ym.m }), placeholderData: (p) => p });
  const first = startOfMonth(new Date(ym.y, ym.m - 1, 1));
  const lead = (getDay(first) + 6) % 7;
  const days = new Date(ym.y, ym.m, 0).getDate();
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => (i < lead || i >= lead + days ? null : format(addDays(first, i - lead), 'yyyy-MM-dd')));
  const byDate = new Map<string, any[]>();
  (data?.posts ?? []).forEach((p: any) => byDate.set(p.date, [...(byDate.get(p.date) ?? []), p]));
  const post = data?.posts.find((p: any) => p.id === sel) ?? null;
  const today = format(new Date(), 'yyyy-MM-dd');
  return (
    <>
      <PageHeader title="Content calendar" description="Plan, produce and approve every post." actions={<><MonthNav year={ym.y} month={ym.m} onChange={(y, m) => setYm({ y, m })} />{can('content.manage') && <Button variant="outline" onClick={() => setBulk(true)}><Upload />Import</Button>}{can('content.configure') && data && <Button variant="outline" size="icon" onClick={() => setCfg(true)} aria-label="Settings"><Settings2 /></Button>}</>} />
      {isLoading || !data ? <Skeleton className="h-[32rem]" /> : (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-7 border-b bg-surface-2 text-center text-xs font-medium uppercase text-muted">{DOW.map((d) => <div key={d} className="py-2">{d}</div>)}</div>
          <div className="grid grid-cols-7">{cells.map((d, i) => (
            <div key={i} className={cn('group min-h-[7.5rem] border-b border-r p-1.5 last:border-r-0', !d && 'bg-surface-2/50', (i + 1) % 7 === 0 && 'border-r-0')}>
              {d && <>
                <div className="mb-1 flex items-center justify-between"><span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-xs', d === today ? 'bg-brand text-brand-fg font-semibold' : 'text-muted')}>{+d.slice(8)}</span>{can('content.manage') && <button onClick={() => setAdding(d)} className="rounded p-0.5 text-muted opacity-0 hover:bg-surface-2 group-hover:opacity-100" aria-label="Add post"><Plus className="h-3.5 w-3.5" /></button>}</div>
                <div className="space-y-1">{(byDate.get(d) ?? []).map((p) => (
                  <button key={p.id} onClick={() => setSel(p.id)} className={cn('block w-full truncate rounded-md border-l-2 bg-brand-soft/60 px-1.5 py-1 text-left text-xs hover:bg-brand-soft', p.progress === 100 ? 'border-ok' : p.isOverdue ? 'border-bad' : 'border-brand')}>
                    <span className="flex items-center gap-1">{p.isOverdue && <AlertTriangle className="h-3 w-3 shrink-0 text-bad" />}<span className="truncate font-medium">{p.topic}</span></span>
                    <span className="block truncate text-[10px] text-muted">{[p.postType, p.channels.join('/')].filter(Boolean).join(' · ')}</span>
                  </button>
                ))}</div></>}
            </div>
          ))}</div>
        </Card>
      )}
      {data && <PostSheet post={post} settings={data.settings} onClose={() => setSel(null)} />}
      {data && adding && <NewPost open onClose={() => setAdding(null)} date={adding} settings={data.settings} year={ym.y} month={ym.m} />}
      <BulkImport open={bulk} onClose={() => setBulk(false)} />
      {data && cfg && <ContentSettingsDialog open onClose={() => setCfg(false)} settings={data.settings} />}
    </>
  );
}
