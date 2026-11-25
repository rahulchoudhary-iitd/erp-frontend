import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, Copy, Pencil, Plus, Power, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { z } from 'zod';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { Confirm, Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Avatar, PageHeader, Skeleton, Switch } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fmtDate } from '@/lib/format';
import { iconFor } from '@/lib/icons';
import { useToast } from '@/lib/toast';
import { useDebounced } from '@/lib/hooks';

interface Mod { key: string; name: string; description: string; group: string; core?: boolean; dependsOn?: string[]; permissions: Array<{ key: string; label: string }>; navCount: number }

function useCatalog() {
  return useQuery({ queryKey: ['catalog-modules'], queryFn: () => api.get<Mod[]>('/catalog/modules'), staleTime: 10 * 60_000 });
}

/** Module chooser used on enterprise creation and on the detail page. Dependencies switch on automatically. */
function ModulePicker({ value, onChange, disabled }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const { data, isLoading } = useCatalog();
  const mods = data ?? [];
  const sel = new Set(value);
  const requiredBy = (k: string) => mods.filter((m) => sel.has(m.key) && m.dependsOn?.includes(k) && !m.core).map((m) => m.name);
  const toggle = (m: Mod) => {
    const next = new Set(sel);
    if (next.has(m.key)) {
      if (requiredBy(m.key).length) return;
      next.delete(m.key);
    } else {
      const add = (k: string) => { if (next.has(k)) return; next.add(k); mods.find((x) => x.key === k)?.dependsOn?.forEach(add); };
      add(m.key);
    }
    onChange([...next]);
  };
  if (isLoading) return <div className="grid gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>;
  const groups = [...new Set(mods.map((m) => m.group))];
  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">{g}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {mods.filter((m) => m.group === g).map((m) => {
              const on = m.core || sel.has(m.key);
              const locked = m.core || requiredBy(m.key).length > 0;
              return (
                <button type="button" key={m.key} disabled={disabled || m.core} onClick={() => toggle(m)}
                  className={cn('flex gap-3 rounded-xl border p-4 text-left transition-all', on ? 'border-brand/60 bg-brand-soft/50 ring-1 ring-brand/20' : 'hover:border-border-strong hover:bg-surface-2/50', (disabled || m.core) && 'cursor-default')}>
                  <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border', on ? 'border-brand bg-brand text-brand-fg' : 'border-border-strong')}>{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">{m.name}{m.core && <Badge>Always on</Badge>}{!m.core && locked && on && <Badge tone="outline">Required by {requiredBy(m.key)[0]}</Badge>}</span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-muted">{m.description}</span>
                    {m.dependsOn?.length ? <span className="mt-1 block text-xs text-subtle">Needs {m.dependsOn.map((d) => mods.find((x) => x.key === d)?.name ?? d).join(', ')}</span> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function CopyLink({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-surface-2 p-2">
      <code className="min-w-0 flex-1 truncate text-xs">{url}</code>
      <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 1500); }}>{done ? <Check /> : <Copy />}{done ? 'Copied' : 'Copy'}</Button>
    </div>
  );
}

const createSchema = z.object({
  name: z.string().min(2, 'Enter the enterprise name'),
  contactEmail: z.string().email('Invalid e-mail').optional().or(z.literal('')),
  contactPhone: z.string().optional(),
  city: z.string().optional(), state: z.string().optional(), gstNumber: z.string().optional(),
  adminName: z.string().min(2, 'Enter the administrator\'s name'),
  adminEmail: z.string().email('Enter a valid e-mail'),
});

