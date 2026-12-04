import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, MoreHorizontal, Plus, Search, UserCog, UserX, UserCheck, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox, MultiCombobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { DatePicker } from '@/components/ui/date-picker';
import { Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { DropdownContent, DropdownItem, DropdownMenu, DropdownSeparator, DropdownTrigger } from '@/components/ui/menus';
import { Avatar, PageHeader, Switch } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDebounced } from '@/lib/hooks';
import { idOf, useDepartments, usePeople, usePlants } from '@/lib/queries';
import { useToast } from '@/lib/toast';

const schema = z.object({
  name: z.string().min(2, 'Enter a name'),
  email: z.string().email('Enter a valid e-mail'),
  roleId: z.string().min(1, 'Choose a role'),
  departmentId: z.string().optional(), managerId: z.string().optional(),
  employeeCode: z.string().optional(), phone: z.string().optional(), designation: z.string().optional(), joiningDate: z.string().optional(),
  biometricId: z.string().optional(), shiftId: z.string().optional(), hourlyRate: z.coerce.number().min(0).optional(),
  attendanceTracked: z.boolean().default(true), sendInvite: z.boolean().default(true),
});
type FormV = z.infer<typeof schema>;

function PersonForm({ person, onClose }: { person?: any; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { hasModule, can } = useAuth();
  const { options: people } = usePeople();
  const seePlants = hasModule('inventory') && can('inventory.view', 'inventory.plants_manage', 'inventory.assign_plant_roles', 'inventory.assign_store_managers');
  const { plantOptions } = usePlants(seePlants);
  const [allPlants, setAllPlants] = useState<boolean>(person ? person.allPlants !== false : true);
  const [plantIds, setPlantIds] = useState<string[]>((person?.plantIds ?? []).map(String));
  const { options: depts } = useDepartments();
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api.get<any[]>('/roles') });
  const shifts = useQuery({ queryKey: ['shifts'], queryFn: () => api.get<any[]>('/attendance/shifts'), enabled: hasModule('attendance') });
  const [link, setLink] = useState<string | null>(null);
  const editing = !!person;
  const f = useForm<FormV>({
    resolver: zodResolver(schema) as any,
    defaultValues: person ? { name: person.name, email: person.email, roleId: String(person.roleId), departmentId: person.departmentId ?? '', managerId: person.managerId ?? '', employeeCode: person.employeeCode ?? '', phone: person.phone ?? '', designation: person.designation ?? '', joiningDate: person.joiningDate ?? '', biometricId: person.biometricId ?? '', shiftId: person.shiftId ?? '', hourlyRate: person.hourlyRate ?? 0, attendanceTracked: person.attendanceTracked !== false, sendInvite: true }
      : { name: '', email: '', roleId: '', attendanceTracked: true, sendInvite: true, hourlyRate: 0 },
  });
  const clean = (v: FormV) => { const o: any = { ...v }; for (const k of ['departmentId', 'managerId', 'shiftId']) o[k] = o[k] || (editing ? null : undefined); for (const k of ['employeeCode', 'phone', 'designation', 'joiningDate', 'biometricId']) if (o[k] === '') o[k] = editing ? (k === 'biometricId' ? null : undefined) : undefined; return o; };
  const m = useMutation({
    mutationFn: (v: FormV) => { const body = clean(v); if (seePlants) { body.allPlants = allPlants; body.plantIds = allPlants ? [] : plantIds; } if (editing) { delete body.email; delete body.sendInvite; return api.patch(`/users/${idOf(person)}`, body); } return api.post('/users', body); },
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['users'] }); qc.invalidateQueries({ queryKey: ['directory'] }); if (!editing && r.setPasswordUrl) setLink(r.setPasswordUrl); else { toast.success(editing ? 'Saved' : 'Person added'); onClose(); } },
    onError: (e) => toast.error(e),
  });
  if (link) return (<div className="space-y-4"><p className="text-sm">Person added. Share this link so they can set a password (also e-mailed when SMTP is configured):</p><div className="break-all rounded-lg border bg-surface-2 p-3 text-xs">{link}</div><div className="flex justify-end"><Button onClick={onClose}>Done</Button></div></div>);
  const e = f.formState.errors;
  return (
    <form onSubmit={f.handleSubmit((v) => m.mutate(v))} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={e.name?.message}><Input autoFocus {...f.register('name')} /></Field>
        <Field label="E-mail" required error={e.email?.message}><Input type="email" disabled={editing} {...f.register('email')} /></Field>
        <Field label="Role" required error={e.roleId?.message}>
          <Controller control={f.control} name="roleId" render={({ field }) => <Select value={field.value} onChange={field.onChange} options={(roles.data ?? []).map((r) => ({ value: r.id, label: r.name }))} placeholder="Choose a role" />} />
        </Field>
        <Field label="Designation"><Input {...f.register('designation')} placeholder="e.g. Site engineer" /></Field>
        <Field label="Department"><Controller control={f.control} name="departmentId" render={({ field }) => <Select allowEmpty emptyLabel="No department" value={field.value} onChange={field.onChange} options={depts} placeholder="No department" />} /></Field>
        <Field label="Reports to" hint="Approves their leave and attendance requests"><Controller control={f.control} name="managerId" render={({ field }) => <Combobox clearable value={field.value} onChange={field.onChange} options={people.filter((p) => p.value !== idOf(person))} placeholder="No manager" />} /></Field>
        <Field label="Employee code"><Input {...f.register('employeeCode')} /></Field>
        <Field label="Phone"><Input {...f.register('phone')} /></Field>
        <Field label="Joining date"><Controller control={f.control} name="joiningDate" render={({ field }) => <DatePicker clearable value={field.value} onChange={field.onChange} />} /></Field>
        <Field label="Hourly cost" hint="Used to cost tracked time (optional)"><Input type="number" step="0.01" min="0" {...f.register('hourlyRate')} /></Field>
      </div>
      {hasModule('attendance') && (
        <div className="rounded-xl border bg-surface-2/40 p-4">
          <p className="mb-3 text-sm font-semibold">Attendance</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Biometric ID" hint="The PIN enrolled on the eSSL / ZKTeco device"><Input {...f.register('biometricId')} placeholder="e.g. 105" /></Field>
            <Field label="Shift"><Controller control={f.control} name="shiftId" render={({ field }) => <Select allowEmpty emptyLabel="Default shift" value={field.value} onChange={field.onChange} options={(shifts.data ?? []).map((s) => ({ value: s.id, label: s.name, hint: `${s.startTime}–${s.endTime}` }))} placeholder="Default shift" />} /></Field>
            <label className="flex items-center gap-3 text-sm sm:col-span-2"><Controller control={f.control} name="attendanceTracked" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />Grade attendance for this person <span className="text-muted">(turn off for consultants)</span></label>
          </div>
        </div>
      )}
      {seePlants && (
        <div className="rounded-xl border bg-surface-2/40 p-4">
          <p className="mb-3 text-sm font-semibold">Plants</p>
          <label className="mb-3 flex items-center gap-3 text-sm"><Switch checked={allPlants} onCheckedChange={setAllPlants} />Works at all plants <span className="text-muted">(including plants added later)</span></label>
          {!allPlants && <Field label="Works at" hint="They see these plants' requests, stock and orders, and can be given a role at them."><MultiCombobox value={plantIds} onChange={setPlantIds} options={plantOptions} placeholder="Choose plants" /></Field>}
        </div>
      )}
      {!editing && <label className="flex items-center gap-3 text-sm"><Controller control={f.control} name="sendInvite" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />E-mail an invitation to set a password</label>}
      <div className="flex justify-end gap-2 border-t pt-4"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={m.isPending}>{editing ? 'Save changes' : 'Add person'}</Button></div>
    </form>
  );
}

