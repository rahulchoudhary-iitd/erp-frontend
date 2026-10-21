import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Combobox } from '@/components/ui/combobox';
import { api } from '@/lib/api';
import { useDebounced } from '@/lib/hooks';

/** Item picker with server-side search over the stock endpoint. */
export function ItemPicker({ value, onChange, selectedLabel, placeholder = 'Find an item…', locationId }: { value?: string; onChange: (id: string, item?: any) => void; selectedLabel?: string; placeholder?: string; locationId?: string }) {
  const [s, setS] = useState('');
  const dq = useDebounced(s, 250);
  const { data, isFetching } = useQuery({ queryKey: ['item-search', dq, locationId], queryFn: () => api.get('/inventory/stock', { q: dq, limit: 30, locationId }), staleTime: 15_000 });
  const items: any[] = data?.items ?? [];
  const opts = items.map((i) => ({ value: i.id, label: i.name, hint: `${i.qty} ${i.unit}` }));
  if (value && !opts.find((o) => o.value === value) && selectedLabel) opts.unshift({ value, label: selectedLabel, hint: '' });
  return <Combobox value={value} onChange={(v) => onChange(v, items.find((i) => i.id === v))} options={opts} onSearch={setS} loading={isFetching} placeholder={placeholder} emptyText="No matching items" />;
}

export const REQ_STATUS_LABEL: Record<string, string> = { pending: 'Pending', approved: 'Approved', awaiting_purchase: 'Awaiting purchase', partially_provided: 'Partly provided', fully_provided: 'Provided', partially_received: 'Partly received', fully_received: 'Received', cancelled: 'Cancelled', rejected: 'Rejected' };
