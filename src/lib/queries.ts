import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import type { Option } from '@/components/ui/select';

export interface Person { id: string; name: string; email: string; designation?: string; departmentId?: string | null; managerId?: string | null }

/** Active people of the enterprise - used by every "assign to / approver / owner" picker. */
export function usePeople() {
  const q = useQuery({ queryKey: ['directory'], queryFn: () => api.get<Person[]>('/directory'), staleTime: 5 * 60_000 });
  const options: Option[] = (q.data ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.designation }));
  const byId = new Map((q.data ?? []).map((p) => [p.id, p]));
  return { ...q, people: q.data ?? [], options, byId, nameOf: (id?: string | null) => (id ? byId.get(id)?.name ?? '—' : '—') };
}

export function useDepartments() {
  const q = useQuery({ queryKey: ['departments'], queryFn: () => api.get<any[]>('/departments'), staleTime: 5 * 60_000 });
  return { ...q, options: (q.data ?? []).map((d) => ({ value: d.id, label: d.name })) as Option[] };
}

export function useProjects(enabled = true) {
  const q = useQuery({ queryKey: ['projects', 'options'], queryFn: () => api.get<any[]>('/projects'), enabled, staleTime: 60_000 });
  return { ...q, options: (q.data ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.code })) as Option[] };
}

export const idOf = (x: any): string => x?.id ?? x?._id;

/** Furniture plants with their stores (limited to the plants the person works at); feeds every plant / store picker. */
export function usePlants(enabled = true) {
  const q = useQuery({ queryKey: ['plants'], queryFn: () => api.get<any>('/inventory/plants'), enabled, staleTime: 60_000 });
  const plants: any[] = q.data?.plants ?? [];
  const stores: any[] = [...plants.flatMap((p) => p.stores.map((s: any) => ({ ...s, plantName: p.name }))), ...(q.data?.unassignedStores ?? [])];
  const open = stores.filter((s) => s.active);
  return {
    ...q, plants, stores,
    plantOptions: plants.filter((p) => p.active).map((p) => ({ value: p.id, label: p.name, hint: p.code })) as Option[],
    storeOptions: open.map((s) => ({ value: s.id, label: s.name, hint: s.plantName })) as Option[],
    storesOf: (plantId?: string) => open.filter((s) => s.plantId === plantId),
  };
}

/** People who can hold a plant / store role (they carry the matching "Can be a ..." permission and work at the plant). */
export function useEligible(role: 'plant_head' | 'purchase_manager' | 'store_manager' | 'production_incharge', plantId?: string, enabled = true) {
  const q = useQuery({ queryKey: ['eligible', role, plantId ?? ''], queryFn: () => api.get<any[]>('/inventory/eligible', { role, plantId }), enabled, staleTime: 30_000 });
  return { ...q, options: (q.data ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.designation ?? undefined })) as Option[] };
}