export default function PeoplePage() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [status, setStatus] = useState('');
  const [role, setRole] = useState('');
  const [dept, setDept] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<any | null | 'new'>(null);
  const { options: depts } = useDepartments();
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api.get<any[]>('/roles') });
  const { nameOf } = usePeople();
  const { data, isLoading } = useQuery({ queryKey: ['users', dq, status, role, dept, page], queryFn: () => api.get('/users', { q: dq, status, roleId: role, departmentId: dept, page, limit: 25 }), placeholderData: (p) => p });
  const manage = can('users.manage');
  const roleName = useMemo(() => new Map((roles.data ?? []).map((r) => [r.id, r.name])), [roles.data]);
  const deptName = useMemo(() => new Map(depts.map((d) => [d.value, d.label])), [depts]);
  const act = useMutation({
    mutationFn: async ({ u, kind }: { u: any; kind: 'disable' | 'enable' | 'invite' }) => kind === 'invite' ? api.post(`/users/${idOf(u)}/invite`) : api.patch(`/users/${idOf(u)}`, { status: kind === 'disable' ? 'disabled' : 'active' }),
    onSuccess: (_, v) => { toast.success(v.kind === 'invite' ? 'Invitation re-sent' : 'Updated'); qc.invalidateQueries({ queryKey: ['users'] }); },
    onError: (e) => toast.error(e),
  });
  const cols = [
    { header: 'Person', accessorKey: 'name', cell: ({ row: { original: u } }: any) => (<div className="flex items-center gap-3"><Avatar name={u.name} size={34} /><div className="min-w-0"><p className="truncate font-medium">{u.name}</p><p className="truncate text-xs text-muted">{u.email}</p></div></div>) },
    { header: 'Designation', accessorKey: 'designation', enableSorting: false, cell: ({ getValue }: any) => getValue() || <span className="text-subtle">—</span> },
    { header: 'Role', accessorKey: 'roleId', enableSorting: false, cell: ({ getValue }: any) => roleName.get(String(getValue())) ?? '—' },
    { header: 'Department', accessorKey: 'departmentId', enableSorting: false, cell: ({ getValue }: any) => (getValue() ? deptName.get(String(getValue())) ?? '—' : <span className="text-subtle">—</span>) },
    { header: 'Reports to', accessorKey: 'managerId', enableSorting: false, cell: ({ getValue, row }: any) => (getValue() ? nameOf(String(getValue())) : row.original.status === 'disabled' ? <span className="text-subtle">—</span> : <span className="text-xs font-medium text-warn" title="Their leave and regularisation requests are blocked until this is set">Not set</span>) },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }: any) => <StatusBadge status={getValue()} /> },
    ...(manage ? [{ header: '', id: 'actions', enableSorting: false, meta: { className: 'w-10' }, cell: ({ row: { original: u } }: any) => (
      <DropdownMenu><DropdownTrigger asChild><Button variant="ghost" size="icon-sm" onClick={(e) => e.stopPropagation()} aria-label="Actions"><MoreHorizontal /></Button></DropdownTrigger>
        <DropdownContent align="end" onClick={(e) => e.stopPropagation()}>
          <DropdownItem onSelect={() => setEditing(u)}><UserCog />Edit</DropdownItem>
          {u.status === 'invited' && <DropdownItem onSelect={() => act.mutate({ u, kind: 'invite' })}><Mail />Resend invitation</DropdownItem>}
          <DropdownSeparator />
          {u.status === 'disabled' ? <DropdownItem onSelect={() => act.mutate({ u, kind: 'enable' })}><UserCheck />Re-enable</DropdownItem> : <DropdownItem destructive onSelect={() => act.mutate({ u, kind: 'disable' })}><UserX />Disable</DropdownItem>}
        </DropdownContent></DropdownMenu>) }] : []),
  ];
  return (
    <>
      <PageHeader title="People" description="Everyone who can sign in to this workspace." actions={manage && <Button onClick={() => setEditing('new')}><Plus />Add person</Button>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="min-w-[14rem] flex-1 sm:max-w-xs"><Input leading={<Search />} placeholder="Search name, e-mail, code…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        <div className="w-40"><Select size="md" allowEmpty emptyLabel="All roles" placeholder="All roles" value={role} onChange={(v) => { setRole(v); setPage(1); }} options={(roles.data ?? []).map((r) => ({ value: r.id, label: r.name }))} /></div>
        <div className="w-44"><Select allowEmpty emptyLabel="All departments" placeholder="All departments" value={dept} onChange={(v) => { setDept(v); setPage(1); }} options={depts} /></div>
        <div className="w-36"><Select allowEmpty emptyLabel="Any status" placeholder="Any status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: 'active', label: 'Active' }, { value: 'invited', label: 'Invited' }, { value: 'disabled', label: 'Disabled' }]} /></div>
      </div>
      <DataTable columns={cols as any} data={data?.items} loading={isLoading} onRowClick={manage ? (u: any) => setEditing(u) : undefined} page={data && { page, limit: 25, total: data.total, onChange: setPage }} empty={{ icon: Users, title: 'No people found', description: 'Try a different search or filter.' }} />
      <Modal open={!!editing} onOpenChange={(o) => !o && setEditing(null)} size="lg" title={editing === 'new' ? 'Add person' : 'Edit person'} description={editing === 'new' ? 'They receive an invitation to set their own password.' : undefined}>
        {editing && <PersonForm person={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      </Modal>
    </>
  );
}
