import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/misc';
import { cn } from '@/lib/cn';

export interface TrackerData { statusOptions: string[]; stages: any[] }
const uid = () => Math.random().toString(36).slice(2, 10);

/** Hierarchical checklist: stages → sections → items, each item with multi-select phases, remarks and toggles. */
export default function TrackerEditor({ value, onChange, readOnly, templateMode }: { value: TrackerData; onChange: (v: TrackerData) => void; readOnly?: boolean; templateMode?: boolean }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [newOpt, setNewOpt] = useState('');
  const set = (stages: any[]) => onChange({ ...value, stages });
  const upd = (si: number, ssi: number, ii: number, p: any) => set(value.stages.map((s, a) => (a !== si ? s : { ...s, subSections: s.subSections.map((ss: any, b: number) => (b !== ssi ? ss : { ...ss, items: ss.items.map((it: any, c: number) => (c !== ii ? it : { ...it, ...p })) })) })));
  const total = value.stages.flatMap((s) => s.subSections.flatMap((x: any) => x.items));
  const done = total.filter((i: any) => i.status?.length === value.statusOptions.length && value.statusOptions.length > 0).length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-surface-2/40 p-3">
        <span className="text-sm font-medium">Phases</span>
        {value.statusOptions.map((o) => <span key={o} className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand-strong">{o}{!readOnly && <button onClick={() => onChange({ ...value, statusOptions: value.statusOptions.filter((x) => x !== o) })}>×</button>}</span>)}
        {!readOnly && <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); if (newOpt.trim() && !value.statusOptions.includes(newOpt.trim())) onChange({ ...value, statusOptions: [...value.statusOptions, newOpt.trim()] }); setNewOpt(''); }}><Input className="h-7 w-32 text-xs" placeholder="Add phase…" value={newOpt} onChange={(e) => setNewOpt(e.target.value)} /></form>}
        {!templateMode && total.length > 0 && <span className="ml-auto text-xs text-muted">{done} of {total.length} items fully complete</span>}
      </div>
      {value.stages.map((st, si) => {
        const closed = open[st.id] === false;
        return (
          <section key={st.id} className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b bg-surface-2/60 px-4 py-2.5">
              <button onClick={() => setOpen({ ...open, [st.id]: closed })} className="text-muted">{closed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button>
              {readOnly ? <h4 className="flex-1 text-sm font-semibold uppercase tracking-wide">{st.title}</h4> : <Input className="h-8 flex-1 border-transparent bg-transparent font-semibold uppercase tracking-wide shadow-none hover:border-border" value={st.title} onChange={(e) => set(value.stages.map((s, a) => (a === si ? { ...s, title: e.target.value } : s)))} />}
              {!readOnly && <Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => set(value.stages.filter((_, a) => a !== si))}><Trash2 /></Button>}
            </div>
            {!closed && (
              <div className="divide-y">
                {st.subSections.map((ss: any, ssi: number) => (
                  <div key={ss.id}>
                    {(ss.title !== null || !readOnly) && <div className="flex items-center gap-2 bg-surface-2/30 px-4 py-1.5">{readOnly ? <span className="text-xs font-semibold text-muted">{ss.title}</span> : <Input className="h-7 border-transparent bg-transparent text-xs font-semibold text-muted shadow-none hover:border-border" placeholder="Section title (optional)" value={ss.title ?? ''} onChange={(e) => set(value.stages.map((s, a) => (a === si ? { ...s, subSections: s.subSections.map((x: any, b: number) => (b === ssi ? { ...x, title: e.target.value || null } : x)) } : s)))} />}</div>}
                    {ss.items.map((it: any, ii: number) => (
                      <div key={it.id} className="grid gap-3 px-4 py-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
                        <div className="min-w-0">{readOnly ? <p className="text-sm font-medium">{it.name}</p> : <div className="flex gap-2"><Input className="h-8" value={it.name} placeholder="Item" onChange={(e) => upd(si, ssi, ii, { name: e.target.value })} /><Button variant="ghost" size="icon-sm" className="shrink-0 text-bad" onClick={() => set(value.stages.map((s, a) => (a === si ? { ...s, subSections: s.subSections.map((x: any, b: number) => (b === ssi ? { ...x, items: x.items.filter((_: any, c: number) => c !== ii) } : x)) } : s)))}><Trash2 /></Button></div>}
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">{it.dependencies?.map((dep: any, di: number) => <label key={di} className="flex items-center gap-1.5 text-xs text-muted"><Checkbox disabled={readOnly || templateMode} checked={dep.enabled} onCheckedChange={(v) => upd(si, ssi, ii, { dependencies: it.dependencies.map((x: any, k: number) => (k === di ? { ...x, enabled: !!v } : x)) })} />{dep.label}</label>)}
                            {!readOnly && <button className="text-xs text-brand hover:underline" onClick={() => { const label = prompt('Toggle label (e.g. "Tile selection")'); if (label) upd(si, ssi, ii, { dependencies: [...(it.dependencies ?? []), { label, enabled: false }] }); }}>+ toggle</button>}</div></div>
                        <div className="flex flex-wrap content-start gap-1.5">{value.statusOptions.map((o) => { const on = it.status?.includes(o); return <button key={o} disabled={readOnly || templateMode} onClick={() => upd(si, ssi, ii, { status: on ? it.status.filter((x: string) => x !== o) : [...(it.status ?? []), o] })} className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition-colors', on ? 'border-brand bg-brand text-brand-fg' : 'text-muted hover:bg-surface-2', (readOnly || templateMode) && 'cursor-default')}>{o}</button>; })}</div>
                        <Input className="h-8" disabled={readOnly || templateMode} placeholder="Remarks" value={it.remarks ?? ''} onChange={(e) => upd(si, ssi, ii, { remarks: e.target.value })} />
                      </div>
                    ))}
                    {!readOnly && <div className="px-4 py-2"><Button variant="ghost" size="sm" onClick={() => set(value.stages.map((s, a) => (a === si ? { ...s, subSections: s.subSections.map((x: any, b: number) => (b === ssi ? { ...x, items: [...x.items, { id: uid(), name: '', status: [], remarks: '', dependencies: [] }] } : x)) } : s)))}><Plus />Add item</Button></div>}
                  </div>
                ))}
                {!readOnly && <div className="px-4 py-2"><Button variant="ghost" size="sm" onClick={() => set(value.stages.map((s, a) => (a === si ? { ...s, subSections: [...s.subSections, { id: uid(), title: '', items: [] }] } : s)))}><Plus />Add section</Button></div>}
              </div>
            )}
          </section>
        );
      })}
      {!readOnly && <Button variant="outline" onClick={() => set([...value.stages, { id: uid(), title: 'NEW STAGE', subSections: [{ id: uid(), title: null, items: [] }] }])}><Plus />Add stage</Button>}
    </div>
  );
}
