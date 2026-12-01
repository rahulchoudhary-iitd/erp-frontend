import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Building, Network, Palette, Pencil, Plus, ScrollText, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { Confirm, Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { Avatar, EmptyState, PageHeader, Skeleton } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api, logoSrc } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { ago, fmtDateTime } from '@/lib/format';
import { idOf, usePeople } from '@/lib/queries';
import { useToast } from '@/lib/toast';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { NotificationSettings } from './NotificationSettings';

// ----------------------------------------------------------------------------------- departments
export function DepartmentsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const manage = can('departments.manage');
  const { options: people, nameOf } = usePeople();
  const { data, isLoading } = useQuery({ queryKey: ['departments'], queryFn: () => api.get<any[]>('/departments') });
  const [edit, setEdit] = useState<any | 'new' | null>(null);
  const [del, setDel] = useState<any | null>(null);
  const [form, setForm] = useState({ name: '', code: '', headId: '', parentId: '' });
  useEffect(() => { if (edit) setForm(edit === 'new' ? { name: '', code: '', headId: '', parentId: '' } : { name: edit.name, code: edit.code ?? '', headId: edit.headId ?? '', parentId: edit.parentId ?? '' }); }, [edit]);
  const save = useMutation({
    mutationFn: () => { const b = { name: form.name, code: form.code || undefined, headId: form.headId || null, parentId: form.parentId || null }; return edit === 'new' ? api.post('/departments', b) : api.put(`/departments/${edit.id}`, b); },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['departments'] }); setEdit(null); }, onError: (e) => toast.error(e),
  });
  const name = (id?: string) => data?.find((d) => d.id === id)?.name;
  return (
    <>
      <PageHeader title="Departments" description="Group people to scope holidays, reports and project ownership." actions={manage && <Button onClick={() => setEdit('new')}><Plus />New department</Button>} />
      {isLoading ? <Skeleton className="h-48" /> : !data?.length ? <Card><EmptyState icon={Network} title="No departments yet" description="Create departments such as Design, Production or Accounts." action={manage && <Button onClick={() => setEdit('new')}><Plus />New department</Button>} /></Card> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((d) => (
            <Card key={d.id} className="p-5">
              <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="truncate font-semibold">{d.name}</h3>{d.parentId && <p className="text-xs text-muted">Part of {name(d.parentId)}</p>}</div>
                {manage && <div className="flex gap-1"><Button size="icon-sm" variant="ghost" onClick={() => setEdit(d)} aria-label="Edit"><Pencil /></Button><Button size="icon-sm" variant="ghost" className="text-bad" onClick={() => setDel(d)} aria-label="Delete"><Trash2 /></Button></div>}</div>
              <div className="mt-4 flex items-center justify-between text-sm"><span className="text-muted">{d.memberCount} {d.memberCount === 1 ? 'member' : 'members'}</span>{d.headId && <span className="flex items-center gap-2"><Avatar name={nameOf(d.headId)} size={22} />{nameOf(d.headId)}</span>}</div>
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit === 'new' ? 'New department' : 'Edit department'} footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={save.isPending} disabled={!form.name.trim()} onClick={() => save.mutate()}>Save</Button></>}>
        <div className="space-y-4">
          <Field label="Name" required><Input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Code"><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
          <Field label="Head"><Combobox clearable value={form.headId} onChange={(v) => setForm({ ...form, headId: v })} options={people} placeholder="No head" /></Field>
          <Field label="Parent department"><Select allowEmpty emptyLabel="Top level" value={form.parentId} onChange={(v) => setForm({ ...form, parentId: v })} options={(data ?? []).filter((d) => d.id !== edit?.id).map((d) => ({ value: d.id, label: d.name }))} placeholder="Top level" /></Field>
        </div>
      </Modal>
      <Confirm open={!!del} onOpenChange={(o) => !o && setDel(null)} destructive title={`Delete ${del?.name}?`} confirmLabel="Delete" onConfirm={async () => { try { await api.del(`/departments/${del.id}`); qc.invalidateQueries({ queryKey: ['departments'] }); } catch (e) { toast.error(e); throw e; } }} />
    </>
  );
}

