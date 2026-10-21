import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

const badge = cva('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', {
  variants: {
    tone: {
      neutral: 'bg-surface-2 text-muted', brand: 'bg-brand-soft text-brand-strong', ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad', info: 'bg-info-soft text-info',
      outline: 'border bg-transparent text-muted',
    },
  },
  defaultVariants: { tone: 'neutral' },
});
export type Tone = NonNullable<VariantProps<typeof badge>['tone']>;
export const Badge = ({ className, tone, dot, ...p }: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge> & { dot?: boolean }) => (
  <span className={cn(badge({ tone }), className)} {...p}>{dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}{p.children}</span>
);

/** Maps the many status strings used across modules to a colour. */
const TONES: Record<string, Tone> = {
  active: 'ok', approved: 'ok', paid: 'ok', done: 'ok', present: 'ok', received: 'ok', fully_received: 'ok', fully_provided: 'ok', completed: 'ok', published: 'ok', online: 'ok', issued: 'info', grace: 'info', partially_received: 'info', partially_provided: 'info', in_progress: 'info', partially_paid: 'info', dispatched: 'info', awaiting_purchase: 'warn',
  pending: 'warn', pending_approval: 'warn', invited: 'warn', held: 'warn', draft: 'neutral', short: 'warn', missing_punch: 'warn', working: 'info', blocked: 'bad', rejected: 'bad', absent: 'bad', cancelled: 'neutral', disabled: 'neutral', suspended: 'bad', overdue: 'bad', deducted: 'bad', leave: 'brand', holiday: 'brand', weekly_off: 'neutral', upcoming: 'neutral', na: 'neutral', open: 'info', closed: 'neutral', offline: 'neutral', on_hold: 'warn', planning: 'neutral', quoted: 'info', declined: 'bad', approved_store: 'ok', approved_vendor: 'ok',
};
export const StatusBadge = ({ status, label }: { status?: string | null; label?: string }) => {
  const s = status ?? '';
  return <Badge tone={TONES[s] ?? 'neutral'} dot>{label ?? s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())}</Badge>;
};
