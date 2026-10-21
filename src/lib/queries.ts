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

export function useLocations(enabled = true) {
  const q = useQuery({ queryKey: ['locations'], queryFn: () => api.get<any[]>('/inventory/locations'), enabled, staleTime: 5 * 60_000 });
  return { ...q, options: (q.data ?? []).map((l) => ({ value: l.id ?? l._id, label: l.name, hint: l.kind })) as Option[], list: q.data ?? [] };
}

export function useProjects(enabled = true) {
  const q = useQuery({ queryKey: ['projects', 'options'], queryFn: () => api.get<any[]>('/projects'), enabled, staleTime: 60_000 });
  return { ...q, options: (q.data ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.code })) as Option[] };
}

export const idOf = (x: any): string => x?.id ?? x?._id;