// ----------------------------------------------------------------------------------- settings
const SWATCHES = ['#4f46e5', '#2563eb', '#0891b2', '#059669', '#65a30d', '#d97706', '#dc2626', '#c026d3', '#475569'];
const ZONES = (typeof Intl !== 'undefined' && (Intl as any).supportedValuesOf ? (Intl as any).supportedValuesOf('timeZone') : ['Asia/Kolkata', 'UTC']) as string[];

export function SettingsPage() {
  const { can, refresh } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const manage = can('settings.manage');
  const { data } = useQuery({ queryKey: ['enterprise'], queryFn: () => api.get('/enterprise') });
  const [f, setF] = useState<any>(null);
  useEffect(() => { if (data) setF({ name: data.name, legalName: data.legalName ?? '', addressLine1: data.addressLine1 ?? '', city: data.city ?? '', state: data.state ?? '', pincode: data.pincode ?? '', gstNumber: data.gstNumber ?? '', contactEmail: data.contactEmail ?? '', contactPhone: data.contactPhone ?? '', color: data.branding?.primaryColor ?? '#4f46e5', logoUrl: data.branding?.logoUrl ?? '', ...data.settings }); }, [data]);
  const save = useMutation({
    mutationFn: () => api.patch('/enterprise', {
      name: f.name, legalName: (f.legalName ?? '').trim(), addressLine1: f.addressLine1 || undefined, city: f.city || undefined, state: f.state || undefined, pincode: f.pincode || undefined, gstNumber: f.gstNumber || undefined, contactEmail: f.contactEmail || undefined, contactPhone: f.contactPhone || undefined,
      branding: { primaryColor: f.color, logoUrl: f.logoUrl || undefined },
      settings: { timezone: f.timezone, currency: f.currency, locale: f.locale, poPrefix: f.poPrefix, invoicePrefix: f.invoicePrefix, standardHoursPerDay: +f.standardHoursPerDay, standardDaysPerMonth: +f.standardDaysPerMonth, defaultTaxPercent: +f.defaultTaxPercent, poApprovalThreshold: +f.poApprovalThreshold, poTerms: (f.poTerms ?? '').trim() },
    }),
    onSuccess: async () => { toast.success('Settings saved'); qc.invalidateQueries({ queryKey: ['enterprise'] }); await refresh(); }, onError: (e) => toast.error(e),
  });
  if (!f) return <Skeleton className="h-96" />;
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const d = !manage;
  return (
    <>
      <PageHeader title="Settings" description="Company profile, look & feel and business rules." actions={manage && <Button loading={save.isPending} onClick={() => save.mutate()}>Save changes</Button>} />
      <Tabs defaultValue="profile">
        <TabsList><TabsTrigger value="profile"><Building className="h-4 w-4" />Company</TabsTrigger><TabsTrigger value="brand"><Palette className="h-4 w-4" />Branding</TabsTrigger><TabsTrigger value="rules">Business rules</TabsTrigger></TabsList>
        <TabsContent value="profile"><Card><CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Company name" hint="The name people see in the app"><Input disabled={d} value={f.name} onChange={set('name')} /></Field>
          <Field label="Official name" hint="Registered / legal name. Printed on purchase orders instead of the company name."><Input disabled={d} value={f.legalName} onChange={set('legalName')} placeholder={f.name} /></Field>
          <Field label="Address" className="sm:col-span-2"><Input disabled={d} value={f.addressLine1} onChange={set('addressLine1')} /></Field>
          <Field label="City"><Input disabled={d} value={f.city} onChange={set('city')} /></Field><Field label="State"><Input disabled={d} value={f.state} onChange={set('state')} /></Field>
          <Field label="PIN code"><Input disabled={d} value={f.pincode} onChange={set('pincode')} /></Field><Field label="GSTIN" hint="Printed on purchase orders and invoices"><Input disabled={d} value={f.gstNumber} onChange={set('gstNumber')} /></Field>
          <Field label="Contact e-mail"><Input disabled={d} value={f.contactEmail} onChange={set('contactEmail')} /></Field><Field label="Contact phone"><Input disabled={d} value={f.contactPhone} onChange={set('contactPhone')} /></Field>
        </CardBody></Card></TabsContent>
        <TabsContent value="brand"><Card><CardBody className="space-y-6">
          <div><p className="mb-2 text-sm font-medium">Accent colour</p><div className="flex flex-wrap items-center gap-2">
            {SWATCHES.map((c) => <button key={c} disabled={d} onClick={() => setF({ ...f, color: c })} style={{ background: c }} className={cn('h-9 w-9 rounded-full ring-offset-2 ring-offset-surface transition-transform hover:scale-110', f.color === c && 'ring-2 ring-fg')} aria-label={c} />)}
            <Input className="ml-2 w-28 font-mono" disabled={d} value={f.color} onChange={set('color')} /></div>
            <p className="mt-2 text-xs text-muted">Buttons, links and highlights across the app use this colour for everyone in your enterprise.</p></div>
          <div><p className="mb-2 text-sm font-medium">Logo</p><div className="flex items-center gap-4">
            {f.logoUrl ? <img src={logoSrc(f.logoUrl)} alt="" className="h-14 w-14 rounded-xl border object-cover" /> : <div className="flex h-14 w-14 items-center justify-center rounded-xl border bg-surface-2 text-muted"><Building /></div>}
            {!d && <label className="inline-flex"><input type="file" accept="image/*" hidden onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; try { const r = await api.upload(file, 'branding'); setF({ ...f, logoUrl: r.key }); } catch (er) { toast.error(er); } }} /><span className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border bg-surface px-4 text-sm font-medium shadow-sm hover:bg-surface-2"><Upload className="h-4 w-4" />Upload</span></label>}
          </div></div>
        </CardBody></Card></TabsContent>
        <TabsContent value="rules"><Card><CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Time zone" hint="Attendance, due dates and reports use this"><Select disabled={d} value={f.timezone} onChange={(v) => setF({ ...f, timezone: v })} options={ZONES.map((z) => ({ value: z, label: z }))} /></Field>
          <Field label="Currency"><Input disabled={d} value={f.currency} onChange={set('currency')} maxLength={3} /></Field>
          <Field label="Number format locale" hint="e.g. en-IN groups digits as 12,34,567"><Input disabled={d} value={f.locale} onChange={set('locale')} /></Field>
          <Field label="Default tax rate %"><Input type="number" disabled={d} value={f.defaultTaxPercent} onChange={set('defaultTaxPercent')} /></Field>
          <Field label="Purchase order prefix"><Input disabled={d} value={f.poPrefix} onChange={set('poPrefix')} /></Field><Field label="Invoice prefix"><Input disabled={d} value={f.invoicePrefix} onChange={set('invoicePrefix')} /></Field>
          <Field label="PO auto-approval limit" hint="Orders up to this value need no approval. 0 = every order needs approval."><Input type="number" min="0" disabled={d} value={f.poApprovalThreshold} onChange={set('poApprovalThreshold')} /></Field>
          <Field label="Default purchase order terms and conditions" hint="Pre-filled on every new purchase order, where it can be changed. Printed at the bottom of the PO." className="sm:col-span-2"><Textarea rows={5} disabled={d} value={f.poTerms ?? ''} onChange={set('poTerms')} placeholder={'e.g.\n1. Payment within 30 days of receipt of goods.\n2. Goods must match the specification; rejected goods will be returned.'} /></Field>
          <div className="grid grid-cols-2 gap-4"><Field label="Hours / day" hint="Costs monthly & daily wages"><Input type="number" disabled={d} value={f.standardHoursPerDay} onChange={set('standardHoursPerDay')} /></Field><Field label="Days / month"><Input type="number" disabled={d} value={f.standardDaysPerMonth} onChange={set('standardDaysPerMonth')} /></Field></div>
        </CardBody></Card></TabsContent>
      </Tabs>
      <p className="mt-6 text-sm text-muted">Need to turn features on or off? Ask your platform administrator. <Link className="text-brand hover:underline" to="/roles">Review roles</Link></p>
    </>
  );
}

