import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getDay, startOfMonth } from 'date-fns';
import { CalendarClock, MapPin, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { MonthNav } from '@/components/ui/date-picker';
import { Sheet } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Avatar, PageHeader, Skeleton, Stat } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { fmtDate, hm12, minutesLabel, toYmd } from '@/lib/format';
import { usePeople } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { ReportsToNote, useManager } from '@/components/ReportsTo';
import CheckInCard from './CheckInCard';
import { DAY_STATUS, LEGEND } from './status';

function DaySheet({ day, userId, onClose, canAdjust, isMe, canRequest }: { day: any | null; userId: string; onClose: () => void; canAdjust: boolean; isMe: boolean; canRequest: boolean }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [mode, setMode] = useState<'view' | 'reg' | 'punch' | 'deduct'>('view');
  const { ok: hasManager } = useManager();
  const [f, setF] = useState<any>({ type: 'in', inTime: '09:30', outTime: '18:30', reason: '', time: '09:30', fraction: '0.5' });
  useEffect(() => { setMode('view'); }, [day?.date]);
  const punches = useQuery({ queryKey: ['punches', userId, day?.date], queryFn: () => api.get<any[]>('/attendance/punches', { userId, date: day.date }), enabled: !!day });
  const done = () => { qc.invalidateQueries({ queryKey: ['attendance'] }); qc.invalidateQueries({ queryKey: ['punches'] }); qc.invalidateQueries({ queryKey: ['regs'] }); setMode('view'); };
  const reg = useMutation({ mutationFn: () => api.post('/attendance/regularisations', { date: day.date, type: f.type, inTime: f.type !== 'out' ? f.inTime : undefined, outTime: f.type !== 'in' ? f.outTime : undefined, reason: f.reason }), onSuccess: () => { toast.success('Request sent to the person you report to'); done(); }, onError: (e) => toast.error(e) });
  const punch = useMutation({ mutationFn: () => api.post('/attendance/punches', { userId, date: day.date, time: f.time, note: f.reason || undefined }), onSuccess: () => { toast.success('Punch added'); done(); }, onError: (e) => toast.error(e) });
  const ded = useMutation({ mutationFn: () => api.post('/attendance/deductions', { userId, date: day.date, fraction: +f.fraction, reason: f.reason }), onSuccess: () => { toast.success('Deduction recorded'); done(); }, onError: (e) => toast.error(e) });
  const delPunch = useMutation({ mutationFn: (id: string) => api.del(`/attendance/punches/${id}`), onSuccess: done, onError: (e) => toast.error(e) });
  if (!day) return null;
  const st = DAY_STATUS[day.status];
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={fmtDate(day.date, 'EEEE, d MMMM yyyy')} description={st?.label} width="max-w-md">
      <div className="space-y-6 p-5">
        <div className="grid grid-cols-3 gap-3 text-center">
          {[['In', hm12(day.firstIn)], ['Out', hm12(day.lastOut)], ['Worked', day.workedMinutes ? minutesLabel(day.workedMinutes) : '—']].map(([k, v]) => <div key={k} className="rounded-xl bg-surface-2 p-3"><p className="text-xs text-muted">{k}</p><p className="mt-0.5 text-sm font-semibold tabular">{v}</p></div>)}
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge status={day.status} label={st?.label} />
          {day.holiday && <Badge tone="brand">{day.holiday}</Badge>}
          {day.leave && <Badge tone="brand">{day.leave.name ?? 'Leave'}{day.leave.approved ? '' : ' (pending)'}</Badge>}
          {day.absentFraction > 0 && <Badge tone="bad">−{day.absentFraction} day</Badge>}
          {day.excused?.in && <Badge tone="info">Arrival regularised</Badge>}{day.excused?.out && <Badge tone="info">Departure regularised</Badge>}
          {day.shortfallMinutes > 0 && <Badge tone="warn">{minutesLabel(day.shortfallMinutes)} short</Badge>}
        </div>
        {day.deductionReason && <p className="rounded-lg border border-bad/30 bg-bad-soft/50 p-3 text-sm text-bad">Deduction: {day.deductionReason}</p>}

        <div>
          <p className="mb-2 text-sm font-semibold">Punches</p>
          {punches.isLoading ? <Skeleton className="h-16" /> : !punches.data?.length ? <p className="text-sm text-muted">No punches recorded.</p> : (
            <ul className="divide-y rounded-xl border">
              {punches.data.map((p: any) => (
                <li key={p._id ?? p.id} className={`flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm ${p.rejected ? 'bg-warn-soft/40' : ''}`}>
                  <span className={`tabular w-16 font-medium ${p.rejected ? 'text-muted line-through' : ''}`}>{hm12(`${String(Math.floor(p.minutes / 60)).padStart(2, '0')}:${String(p.minutes % 60).padStart(2, '0')}`)}</span>
                  <Badge tone="outline">{p.source}</Badge>
                  <span className="min-w-0 flex-1 truncate text-xs text-muted">{p.geo?.siteName ? <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{p.geo.siteName} · {p.geo.distanceMeters} m</span> : p.deviceSerial ?? p.note ?? ''}</span>
                  {canAdjust && p.source !== 'device' && <Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => delPunch.mutate(p._id ?? p.id)} aria-label="Delete punch"><Trash2 /></Button>}
                  {p.rejected && <p className="w-full pl-[4.75rem] text-xs text-warn">Not counted: {p.rejected}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>

        {mode === 'view' && (
          <div className="flex flex-wrap gap-2">
            {isMe && canRequest && !['holiday', 'weekly_off', 'upcoming', 'na'].includes(day.status) && <Button variant="outline" onClick={() => setMode('reg')}><CalendarClock />Request regularisation</Button>}
            {canAdjust && <Button variant="outline" onClick={() => setMode('punch')}><Plus />Add punch</Button>}
            {canAdjust && day.isWorkingDay && <Button variant="outline" onClick={() => setMode('deduct')}>Deduct</Button>}
          </div>
        )}
        {mode === 'reg' && (
          <div className="space-y-4 rounded-xl border bg-surface-2/40 p-4">
            <p className="text-sm font-semibold">Regularise this day</p>
            <ReportsToNote what="a regularisation request" />
            <Field label="What should be excused?"><Select value={f.type} onChange={(v) => setF({ ...f, type: v })} options={[{ value: 'in', label: 'Late arrival / missed in-punch' }, { value: 'out', label: 'Early exit / missed out-punch' }, { value: 'both', label: 'Both' }]} /></Field>
            <div className="grid grid-cols-2 gap-3">{f.type !== 'out' && <Field label="Actual arrival"><Input type="time" value={f.inTime} onChange={(e) => setF({ ...f, inTime: e.target.value })} /></Field>}{f.type !== 'in' && <Field label="Actual departure"><Input type="time" value={f.outTime} onChange={(e) => setF({ ...f, outTime: e.target.value })} /></Field>}</div>
            <Field label="Reason" required><Textarea rows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Device was offline at the gate" /></Field>
            <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setMode('view')}>Cancel</Button><Button loading={reg.isPending} disabled={!f.reason.trim() || !hasManager} onClick={() => reg.mutate()}>Send request</Button></div>
          </div>
        )}
        {mode === 'punch' && (
          <div className="space-y-4 rounded-xl border bg-surface-2/40 p-4">
            <p className="text-sm font-semibold">Add a manual punch</p>
            <Field label="Time"><Input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
            <Field label="Note"><Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Why is this being added?" /></Field>
            <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setMode('view')}>Cancel</Button><Button loading={punch.isPending} onClick={() => punch.mutate()}>Add punch</Button></div>
          </div>
        )}
        {mode === 'deduct' && (
          <div className="space-y-4 rounded-xl border bg-surface-2/40 p-4">
            <p className="text-sm font-semibold">Manual deduction</p>
            <Field label="Fraction of a day"><Select value={f.fraction} onChange={(v) => setF({ ...f, fraction: v })} options={[{ value: '0.25', label: '¼ day' }, { value: '0.5', label: '½ day' }, { value: '0.75', label: '¾ day' }, { value: '1', label: 'Full day' }]} /></Field>
            <Field label="Reason" required><Textarea rows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
            <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setMode('view')}>Cancel</Button><Button variant="destructive" loading={ded.isPending} disabled={!f.reason.trim()} onClick={() => ded.mutate()}>Apply deduction</Button></div>
          </div>
        )}
      </div>
    </Sheet>
  );
}

export default function MyAttendance() {
  const { me, can } = useAuth();
  const [sp, setSp] = useSearchParams();
  const now = new Date();
  const year = +(sp.get('year') ?? now.getFullYear());
  const month = +(sp.get('month') ?? now.getMonth() + 1);
  const userId = sp.get('user') ?? me!.user.id;
  const isMe = userId === me!.user.id;
  const { options } = usePeople();
  const [selDay, setSelDay] = useState<any | null>(null);
  const canOthers = can('attendance.team', 'attendance.view_all');
  const { data, isLoading } = useQuery({ queryKey: ['attendance', 'month', userId, year, month], queryFn: () => api.get(isMe ? '/attendance/me' : `/attendance/users/${userId}`, { year, month }) });
  const setParams = (p: Record<string, string>) => setSp({ ...Object.fromEntries(sp), ...p });
  const s = data?.summary;

  const first = startOfMonth(new Date(year, month - 1, 1));
  const lead = (getDay(first) + 6) % 7; // Monday-first
  const cells: Array<any | null> = [...Array(lead).fill(null), ...(data?.days ?? [])];
  const today = toYmd(new Date());
  const todayAttendance = data?.days.find((d: any) => d.date === today);

  return (
    <>
      <PageHeader title={isMe ? 'My attendance' : data?.user?.name ?? 'Attendance'} description={data ? `${data.shift?.name ?? ''} · times in ${data.timezone}` : undefined}
        actions={<>{canOthers && <div className="w-56"><Combobox clearable value={isMe ? '' : userId} onChange={(v) => setParams({ user: v || me!.user.id })} options={options} placeholder="View someone else…" /></div>}<MonthNav year={year} month={month} onChange={(y, m) => setParams({ year: String(y), month: String(m) })} /></>} />
      {isMe && todayAttendance && can('attendance.checkin') && (
        <div className="mb-6"><CheckInCard summary={{ status: todayAttendance.status, in: todayAttendance.firstIn, out: todayAttendance.lastOut, summary: s }} /></div>
      )}
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Present" value={s?.presentDays ?? '–'} hint={`of ${s?.workingDays ?? 0} working days`} tone="ok" />
            <Stat label="Absent" value={s?.absentDays ?? '–'} hint="days deducted" tone={s?.absentDays ? 'bad' : 'info'} />
            <Stat label="Leave" value={(s?.paidLeaveDays ?? 0) + (s?.unpaidLeaveDays ?? 0)} hint={s?.unpaidLeaveDays ? `${s.unpaidLeaveDays} unpaid` : 'All paid'} tone="brand" />
            <Stat label="Grace used" value={s?.graceUsed ?? '–'} hint="minor lateness forgiven" tone="info" />
          </div>
          <Card>
            <div className="grid grid-cols-7 border-b bg-surface-2/60 text-center text-[11px] font-semibold uppercase tracking-wider text-muted">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-2.5">{d}</div>)}</div>
            <div className="grid grid-cols-7 gap-px bg-border">
              {isLoading ? Array.from({ length: 35 }).map((_, i) => <div key={i} className="min-h-[5.25rem] bg-surface p-2"><Skeleton className="h-4 w-6" /></div>) : cells.map((d, i) => {
                if (!d) return <div key={`b${i}`} className="min-h-[5.25rem] bg-surface-2/40" />;
                const regularised = (d.excused?.in || d.excused?.out) && ['present', 'grace'].includes(d.status);
                const st = DAY_STATUS[regularised ? 'regularised' : d.status] ?? DAY_STATUS.na;
                const dayNum = +d.date.slice(8);
                return (
                  <button key={d.date} onClick={() => setSelDay(d)} className={cn('group relative flex min-h-[5.75rem] flex-col items-stretch overflow-hidden p-2 pl-3 text-left transition hover:brightness-95 dark:hover:brightness-125', st.fill, d.date === today && 'ring-2 ring-inset ring-brand')}>
                    {/* the status colour runs down the whole left edge, so the month reads at a glance */}
                    <span className={cn('absolute inset-y-0 left-0 w-1', st.dot)} />
                    <span className="flex items-center justify-between gap-1"><span className={cn('text-sm font-semibold tabular', d.date === today && 'text-brand')}>{dayNum}</span>{st.code && <span className={cn('flex h-5 min-w-5 items-center justify-center rounded px-1 text-[10px] font-bold', st.cell, st.text)}>{st.code}</span>}</span>
                    {!['upcoming', 'na'].includes(d.status) && <span className={cn('mt-0.5 truncate text-[11px] font-semibold', st.text)}>{st.label}</span>}
                    {(d.firstIn || d.lastOut) && <span className="mt-auto pt-1.5 text-[10.5px] leading-snug text-fg/80 tabular"><span className="block whitespace-nowrap">In {d.firstIn ? hm12(d.firstIn) : '—'}</span><span className="block whitespace-nowrap">Out {d.lastOut ? hm12(d.lastOut) : '—'}</span></span>}
                    {d.holiday && <span className="mt-auto truncate pt-1 text-[10px] font-medium text-violet-600 dark:text-violet-300">{d.holiday}</span>}
                    {!d.holiday && d.leave && <span className="mt-auto truncate pt-1 text-[10px] font-medium text-brand-strong">{d.leave.name}</span>}
                    {d.absentFraction > 0 && d.status !== 'leave' && <span className="absolute bottom-1.5 right-2 text-[10px] font-semibold text-bad">−{d.absentFraction}</span>}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 border-t p-4">{[...LEGEND, 'regularised' as const].map((k) => <span key={k} className="flex items-center gap-2 text-xs text-muted"><span className={cn('relative flex h-5 w-6 items-center justify-center overflow-hidden rounded pl-1 text-[10px] font-bold', DAY_STATUS[k].fill, DAY_STATUS[k].text)}><span className={cn('absolute inset-y-0 left-0 w-1', DAY_STATUS[k].dot)} />{DAY_STATUS[k].code}</span>{DAY_STATUS[k].label}</span>)}</div>
          </Card>
        </div>
        <div className="space-y-6">
          {data && (
            <Card><CardHeader title="Month summary" /><CardBody className="space-y-2.5 text-sm">
              {[['Working days', s.workingDays], ['Present', s.presentDays], ['Absent (deducted)', s.absentDays], ['Paid leave', s.paidLeaveDays], ['Unpaid leave', s.unpaidLeaveDays], ['Holidays', s.holidays], ['Weekly offs', s.weeklyOffs], ['Late days', s.lateDays], ['Missing punches', s.missingPunchDays], ...(s.extraHours ? [['Extra hours (approved)', `${s.extraHours}h = ${s.extraDays} days`]] : [])].map(([k, v]) => <div key={k as string} className="flex justify-between"><span className="text-muted">{k}</span><span className="tabular font-medium">{v}</span></div>)}
              <div className="mt-1 flex justify-between border-t pt-3 font-semibold"><span>Payable days</span><span className="tabular">{s.payableDays}</span></div>
            </CardBody></Card>
          )}
          {!isMe && data?.user && <Card className="flex items-center gap-3 p-4"><Avatar name={data.user.name} /><div className="min-w-0"><p className="truncate text-sm font-semibold">{data.user.name}</p><p className="truncate text-xs text-muted">{data.user.email}{data.user.biometricId ? ` · PIN ${data.user.biometricId}` : ''}</p></div></Card>}
        </div>
      </div>
      <DaySheet day={selDay} userId={userId} onClose={() => setSelDay(null)} canAdjust={can('attendance.adjust')} isMe={isMe} canRequest={can('attendance.self')} />
    </>
  );
}
