import * as LabelPrimitive from '@radix-ui/react-label';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const Label = ({ className, ...p }: React.ComponentProps<typeof LabelPrimitive.Root>) => <LabelPrimitive.Root className={cn('text-[13px] font-medium text-fg', className)} {...p} />;

/** Label + control + hint/error, the unit every form is built from. */
export function Field({ label, hint, error, required, children, className }: { label?: ReactNode; hint?: ReactNode; error?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && <Label>{label}{required && <span className="ml-0.5 text-bad">*</span>}</Label>}
      {children}
      {error ? <p className="text-xs text-bad">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
