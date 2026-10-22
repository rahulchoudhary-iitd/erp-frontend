import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, CalendarCheck, CheckCircle2, ClipboardCheck, FolderKanban, Package, PartyPopper, Receipt, Timer, Truck, Users } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { StatusBadge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Skeleton, Stat } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, money } from '@/lib/format';
import { cn } from '@/lib/cn';
import { Badge } from '@/components/ui/badge';
import { lineLabel, lineTone } from '@/lib/lines';
import CheckInCard from '@/features/attendance/CheckInCard';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

function AttentionRow({ to, icon: I, label, n, tone = 'warn' }: { to: string; icon: any; label: string; n: number; tone?: 'warn' | 'info' }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-2">
      <span className={cn('flex h-9 w-9 items-center justify-center rounded-lg', tone === 'warn' ? 'bg-warn-soft text-warn' : 'bg-info-soft text-info')}><I className="h-[18px] w-[18px]" /></span>
      <span className="flex-1 text-sm font-medium">{label}</span>
      <span className="tabular rounded-full bg-surface-2 px-2.5 py-0.5 text-sm font-semibold">{n}</span>
      <ArrowRight className="h-4 w-4 text-subtle" />
    </Link>
  );
}

/** One business line at a glance: deliverable health, plus the queues that belong to that line only. */
function LineCard({ l }: { l: any }) {
  const pct = l.total ? Math.round((l.done / l.total) * 100) : 0;
  const to = (when: string, mine?: boolean) => `/deliverables?kind=${l.key}&when=${when}${mine ? '&mine=1' : ''}`;
  const cell = (label: string, n: number, when: string, bad?: boolean) => (
    <Link to={to(when)} className="rounded-lg bg-surface-2 px-3 py-2 transition-colors hover:bg-surface-2/60">
      <span className={cn('tabular block text-lg font-semibold', bad && n > 0 && 'text-bad')}>{n}</span><span className="text-xs text-muted">{label}</span>
    </Link>
  );
  const extra = [
    l.pendingApproval > 0 && { to: '/inventory/requests?tab=requests&status=pending', label: 'Material requests to approve', n: l.pendingApproval },
    l.toFulfil > 0 && { to: '/inventory/requests?tab=requests&actionable=true', label: 'Requests to fulfil', n: l.toFulfil },
    l.lowStock > 0 && { to: '/inventory', label: 'Items running low', n: l.lowStock },
    l.requestsToDecide > 0 && { to: '/execution/requests', label: 'Site requests to decide', n: l.requestsToDecide },
  ].filter(Boolean) as any[];
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2">{lineLabel(l.key)} <Badge tone={lineTone(l.key) as any}>{l.total} deliverables</Badge></span>} actions={<Link className="text-sm font-medium text-brand hover:underline" to={to('open')}>Open</Link>} />
      <CardBody className="space-y-4">
        <div>
          <div className="mb-1 flex justify-between text-xs text-muted"><span>{l.done} of {l.total} done</span><span>{pct}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {cell('In progress', l.active, 'open')}{cell('To do', l.todo, 'open')}{cell('Blocked', l.blocked, 'blocked', true)}{cell('Overdue', l.overdue, 'overdue', true)}
        </div>
        {l.mine > 0 && <Link to={`${to('open')}&mine=1`} className="block text-sm text-muted">Assigned to you: <b className="text-fg">{l.mine}</b></Link>}
        {extra.length > 0 && <div className="border-t pt-2">{extra.map((a) => <AttentionRow key={a.label} to={a.to} icon={Package} label={a.label} n={a.n} tone="info" />)}</div>}
      </CardBody>
    </Card>
  );
}

