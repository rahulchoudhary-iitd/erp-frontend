import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Combobox } from '@/components/ui/combobox';
import { api } from '@/lib/api';
import { Select } from '@/components/ui/select';
import { useDebounced } from '@/lib/hooks';
import { num } from '@/lib/format';
import { usePlants } from '@/lib/queries';

/** Item picker with server-side search over the stock endpoint. */
export function ItemPicker({ value, onChange, selectedLabel, placeholder = 'Find an item…' }: { value?: string; onChange: (id: string, item?: any) => void; selectedLabel?: string; placeholder?: string }) {
  const [s, setS] = useState('');
  const dq = useDebounced(s, 250);
  const { data, isFetching } = useQuery({ queryKey: ['item-search', dq], queryFn: () => api.get('/inventory/stock', { q: dq, limit: 30 }), staleTime: 15_000 });
  const items: any[] = data?.items ?? [];
  const opts = items.map((i) => ({ value: i.id, label: i.name, hint: `${i.qty} ${i.unit}` }));
  if (value && !opts.find((o) => o.value === value) && selectedLabel) opts.unshift({ value, label: selectedLabel, hint: '' });
  return <Combobox value={value} onChange={(v) => onChange(v, items.find((i) => i.id === v))} options={opts} onSearch={setS} loading={isFetching} placeholder={placeholder} emptyText="No matching items" />;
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

/** How much of an item every store holds, with the chosen store marked - helps pick the store for a request line. */
export function StockHint({ stores, qtys, unit, chosen }: { stores: Array<{ id: string; name: string }>; qtys?: Record<string, number>; unit?: string; chosen?: string }) {
  const held = stores.filter((s) => (qtys?.[s.id] ?? 0) > 0);
  if (!held.length) return <p className="text-xs text-warn">Not in stock in any store</p>;
  return <p className="truncate text-xs text-muted">{held.map((s) => <span key={s.id} className={s.id === chosen ? 'font-semibold text-fg' : ''}>{s.name} {num(qtys![s.id])}{unit ? ` ${unit}` : ''}{' · '}</span>)}</p>;
}
