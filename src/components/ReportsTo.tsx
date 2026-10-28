import { AlertTriangle, UserRound } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';

/** Who the signed-in person reports to; `ok` is false when nobody (active) is set, so requests that need them are blocked. */
export function useManager() {
  const { me } = useAuth();
  const m = me?.user.manager ?? null;
  return { manager: m, ok: !!m && m.active !== false };
}

/**
 * "Goes to <manager> for approval", or - when nobody is set - why the request cannot be sent yet.
 * `what` names the request ("leave", "this regularisation").
 */
export function ReportsToNote({ what, className }: { what: string; className?: string }) {
  const { manager, ok } = useManager();
  if (ok) return <p className={cn('flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted', className)}><UserRound className="h-4 w-4 shrink-0" />Goes to <b className="font-medium text-fg">{manager!.name}</b>{manager!.designation ? ` (${manager!.designation})` : ''}, who you report to, for approval.</p>;
  return (
    <p className={cn('flex gap-2 rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-sm text-warn', className)}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{manager ? <>The person you report to, <b>{manager.name}</b>, is no longer active</> : 'Nobody is set as the person you report to'}, so {what} cannot be sent - nobody would be there to approve it. Ask HR or an administrator to set your "Reports to".</span>
    </p>
  );
}