function CreateEnterprise({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { data: catalog } = useCatalog();
  const [step, setStep] = useState(0);
  const [modules, setModules] = useState<string[]>([]);
  const [result, setResult] = useState<{ url: string; email: string; name: string } | null>(null);
  const f = useForm({ resolver: zodResolver(createSchema), defaultValues: { name: '', contactEmail: '', contactPhone: '', city: '', state: '', gstNumber: '', adminName: '', adminEmail: '' } });
  const m = useMutation({
    mutationFn: (v: z.infer<typeof createSchema>) => api.post('/platform/enterprises', {
      name: v.name, modules, contactEmail: v.contactEmail || undefined, contactPhone: v.contactPhone || undefined, city: v.city || undefined, state: v.state || undefined, gstNumber: v.gstNumber || undefined,
      admin: { name: v.adminName, email: v.adminEmail },
    }),
    onSuccess: (r, v) => { setResult({ url: r.setPasswordUrl, email: v.adminEmail, name: v.name }); qc.invalidateQueries({ queryKey: ['enterprises'] }); },
    onError: (e) => toast.error(e),
  });
  const close = (o: boolean) => { onOpenChange(o); if (!o) setTimeout(() => { setStep(0); setResult(null); f.reset(); setModules([]); }, 200); };
  const steps = ['Details', 'Modules', 'Administrator'];

  if (result) {
    return (
      <Modal open={open} onOpenChange={close} title={`${result.name} is ready`} description="Share this link with the administrator so they can set a password." footer={<Button onClick={() => close(false)}>Done</Button>}>
        <div className="space-y-4">
          <p className="text-sm">An invitation was e-mailed to <b>{result.email}</b> (if SMTP is configured). The link below is valid for 72 hours and can be re-issued from the enterprise page.</p>
          <CopyLink url={result.url} />
        </div>
      </Modal>
    );
  }
  return (
    <Modal open={open} onOpenChange={close} size="xl" title="New enterprise" description="Create a workspace, pick its features and invite its first administrator."
      footer={<>
        {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
        {step < 2 ? <Button onClick={async () => { if (step === 0 && !(await f.trigger(['name', 'contactEmail']))) return; setStep(step + 1); }}>Continue</Button>
          : <Button loading={m.isPending} onClick={f.handleSubmit((v) => m.mutate(v))}>Create enterprise</Button>}
      </>}>
      <ol className="mb-6 flex items-center gap-2 text-sm">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold', i <= step ? 'bg-brand text-brand-fg' : 'bg-surface-2 text-muted')}>{i + 1}</span>
            <span className={cn('font-medium', i === step ? 'text-fg' : 'text-muted')}>{s}</span>
            {i < steps.length - 1 && <span className="mx-1 h-px w-8 bg-border" />}
          </li>
        ))}
      </ol>
      <form onSubmit={(e) => e.preventDefault()}>
        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Enterprise name" required error={f.formState.errors.name?.message} className="sm:col-span-2"><Input autoFocus {...f.register('name')} /></Field>
            <Field label="Contact e-mail" error={f.formState.errors.contactEmail?.message}><Input type="email" {...f.register('contactEmail')} /></Field>
            <Field label="Contact phone"><Input {...f.register('contactPhone')} /></Field>
            <Field label="City"><Input {...f.register('city')} /></Field>
            <Field label="State"><Input {...f.register('state')} /></Field>
            <Field label="GSTIN" className="sm:col-span-2"><Input {...f.register('gstNumber')} /></Field>
          </div>
        )}
        {step === 1 && (<><p className="mb-4 text-sm text-muted">Core (people, roles, settings) is always on. Switch on what this enterprise needs - you can change it any time.</p><ModulePicker value={modules} onChange={setModules} />
          <p className="mt-4 text-xs text-muted">{modules.length} optional module{modules.length === 1 ? '' : 's'} selected{catalog ? ` of ${catalog.filter((c) => !c.core).length}` : ''}.</p></>)}
        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <p className="text-sm text-muted sm:col-span-2">This person becomes the enterprise's Administrator and can create roles, people and settings.</p>
            <Field label="Administrator name" required error={f.formState.errors.adminName?.message}><Input autoFocus {...f.register('adminName')} /></Field>
            <Field label="Administrator e-mail" required error={f.formState.errors.adminEmail?.message}><Input type="email" {...f.register('adminEmail')} /></Field>
          </div>
        )}
      </form>
    </Modal>
  );
}

