import { format, formatDistanceToNowStrict, parseISO } from 'date-fns';

let currency = 'INR';
let locale = 'en-IN';
export const setLocaleDefaults = (c?: string, l?: string) => { if (c) currency = c; if (l) locale = l; };

export const money = (n: number | null | undefined, opts: { compact?: boolean; decimals?: number } = {}) => {
  if (n === null || n === undefined || isNaN(n)) return '—';
  return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: opts.decimals ?? (opts.compact ? 1 : 2), minimumFractionDigits: opts.compact ? 0 : opts.decimals ?? 2, notation: opts.compact ? 'compact' : 'standard' }).format(n);
};
export const num = (n: number | null | undefined, d = 2) => (n === null || n === undefined || isNaN(n) ? '—' : new Intl.NumberFormat(locale, { maximumFractionDigits: d }).format(n));

/** "2026-10-21" -> Date at local midnight (never shifts by timezone) */
export const ymd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const toYmd = (d: Date) => format(d, 'yyyy-MM-dd');
export const fmtDate = (s?: string | Date | null, f = 'd MMM yyyy') => { if (!s) return '—'; try { return format(typeof s === 'string' ? (s.length === 10 ? ymd(s) : parseISO(s)) : s, f); } catch { return String(s); } };
export const fmtDateTime = (s?: string | Date | null) => fmtDate(s, 'd MMM yyyy, h:mm a');
export const ago = (s?: string | Date | null) => { if (!s) return ''; try { return formatDistanceToNowStrict(typeof s === 'string' ? parseISO(s) : s, { addSuffix: true }); } catch { return ''; } };
export const hm12 = (hm?: string | null) => { if (!hm) return '—'; const [h, m] = hm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
export const minutesLabel = (m: number) => { const h = Math.floor(m / 60); const r = Math.round(m % 60); return h ? `${h}h ${String(r).padStart(2, '0')}m` : `${r}m`; };
export const initials = (name?: string) => (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
export const titleCase = (s?: string) => (s ?? '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
export const todayYmd = () => toYmd(new Date());