export function Home() {
  const { me, isSuper, can } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get('/dashboard'), enabled: !isSuper && me?.kind === 'user', refetchInterval: 60_000 });
  if (isSuper) return <Navigate to="/platform/enterprises" replace />;
  const d = data ?? {};
  const att = d.myAttendance;
  const ap = d.approvals ?? {};
  const attention = [
    ap.leave > 0 && { to: '/leave?tab=approvals', icon: CalendarCheck, label: 'Leave requests to approve', n: ap.leave },
    ap.regularisation > 0 && { to: '/attendance/regularisation', icon: ClipboardCheck, label: 'Attendance regularisations', n: ap.regularisation },
    ap.materialRequests > 0 && { to: '/inventory/requests?tab=requests&status=pending', icon: Package, label: 'Material requests awaiting approval', n: ap.materialRequests },
    ap.toFulfil > 0 && { to: '/inventory/requests?tab=requests&actionable=true', icon: Truck, label: 'Approved requests to fulfil', n: ap.toFulfil, tone: 'info' as const },
    ap.returns > 0 && { to: '/inventory/requests?tab=returns', icon: Package, label: 'Returns to approve', n: ap.returns },
    ap.adjustments > 0 && { to: '/inventory/requests?tab=adjustments', icon: AlertTriangle, label: 'Stock adjustments to approve', n: ap.adjustments },
    ap.purchaseOrders > 0 && { to: '/procurement?tab=orders&status=pending_approval', icon: Receipt, label: 'Purchase orders to approve', n: ap.purchaseOrders },
  ].filter(Boolean) as any[];

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold tracking-tight">{greeting()}, {me?.user.name.split(' ')[0]}</h1><p className="mt-1 text-sm text-muted">{fmtDate(d.today ?? new Date(), 'EEEE, d MMMM yyyy')}</p></div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading && [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        {d.myWork && <Stat label="My open work" value={d.myWork.total} hint={d.myWork.overdue ? `${d.myWork.overdue} overdue` : 'Nothing overdue'} icon={FolderKanban} tone={d.myWork.overdue ? 'warn' : 'brand'} />}
        {d.teamAttendance && <Stat label="Present today" value={(d.teamAttendance.present ?? 0) + (d.teamAttendance.grace ?? 0) + (d.teamAttendance.working ?? 0)} hint={`${d.teamAttendance.absent ?? 0} absent · ${d.teamAttendance.leave ?? 0} on leave`} icon={Users} tone="ok" />}
        {d.stock && <Stat label="Stock value" value={money(d.stock.value, { compact: true })} hint={d.stock.lowCount ? `${d.stock.lowCount} items low` : 'All items stocked'} icon={Package} tone={d.stock.lowCount ? 'warn' : 'info'} />}
        {d.receivables && <Stat label="Receivable" value={money(d.receivables.due, { compact: true })} hint={d.receivables.overdue ? `${money(d.receivables.overdue, { compact: true })} overdue` : `${d.receivables.open} open invoices`} icon={Receipt} tone={d.receivables.overdue ? 'bad' : 'info'} />}
        {d.openPurchaseOrders !== undefined && d.openPurchaseOrders !== null && <Stat label="Open purchase orders" value={d.openPurchaseOrders} hint="Awaiting goods" icon={Truck} tone="info" />}
        {d.projects && <Stat label="Active projects" value={d.projects.active} icon={FolderKanban} tone="brand" />}
      </div>

      {d.lines?.length > 0 && (
        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">By business line</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{d.lines.map((l: any) => <LineCard key={l.key} l={l} />)}</div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {d.myWork && (
            <Card>
              <CardHeader title="My work" description="Deliverables you own or collaborate on" actions={<Link className="text-sm font-medium text-brand hover:underline" to="/projects">All projects</Link>} />
              {d.myWork.items.length === 0 ? <CardBody className="flex items-center gap-3 text-sm text-muted"><CheckCircle2 className="h-5 w-5 text-ok" />Nothing open - enjoy the quiet.</CardBody> : (
                <ul className="divide-y">
                  {d.myWork.items.map((w: any) => (
                    <li key={w.id}><Link to={`/projects/${w.projectId}?d=${w.id}`} className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-surface-2/60">
                      <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{w.name}</p><p className="truncate text-xs text-muted">{w.project}</p></div>
                      <StatusBadge status={w.status} />
                      <span className={cn('w-20 text-right text-xs', w.dueDate && w.dueDate < d.today ? 'font-medium text-bad' : 'text-muted')}>{w.dueDate ? fmtDate(w.dueDate, 'd MMM') : 'No date'}</span>
                    </Link></li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {d.stock?.low?.length > 0 && (
            <Card><CardHeader title="Running low" actions={<Link className="text-sm font-medium text-brand hover:underline" to="/inventory">View stock</Link>} />
              <ul className="divide-y">{d.stock.low.map((i: any) => <li key={i.id} className="flex items-center justify-between px-5 py-3 text-sm"><span className="font-medium">{i.name}</span><span className="tabular text-muted"><b className="text-bad">{i.qty}</b> left · reorder at {i.reorderLevel}</span></li>)}</ul></Card>
          )}
        </div>
        <div className="space-y-6">
          {att && can('attendance.self') && <CheckInCard summary={att} />}
          {d.timer && (
            <Card className="p-4"><Link to="/time" className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ok-soft text-ok"><Timer className="h-5 w-5" /></span><span className="min-w-0"><span className="block text-xs font-medium uppercase tracking-wide text-muted">Timer running</span><span className="block truncate text-sm font-semibold">{d.timer.title}</span></span></Link></Card>
          )}
          {Object.keys(ap).length > 0 && (
            <Card><CardHeader title="Needs your attention" />
              <CardBody className="p-2">{attention.length ? attention.map((a) => <AttentionRow key={a.label} {...a} />) : <p className="px-3 py-4 text-sm text-muted">Nothing is waiting on you.</p>}</CardBody></Card>
          )}
          {d.holidays?.length > 0 && (
            <Card><CardHeader title="Upcoming holidays" /><CardBody className="space-y-3">{d.holidays.map((h: any) => <div key={h.date + h.name} className="flex items-center gap-3 text-sm"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand-strong"><PartyPopper className="h-4 w-4" /></span><span className="flex-1 font-medium">{h.name}</span><span className="text-muted">{fmtDate(h.date, 'EEE, d MMM')}</span></div>)}</CardBody></Card>
          )}
        </div>
      </div>
    </div>
  );
}
