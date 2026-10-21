import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getDay, startOfMonth } from 'date-fns';
import { CheckCircle2, Pause, Play, Square, Timer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { MonthNav } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Avatar, EmptyState, PageHeader, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { fmtDate, minutesLabel, toYmd } from '@/lib/format';
import { useNow } from '@/lib/hooks';
import { idOf, usePeople } from '@/lib/queries';
import { useToast } from '@/lib/toast';

const live = (e: any, now: number) => {
  let total = 0, open: number | null = null;
  for (const ev of e.events) {
    const t = new Date(ev.time).getTime();
    if (ev.type === 'start' || ev.type === 'resume') open = t;
    else if (open !== null) { total += t - open; open = null; }
  }
  if (open !== null) total += Math.min(now, open + 12 * 3600_000) - open;
  return Math.round(total / 1000);
};
const clock = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

function Heat({ year, month, data }: { year: number; month: number; data: Array<{ date: string; minutes: number }> }) {
  const by = new Map(data.map((d) => [d.date, d.minutes]));
  const days = new Date(year, month, 0).getDate();
  const lead = (getDay(startOfMonth(new Date(year, month - 1, 1))) + 6) % 7;
  const max = Math.max(60, ...data.map((d) => d.minutes));
  return (
    <div className="p-5">
      <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium uppercase text-muted">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: lead }).map((_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => { const date = `${year}-${String(month).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`; const m = by.get(date) ?? 0; const a = m ? 0.18 + 0.82 * Math.min(1, m / max) : 0; return (
          <div key={date} title={m ? `${fmtDate(date, 'd MMM')}: ${minutesLabel(m)}` : fmtDate(date, 'd MMM')} className="flex aspect-square items-center justify-center rounded-lg border text-xs tabular" style={m ? { background: `rgb(var(--brand) / ${a})`, color: a > 0.55 ? 'rgb(var(--brand-fg))' : undefined, borderColor: 'transparent' } : undefined}>{i + 1}</div>
        ); })}
      </div>
    </div>
  );
}

