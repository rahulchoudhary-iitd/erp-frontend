import { useAuth } from './auth';

/** Business lines: every deliverable belongs to one, and each is run by its own people. */
export type LineKey = 'studio' | 'furniture' | 'execution';
export const LINES: Array<{ key: LineKey; label: string; module: string; perm: string; view: string; tone: 'brand' | 'warn' | 'info' }> = [
  { key: 'studio', label: 'Studio', module: 'projects', perm: 'deliverables.manage_studio', view: 'deliverables.view_studio', tone: 'brand' },
  { key: 'furniture', label: 'Furniture', module: 'inventory', perm: 'deliverables.manage_furniture', view: 'deliverables.view_furniture', tone: 'warn' },
  { key: 'execution', label: 'Execution', module: 'execution', perm: 'deliverables.manage_execution', view: 'deliverables.view_execution', tone: 'info' },
];
export const lineLabel = (k?: string) => LINES.find((l) => l.key === k)?.label ?? 'Studio';
export const lineTone = (k?: string) => LINES.find((l) => l.key === k)?.tone ?? 'brand';

/** What the signed-in person may do with each line (mirrors the server's rule). */
export function useLines() {
  const { can, hasModule } = useAuth();
  // only the lines this person may see: their own view / manage permission, or the all-lines ones
  const enabled = LINES.filter((l) => hasModule(l.module) && can('deliverables.view_all_lines', 'deliverables.manage', l.view, l.perm));
  const canManage = (k?: string) => { const l = LINES.find((x) => x.key === (k ?? 'studio')); return !!l && hasModule(l.module) && can('deliverables.manage', l.perm); };
  return { enabled, canManage, manageable: enabled.filter((l) => canManage(l.key)) };
}
