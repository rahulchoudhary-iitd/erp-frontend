import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Cpu, FileUp, Fingerprint, MapPin, MinusCircle, Pencil, Plus, Radio, Trash2, Wifi, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DataTable } from '@/components/ui/data-table';
import { MonthNav } from '@/components/ui/date-picker';
import { Confirm, Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/menus';
import { Checkbox, EmptyState, PageHeader, Switch } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { readTable, toObjects } from '@/lib/csv';
import { ago, fmtDate, hm12 } from '@/lib/format';
import { idOf, usePeople } from '@/lib/queries';
import { useToast } from '@/lib/toast';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ORD = ['1st', '2nd', '3rd', '4th', '5th'];

// ------------------------------------------------------------------------------------------ shifts
function ShiftEditor({ shift, onClose }: { shift: any | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const blank = { name: '', startTime: '09:30', endTime: '18:30', weeklyOffs: [{ weekday: 0, weeks: [] as number[] }], lateToleranceMinutes: 5, earlyExitToleranceMinutes: 5, graceBudgetPerMonth: 3, singlePunch: 'absent', minPunchGapMinutes: 5, isDefault: false,
    slabs: [{ upToMinutes: 30, fraction: 0.25, graceEligible: true }, { upToMinutes: 60, fraction: 0.25, graceEligible: false }, { upToMinutes: 300, fraction: 0.5, graceEligible: false }, { upToMinutes: null, fraction: 1, graceEligible: false }] };
  const [f, setF] = useState<any>(blank);
  useEffect(() => { if (shift) setF(shift.id ? { ...blank, ...shift } : blank); }, [shift]);
  const save = useMutation({
    mutationFn: () => { const b = { name: f.name, startTime: f.startTime, endTime: f.endTime, weeklyOffs: f.weeklyOffs, lateToleranceMinutes: +f.lateToleranceMinutes, earlyExitToleranceMinutes: +f.earlyExitToleranceMinutes, graceBudgetPerMonth: +f.graceBudgetPerMonth, singlePunch: f.singlePunch, minPunchGapMinutes: +f.minPunchGapMinutes, isDefault: !!f.isDefault, slabs: f.slabs.map((s: any) => ({ upToMinutes: s.upToMinutes === null || s.upToMinutes === '' ? null : +s.upToMinutes, fraction: +s.fraction, graceEligible: !!s.graceEligible })) }; return f.id ? api.put(`/attendance/shifts/${f.id}`, b) : api.post('/attendance/shifts', b); },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['shifts'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  const toggleDay = (d: number) => setF({ ...f, weeklyOffs: f.weeklyOffs.some((w: any) => w.weekday === d) ? f.weeklyOffs.filter((w: any) => w.weekday !== d) : [...f.weeklyOffs, { weekday: d, weeks: [] }] });
  const toggleWeek = (d: number, w: number) => setF({ ...f, weeklyOffs: f.weeklyOffs.map((r: any) => (r.weekday === d ? { ...r, weeks: r.weeks.includes(w) ? r.weeks.filter((x: number) => x !== w) : [...r.weeks, w].sort() } : r)) });
  const setSlab = (i: number, p: any) => setF({ ...f, slabs: f.slabs.map((s: any, j: number) => (j === i ? { ...s, ...p } : s)) });
  return (
    <Modal open={!!shift} onOpenChange={(o) => !o && onClose()} size="lg" title={f.id ? 'Edit shift' : 'New shift'} description="When the day starts and ends, which days are off, and how lateness turns into absence."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={save.isPending} disabled={!f.name.trim()} onClick={() => save.mutate()}>Save shift</Button></>}>
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3"><Field label="Name" required className="sm:col-span-3"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. General shift" /></Field><Field label="Starts"><Input type="time" value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} /></Field><Field label="Ends"><Input type="time" value={f.endTime} onChange={(e) => setF({ ...f, endTime: e.target.value })} /></Field>
          <label className="flex items-end gap-3 pb-2 text-sm"><Switch checked={!!f.isDefault} onCheckedChange={(v) => setF({ ...f, isDefault: v })} />Default shift</label></div>
        <div>
          <p className="mb-2 text-sm font-semibold">Weekly offs</p>
          <div className="flex flex-wrap gap-2">{DOW.map((n, d) => { const on = f.weeklyOffs.some((w: any) => w.weekday === d); return <button key={d} type="button" onClick={() => toggleDay(d)} className={cn('h-9 w-12 rounded-lg border text-sm font-medium transition-colors', on ? 'border-brand bg-brand-soft text-brand-strong' : 'text-muted hover:bg-surface-2')}>{n}</button>; })}</div>
          {f.weeklyOffs.map((w: any) => (
            <div key={w.weekday} className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-surface-2/60 px-3 py-2 text-sm"><span className="w-12 font-medium">{DOW[w.weekday]}</span><span className="text-muted">off</span>
              <button type="button" onClick={() => setF({ ...f, weeklyOffs: f.weeklyOffs.map((r: any) => (r.weekday === w.weekday ? { ...r, weeks: [] } : r)) })} className={cn('rounded-md border px-2 py-0.5 text-xs', !w.weeks.length ? 'border-brand bg-brand-soft text-brand-strong' : 'text-muted')}>every week</button>
              {ORD.map((o, i) => <button key={o} type="button" onClick={() => toggleWeek(w.weekday, i + 1)} className={cn('rounded-md border px-2 py-0.5 text-xs', w.weeks.includes(i + 1) ? 'border-brand bg-brand-soft text-brand-strong' : 'text-muted')}>{o}</button>)}</div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Late tolerance (min)" hint="Arrival this much after start is on time"><Input type="number" min="0" value={f.lateToleranceMinutes} onChange={(e) => setF({ ...f, lateToleranceMinutes: e.target.value })} /></Field>
          <Field label="Early-exit tolerance (min)"><Input type="number" min="0" value={f.earlyExitToleranceMinutes} onChange={(e) => setF({ ...f, earlyExitToleranceMinutes: e.target.value })} /></Field>
          <Field label="Grace allowances / month" hint="Minor shortfalls forgiven"><Input type="number" min="0" value={f.graceBudgetPerMonth} onChange={(e) => setF({ ...f, graceBudgetPerMonth: e.target.value })} /></Field>
          <Field label="Only one punch in a day"><Select value={f.singlePunch} onChange={(v) => setF({ ...f, singlePunch: v })} options={[{ value: 'absent', label: 'Count as absent' }, { value: 'half', label: 'Count as half day' }, { value: 'present', label: 'Count as present' }]} /></Field>
          <Field label="Double-swipe window (min)" hint="Punches closer than this are one event"><Input type="number" min="1" value={f.minPunchGapMinutes} onChange={(e) => setF({ ...f, minPunchGapMinutes: e.target.value })} /></Field>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Shortfall → absence</p><Button type="button" size="sm" variant="ghost" onClick={() => setF({ ...f, slabs: [...f.slabs.slice(0, -1), { upToMinutes: 120, fraction: 0.5, graceEligible: false }, f.slabs[f.slabs.length - 1]] })}><Plus />Add slab</Button></div>
          <p className="mb-3 text-xs text-muted">Shortfall is the time missed inside the shift. The first matching row applies. The last row must have no limit.</p>
          <div className="overflow-hidden rounded-xl border">
            <table className="w-full text-sm"><thead className="bg-surface-2/70 text-xs uppercase text-muted"><tr><th className="px-3 py-2 text-left">Shortfall under</th><th className="px-3 py-2 text-left">Counts as absent</th><th className="px-3 py-2 text-left">Forgivable</th><th /></tr></thead>
              <tbody>{f.slabs.map((s: any, i: number) => (
                <tr key={i} className="border-t"><td className="px-3 py-2">{s.upToMinutes === null ? <span className="text-muted">anything longer</span> : <div className="flex items-center gap-2"><Input className="h-8 w-24" type="number" min="1" value={s.upToMinutes} onChange={(e) => setSlab(i, { upToMinutes: e.target.value })} /><span className="text-muted">min</span></div>}</td>
                  <td className="px-3 py-2"><div className="flex items-center gap-2"><Input className="h-8 w-24" type="number" step="0.25" min="0" max="1" value={s.fraction} onChange={(e) => setSlab(i, { fraction: e.target.value })} /><span className="text-muted">day</span></div></td>
                  <td className="px-3 py-2"><Checkbox checked={!!s.graceEligible} onCheckedChange={(v) => setSlab(i, { graceEligible: !!v })} /></td>
                  <td className="px-2">{s.upToMinutes !== null && f.slabs.length > 2 && <Button type="button" variant="ghost" size="icon-sm" className="text-bad" onClick={() => setF({ ...f, slabs: f.slabs.filter((_: any, j: number) => j !== i) })}><Trash2 /></Button>}</td></tr>
              ))}</tbody></table>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Shifts() {
  const toast = useToast();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['shifts'], queryFn: () => api.get<any[]>('/attendance/shifts') });
  const [edit, setEdit] = useState<any | null>(null);
  const [del, setDel] = useState<any | null>(null);
  return (
    <>
      <div className="mb-4 flex justify-end"><Button onClick={() => setEdit({})}><Plus />New shift</Button></div>
      <div className="grid gap-4 md:grid-cols-2">
        {data?.map((s) => (
          <Card key={s.id} className="p-5">
            <div className="flex items-start justify-between gap-3"><div><h3 className="flex items-center gap-2 font-semibold">{s.name}{s.isDefault && <Badge tone="brand">Default</Badge>}</h3><p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><Clock className="h-3.5 w-3.5" />{hm12(s.startTime)} – {hm12(s.endTime)}</p></div>
              <div className="flex gap-1"><Button variant="ghost" size="icon-sm" onClick={() => setEdit(s)} aria-label="Edit"><Pencil /></Button>{!s.isDefault && <Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => setDel(s)} aria-label="Delete"><Trash2 /></Button>}</div></div>
            <div className="mt-4 flex flex-wrap gap-1.5">{s.weeklyOffs.map((w: any) => <Badge key={w.weekday} tone="neutral">{DOW[w.weekday]} off{w.weeks.length ? ` (${w.weeks.map((x: number) => ORD[x - 1]).join(', ')})` : ''}</Badge>)}<Badge tone="outline">±{s.lateToleranceMinutes}m tolerance</Badge><Badge tone="outline">{s.graceBudgetPerMonth} graces / month</Badge></div>
          </Card>
        ))}
      </div>
      <ShiftEditor shift={edit} onClose={() => setEdit(null)} />
      <Confirm open={!!del} onOpenChange={(o) => !o && setDel(null)} destructive title={`Delete ${del?.name}?`} confirmLabel="Delete" onConfirm={async () => { try { await api.del(`/attendance/shifts/${del.id}`); qc.invalidateQueries({ queryKey: ['shifts'] }); } catch (e) { toast.error(e); throw e; } }} />
    </>
  );
}

// ------------------------------------------------------------------------------------------ devices
function Devices() {
  const toast = useToast();
  const qc = useQueryClient();
  const devices = useQuery({ queryKey: ['devices'], queryFn: () => api.get<any[]>('/attendance/devices'), refetchInterval: 30_000 });
  const unclaimed = useQuery({ queryKey: ['unclaimed'], queryFn: () => api.get<any[]>('/attendance/devices/unclaimed'), refetchInterval: 30_000 });
  const [form, setForm] = useState<any | null>(null);
  const [del, setDel] = useState<any | null>(null);
  const save = useMutation({ mutationFn: () => (form.id ? api.patch(`/attendance/devices/${form.id}`, { name: form.name, location: form.location || undefined, timezone: form.timezone || undefined, status: form.status }) : api.post('/attendance/devices', { serial: form.serial, name: form.name, location: form.location || undefined, timezone: form.timezone || undefined })), onSuccess: () => { qc.invalidateQueries({ queryKey: ['devices'] }); qc.invalidateQueries({ queryKey: ['unclaimed'] }); setForm(null); }, onError: (e) => toast.error(e) });
  const host = `${location.protocol}//${location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? '<api-host>' : location.hostname}`;
  return (
    <div className="space-y-6">
      {unclaimed.data && unclaimed.data.length > 0 && (
        <Card className="border-warn/40 bg-warn-soft/40"><CardBody className="space-y-3">
          <p className="flex items-center gap-2 text-sm font-semibold"><Radio className="h-4 w-4 text-warn" />Devices waiting to be claimed</p>
          <p className="text-sm text-muted">These devices are calling in but are not registered. Their punches are safely held on the device until you register them.</p>
          {unclaimed.data.map((u) => <div key={u.serial} className="flex flex-wrap items-center gap-3 rounded-lg bg-surface p-3 text-sm"><Cpu className="h-4 w-4 text-muted" /><span className="font-mono font-medium">{u.serial}</span><span className="text-muted">{u.ip} · seen {ago(u.lastSeenAt)}</span><Button size="sm" className="ml-auto" onClick={() => setForm({ serial: u.serial, name: '', location: '' })}>Register</Button></div>)}
        </CardBody></Card>
      )}
      <div className="flex justify-end"><Button onClick={() => setForm({ serial: '', name: '', location: '' })}><Plus />Register device</Button></div>
      {!devices.data?.length ? <Card><EmptyState icon={Fingerprint} title="No devices yet" description="Register an eSSL / ZKTeco device by its serial number, then point it at this server." /></Card> : (
        <div className="grid gap-4 md:grid-cols-2">{devices.data.map((d) => (
          <Card key={d.id} className="p-5"><div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3"><span className={cn('mt-0.5 flex h-10 w-10 items-center justify-center rounded-xl', d.online ? 'bg-ok-soft text-ok' : 'bg-surface-2 text-muted')}>{d.online ? <Wifi className="h-5 w-5" /> : <WifiOff className="h-5 w-5" />}</span>
              <div><h3 className="font-semibold">{d.name}</h3><p className="font-mono text-xs text-muted">{d.serial}</p>{d.location && <p className="mt-0.5 text-xs text-muted">{d.location}</p>}</div></div>
            <div className="flex gap-1"><Button variant="ghost" size="icon-sm" onClick={() => setForm(d)}><Pencil /></Button><Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => setDel(d)}><Trash2 /></Button></div></div>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center text-xs"><div className="rounded-lg bg-surface-2 p-2"><p className="text-muted">Status</p><div className="mt-1"><StatusBadge status={d.status === 'disabled' ? 'disabled' : d.online ? 'online' : 'offline'} /></div></div><div className="rounded-lg bg-surface-2 p-2"><p className="text-muted">Last seen</p><p className="mt-1 text-sm font-medium">{d.lastSeenAt ? ago(d.lastSeenAt) : 'never'}</p></div><div className="rounded-lg bg-surface-2 p-2"><p className="text-muted">Punches</p><p className="mt-1 text-sm font-medium tabular">{d.totalPunches}</p></div></div>
        </Card>))}</div>
      )}
      <Card><CardHeader title="Connect an eSSL / ZKTeco device" description="The device pushes punches to this server (ADMS / iClock protocol)." />
        <CardBody><ol className="space-y-3 text-sm">
          {[['Find the serial number', 'On the device: Menu → System Info → Device Info → Serial Number. Register it above.'], ['Open the server settings', 'Menu → Comm. → Cloud Server Setting (some models: ADMS).'], ['Enter the server', <>Server address: <code className="rounded bg-surface-2 px-1.5 py-0.5">{host}</code> · Port: your API port (e.g. 4000) · HTTP, not HTTPS on most firmware.</>], ['Map people', 'Set each person\'s Biometric ID to the PIN enrolled on the device. Unknown PINs show up under "Unmapped PINs".']].map(([t, d], i) => (
            <li key={i} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand-strong">{i + 1}</span><span><b>{t}</b><br /><span className="text-muted">{d}</span></span></li>
          ))}</ol></CardBody></Card>
      <Modal open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form?.id ? 'Edit device' : 'Register device'} footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button loading={save.isPending} disabled={!form?.name?.trim() || !form?.serial?.trim()} onClick={() => save.mutate()}>Save</Button></>}>
        {form && <div className="space-y-4"><Field label="Serial number" required><Input disabled={!!form.id} className="font-mono" value={form.serial} onChange={(e) => setForm({ ...form, serial: e.target.value })} /></Field><Field label="Name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Front gate" /></Field><Field label="Location"><Input value={form.location ?? ''} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>
          {form.id && <label className="flex items-center gap-3 text-sm"><Switch checked={form.status !== 'disabled'} onCheckedChange={(v) => setForm({ ...form, status: v ? 'active' : 'disabled' })} />Accept punches from this device</label>}</div>}
      </Modal>
      <Confirm open={!!del} onOpenChange={(o) => !o && setDel(null)} destructive title={`Remove ${del?.name}?`} description="Past punches are kept. The device will stop being accepted." confirmLabel="Remove" onConfirm={async () => { try { await api.del(`/attendance/devices/${del.id}`); qc.invalidateQueries({ queryKey: ['devices'] }); } catch (e) { toast.error(e); throw e; } }} />
    </div>
  );
}

// ------------------------------------------------------------------------------------------ unmapped pins
function Unmapped() {
  const toast = useToast();
  const qc = useQueryClient();
  const { options } = usePeople();
  const { data, isLoading } = useQuery({ queryKey: ['unmapped'], queryFn: () => api.get<any[]>('/attendance/unmapped-pins') });
  const [pick, setPick] = useState<Record<string, string>>({});
  const map = useMutation({ mutationFn: (pin: string) => api.post('/attendance/map-pin', { pin, userId: pick[pin] }), onSuccess: () => { toast.success('Mapped', 'Earlier punches were attributed to them.'); qc.invalidateQueries({ queryKey: ['unmapped'] }); qc.invalidateQueries({ queryKey: ['attendance'] }); }, onError: (e) => toast.error(e) });
  const cols = [
    { header: 'PIN', accessorKey: 'pin', cell: ({ getValue }: any) => <span className="font-mono font-semibold">{getValue()}</span> },
    { header: 'Name on device', accessorKey: 'deviceName', cell: ({ getValue }: any) => getValue() ?? <span className="text-subtle">unknown</span> },
    { header: 'Punches', accessorKey: 'punches', cell: ({ row: { original: r } }: any) => <span className="tabular">{r.punches} <span className="text-muted">({fmtDate(r.firstDate, 'd MMM')} – {fmtDate(r.lastDate, 'd MMM')})</span></span> },
    { header: 'Belongs to', id: 'to', enableSorting: false, meta: { className: 'min-w-[14rem]' }, cell: ({ row: { original: r } }: any) => <Combobox value={pick[r.pin]} onChange={(v) => setPick({ ...pick, [r.pin]: v })} options={options} placeholder="Choose person…" /> },
    { header: '', id: 'a', enableSorting: false, cell: ({ row: { original: r } }: any) => <Button size="sm" disabled={!pick[r.pin]} loading={map.isPending && map.variables === r.pin} onClick={() => map.mutate(r.pin)}>Map</Button> },
  ];
  return <DataTable columns={cols as any} data={data} loading={isLoading} empty={{ icon: Fingerprint, title: 'Every punch is attributed', description: 'Punches from PINs that have no matching person appear here.' }} />;
}

// ------------------------------------------------------------------------------------------ geofence
function Geofence() {
  const toast = useToast();
  const qc = useQueryClient();
  const sites = useQuery({ queryKey: ['sites'], queryFn: () => api.get<any[]>('/attendance/sites') });
  const settings = useQuery({ queryKey: ['att-settings'], queryFn: () => api.get('/attendance/settings') });
  const [form, setForm] = useState<any | null>(null);
  const [del, setDel] = useState<any | null>(null);
  const save = useMutation({ mutationFn: () => { const b = { name: form.name, lat: +form.lat, lng: +form.lng, radiusMeters: +form.radiusMeters, active: form.active !== false }; return form.id ? api.put(`/attendance/sites/${form.id}`, b) : api.post('/attendance/sites', b); }, onSuccess: () => { qc.invalidateQueries({ queryKey: ['sites'] }); setForm(null); }, onError: (e) => toast.error(e) });
  const upd = useMutation({ mutationFn: (b: any) => api.put('/attendance/settings', b), onSuccess: () => qc.invalidateQueries({ queryKey: ['att-settings'] }), onError: (e) => toast.error(e) });
  const here = () => navigator.geolocation?.getCurrentPosition((p) => setForm((f: any) => ({ ...f, lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) })), () => toast.warn('Could not read your location'));
  return (
    <div className="space-y-6">
      <Card><CardHeader title="Check-in rules" description="Applies to browser / mobile check-ins (device punches are not location-checked)." />
        <CardBody className="space-y-4">
          <label className="flex items-center justify-between gap-4 text-sm"><span><b>Require location</b><br /><span className="text-muted">Reject check-ins when the browser cannot share a location.</span></span><Switch checked={!!settings.data?.requireLocation} onCheckedChange={(v) => upd.mutate({ requireLocation: v })} /></label>
          <label className="flex items-center justify-between gap-4 text-sm"><span><b>Require being inside a site</b><br /><span className="text-muted">Reject check-ins further than a site's radius from every active site.</span></span><Switch checked={!!settings.data?.requireGeofence} onCheckedChange={(v) => upd.mutate({ requireGeofence: v })} /></label>
        </CardBody></Card>
      <div className="flex items-center justify-between"><h3 className="font-semibold">Sites</h3><Button onClick={() => setForm({ name: '', lat: '', lng: '', radiusMeters: 200 })}><Plus />Add site</Button></div>
      {!sites.data?.length ? <Card><EmptyState icon={MapPin} title="No sites yet" description="Add your office, plant or project sites to record where people check in." /></Card> : (
        <div className="grid gap-4 md:grid-cols-2">{sites.data.map((s) => <Card key={s.id} className="flex items-center gap-4 p-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-strong"><MapPin className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="font-medium">{s.name}</p><p className="text-xs text-muted tabular">{s.lat.toFixed(4)}, {s.lng.toFixed(4)} · {s.radiusMeters} m</p></div><Button variant="ghost" size="icon-sm" onClick={() => setForm(s)}><Pencil /></Button><Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => setDel(s)}><Trash2 /></Button></Card>)}</div>
      )}
      <Modal open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form?.id ? 'Edit site' : 'Add site'} footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button loading={save.isPending} disabled={!form?.name?.trim() || !form?.lat || !form?.lng} onClick={() => save.mutate()}>Save</Button></>}>
        {form && <div className="space-y-4"><Field label="Name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field><div className="grid grid-cols-2 gap-3"><Field label="Latitude"><Input type="number" step="any" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} /></Field><Field label="Longitude"><Input type="number" step="any" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} /></Field></div><Button type="button" variant="outline" size="sm" onClick={here}><MapPin />Use my current location</Button><Field label="Radius (metres)"><Input type="number" min="10" value={form.radiusMeters} onChange={(e) => setForm({ ...form, radiusMeters: e.target.value })} /></Field></div>}
      </Modal>
      <Confirm open={!!del} onOpenChange={(o) => !o && setDel(null)} destructive title={`Delete ${del?.name}?`} confirmLabel="Delete" onConfirm={async () => { await api.del(`/attendance/sites/${del.id}`); qc.invalidateQueries({ queryKey: ['sites'] }); }} />
    </div>
  );
}

