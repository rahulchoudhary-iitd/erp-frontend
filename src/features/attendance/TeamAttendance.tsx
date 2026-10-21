import { useQuery } from '@tanstack/react-query';
import { Download, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { MonthNav } from '@/components/ui/date-picker';
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger, Tabs, TabsContent, TabsList, TabsTrigger, Tooltip } from '@/components/ui/menus';
import { Input } from '@/components/ui/input';
import { Avatar, EmptyState, PageHeader, Skeleton, Stat } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { hm12 } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { useDepartments } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { DAY_STATUS, LEGEND } from './status';

function TodayBoard({ dept }: { dept: string }) {
  const nav = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ['attendance', 'today', dept], queryFn: () => api.get('/attendance/today', { departmentId: dept }), refetchInterval: 60_000 });
  const c = data?.counts ?? {};
  const present = (c.present ?? 0) + (c.grace ?? 0) + (c.working ?? 0) + (c.short ?? 0);
  const order = ['absent', 'missing_punch', 'working', 'present', 'grace', 'short', 'leave', 'holiday', 'weekly_off', 'na'];
  const rows = [...(data?.rows ?? [])].sort((a: any, b: any) => order.indexOf(a.status) - order.indexOf(b.status) || a.name.localeCompare(b.name));
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Present" value={isLoading ? '–' : present} icon={Users} tone="ok" /><Stat label="Absent" value={c.absent ?? 0} tone="bad" /><Stat label="On leave" value={c.leave ?? 0} tone="brand" /><Stat label="Missing punch" value={c.missing_punch ?? 0} tone="warn" />
      </div>
      <Card className="divide-y overflow-hidden">
        {isLoading ? [0, 1, 2, 3, 4].map((i) => <div key={i} className="p-4"><Skeleton className="h-9" /></div>) : rows.map((r: any) => (
          <button key={r.userId} onClick={() => nav(`/attendance?user=${r.userId}`)} className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-surface-2/60">
            <Avatar name={r.name} size={34} />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{r.name}</p><p className="truncate text-xs text-muted">{r.designation}</p></div>
            <span className="hidden w-40 text-sm tabular text-muted sm:block">{hm12(r.in)} → {hm12(r.out)}</span>
            <StatusBadge status={r.status} label={DAY_STATUS[r.status]?.label} />
          </button>
        ))}
        {!isLoading && !rows.length && <EmptyState icon={Users} title="No one to show" />}
      </Card>
    </div>
  );
}

