import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Lock, Plus, Search, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Confirm, Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Checkbox, EmptyState, PageHeader, Skeleton } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { useToast } from '@/lib/toast';

interface Group { module: string; name: string; permissions: Array<{ key: string; label: string }> }

export default function RolesPage() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const manage = can('roles.manage');
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api.get<any[]>('/roles') });
  const catalog = useQuery({ queryKey: ['catalog-permissions'], queryFn: () => api.get<Group[]>('/catalog/permissions'), staleTime: 5 * 60_000 });
  const [selId, setSelId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ name: string; description: string; permissions: Set<string> } | null>(null);
  const [filter, setFilter] = useState('');
  const [creating, setCreating] = useState<{ copyOf?: any } | null>(null);
  const [del, setDel] = useState(false);
  const role = roles.data?.find((r) => r.id === selId) ?? null;

  useEffect(() => { if (!selId && roles.data?.length) setSelId(roles.data[0].id); }, [roles.data, selId]);
  useEffect(() => { if (role) setDraft({ name: role.name, description: role.description ?? '', permissions: new Set(role.permissions) }); }, [role?.id, role?.permissions?.length, roles.dataUpdatedAt]);

  const dirty = !!role && !!draft && !role.isSystem && (draft.name !== role.name || (draft.description || '') !== (role.description || '') || draft.permissions.size !== role.permissions.length || role.permissions.some((p: string) => !draft.permissions.has(p)));
  const starter = useMutation({ mutationFn: () => api.post<{ created: string[] }>('/roles/starter'), onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['roles'] }); toast.success(r.created.length ? `Added ${r.created.length} starter role${r.created.length === 1 ? '' : 's'}: ${r.created.join(', ')}` : 'You already have every starter role'); }, onError: (e) => toast.error(e) });
  const save = useMutation({ mutationFn: () => api.put(`/roles/${role.id}`, { name: draft!.name, description: draft!.description, permissions: [...draft!.permissions] }), onSuccess: () => { toast.success('Role saved', 'Changes apply within a minute.'); qc.invalidateQueries({ queryKey: ['roles'] }); }, onError: (e) => toast.error(e) });
  const create = useMutation({ mutationFn: (b: any) => api.post('/roles', b), onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['roles'] }); setSelId(r.id ?? r._id); setCreating(null); }, onError: (e) => toast.error(e) });

  const groups = useMemo(() => (catalog.data ?? []).map((g) => ({ ...g, permissions: g.permissions.filter((p) => !filter || `${p.label} ${p.key}`.toLowerCase().includes(filter.toLowerCase())) })).filter((g) => g.permissions.length), [catalog.data, filter]);
  const toggle = (k: string) => setDraft((d) => { if (!d) return d; const n = new Set(d.permissions); n.has(k) ? n.delete(k) : n.add(k); return { ...d, permissions: n }; });
  const toggleGroup = (g: Group, on: boolean) => setDraft((d) => { if (!d) return d; const n = new Set(d.permissions); g.permissions.forEach((p) => (on ? n.add(p.key) : n.delete(p.key))); return { ...d, permissions: n }; });
  const locked = !manage || !!role?.isSystem;

  return (
    <>
      <PageHeader title="Roles & access" description="Roles bundle permissions. The list below only shows features that are enabled for your enterprise." actions={manage && <><Button variant="outline" loading={starter.isPending} onClick={() => starter.mutate()} title="Adds the standard studio, furniture, execution and social-media roles that are missing. Existing roles are not changed."><Sparkles />Add starter roles</Button><Button onClick={() => setCreating({})}><Plus />New role</Button></>} />
      <div className="grid gap-6 lg:grid-cols-[17rem_1fr]">
        <div className="space-y-1.5">
          {roles.isLoading ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />) : roles.data?.map((r) => (
            <button key={r.id} onClick={() => setSelId(r.id)} className={cn('flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors', r.id === selId ? 'border-brand/50 bg-brand-soft/60' : 'bg-surface hover:bg-surface-2')}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted">{r.isSystem ? <Lock className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{r.name}</span><span className="block text-xs text-muted">{r.userCount} {r.userCount === 1 ? 'person' : 'people'}{r.isSystem ? ' · all permissions' : ` · ${r.permissions.length} permissions`}</span></span>
            </button>
          ))}
        </div>
        {!role || !draft ? <Card><EmptyState icon={ShieldCheck} title="Select a role" /></Card> : (
          <Card>
            <CardHeader title={<span className="flex items-center gap-2">{role.name}{role.isSystem && <Badge tone="brand">Built-in</Badge>}</span>} description={role.isSystem ? 'The Administrator always has every permission of the enabled modules.' : 'Tick the things people in this role may do.'}
              actions={<>
                {manage && <Button variant="outline" size="sm" onClick={() => setCreating({ copyOf: role })}><Copy />Duplicate</Button>}
                {manage && !role.isSystem && <Button variant="ghost" size="sm" className="text-bad" onClick={() => setDel(true)}><Trash2 />Delete</Button>}
                {dirty && <Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save changes</Button>}
              </>} />
            {!role.isSystem && (
              <div className="grid gap-4 border-b p-5 sm:grid-cols-2">
                <Field label="Name"><Input disabled={locked} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
                <Field label="Description"><Input disabled={locked} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
              </div>
            )}
            <div className="p-5">
              <div className="mb-4 max-w-xs"><Input leading={<Search />} placeholder="Filter permissions…" value={filter} onChange={(e) => setFilter(e.target.value)} /></div>
              <div className="space-y-6">
                {groups.map((g) => {
                  const all = g.permissions.every((p) => role.isSystem || draft.permissions.has(p.key));
                  return (
                    <section key={g.module}>
                      <div className="mb-2 flex items-center justify-between"><h4 className="text-sm font-semibold">{g.name}</h4>{!locked && <button className="text-xs font-medium text-brand hover:underline" onClick={() => toggleGroup(g, !all)}>{all ? 'Clear' : 'Select all'}</button>}</div>
                      <div className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2">
                        {g.permissions.map((p) => (
                          <label key={p.key} className={cn('flex cursor-pointer items-start gap-3 bg-surface px-4 py-3', locked && 'cursor-default')}>
                            <Checkbox className="mt-0.5" disabled={locked} checked={role.isSystem || draft.permissions.has(p.key)} onCheckedChange={() => toggle(p.key)} />
                            <span><span className="block text-sm">{p.label}</span><span className="font-mono text-[11px] text-subtle">{p.key}</span></span>
                          </label>
                        ))}
                        {g.permissions.length % 2 === 1 && <div className="hidden bg-surface sm:block" />}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          </Card>
        )}
      </div>
      <NewRole state={creating} onClose={() => setCreating(null)} onCreate={(b) => create.mutate(b)} loading={create.isPending} />
      <Confirm open={del} onOpenChange={setDel} destructive title={`Delete "${role?.name}"?`} description="People still assigned to this role must be moved first." confirmLabel="Delete role" onConfirm={async () => { try { await api.del(`/roles/${role.id}`); toast.success('Role deleted'); setSelId(null); qc.invalidateQueries({ queryKey: ['roles'] }); } catch (e) { toast.error(e); throw e; } }} />
    </>
  );
}

function NewRole({ state, onClose, onCreate, loading }: { state: { copyOf?: any } | null; onClose: () => void; onCreate: (b: any) => void; loading: boolean }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  useEffect(() => { if (state) { setName(state.copyOf ? `${state.copyOf.name} (copy)` : ''); setDesc(''); } }, [state]);
  return (
    <Modal open={!!state} onOpenChange={(o) => !o && onClose()} title={state?.copyOf ? 'Duplicate role' : 'New role'} description={state?.copyOf ? `Starts with the permissions of ${state.copyOf.name}.` : 'You can choose its permissions next.'}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={loading} disabled={!name.trim()} onClick={() => onCreate({ name: name.trim(), description: desc, permissions: state?.copyOf?.isSystem ? [] : state?.copyOf?.permissions ?? [] })}>Create role</Button></>}>
      <div className="space-y-4"><Field label="Name" required><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label="Description"><Textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} /></Field></div>
    </Modal>
  );
}