export default function TimePage() {
  const toast = useToast();
  const qc = useQueryClient();
  const now = useNow(1000);
  const d0 = new Date();
  const [ym, setYm] = useState({ y: d0.getFullYear(), m: d0.getMonth() + 1 });
  const [title, setTitle] = useState('');
  const [deliverable, setDeliverable] = useState('');
  const entries = useQuery({ queryKey: ['time', 'mine', ym], queryFn: () => api.get<any[]>('/time/mine', { year: ym.y, month: ym.m }), refetchInterval: 60_000 });
  const cal = useQuery({ queryKey: ['time', 'cal', ym], queryFn: () => api.get<any[]>('/time/calendar', { year: ym.y, month: ym.m }) });
  const work = useQuery({ queryKey: ['my-deliverables'], queryFn: () => api.get<any[]>('/deliverables/mine').catch(() => []) });
  const done = () => { qc.invalidateQueries({ queryKey: ['time'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); };
  const start = useMutation({ mutationFn: () => api.post('/time/timers', { title: title.trim() || work.data?.find((w) => idOf(w) === deliverable)?.name, deliverableId: deliverable || undefined }), onSuccess: () => { setTitle(''); done(); }, onError: (e) => toast.error(e) });
  const act = useMutation({ mutationFn: ({ id, a }: { id: string; a: string }) => api.post(`/time/timers/${id}/${a}`), onSuccess: done, onError: (e) => toast.error(e) });
  const active = entries.data?.find((e) => e.status === 'active');
  const grouped = useMemo(() => { const m = new Map<string, any[]>(); for (const e of entries.data ?? []) m.set(e.date, [...(m.get(e.date) ?? []), e]); return [...m].sort((a, b) => b[0].localeCompare(a[0])); }, [entries.data]);
  const total = (entries.data ?? []).reduce((a, e) => a + (e.status === 'active' ? live(e, now) / 60 : e.minutes), 0);
  return (
    <>
      <PageHeader title="Time tracker" description="Start a timer on what you're working on. One runs at a time; starting another parks the first." actions={<MonthNav year={ym.y} month={ym.m} onChange={(y, m) => setYm({ y, m })} />} />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            {active ? (
              <div className="flex flex-wrap items-center gap-5 bg-gradient-to-r from-brand-soft to-surface p-6">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-brand-fg"><Timer className="h-7 w-7" /></div>
                <div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase tracking-wider text-brand-strong">Running</p><p className="truncate text-lg font-semibold">{active.title}</p>{active.deliverableName && <p className="truncate text-sm text-muted">{active.projectName} · {active.deliverableName}</p>}</div>
                <p className="text-4xl font-semibold tabular tracking-tight">{clock(live(active, now))}</p>
                <div className="flex gap-2"><Button variant="outline" onClick={() => act.mutate({ id: active.id, a: 'hold' })}><Pause />Hold</Button><Button onClick={() => act.mutate({ id: active.id, a: 'complete' })}><Square />Complete</Button></div>
              </div>
            ) : (
              <form className="flex flex-wrap items-end gap-3 p-5" onSubmit={(e) => { e.preventDefault(); if (title.trim() || deliverable) start.mutate(); }}>
                <div className="min-w-[14rem] flex-1"><p className="mb-1.5 text-[13px] font-medium">What are you working on?</p><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Describe the task…" /></div>
                <div className="w-64"><p className="mb-1.5 text-[13px] font-medium">Deliverable <span className="font-normal text-muted">(optional)</span></p><Combobox clearable value={deliverable} onChange={setDeliverable} options={(work.data ?? []).map((w) => ({ value: idOf(w), label: w.name, hint: w.project?.name }))} placeholder="Not linked" /></div>
                <Button type="submit" size="lg" loading={start.isPending} disabled={!title.trim() && !deliverable}><Play />Start timer</Button>
              </form>
            )}
          </Card>
          <div className="flex items-center justify-between"><h2 className="font-semibold">This month</h2><Badge tone="brand">{minutesLabel(Math.round(total))} tracked</Badge></div>
          {entries.isLoading ? <Skeleton className="h-48" /> : !grouped.length ? <Card><EmptyState icon={Timer} title="No time tracked this month" description="Start a timer above to begin." /></Card> : grouped.map(([date, list]) => (
            <Card key={date} className="overflow-hidden"><div className="flex items-center justify-between border-b bg-surface-2/60 px-5 py-2.5 text-sm"><span className="font-semibold">{fmtDate(date, 'EEEE, d MMM')}</span><span className="tabular text-muted">{minutesLabel(Math.round(list.reduce((a: number, e: any) => a + (e.status === 'active' ? live(e, now) / 60 : e.minutes), 0)))}</span></div>
              <ul className="divide-y">{list.map((e: any) => (
                <li key={e.id} className="flex items-center gap-4 px-5 py-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{e.title}</p>{e.deliverableName && <p className="truncate text-xs text-muted">{e.projectName} · {e.deliverableName}</p>}</div><StatusBadge status={e.status} /><span className="w-20 text-right text-sm tabular">{e.status === 'active' ? clock(live(e, now)) : minutesLabel(e.minutes)}</span>
                  {e.status === 'held' && <Button size="sm" variant="outline" onClick={() => act.mutate({ id: e.id, a: 'resume' })}><Play />Resume</Button>}{e.status !== 'completed' && e.status === 'held' && <Button size="icon-sm" variant="ghost" aria-label="Complete" onClick={() => act.mutate({ id: e.id, a: 'complete' })}><CheckCircle2 /></Button>}</li>
              ))}</ul></Card>
          ))}
        </div>
        <Card className="h-fit"><CardHeader title="Month at a glance" />{cal.isLoading ? <Skeleton className="m-5 h-48" /> : <Heat year={ym.y} month={ym.m} data={cal.data ?? []} />}</Card>
      </div>
      <span hidden>{String(cn)}{String(toYmd)}</span>
    </>
  );
}

export function TeamTime() {
  const d0 = new Date();
  const [ym, setYm] = useState({ y: d0.getFullYear(), m: d0.getMonth() + 1 });
  const [user, setUser] = useState('');
  const { options } = usePeople();
  const { data, isLoading } = useQuery({ queryKey: ['time', 'team', ym, user], queryFn: () => api.get('/time/team', { year: ym.y, month: ym.m, userId: user }) });
  return (
    <>
      <PageHeader title="Team timesheets" description="Tracked time per person for the month." actions={<><div className="w-56"><Combobox clearable value={user} onChange={setUser} options={options} placeholder="Everyone" /></div><MonthNav year={ym.y} month={ym.m} onChange={(y, m) => setYm({ y, m })} /></>} />
      {isLoading ? <Skeleton className="h-64" /> : !data?.summary.length ? <Card><EmptyState icon={Timer} title="No time tracked" /></Card> : (
        <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
          <Card className="divide-y overflow-hidden">{data.summary.map((s: any) => <div key={s.userId} className="flex items-center gap-3 px-4 py-3"><Avatar name={s.name} size={34} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{s.name}</p><p className="text-xs text-muted">{s.entries} entries</p></div><div className="text-right"><p className="text-sm font-semibold tabular">{minutesLabel(s.minutes)}</p>{s.cost > 0 && <p className="text-xs text-muted">{s.cost.toLocaleString()}</p>}</div></div>)}</Card>
          <Card className="overflow-hidden"><table className="w-full text-sm"><thead className="bg-surface-2/70 text-xs uppercase tracking-wide text-muted"><tr><th className="px-4 py-2.5 text-left">Person</th><th className="px-4 py-2.5 text-left">Task</th><th className="px-4 py-2.5 text-left">Date</th><th className="px-4 py-2.5 text-right">Time</th></tr></thead>
            <tbody>{data.entries.map((e: any) => <tr key={e.id} className="border-t"><td className="px-4 py-2.5 font-medium">{e.userName}</td><td className="px-4 py-2.5"><span className="block max-w-xs truncate">{e.title}</span>{e.deliverableName && <span className="text-xs text-muted">{e.deliverableName}</span>}</td><td className="px-4 py-2.5 text-muted">{fmtDate(e.date, 'd MMM')}</td><td className="px-4 py-2.5 text-right tabular">{minutesLabel(e.minutes)}</td></tr>)}</tbody></table></Card>
        </div>
      )}
      <span hidden>{String(Select)}</span>
    </>
  );
}
