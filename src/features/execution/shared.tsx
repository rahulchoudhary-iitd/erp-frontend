import { useQuery } from '@tanstack/react-query';
import { Combobox } from '@/components/ui/combobox';
import { api } from '@/lib/api';

export interface ExecItem { id: string; name: string; unit: string; group?: string; storeQty: number; reorderLevel?: number | null; active: boolean; low: boolean }

export const useExecItems = (includeInactive = false) =>
  useQuery({ queryKey: ['exec-items', includeInactive], queryFn: () => api.get<ExecItem[]>('/execution/items', { includeInactive }), staleTime: 30_000 });

export const useExecVendors = () => useQuery({ queryKey: ['exec-vendors'], queryFn: () => api.get<any[]>('/execution/vendors'), staleTime: 60_000 });

export function ExecItemPicker({ value, onChange, placeholder = 'Find an item…' }: { value?: string; onChange: (id: string, item?: ExecItem) => void; placeholder?: string }) {
  const { data } = useExecItems();
  const items = data ?? [];
  return <Combobox value={value} onChange={(v) => onChange(v, items.find((i) => i.id === v))} options={items.map((i) => ({ value: i.id, label: i.name, hint: `${i.storeQty} ${i.unit} in store` }))} placeholder={placeholder} emptyText="No matching items" />;
}

export const LINE_LABEL: Record<string, string> = { created: 'Awaiting decision', approved: 'Approved', rejected: 'Not approved', cancelled: 'Cancelled', received: 'Received' };
export const REQ_LABEL: Record<string, string> = { pending: 'Pending', approved: 'In progress', received: 'Received', closed: 'Closed' };
export const channelLabel = (f: any) => (f.kind === 'store' ? 'Central store' : f.kind === 'site' ? `Site: ${f.fromSiteName}` : f.kind === 'local' ? 'Bought locally by the site' : 'Vendor purchase');
export const reqNo = (n: number) => `SR-${String(n).padStart(4, '0')}`;
