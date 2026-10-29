import { Input } from '@/components/ui/input';
import { money, num } from '@/lib/format';

export interface StoreRef { id: string; name: string; hint?: string }
/** quantity and cost typed for each store, by store id */
export type OpeningInput = Record<string, { qty: string; cost: string }>;

/** What was typed, as lines to send, and whether anything is half filled (a quantity without its cost, a negative number). */
export function openingLines(v: OpeningInput) {
  const lines: Array<{ storeId: string; qty: number; cost: number }> = [];
  let invalid = false;
  for (const [storeId, x] of Object.entries(v)) {
    const qty = x.qty.trim(), cost = x.cost.trim();
    if (!qty && !cost) continue;
    if (!qty || !(+qty > 0) || !cost || !(+cost >= 0)) { invalid = true; continue; }
    lines.push({ storeId, qty: +qty, cost: +cost });
  }
  return { lines, invalid };
}

/** Opening stock for a new item: one row per store, a quantity and the cost of each unit. Leave a store empty if it holds none. */
export default function OpeningBalances({ stores, value, onChange, costLabel = 'Unit cost', hidden = 0 }: { stores: StoreRef[]; value: OpeningInput; onChange: (v: OpeningInput) => void; costLabel?: string; hidden?: number }) {
  const { lines, invalid } = openingLines(value);
  const total = lines.reduce((a, l) => a + l.qty * l.cost, 0);
  const set = (id: string, p: Partial<{ qty: string; cost: string }>) => onChange({ ...value, [id]: { ...(value[id] ?? { qty: '', cost: '' }), ...p } });
  if (!stores.length) return hidden ? <p className="rounded-xl border p-4 text-sm text-muted sm:col-span-2">Opening balances can only be entered by the manager of a store (or the Admin), and a store needs a manager first. You do not manage any store, so this item will be created without stock; its store manager can add stock with a stock adjustment.</p> : null;
  return (
    <div className="rounded-xl border p-4 sm:col-span-2">
      <p className="text-sm font-semibold">Opening balance by store</p>
      <p className="mt-0.5 text-xs text-muted">Enter the stock each store already holds, with the {costLabel.toLowerCase()} of those units. Leave a store empty if it holds none; you can add stock later with a stock adjustment.</p>
      {hidden > 0 && <p className="mt-1 text-xs text-muted">Only a store's manager (or the Admin) can enter its opening balance, so the {hidden} store{hidden === 1 ? '' : 's'} you do not manage - or that {hidden === 1 ? 'has' : 'have'} no manager yet - {hidden === 1 ? 'is' : 'are'} not listed.</p>}
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_6.5rem_7.5rem_6rem] items-center gap-x-3 gap-y-2 text-sm">
        <span className="text-xs font-medium text-muted">Store</span><span className="text-xs font-medium text-muted">Quantity</span><span className="text-xs font-medium text-muted">{costLabel}</span><span className="text-right text-xs font-medium text-muted">Value</span>
        {stores.map((s) => {
          const x = value[s.id] ?? { qty: '', cost: '' };
          const half = (!!x.qty.trim() !== !!x.cost.trim()) || (!!x.qty.trim() && !(+x.qty > 0));
          return (
            <div key={s.id} className="contents">
              <div className="min-w-0"><p className="truncate font-medium">{s.name}</p>{s.hint && <p className="truncate text-xs text-muted">{s.hint}</p>}</div>
              <Input type="number" min="0" step="any" aria-label={`${s.name} quantity`} className={half && !x.qty.trim() ? 'border-bad' : ''} value={x.qty} onChange={(e) => set(s.id, { qty: e.target.value })} />
              <Input type="number" min="0" step="any" aria-label={`${s.name} ${costLabel.toLowerCase()}`} className={half && !x.cost.trim() ? 'border-bad' : ''} value={x.cost} onChange={(e) => set(s.id, { cost: e.target.value })} />
              <span className="text-right tabular text-muted">{+x.qty > 0 && x.cost.trim() ? money(+x.qty * +x.cost) : '—'}</span>
            </div>
          );
        })}
      </div>
      {invalid && <p className="mt-2 text-xs text-bad">A quantity needs its {costLabel.toLowerCase()}, and a {costLabel.toLowerCase()} needs its quantity.</p>}
      {lines.length > 0 && <p className="mt-2 text-xs text-muted">{num(lines.reduce((a, l) => a + l.qty, 0))} units in {lines.length} store{lines.length === 1 ? '' : 's'} · worth {money(total)}</p>}
    </div>
  );
}
