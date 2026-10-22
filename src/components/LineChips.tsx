import { Lock } from 'lucide-react';
import { cn } from '@/lib/cn';
import { LINES, type LineKey } from '@/lib/lines';

/** Switcher between business lines (studio / furniture / execution) - only the lines passed in are shown. */
export function LineChips({ lines, value, onChange, locked }: { lines: LineKey[]; value: LineKey; onChange: (k: LineKey) => void; locked?: (k: LineKey) => boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {LINES.filter((l) => lines.includes(l.key)).map((l) => (
        <button key={l.key} type="button" onClick={() => onChange(l.key)} className={cn('flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition', value === l.key ? 'border-brand/40 bg-brand-soft text-brand-strong' : 'bg-surface hover:bg-surface-2')}>
          {l.label}{locked?.(l.key) && <Lock className="h-3 w-3 text-muted" aria-label="View only" />}
        </button>
      ))}
    </div>
  );
}
