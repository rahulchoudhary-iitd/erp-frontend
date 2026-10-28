import { ChevronDown, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/misc';
import { cn } from '@/lib/cn';

export interface TrackerData { statusOptions: string[]; stages: any[] }
const uid = () => Math.random().toString(36).slice(2, 10);

/** The stages a row goes through: its own list, or the tracker's list when it has none. */
export const phasesOf = (it: any, catalog: string[]): string[] => (it.phases?.length ? it.phases : catalog);

/** An item is complete when every one of its stages is (a counted row per stage, a selection once its toggles are all selected). */
export const itemDone = (it: any, catalog: string[]) => {
  const ph = phasesOf(it, catalog);
  return ph.length > 0 && ph.every((p) => it.status?.includes(p));
};

/** Hierarchical tracker: stages → sections → items. Each item has its own stages, selection toggles, client dates, an optional count and remarks. */
export default function TrackerEditor({ value, onChange, readOnly, templateMode }: { value: TrackerData; onChange: (v: TrackerData) => void; readOnly?: boolean; templateMode?: boolean }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [newOpt, setNewOpt] = useState('');
  const cat = value.statusOptions;
  const set = (stages: any[]) => onChange({ ...value, stages });
  const mapStage = (si: number, f: (s: any) => any) => set(value.stages.map((s, a) => (a === si ? f(s) : s)));
  const mapSection = (si: number, ssi: number, f: (x: any) => any) => mapStage(si, (s) => ({ ...s, subSections: s.subSections.map((x: any, b: number) => (b === ssi ? f(x) : x)) }));
  const upd = (si: number, ssi: number, ii: number, p: any) => mapSection(si, ssi, (x) => ({ ...x, items: x.items.map((it: any, c: number) => (c === ii ? { ...it, ...p } : it)) }));
  const total = value.stages.flatMap((s) => s.subSections.flatMap((x: any) => x.items));
  const done = total.filter((i: any) => itemDone(i, cat)).length;
  const editStructure = !readOnly && !!templateMode;
  const editProgress = !readOnly && !templateMode;
  const addOpt = () => { const o = newOpt.trim(); if (o && !cat.includes(o)) onChange({ ...value, statusOptions: [...cat, o] }); setNewOpt(''); };
  const dropOpt = (o: string) => onChange({ ...value, statusOptions: cat.filter((x) => x !== o), stages: value.stages.map((s) => ({ ...s, subSections: s.subSections.map((x: any) => ({ ...x, items: x.items.map((it: any) => ({ ...it, phases: (it.phases ?? []).filter((p: string) => p !== o), status: (it.status ?? []).filter((p: string) => p !== o) })) })) })) });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-surface-2/40 p-3">
        <span className="text-sm font-medium" title="All the stages a row can go through. Each row picks its own from this list.">Stages</span>
        {cat.map((o) => <span key={o} className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand-strong">{o}{editStructure && <button aria-label={`Remove ${o}`} onClick={() => dropOpt(o)}><X className="h-3 w-3" /></button>}</span>)}
        {editStructure && <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); addOpt(); }}><Input className="h-7 w-40" placeholder="New stage name" value={newOpt} onChange={(e) => setNewOpt(e.target.value)} /><Button type="submit" size="sm" variant="outline"><Plus />Add</Button></form>}
        {!templateMode && total.length > 0 && <span className="ml-auto text-xs text-muted">{done} of {total.length} items fully complete</span>}
      </div>
      {value.stages.map((st, si) => {
        const closed = open[st.id] === false;
        return (
          <section key={st.id} className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b bg-surface-2/60 px-4 py-2.5">
              <button onClick={() => setOpen({ ...open, [st.id]: closed })} className="text-muted">{closed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button>
              {!editStructure ? <h4 className="flex-1 text-sm font-semibold uppercase tracking-wide">{st.code && <span className="mr-2 text-muted">{st.code}</span>}{st.title}</h4> : <><Input className="h-8 w-16 border-transparent bg-transparent text-center shadow-none hover:border-border" placeholder="No." value={st.code ?? ''} onChange={(e) => mapStage(si, (s) => ({ ...s, code: e.target.value || null }))} /><Input className="h-8 flex-1 border-transparent bg-transparent font-semibold uppercase tracking-wide shadow-none hover:border-border" value={st.title} onChange={(e) => mapStage(si, (s) => ({ ...s, title: e.target.value }))} /></>}
              {editStructure && <Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => set(value.stages.filter((_, a) => a !== si))}><Trash2 /></Button>}
            </div>
            {!closed && (
              <div className="divide-y">
                {st.subSections.map((ss: any, ssi: number) => (
                  <div key={ss.id}>
                    {(ss.title !== null || editStructure) && (
                      <div className="flex items-center gap-2 bg-surface-2/30 px-4 py-1.5">
                        {!editStructure ? <span className="text-xs font-semibold text-muted">{ss.code && <span className="mr-2">{ss.code}</span>}{ss.title}</span> : <><Input className="h-7 w-14 border-transparent bg-transparent text-center text-xs shadow-none hover:border-border" placeholder="No." value={ss.code ?? ''} onChange={(e) => mapSection(si, ssi, (x) => ({ ...x, code: e.target.value || null }))} /><Input className="h-7 border-transparent bg-transparent text-xs font-semibold text-muted shadow-none hover:border-border" placeholder="Section title (optional)" value={ss.title ?? ''} onChange={(e) => mapSection(si, ssi, (x) => ({ ...x, title: e.target.value || null }))} /></>}
                      </div>
                    )}
                    {ss.items.map((it: any, ii: number) => {
                      const ph = phasesOf(it, cat);
                      const enabledDeps = (it.dependencies ?? []).filter((d: any) => d.enabled);
                      const selDone = enabledDeps.filter((d: any) => d.done).length;
                      const counted = !!it.quantity;
                      const setDep = (di: number, p: any) => upd(si, ssi, ii, { dependencies: it.dependencies.map((x: any, k: number) => (k === di ? { ...x, ...p, ...(p.enabled === false ? { done: false } : {}) } : x)) });
                      const setCount = (p: string, n: number) => upd(si, ssi, ii, { counts: { ...(it.counts ?? {}), [p]: Math.max(0, Math.min(n || 0, it.quantity?.total ?? 0)) } });
                      return (
                        <div key={it.id} className="grid gap-3 px-4 py-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.5fr)_minmax(0,1.1fr)]">
                          {/* the row's name, its selection toggles, and whether the client has to approve it */}
                          <div className="min-w-0 space-y-2">
                            {!editStructure ? <p className="text-sm font-medium">{it.name}</p> : (
                              <div className="flex gap-2">
                                <Input className="h-8" value={it.name} placeholder="Item" onChange={(e) => upd(si, ssi, ii, { name: e.target.value })} />
                                <Button variant="ghost" size="icon-sm" className="shrink-0 text-bad" aria-label="Remove item" onClick={() => mapSection(si, ssi, (x) => ({ ...x, items: x.items.filter((_: any, c: number) => c !== ii) }))}><Trash2 /></Button>
                              </div>
                            )}
                            {(it.dependencies?.length > 0 || editStructure) && (
                              <div className="space-y-1">
                                {it.dependencies?.map((dep: any, di: number) => (
                                  <div key={di} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                    <label className="flex items-center gap-1.5 text-muted" title="Needed on this project"><Checkbox disabled={readOnly} checked={dep.enabled} onCheckedChange={(v) => setDep(di, { enabled: !!v })} />{dep.label}</label>
                                    {editProgress && dep.enabled && <label className="flex items-center gap-1.5 text-ok" title="Selection finalised"><Checkbox checked={!!dep.done} onCheckedChange={(v) => setDep(di, { done: !!v })} />selected</label>}
                                    {readOnly && dep.enabled && <span className={dep.done ? 'text-ok' : 'text-warn'}>{dep.done ? 'selected' : 'to select'}</span>}
                                    {editStructure && <button className="text-bad" aria-label={`Remove ${dep.label}`} onClick={() => upd(si, ssi, ii, { dependencies: it.dependencies.filter((_: any, k: number) => k !== di) })}><X className="h-3 w-3" /></button>}
                                  </div>
                                ))}
                                {enabledDeps.length > 0 && <p className="text-xs text-muted">Selected {selDone} of {enabledDeps.length}</p>}
                                {editStructure && <button className="text-xs text-brand hover:underline" onClick={() => { const label = prompt('Selection toggle (e.g. "Tile/Marble")'); if (label?.trim()) upd(si, ssi, ii, { dependencies: [...(it.dependencies ?? []), { label: label.trim(), enabled: false, done: false }] }); }}>+ toggle</button>}
                              </div>
                            )}
                            {editStructure && <label className="flex items-center gap-1.5 text-xs text-muted"><Checkbox checked={!!it.clientNeeded} onCheckedChange={(v) => upd(si, ssi, ii, { clientNeeded: !!v })} />Client approval needed</label>}
                            {!editStructure && it.clientNeeded && <p className="text-xs text-muted">Client approval needed</p>}
                          </div>
                          {/* the row's own stages; a counted row shows done / total per stage */}
                          <div className="space-y-2">
                            {editStructure && (
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="text-muted">Stages</span>
                                {ph.map((p) => <span key={p} className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-0.5 font-medium text-brand-strong">{p}<button aria-label={`Remove ${p}`} onClick={() => upd(si, ssi, ii, { phases: ph.filter((x) => x !== p) })}><X className="h-3 w-3" /></button></span>)}
                                <select className="h-7 rounded-md border bg-surface px-1.5 text-xs" value="" onChange={(e) => e.target.value && upd(si, ssi, ii, { phases: [...ph, e.target.value] })}><option value="">+ stage</option>{cat.filter((o) => !ph.includes(o)).map((o) => <option key={o} value={o}>{o}</option>)}</select>
                              </div>
                            )}
                            {editStructure && (
                              <label className="flex flex-wrap items-center gap-2 text-xs text-muted"><Checkbox checked={counted} onCheckedChange={(v) => upd(si, ssi, ii, v ? { quantity: { label: 'views', total: null }, counts: {} } : { quantity: undefined, counts: undefined })} />Count units (e.g. 3D views){counted && <Input className="h-7 w-24" value={it.quantity.label} onChange={(e) => upd(si, ssi, ii, { quantity: { ...it.quantity, label: e.target.value } })} />}</label>
                            )}
                            {counted && !templateMode && (
                              <label className="flex items-center gap-2 text-xs text-muted">Number of {it.quantity.label}<Input type="number" min="0" className="h-7 w-20" disabled={readOnly} value={it.quantity.total ?? ''} onChange={(e) => upd(si, ssi, ii, { quantity: { ...it.quantity, total: e.target.value === '' ? null : Math.max(0, Math.floor(+e.target.value)) } })} /></label>
                            )}
                            {!templateMode && (
                              <div className="flex flex-wrap content-start gap-1.5">
                                {ph.map((p) => {
                                  const on = it.status?.includes(p);
                                  const selection = p === 'Selection' && it.dependencies?.length > 0;
                                  if (counted) return <span key={p} className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium', on ? 'border-brand bg-brand text-brand-fg' : 'text-muted')}>{p}<span className="tabular">{(it.counts?.[p] ?? 0)}{it.quantity.total ? `/${it.quantity.total}` : ''}</span>{editProgress && !!it.quantity.total && <input type="number" min="0" max={it.quantity.total} aria-label={`${p} ${it.quantity.label} done`} className="h-5 w-12 rounded border bg-surface px-1 text-xs text-fg" value={it.counts?.[p] ?? 0} onChange={(e) => setCount(p, Math.floor(+e.target.value))} />}</span>;
                                  // selection has no tick of its own: it is complete once every needed toggle is selected
                                  if (selection) return <span key={p} title="Follows its selection toggles" className={cn('rounded-full border px-2.5 py-1 text-xs font-medium', on ? 'border-brand bg-brand text-brand-fg' : 'text-muted')}>{p}{enabledDeps.length > 0 && ` ${selDone}/${enabledDeps.length}`}</span>;
                                  return <button key={p} disabled={readOnly} onClick={() => upd(si, ssi, ii, { status: on ? it.status.filter((x: string) => x !== p) : [...(it.status ?? []), p] })} className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition-colors', on ? 'border-brand bg-brand text-brand-fg' : 'text-muted hover:bg-surface-2', readOnly && 'cursor-default')}>{p}</button>;
                                })}
                              </div>
                            )}
                          </div>
                          {/* client side dates and remarks */}
                          <div className="space-y-2">
                            {it.clientNeeded && !templateMode && (
                              <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                                <label>Shared<Input type="date" className="h-8" disabled={readOnly} value={it.sharedDate ?? ''} onChange={(e) => upd(si, ssi, ii, { sharedDate: e.target.value || null })} /></label>
                                <label>Approved<Input type="date" className="h-8" disabled={readOnly} min={it.sharedDate ?? undefined} value={it.approvalDate ?? ''} onChange={(e) => upd(si, ssi, ii, { approvalDate: e.target.value || null })} /></label>
                              </div>
                            )}
                            <Input className="h-8" disabled={readOnly || templateMode} placeholder="Remarks" value={it.remarks ?? ''} onChange={(e) => upd(si, ssi, ii, { remarks: e.target.value })} />
                          </div>
                        </div>
                      );
                    })}
                    {editStructure && <div className="px-4 py-2"><Button variant="ghost" size="sm" onClick={() => mapSection(si, ssi, (x) => ({ ...x, items: [...x.items, { id: uid(), name: '', phases: [], status: [], remarks: '', dependencies: [], clientNeeded: false, sharedDate: null, approvalDate: null }] }))}><Plus />Add item</Button></div>}
                  </div>
                ))}
                {editStructure && <div className="px-4 py-2"><Button variant="ghost" size="sm" onClick={() => mapStage(si, (s) => ({ ...s, subSections: [...s.subSections, { id: uid(), title: '', code: null, items: [] }] }))}><Plus />Add section</Button></div>}
              </div>
            )}
          </section>
        );
      })}
      {editStructure && <Button variant="outline" onClick={() => set([...value.stages, { id: uid(), title: 'NEW STAGE', code: null, subSections: [{ id: uid(), title: null, code: null, items: [] }] }])}><Plus />Add stage</Button>}
    </div>
  );
}