// ------------------------------------------------------------------------------------------ import
function ImportPunches() {
  const toast = useToast();
  const qc = useQueryClient();
  const [rows, setRows] = useState<Array<{ identifier: string; datetime: string }>>([]);
  const [name, setName] = useState('');
  const [res, setRes] = useState<any>(null);
  const imp = useMutation({ mutationFn: () => api.post('/attendance/import', { rows }), onSuccess: (r) => { setRes(r); setRows([]); qc.invalidateQueries({ queryKey: ['attendance'] }); }, onError: (e) => toast.error(e) });
  return (
    <Card><CardHeader title="Import punches" description="Upload a CSV or Excel file exported from a device or another system." />
      <CardBody className="space-y-4">
        <p className="text-sm text-muted">Columns: <b>Identifier</b> (biometric ID, employee code or e-mail) and <b>Date-time</b> (<code>YYYY-MM-DD HH:mm</code>). A header row is expected.</p>
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors hover:border-brand hover:bg-brand-soft/30"><FileUp className="h-8 w-8 text-muted" /><span className="text-sm font-medium">{name || 'Choose a .csv or .xlsx file'}</span>
          <input type="file" hidden accept=".csv,.xlsx" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; try { const objs = toObjects(await readTable(file), { identifier: ['id', 'pin', 'user', 'employee', 'employeecode', 'email', 'biometricid'], datetime: ['time', 'timestamp', 'date', 'punchtime', 'datetime'] }); setRows(objs.filter((o) => o.identifier && o.datetime) as any); setName(`${file.name} · ${objs.length} rows`); setRes(null); } catch (er) { toast.error(er); } }} /></label>
        {rows.length > 0 && <div className="flex items-center justify-between rounded-lg bg-surface-2 p-3 text-sm"><span>{rows.length} punches ready to import</span><Button loading={imp.isPending} onClick={() => imp.mutate()}>Import</Button></div>}
        {res && <div className={cn('rounded-lg p-3 text-sm', res.rejected ? 'bg-warn-soft' : 'bg-ok-soft')}><b>{res.imported}</b> imported, <b>{res.rejected}</b> rejected.{res.errors?.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs">{res.errors.slice(0, 8).map((e: any) => <li key={e.row}>Row {e.row}: {e.error}</li>)}</ul>}</div>}
      </CardBody></Card>
  );
}

