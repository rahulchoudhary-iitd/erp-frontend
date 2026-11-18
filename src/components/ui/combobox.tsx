import { Command } from 'cmdk';
import { Check, ChevronsUpDown, Search, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Popover, PopoverContent, PopoverTrigger } from './menus';
import type { Option } from './select';

const triggerCls = 'flex min-h-9 w-full items-center justify-between gap-2 rounded-lg border bg-surface px-3 py-1 text-left text-sm shadow-sm transition-colors hover:border-border-strong focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-60';

function List({ options, selected, onPick, search, onSearch, loading, emptyText }: { options: Option[]; selected: Set<string>; onPick: (v: string) => void; search?: string; onSearch?: (s: string) => void; loading?: boolean; emptyText?: ReactNode }) {
  return (
    <Command shouldFilter={!onSearch} className="w-full">
      <div className="flex items-center gap-2 border-b px-3">
        <Search className="h-4 w-4 text-subtle" />
        <Command.Input value={search} onValueChange={onSearch} placeholder="Search…" className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-subtle" />
      </div>
      <Command.List className="max-h-64 overflow-y-auto p-1">
        <Command.Empty className="px-3 py-6 text-center text-sm text-muted">{loading ? 'Searching…' : emptyText ?? 'No matches'}</Command.Empty>
        {options.map((o) => (
          <Command.Item key={o.value} value={`${o.label} ${o.hint ?? ''} ${o.value}`} disabled={o.disabled} onSelect={() => onPick(o.value)} className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm aria-selected:bg-surface-2 data-[disabled=true]:opacity-50">
            <Check className={cn('h-4 w-4 text-brand', selected.has(o.value) ? 'opacity-100' : 'opacity-0')} />
            <span className="truncate">{o.label}</span>
            {o.hint && <span className="ml-auto truncate text-xs text-subtle">{o.hint}</span>}
          </Command.Item>
        ))}
      </Command.List>
    </Command>
  );
}

/** Searchable single select - for long lists (people, items, vendors). `onSearch` switches it to server-side filtering. */
export function Combobox({ value, onChange, options, placeholder = 'Select…', clearable, disabled, onSearch, loading, className, emptyText }: {
  value?: string | null; onChange: (v: string) => void; options: Option[]; placeholder?: string; clearable?: boolean; disabled?: boolean; onSearch?: (s: string) => void; loading?: boolean; className?: string; emptyText?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const current = options.find((o) => o.value === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" disabled={disabled} className={cn(triggerCls, className)}>
          <span className={cn('truncate', !current && 'text-subtle')}>{current?.label ?? placeholder}</span>
          <span className="flex items-center gap-1">
            {clearable && value && <span role="button" tabIndex={-1} onClick={(e) => { e.stopPropagation(); onChange(''); }} className="rounded p-0.5 text-subtle hover:text-fg"><X className="h-3.5 w-3.5" /></span>}
            <ChevronsUpDown className="h-4 w-4 text-muted" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[14rem]">
        <List options={options} selected={new Set(value ? [value] : [])} search={onSearch ? search : undefined} onSearch={onSearch ? (s) => { setSearch(s); onSearch(s); } : undefined} loading={loading} emptyText={emptyText} onPick={(v) => { onChange(v === value && clearable ? '' : v); setOpen(false); }} />
      </PopoverContent>
    </Popover>
  );
}

/** Searchable multi select rendered as chips. */
export function MultiCombobox({ value, onChange, options, placeholder = 'Select…', disabled, renderChip }: {
  value: string[]; onChange: (v: string[]) => void; options: Option[]; placeholder?: string; disabled?: boolean; renderChip?: (o: Option) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const sel = new Set(value);
  const chips = value.map((v) => options.find((o) => o.value === v)).filter(Boolean) as Option[];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" disabled={disabled} className={cn(triggerCls, 'h-auto')}>
          <span className="flex flex-wrap items-center gap-1">
            {chips.length ? chips.map((c) => (
              <span key={c.value} className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-1.5 py-0.5 text-xs font-medium text-brand-strong">
                {renderChip ? renderChip(c) : c.label}
                <span role="button" tabIndex={-1} onClick={(e) => { e.stopPropagation(); onChange(value.filter((x) => x !== c.value)); }} className="rounded hover:bg-brand/20"><X className="h-3 w-3" /></span>
              </span>
            )) : <span className="text-subtle">{placeholder}</span>}
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[14rem]">
        <List options={options} selected={sel} onPick={(v) => onChange(sel.has(v) ? value.filter((x) => x !== v) : [...value, v])} />
      </PopoverContent>
    </Popover>
  );
}