export function EnterprisesPage() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [creating, setCreating] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['enterprises', dq], queryFn: () => api.get<any[]>('/platform/enterprises', { q: dq }) });
  const cols = useMemo(() => [
    { header: 'Enterprise', accessorKey: 'name', cell: ({ row: { original: e } }: any) => (<div className="flex items-center gap-3"><Avatar name={e.name} size={36} /><div className="min-w-0"><p className="truncate font-medium">{e.name}</p><p className="truncate text-xs text-muted">{e.slug}</p></div></div>) },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
    { header: 'Users', accessorKey: 'userCount', cell: ({ row: { original: e } }: any) => <span className="tabular-nums">{e.activeUserCount}<span className="text-muted"> / {e.userCount}</span></span> },
    { header: 'Modules', accessorKey: 'enabledModules', enableSorting: false, cell: ({ getValue }: any) => <span className="text-muted">{getValue().filter((k: string) => k !== 'core').length} enabled</span> },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="text-muted">{fmtDate(getValue())}</span> },
  ], []);
  return (
    <>
      <PageHeader title="Enterprises" description="Every company running on the platform." actions={<Button onClick={() => setCreating(true)}><Plus />New enterprise</Button>} />
      <div className="mb-4 max-w-sm"><Input leading={<Search />} placeholder="Search enterprises…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <DataTable columns={cols as any} data={data} loading={isLoading} onRowClick={(e: any) => nav(`/platform/enterprises/${e.id}`)} empty={{ icon: Building2, title: 'No enterprises yet', description: 'Create the first one to get started.', action: <Button onClick={() => setCreating(true)}><Plus />New enterprise</Button> }} />
      <CreateEnterprise open={creating} onOpenChange={setCreating} />
    </>
  );
}

const adminSchema = z.object({
  name: z.string().min(2, 'Enter the administrator\'s name'),
  email: z.string().email('Enter a valid e-mail'),
});

function EditAdmin({ enterpriseId, admin, onClose, onInvite }: { enterpriseId: string; admin: { id: string; name: string; email: string } | null; onClose: () => void; onInvite: (url: string) => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const f = useForm({ resolver: zodResolver(adminSchema), values: { name: admin?.name ?? '', email: admin?.email ?? '' } });
  const m = useMutation({
    mutationFn: (v: z.infer<typeof adminSchema>) => api.patch(`/platform/enterprises/${enterpriseId}/admins/${admin!.id}`, v),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['enterprise', enterpriseId] });
      onClose();
      if (r.inviteUrl) onInvite(r.inviteUrl);
      else toast.success('Administrator updated', r.admin.email !== admin!.email ? `They now sign in with ${r.admin.email}.` : undefined);
    },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal open={!!admin} onOpenChange={(o) => !o && onClose()} title="Edit administrator" description="Changing the e-mail cancels any pending invitation; a new one is sent to the new address if they have not set a password yet."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={f.handleSubmit((v) => m.mutate(v))}>Save</Button></>}>
      <div className="space-y-4">
        <Field label="Name" required error={f.formState.errors.name?.message}><Input {...f.register('name')} /></Field>
        <Field label="E-mail" required error={f.formState.errors.email?.message}><Input type="email" autoFocus {...f.register('email')} /></Field>
      </div>
    </Modal>
  );
}

const PROFILE_FIELDS: Array<{ key: string; label: string; type?: string; wide?: boolean; placeholder?: string }> = [
  { key: 'name', label: 'Display name', wide: true },
  { key: 'legalName', label: 'Legal name', wide: true },
  { key: 'gstNumber', label: 'GSTIN', placeholder: '22AAAAA0000A1Z5' },
  { key: 'registrationNumber', label: 'Registration no. (CIN)' },
  { key: 'contactEmail', label: 'E-mail', type: 'email' },
  { key: 'contactPhone', label: 'Phone', type: 'tel' },
  { key: 'addressLine1', label: 'Address line 1', wide: true },
  { key: 'addressLine2', label: 'Address line 2', wide: true },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'pincode', label: 'PIN code' },
  { key: 'country', label: 'Country' },
];