// ------------------------------------------------------------------------------------------ deductions
function Deductions() {
  const toast = useToast();
  const qc = useQueryClient();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() + 1 });
  const { nameOf } = usePeople();
  const { data, isLoading } = useQuery({ queryKey: ['deductions', ym], queryFn: () => api.get<any[]>('/attendance/deductions', { year: ym.y, month: ym.m }) });
  const del = useMutation({ mutationFn: (id: string) => api.del(`/attendance/deductions/${id}`), onSuccess: () => { qc.invalidateQueries({ queryKey: ['deductions'] }); qc.invalidateQueries({ queryKey: ['attendance'] }); }, onError: (e) => toast.error(e) });
  const cols = [
    { header: 'Person', accessorKey: 'userId', cell: ({ getValue }: any) => <span className="font-medium">{nameOf(String(getValue()))}</span> },
    { header: 'Date', accessorKey: 'date', cell: ({ getValue }: any) => fmtDate(getValue(), 'EEE, d MMM') },
    { header: 'Deducted', accessorKey: 'fraction', cell: ({ getValue }: any) => <Badge tone="bad">−{getValue()} day</Badge> },
    { header: 'Reason', accessorKey: 'reason', cell: ({ getValue }: any) => <span className="text-muted">{getValue()}</span> },
    { header: '', id: 'a', enableSorting: false, cell: ({ row: { original: r } }: any) => <Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => del.mutate(idOf(r))}><Trash2 /></Button> },
  ];
  return <><div className="mb-4 flex items-center justify-between"><p className="text-sm text-muted">Manual deductions override the punch-based result for that day. Add one from a person's calendar (open a day → Deduct).</p><MonthNav year={ym.y} month={ym.m} onChange={(y, m) => setYm({ y, m })} /></div><DataTable columns={cols as any} data={data} loading={isLoading} empty={{ icon: MinusCircle, title: 'No manual deductions this month' }} /></>;
}

export default function AttendanceSetup() {
  return (
    <>
      <PageHeader title="Attendance setup" description="Shifts, biometric devices, location rules and corrections." />
      <Tabs defaultValue="shifts">
        <TabsList><TabsTrigger value="shifts">Shifts</TabsTrigger><TabsTrigger value="devices">Devices</TabsTrigger><TabsTrigger value="unmapped">Unmapped PINs</TabsTrigger><TabsTrigger value="geo">Locations</TabsTrigger><TabsTrigger value="import">Import</TabsTrigger><TabsTrigger value="ded">Deductions</TabsTrigger></TabsList>
        <TabsContent value="shifts"><Shifts /></TabsContent><TabsContent value="devices"><Devices /></TabsContent><TabsContent value="unmapped"><Unmapped /></TabsContent>
        <TabsContent value="geo"><Geofence /></TabsContent><TabsContent value="import"><ImportPunches /></TabsContent><TabsContent value="ded"><Deductions /></TabsContent>
      </Tabs>
    </>
  );
}
