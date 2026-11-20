import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Combobox } from '@/components/ui/combobox';
import { api } from '@/lib/api';
import { Select } from '@/components/ui/select';
import { useDebounced } from '@/lib/hooks';
import { num } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { usePlants } from '@/lib/queries';
import { ItemModal } from './ItemModal';

/**
 * Item picker with server-side search over the stock endpoint. With `allowCreate`, a search that finds nothing offers to
 * add the item to the catalog (for those who may) and picks it.
 */
export function ItemPicker({ value, onChange, selectedLabel, placeholder = 'Find an item…', allowCreate }: { value?: string; onChange: (id: string, item?: any) => void; selectedLabel?: string; placeholder?: string; allowCreate?: boolean }) {
  const { can } = useAuth();
  const [s, setS] = useState('');
  const [creating, setCreating] = useState(false);
  const dq = useDebounced(s, 250);
  const { data, isFetching } = useQuery({ queryKey: ['item-search', dq], queryFn: () => api.get('/inventory/stock', { q: dq, limit: 30 }), staleTime: 15_000 });
  const { data: tree } = useQuery({ queryKey: ['inv-tree'], queryFn: () => api.get<any[]>('/inventory/tree'), staleTime: 60_000, enabled: creating });
  const items: any[] = data?.items ?? [];
  const opts = items.map((i) => ({ value: i.id, label: i.name, hint: `${i.qty} ${i.unit}${i.isTool ? ' · tool' : ''}` }));
  if (value && !opts.find((o) => o.value === value) && selectedLabel) opts.unshift({ value, label: selectedLabel, hint: '' });
  const offer = allowCreate && can('inventory.catalog') && !isFetching && dq.trim() !== '' && s === dq && !items.length;
  return (
    <div className="min-w-0">
      <Combobox value={value} onChange={(v) => onChange(v, items.find((i) => i.id === v))} options={opts} onSearch={setS} loading={isFetching} placeholder={placeholder}
        emptyText={offer ? <span className="flex flex-col items-center gap-2">No matching items<button type="button" className="flex items-center gap-1 rounded-lg border px-3 py-1.5 font-medium text-brand hover:bg-surface-2" onClick={() => setCreating(true)}><Plus className="h-3.5 w-3.5" />Create “{dq.trim()}” as a new item</button></span> : 'No matching items'} />
      {creating && tree && <ItemModal item={{ name: dq.trim() }} tree={tree} withOpening={false} onClose={() => setCreating(false)} onSaved={(it) => { const id = it.id ?? String(it._id); onChange(id, { ...it, id }); }} />}
    </div>
  );
}

export const REQ_STATUS_LABEL: Record<string, string> = { pending: 'Pending', approved: 'Approved', awaiting_purchase: 'Awaiting purchase', partially_provided: 'Partly provided', fully_provided: 'Provided', partially_received: 'Partly received', fully_received: 'Received', closed: 'Closed', cancelled: 'Cancelled', rejected: 'Rejected' };

/** Plant and store filters shared by the lists; picking a plant narrows the store list to its stores. */
export function PlantStoreFilter({ value, onChange }: { value: { plantId: string; storeId: string }; onChange: (v: { plantId: string; storeId: string }) => void }) {
  const { plants, stores } = usePlants();
  if (plants.length < 2 && stores.length < 2) return null;
  const shown = stores.filter((s) => !value.plantId || s.plantId === value.plantId);
  return (
    <>
      {plants.length > 1 && <div className="w-44"><Select allowEmpty emptyLabel="All plants" placeholder="All plants" value={value.plantId} onChange={(v) => onChange({ plantId: v, storeId: '' })} options={plants.map((p: any) => ({ value: p.id, label: p.name }))} /></div>}
      {shown.length > 1 && <div className="w-44"><Select allowEmpty emptyLabel="All stores" placeholder="All stores" value={value.storeId} onChange={(v) => onChange({ ...value, storeId: v })} options={shown.map((s: any) => ({ value: s.id, label: s.name }))} /></div>}
    </>
  );
}

/** Group and category filters for item lists; picking a group narrows the category list to it. */
export function GroupCategoryFilter({ value, onChange }: { value: { groupId: string; categoryId: string }; onChange: (v: { groupId: string; categoryId: string }) => void }) {
  const { data } = useQuery({ queryKey: ['inv-tree'], queryFn: () => api.get<any[]>('/inventory/tree'), staleTime: 60_000 });
  const groups = data ?? [];
  if (!groups.length) return null;
  const cats = groups.filter((g) => !value.groupId || g.id === value.groupId).flatMap((g) => g.categories.map((c: any) => ({ value: c.id, label: c.name, hint: value.groupId ? undefined : g.name })));
  return (
    <>
      <div className="w-44"><Select allowEmpty emptyLabel="All groups" placeholder="All groups" value={value.groupId} onChange={(v) => onChange({ groupId: v, categoryId: '' })} options={groups.map((g) => ({ value: g.id, label: g.name }))} /></div>
      <div className="w-48"><Select allowEmpty emptyLabel="All categories" placeholder="All categories" value={value.categoryId} onChange={(v) => onChange({ ...value, categoryId: v })} options={cats} /></div>
    </>
  );
}

/** How much of an item every store holds, with the chosen store marked - helps pick the store for a request line. */
export function StockHint({ stores, qtys, unit, chosen }: { stores: Array<{ id: string; name: string }>; qtys?: Record<string, number>; unit?: string; chosen?: string }) {
  const held = stores.filter((s) => (qtys?.[s.id] ?? 0) > 0);
  if (!held.length) return <p className="text-xs text-warn">Not in stock in any store</p>;
  return <p className="truncate text-xs text-muted">{held.map((s) => <span key={s.id} className={s.id === chosen ? 'font-semibold text-fg' : ''}>{s.name} {num(qtys![s.id])}{unit ? ` ${unit}` : ''}{' · '}</span>)}</p>;
}
