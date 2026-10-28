/** dot = solid accent, cell = soft tint (badges), fill = stronger tint for whole calendar cells */
export const DAY_STATUS: Record<string, { label: string; dot: string; cell: string; fill: string; text: string; code: string }> = {
  present: { label: 'Present', dot: 'bg-ok', cell: 'bg-ok-soft/70', fill: 'bg-ok/20', text: 'text-ok', code: 'P' },
  grace: { label: 'Present (grace)', dot: 'bg-info', cell: 'bg-info-soft/70', fill: 'bg-info/20', text: 'text-info', code: 'G' },
  // shown on a day whose arrival or departure was regularised (looks like grace, since it is also a forgiven day)
  regularised: { label: 'Regularised', dot: 'bg-info', cell: 'bg-info-soft/70', fill: 'bg-info/20', text: 'text-info', code: 'R' },
  short: { label: 'Short day', dot: 'bg-warn', cell: 'bg-warn-soft/80', fill: 'bg-warn/25', text: 'text-warn', code: 'S' },
  absent: { label: 'Absent', dot: 'bg-bad', cell: 'bg-bad-soft/70', fill: 'bg-bad/20', text: 'text-bad', code: 'A' },
  missing_punch: { label: 'Missing punch', dot: 'bg-warn', cell: 'bg-warn-soft/80', fill: 'bg-warn/25', text: 'text-warn', code: 'M' },
  leave: { label: 'On leave', dot: 'bg-brand', cell: 'bg-brand-soft', fill: 'bg-brand/20', text: 'text-brand-strong', code: 'L' },
  holiday: { label: 'Holiday', dot: 'bg-violet-500', cell: 'bg-violet-500/10', fill: 'bg-violet-500/20', text: 'text-violet-600 dark:text-violet-300', code: 'H' },
  weekly_off: { label: 'Weekly off', dot: 'bg-border-strong', cell: 'bg-surface-2/60', fill: 'bg-surface-2', text: 'text-subtle', code: 'W' },
  deducted: { label: 'Deducted', dot: 'bg-bad', cell: 'bg-bad-soft/70', fill: 'bg-bad/25', text: 'text-bad', code: 'D' },
  working: { label: 'In progress', dot: 'bg-info', cell: 'bg-info-soft/50', fill: 'bg-info/15', text: 'text-info', code: '•' },
  upcoming: { label: 'Upcoming', dot: 'bg-transparent', cell: 'bg-transparent', fill: 'bg-surface', text: 'text-subtle', code: '' },
  na: { label: 'Not applicable', dot: 'bg-transparent', cell: 'bg-transparent', fill: 'bg-surface', text: 'text-subtle', code: '–' },
};
export const LEGEND = ['present', 'grace', 'short', 'absent', 'missing_punch', 'leave', 'holiday', 'weekly_off', 'deducted'] as const;
