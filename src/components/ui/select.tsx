import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface Option { value: string; label: string; hint?: string; disabled?: boolean }
const EMPTY = '__empty__';

/** Simple single select. An empty-string value is supported (shown as the placeholder / "none" option). */
export function Select({ value, onChange, options, placeholder = 'Select…', allowEmpty, emptyLabel = 'None', className, disabled, size = 'md', id }: {
  value?: string | null; onChange: (v: string) => void; options: Option[]; placeholder?: string; allowEmpty?: boolean; emptyLabel?: string; className?: string; disabled?: boolean; size?: 'sm' | 'md'; id?: string;
}) {
  return (
    <SelectPrimitive.Root value={value ? value : allowEmpty ? EMPTY : undefined} onValueChange={(v) => onChange(v === EMPTY ? '' : v)} disabled={disabled}>
      <SelectPrimitive.Trigger id={id} className={cn('flex w-full items-center justify-between gap-2 rounded-lg border bg-surface px-3 text-left text-sm shadow-sm transition-colors hover:border-border-strong focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-60 data-[placeholder]:text-subtle', size === 'sm' ? 'h-8 text-[13px]' : 'h-9', className)}>
        <span className="truncate"><SelectPrimitive.Value placeholder={placeholder} /></span>
        <SelectPrimitive.Icon><ChevronDown className="h-4 w-4 text-muted" /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content position="popper" sideOffset={6} className="z-[70] max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border bg-surface shadow-pop data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95">
          <SelectPrimitive.Viewport className="p-1">
            {allowEmpty && <Item value={EMPTY} label={emptyLabel} muted />}
            {options.map((o) => <Item key={o.value} value={o.value} label={o.label} hint={o.hint} disabled={o.disabled} />)}
            {!options.length && !allowEmpty && <div className="px-3 py-6 text-center text-sm text-muted">Nothing to choose from</div>}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

function Item({ value, label, hint, disabled, muted }: { value: string; label: string; hint?: string; disabled?: boolean; muted?: boolean }) {
  return (
    <SelectPrimitive.Item value={value} disabled={disabled} className={cn('relative flex cursor-pointer select-none items-center gap-2 rounded-lg py-2 pl-8 pr-3 text-sm outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-surface-2', muted && 'text-muted')}>
      <span className="absolute left-2 flex h-4 w-4 items-center justify-center"><SelectPrimitive.ItemIndicator><Check className="h-4 w-4 text-brand" /></SelectPrimitive.ItemIndicator></span>
      <SelectPrimitive.ItemText>{label}</SelectPrimitive.ItemText>
      {hint && <span className="ml-auto text-xs text-subtle">{hint}</span>}
    </SelectPrimitive.Item>
  );
}