// ----------------------------------------------------------------------------------- audit
const ACTION_TONE = (a: string) => (a.includes('delete') || a.includes('reject') || a.includes('cancel') || a.includes('suspend') ? 'bad' : a.includes('creat') || a.includes('approv') ? 'ok' : 'neutral') as any;
export function AuditPage() {
  const [page, setPage] = useState(1);
  const [entityType, setEntityType] = useState('');
  const { data, isLoading } = useQuery({ queryKey: ['audit', page, entityType], queryFn: () => api.get('/audit', { page, limit: 40, entityType }), placeholderData: (p) => p });
  const cols = [
    { header: 'When', accessorKey: 'createdAt', cell: ({ getValue }: any) => <span className="whitespace-nowrap text-muted">{fmtDateTime(getValue())}</span> },
    { header: 'Who', accessorKey: 'actorName', cell: ({ getValue }: any) => getValue() ?? <span className="text-subtle">system</span> },
    { header: 'Action', accessorKey: 'action', cell: ({ getValue }: any) => <Badge tone={ACTION_TONE(getValue())} className="font-mono">{getValue()}</Badge> },
    { header: 'Entity', accessorKey: 'entityType', cell: ({ row: { original: r } }: any) => <span className="text-muted">{r.entityType}</span> },
    { header: 'Details', accessorKey: 'meta', enableSorting: false, cell: ({ getValue }: any) => <code className="line-clamp-1 max-w-md text-xs text-muted">{getValue() ? JSON.stringify(getValue()) : ''}</code> },
  ];
  return (
    <>
      <PageHeader title="Audit log" description="Who changed what, and when." actions={<div className="w-44"><Select allowEmpty emptyLabel="All entities" placeholder="All entities" value={entityType} onChange={(v) => { setEntityType(v); setPage(1); }} options={['user', 'role', 'department', 'shift', 'device', 'leave_request', 'material_request', 'stock_adjustment', 'purchase_order', 'invoice', 'project', 'deliverable', 'enterprise'].map((x) => ({ value: x, label: x.replace(/_/g, ' ') }))} /></div>} />
      <DataTable dense columns={cols as any} data={data?.items} loading={isLoading} page={data && { page, limit: 40, total: data.total, onChange: setPage }} empty={{ icon: ScrollText, title: 'No activity recorded yet' }} />
    </>
  );
}

