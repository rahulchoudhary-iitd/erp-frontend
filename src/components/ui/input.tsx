import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

const base = 'flex w-full rounded-lg border bg-surface px-3 text-sm shadow-sm transition-colors placeholder:text-subtle hover:border-border-strong focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-60 aria-[invalid=true]:border-bad';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { leading?: ReactNode; trailing?: ReactNode }>(({ className, leading, trailing, ...props }, ref) => {
  if (!leading && !trailing) return <input ref={ref} className={cn(base, 'h-9', className)} {...props} />;
  return (
    <div className="relative w-full">
      {leading && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle [&_svg]:size-4">{leading}</span>}
      <input ref={ref} className={cn(base, 'h-9', leading && 'pl-9', trailing && 'pr-9', className)} {...props} />
      {trailing && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-subtle [&_svg]:size-4">{trailing}</span>}
    </div>
  );
});
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(base, 'min-h-[84px] resize-y py-2', className)} {...props} />
));
Textarea.displayName = 'Textarea';
