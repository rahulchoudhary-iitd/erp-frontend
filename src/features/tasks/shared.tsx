import { useQuery } from '@tanstack/react-query';
import { Bookmark, Bug, CheckSquare, ChevronDown, ChevronUp, ChevronsDown, ChevronsUp, Equal, Sparkles, type LucideIcon } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { minutesLabel } from '@/lib/format';

export const PRIORITIES: Array<{ value: string; label: string; icon: LucideIcon; className: string }> = [
  { value: 'highest', label: 'Highest', icon: ChevronsUp, className: 'text-bad' },
  { value: 'high', label: 'High', icon: ChevronUp, className: 'text-bad' },
  { value: 'medium', label: 'Medium', icon: Equal, className: 'text-warn' },
  { value: 'low', label: 'Low', icon: ChevronDown, className: 'text-info' },
  { value: 'lowest', label: 'Lowest', icon: ChevronsDown, className: 'text-info' },
];
export const priorityOptions = PRIORITIES.map((p) => ({ value: p.value, label: p.label }));

export function PriorityIcon({ value, withLabel }: { value: string; withLabel?: boolean }) {
  const p = PRIORITIES.find((x) => x.value === value) ?? PRIORITIES[2];
  return <span className={cn('inline-flex items-center gap-1 text-sm', p.className)} title={`${p.label} priority`}><p.icon className="h-4 w-4" />{withLabel && <span className="text-fg">{p.label}</span>}</span>;
}

const TYPE_ICONS: Record<string, { icon: LucideIcon; className: string }> = {
  bug: { icon: Bug, className: 'bg-bad text-white' },
  story: { icon: Bookmark, className: 'bg-ok text-white' },
  improvement: { icon: Sparkles, className: 'bg-info text-white' },
};
export function TypeIcon({ type }: { type: string }) {
  const t = TYPE_ICONS[type?.toLowerCase()] ?? { icon: CheckSquare, className: 'bg-brand text-brand-fg' };
  return <span title={type} className={cn('inline-flex h-4 w-4 shrink-0 items-center justify-center rounded', t.className)}><t.icon className="h-3 w-3" /></span>;
}

/** "2h 30m", "1.5h", "45m", "1d" (8 hours) or a bare number of hours -> minutes; null when it cannot be read. */
export function parseDuration(s: string): number | null {
  const t = s.trim().toLowerCase();
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(parseFloat(t) * 60);
  let total = 0;
  const rest = t.replace(/(\d+(?:\.\d+)?)\s*(d|h|m)\w*/g, (_, n, u) => { total += parseFloat(n) * ({ d: 480, h: 60, m: 1 } as Record<string, number>)[u]; return ''; });
  return rest.trim() || !total ? null : Math.round(total);
}
export const durationText = (m?: number | null) => (m == null ? '' : minutesLabel(m).replace(/ 00m$/, ''));

/** Logged time against the estimate, Jira style: green while within it, red once over. */
export function TimeBar({ logged, estimate, compact }: { logged: number; estimate?: number | null; compact?: boolean }) {
  if (estimate == null) return compact ? <span className="text-xs text-muted">{logged ? minutesLabel(logged) : '—'}</span> : <p className="text-sm text-muted">{logged ? `${minutesLabel(logged)} logged · not estimated` : 'Not estimated yet'}</p>;
  const over = logged > estimate;
  const pct = estimate ? Math.min(100, (logged / estimate) * 100) : 100;
  return (
    <div className={compact ? 'w-28' : ''}>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2"><div className={cn('h-full rounded-full', over ? 'bg-bad' : 'bg-ok')} style={{ width: `${pct}%` }} /></div>
      <p className={cn('mt-1 text-xs tabular', over ? 'text-bad' : 'text-muted')}>{compact ? `${durationText(logged) || '0m'} / ${durationText(estimate)}` : over ? `${minutesLabel(logged)} logged · ${minutesLabel(logged - estimate)} over the ${durationText(estimate)} estimate` : `${minutesLabel(logged)} logged · ${minutesLabel(estimate - logged)} left of ${durationText(estimate)}`}</p>
    </div>
  );
}

export interface TaskSettings { statuses: Array<{ key: string; name: string; color: string; category: string }>; types: string[]; keyPrefix: string }
export function useTaskSettings() {
  const q = useQuery({ queryKey: ['task-settings'], queryFn: () => api.get<TaskSettings>('/tasks/settings'), staleTime: 5 * 60_000 });
  return { ...q, statuses: q.data?.statuses ?? [], types: q.data?.types ?? [] };
}

export const CLOSED = ['done', 'cancelled'];
