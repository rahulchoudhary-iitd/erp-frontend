import { addMonths, format, subMonths } from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useState } from 'react';
import { DayPicker } from 'react-day-picker';
import { cn } from '@/lib/cn';
import { toYmd, ymd } from '@/lib/format';
import { Button } from './button';
import { Popover, PopoverContent, PopoverTrigger } from './menus';

const triggerCls = 'flex h-9 w-full items-center gap-2 rounded-lg border bg-surface px-3 text-left text-sm shadow-sm transition-colors hover:border-border-strong focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-60';

export const calendarClasses = {
  months: 'relative', month_caption: 'flex h-8 items-center justify-center text-sm font-semibold', nav: 'absolute inset-x-0 top-0 flex items-center justify-between',
  button_previous: 'h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted hover:bg-surface-2', button_next: 'h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted hover:bg-surface-2',
  weekday: 'h-8 w-9 text-[11px] font-medium uppercase text-subtle', day: 'p-0', day_button: 'h-9 w-9 rounded-lg text-sm transition-colors hover:bg-surface-2',
  selected: '[&>button]:bg-brand [&>button]:text-brand-fg [&>button:hover]:bg-brand', today: '[&>button]:font-bold [&>button]:text-brand', outside: 'opacity-35', disabled: 'opacity-30',
};

/** Date picker that speaks plain "YYYY-MM-DD" strings (what the API stores). */
export function DatePicker({ value, onChange, placeholder = 'Pick a date', clearable, disabled, min, max, className }: {
  value?: string | null; onChange: (v: string) => void; placeholder?: string; clearable?: boolean; disabled?: boolean; min?: string; max?: string; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const sel = value ? ymd(value) : undefined;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" disabled={disabled} className={cn(triggerCls, className)}>
          <CalendarDays className="h-4 w-4 text-muted" />
          <span className={cn('flex-1 truncate', !sel && 'text-subtle')}>{sel ? format(sel, 'EEE, d MMM yyyy') : placeholder}</span>
          {clearable && sel && <span role="button" tabIndex={-1} onClick={(e) => { e.stopPropagation(); onChange(''); }} className="rounded p-0.5 text-subtle hover:text-fg"><X className="h-3.5 w-3.5" /></span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="p-3">
        <DayPicker mode="single" selected={sel} defaultMonth={sel} onSelect={(d) => { if (d) { onChange(toYmd(d)); setOpen(false); } }} showOutsideDays weekStartsOn={1} classNames={calendarClasses}
          disabled={[...(min ? [{ before: ymd(min) }] : []), ...(max ? [{ after: ymd(max) }] : [])]} components={{ Chevron: ({ orientation }) => (orientation === 'left' ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />) }} />
        <div className="mt-2 flex justify-between border-t pt-2">
          <Button size="sm" variant="ghost" onClick={() => { onChange(toYmd(new Date())); setOpen(false); }}>Today</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Compact month stepper used by every month-based screen (attendance, time, content...). */
export function MonthNav({ year, month, onChange }: { year: number; month: number; onChange: (y: number, m: number) => void }) {
  const d = new Date(year, month - 1, 1);
  const go = (n: Date) => onChange(n.getFullYear(), n.getMonth() + 1);
  return (
    <div className="inline-flex items-center rounded-lg border bg-surface shadow-sm">
      <Button variant="ghost" size="icon-sm" onClick={() => go(subMonths(d, 1))} aria-label="Previous month"><ChevronLeft /></Button>
      <button className="min-w-[8.5rem] px-2 text-center text-sm font-medium" onClick={() => go(new Date())}>{format(d, 'MMMM yyyy')}</button>
      <Button variant="ghost" size="icon-sm" onClick={() => go(addMonths(d, 1))} aria-label="Next month"><ChevronRight /></Button>
    </div>
  );
}