function MonthGrid({ year, month, dept, q }: { year: number; month: number; dept: string; q: string }) {
  const nav = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ['attendance', 'team', year, month, dept, q], queryFn: () => api.get('/attendance/team', { year, month, departmentId: dept, q }), placeholderData: (p) => p });
  const days = useMemo(() => Array.from({ length: data?.daysInMonth ?? 0 }, (_, i) => i + 1), [data?.daysInMonth]);
  if (isLoading) return <Skeleton className="h-96" />;
  if (!data?.rows.length) return <Card><EmptyState icon={Users} title="No people to show" description="People appear here once they have joined and are active." /></Card>;
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead><tr>
            <th className="sticky left-0 z-10 min-w-[14rem] border-b bg-surface-2 px-4 py-2.5 text-left font-semibold uppercase tracking-wide text-muted">Person</th>
            {days.map((d) => <th key={d} className="min-w-[1.75rem] border-b bg-surface-2 px-0.5 py-2.5 text-center font-medium text-muted tabular">{d}</th>)}
            {['Present', 'Absent', 'Leave', 'Payable'].map((h) => <th key={h} className="whitespace-nowrap border-b bg-surface-2 px-3 py-2.5 text-right font-semibold uppercase tracking-wide text-muted">{h}</th>)}
          </tr></thead>
          <tbody>
            {data.rows.map((r: any) => (
              <tr key={r.userId} className="group cursor-pointer" onClick={() => nav(`/attendance?user=${r.userId}&year=${year}&month=${month}`)}>
                <td className="sticky left-0 z-10 border-b bg-surface px-4 py-2 group-hover:bg-surface-2"><div className="flex items-center gap-3"><Avatar name={r.name} size={28} /><div className="min-w-0"><p className="truncate text-[13px] font-medium">{r.name}</p><p className="truncate text-[11px] text-muted">{r.department ?? r.designation}</p></div></div></td>
                {r.days.map((d: any, i: number) => {
                  const st = DAY_STATUS[d.s] ?? DAY_STATUS.na;
                  return (<td key={i} className="border-b p-0.5 text-center group-hover:bg-surface-2/50">
                    <Tooltip content={`${i + 1}: ${st.label}${d.in ? ` · ${hm12(d.in)}–${hm12(d.out)}` : ''}${d.a ? ` · −${d.a}` : ''}`}>
                      <span className={cn('mx-auto flex h-6 w-6 items-center justify-center rounded text-[10px] font-bold', st.cell, st.text)}>{st.code}</span>
                    </Tooltip></td>);
                })}
                <td className="border-b px-3 py-2 text-right tabular font-medium group-hover:bg-surface-2/50">{r.summary.presentDays}</td>
                <td className={cn('border-b px-3 py-2 text-right tabular font-medium group-hover:bg-surface-2/50', r.summary.absentDays > 0 && 'text-bad')}>{r.summary.absentDays}</td>
                <td className="border-b px-3 py-2 text-right tabular group-hover:bg-surface-2/50">{r.summary.paidLeaveDays + r.summary.unpaidLeaveDays}</td>
                <td className="border-b px-3 py-2 text-right tabular font-semibold group-hover:bg-surface-2/50">{r.summary.payableDays}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 border-t p-4">{LEGEND.map((k) => <span key={k} className="flex items-center gap-2 text-xs text-muted"><span className={cn('flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold', DAY_STATUS[k].cell, DAY_STATUS[k].text)}>{DAY_STATUS[k].code}</span>{DAY_STATUS[k].label}</span>)}</div>
    </Card>
  );
}

export default function TeamAttendance() {
  const { can } = useAuth();
  const toast = useToast();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() + 1 });
  const [dept, setDept] = useState('');
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const { options } = useDepartments();
  const exp = async (format: 'xlsx' | 'csv') => { try { await api.download('/attendance/export', { year: ym.y, month: ym.m, format, departmentId: dept }); } catch (e) { toast.error(e); } };
  return (
    <>
      <PageHeader title="Team attendance" description="Who is in, who is out, and the month at a glance."
        actions={<>
          <div className="w-44"><Select allowEmpty emptyLabel="All departments" placeholder="All departments" value={dept} onChange={setDept} options={options} /></div>
          <MonthNav year={ym.y} month={ym.m} onChange={(y, m) => setYm({ y, m })} />
          {can('attendance.export') && <DropdownMenu><DropdownTrigger asChild><Button variant="outline"><Download />Export</Button></DropdownTrigger><DropdownContent align="end"><DropdownItem onSelect={() => exp('xlsx')}>Excel (.xlsx)</DropdownItem><DropdownItem onSelect={() => exp('csv')}>CSV</DropdownItem></DropdownContent></DropdownMenu>}
        </>} />
      <Tabs defaultValue="month">
        <div className="flex flex-wrap items-center justify-between gap-3"><TabsList><TabsTrigger value="month">Month</TabsTrigger><TabsTrigger value="today">Today</TabsTrigger></TabsList><div className="w-60"><Input leading={<Search />} placeholder="Search people…" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
        <TabsContent value="month"><MonthGrid year={ym.y} month={ym.m} dept={dept} q={dq} /></TabsContent>
        <TabsContent value="today"><TodayBoard dept={dept} /></TabsContent>
      </Tabs>
    </>
  );
}