function EditProfile({ ent, open, onClose }: { ent: any; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const initial = () => Object.fromEntries(PROFILE_FIELDS.map((f) => [f.key, ent?.[f.key] ?? '']));
  const [v, setV] = useState<Record<string, string>>(initial);
  const [shownFor, setShownFor] = useState(open);
  if (open !== shownFor) { setShownFor(open); if (open) setV(initial()); }
  const emailBad = !!v.contactEmail?.trim() && !/^\S+@\S+\.\S+$/.test(v.contactEmail.trim());
  const nameBad = !v.name?.trim();
  const changes = Object.fromEntries(PROFILE_FIELDS.filter((f) => (v[f.key] ?? '').trim() !== (ent?.[f.key] ?? '')).map((f) => [f.key, (v[f.key] ?? '').trim()]));
  const m = useMutation({
    mutationFn: () => api.patch(`/platform/enterprises/${ent.id ?? ent._id}`, changes),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['enterprise'] }); qc.invalidateQueries({ queryKey: ['enterprises'] }); toast.success('Profile updated'); onClose(); },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Edit enterprise profile" description="Shown to the enterprise and on its documents. Leave a field empty to clear it."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={nameBad || emailBad || !Object.keys(changes).length} onClick={() => m.mutate()}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {PROFILE_FIELDS.map((f) => (
          <div key={f.key} className={f.wide ? 'sm:col-span-2' : undefined}>
            <Field label={f.label} required={f.key === 'name'} error={f.key === 'name' && nameBad ? 'The enterprise needs a name' : f.key === 'contactEmail' && emailBad ? 'Enter a valid e-mail' : undefined}>
              <Input type={f.type ?? 'text'} placeholder={f.placeholder} value={v[f.key] ?? ''} onChange={(e) => setV({ ...v, [f.key]: f.key === 'gstNumber' ? e.target.value.toUpperCase() : e.target.value })} />
            </Field>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function EnterpriseDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['enterprise', id], queryFn: () => api.get(`/platform/enterprises/${id}`) });
  const [mods, setMods] = useState<string[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [invite, setInvite] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string; email: string } | null>(null);
  const [editProfile, setEditProfile] = useState(false);
  const ent = data?.enterprise;
  const current: string[] = mods ?? ent?.enabledModules ?? [];
  const dirty = mods !== null && JSON.stringify([...mods].sort()) !== JSON.stringify([...(ent?.enabledModules ?? [])].sort());
  const save = useMutation({ mutationFn: () => api.put(`/platform/enterprises/${id}/modules`, { modules: current.filter((k) => k !== 'core') }), onSuccess: () => { toast.success('Modules updated', 'Takes effect for everyone within a minute.'); setMods(null); qc.invalidateQueries({ queryKey: ['enterprise', id] }); }, onError: (e) => toast.error(e) });
  const status = useMutation({ mutationFn: (s: string) => api.put(`/platform/enterprises/${id}/status`, { status: s }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['enterprise', id] }); qc.invalidateQueries({ queryKey: ['enterprises'] }); }, onError: (e) => toast.error(e) });
  if (isLoading || !ent) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
  const suspended = ent.status === 'suspended';
  return (
    <>
      <PageHeader back={<Link to="/platform/enterprises" className="mb-2 inline-block text-sm text-muted hover:text-fg">← Enterprises</Link>} title={<span className="flex items-center gap-3">{ent.name}<StatusBadge status={ent.status} /></span>} description={`${ent.slug} · created ${fmtDate(ent.createdAt)} · ${data.userCount} people`}
        actions={<Button variant={suspended ? 'default' : 'outline'} onClick={() => (suspended ? status.mutate('active') : setConfirm(true))}><Power />{suspended ? 'Reactivate' : 'Suspend'}</Button>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card>
          <CardHeader title="Modules" description="Choose the features this enterprise can use." actions={dirty && <><Button variant="ghost" size="sm" onClick={() => setMods(null)}>Discard</Button><Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save changes</Button></>} />
          <CardBody><ModulePicker value={current} onChange={setMods} /></CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Administrators" />
            <CardBody className="space-y-3">
              {data.admins.map((a: any) => (
                <div key={a.id} className="flex items-center gap-3">
                  <Avatar name={a.name} />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{a.name}</p><p className="truncate text-xs text-muted">{a.email}</p></div>
                  <Button size="icon-sm" variant="ghost" onClick={() => setEditing(a)} aria-label={`Edit ${a.name}`}><Pencil /></Button>
                  {a.status === 'invited' ? <Button size="sm" variant="outline" onClick={async () => { try { const r = await api.post(`/platform/enterprises/${id}/admins/${a.id}/invite`); setInvite(r.url); } catch (e) { toast.error(e); } }}>Re-invite</Button> : <StatusBadge status={a.status} />}
                </div>
              ))}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Profile" actions={<Button size="sm" variant="ghost" onClick={() => setEditProfile(true)}><Pencil />Edit</Button>} />
            <CardBody className="space-y-2 text-sm">
              {[['Legal name', ent.legalName], ['GSTIN', ent.gstNumber], ['Reg. no.', ent.registrationNumber], ['E-mail', ent.contactEmail], ['Phone', ent.contactPhone], ['Address', [ent.addressLine1, ent.addressLine2].filter(Boolean).join(', ')], ['City', [ent.city, ent.state, ent.pincode].filter(Boolean).join(', ')], ['Country', ent.country]].map(([k, v]) => (
                <div key={k as string} className="flex justify-between gap-4"><span className="shrink-0 text-muted">{k}</span><span className="truncate text-right" title={(v as string) || undefined}>{v || '—'}</span></div>
              ))}
            </CardBody>
          </Card>
        </div>
      </div>
      <Confirm open={confirm} onOpenChange={setConfirm} destructive title={`Suspend ${ent.name}?`} description="Nobody in this enterprise will be able to sign in or use the API until you reactivate it. Their data is kept." confirmLabel="Suspend" onConfirm={() => status.mutateAsync('suspended')} />
      <EditProfile ent={ent} open={editProfile} onClose={() => setEditProfile(false)} />
      <EditAdmin enterpriseId={id!} admin={editing} onClose={() => setEditing(null)} onInvite={setInvite} />
      <Modal open={!!invite} onOpenChange={() => setInvite(null)} title="Invitation link" description="Valid for 72 hours" footer={<Button onClick={() => setInvite(null)}>Done</Button>}>{invite && <CopyLink url={invite} />}</Modal>
    </>
  );
}

export function ModuleCatalogPage() {
  const { data, isLoading } = useCatalog();
  return (
    <>
      <PageHeader title="Module catalog" description="Everything the platform can switch on for an enterprise. Add features in code; they appear here automatically." />
      {isLoading ? <Skeleton className="h-64" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data!.map((m) => (
            <Card key={m.key} className="p-5">
              <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{m.name}</h3>{m.core ? <Badge tone="brand">Always on</Badge> : <Badge>{m.group}</Badge>}</div>
              <p className="mt-1.5 text-sm text-muted">{m.description}</p>
              <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-subtle">{m.permissions.length} permissions · {m.navCount} menu items</p>
              <div className="mt-2 flex flex-wrap gap-1.5">{m.permissions.slice(0, 6).map((p) => <Badge key={p.key} tone="outline" className="font-mono text-[10px]">{p.key}</Badge>)}{m.permissions.length > 6 && <Badge tone="outline">+{m.permissions.length - 6}</Badge>}</div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
void iconFor; void Users; void Switch;