// ----------------------------------------------------------------------------------- notifications
export function NotificationsPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [unread, setUnread] = useState(false);
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({ queryKey: ['notifications', 'page', unread, page], queryFn: () => api.get('/notifications', { unread, page, limit: 30 }), placeholderData: (p) => p });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['notifications'] }); qc.invalidateQueries({ queryKey: ['notif-count'] }); };
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') === 'settings' ? 'settings' : 'inbox';
  return (
    <>
      <PageHeader title="Notifications" actions={tab === 'inbox' && <><Button variant={unread ? 'soft' : 'outline'} onClick={() => { setUnread(!unread); setPage(1); }}>Unread only</Button><Button variant="outline" onClick={async () => { await api.post('/notifications/read-all'); refresh(); }}>Mark all read</Button></>} />
      <Tabs value={tab} onValueChange={(v) => setSp(v === 'settings' ? { tab: 'settings' } : {}, { replace: true })}>
        <TabsList><TabsTrigger value="inbox">All notifications</TabsTrigger><TabsTrigger value="settings">Settings</TabsTrigger></TabsList>
        <TabsContent value="settings"><NotificationSettings /></TabsContent>
        <TabsContent value="inbox">
      <Card className="divide-y overflow-hidden">
        {isLoading ? [0, 1, 2, 3].map((i) => <div key={i} className="p-4"><Skeleton className="h-10" /></div>) : !data?.items?.length ? <EmptyState icon={Bell} title="Nothing to show" description="You're all caught up." /> : data.items.map((n: any) => (
          <button key={idOf(n)} onClick={async () => { await api.post(`/notifications/${idOf(n)}/read`); refresh(); if (n.link) nav(n.link); }} className={cn('flex w-full gap-4 px-5 py-4 text-left hover:bg-surface-2/60', !n.readAt && 'bg-brand-soft/30')}>
            <span className={cn('mt-2 h-2 w-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-brand')} />
            <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{n.title}</span>{n.body && <span className="mt-0.5 block text-sm text-muted">{n.body}</span>}</span>
            <span className="shrink-0 text-xs text-subtle">{ago(n.createdAt)}</span>
          </button>
        ))}
      </Card>
      {data && data.total > 30 && <div className="mt-4 flex justify-center gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page * 30 >= data.total} onClick={() => setPage(page + 1)}>Next</Button></div>}
        </TabsContent>
      </Tabs>
    </>
  );
}
