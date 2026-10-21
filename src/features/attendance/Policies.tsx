import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fingerprint, MapPin, Pencil, Plus, Smartphone, Star, Trash2, Users2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { MultiCombobox } from '@/components/ui/combobox';
import { Confirm, Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton, Switch } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { usePeople } from '@/lib/queries';
import { useToast } from '@/lib/toast';

interface Policy { id: string; name: string; description?: string; biometric: boolean; deviceSerials: string[]; siteCheckIn: boolean; siteIds: string[]; siteNames: string[]; remoteCheckIn: boolean; requireLocation: boolean; isDefault: boolean; userIds: string[]; userCount: number }

const blank = { name: '', description: '', biometric: true, deviceSerials: [] as string[], siteCheckIn: true, siteIds: [] as string[], remoteCheckIn: false, requireLocation: false };

function Method({ icon: Icon, title, hint, checked, onChange, children }: { icon: any; title: string; hint: string; checked: boolean; onChange: (v: boolean) => void; children?: React.ReactNode }) {
  return (
    <div className={`rounded-xl border p-4 transition ${checked ? 'border-brand/40 bg-brand-soft/30' : ''}`}>
      <label className="flex cursor-pointer items-start gap-3"><span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-brand"><Icon className="h-5 w-5" /></span><span className="flex-1"><b className="text-sm">{title}</b><br /><span className="text-xs text-muted">{hint}</span></span><Switch checked={checked} onCheckedChange={onChange} /></label>
      {checked && children && <div className="mt-3 space-y-2 pl-12">{children}</div>}
    </div>
  );
}

function PolicyModal({ policy, onClose }: { policy: Partial<Policy> | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const sites = useQuery({ queryKey: ['sites'], queryFn: () => api.get<any[]>('/attendance/sites'), enabled: !!policy });
  const machines = useQuery({ queryKey: ['att-machines'], queryFn: () => api.get<any[]>('/attendance/policies/machines'), enabled: !!policy });
  const [f, setF] = useState<any>(() => ({ ...blank, ...(policy?.id ? { name: policy.name, description: policy.description ?? '', biometric: policy.biometric, deviceSerials: policy.deviceSerials, siteCheckIn: policy.siteCheckIn, siteIds: policy.siteIds, remoteCheckIn: policy.remoteCheckIn, requireLocation: policy.requireLocation } : {}) }));
  const m = useMutation({
    mutationFn: () => { const b = { name: f.name, description: f.description || undefined, biometric: f.biometric, deviceSerials: f.biometric ? f.deviceSerials : [], siteCheckIn: f.siteCheckIn, siteIds: f.siteCheckIn ? f.siteIds : [], remoteCheckIn: f.remoteCheckIn, requireLocation: f.requireLocation }; return policy?.id ? api.put(`/attendance/policies/${policy.id}`, b) : api.post('/attendance/policies', b); },
    onSuccess: () => { toast.success('Policy saved'); qc.invalidateQueries({ queryKey: ['att-policies'] }); onClose(); }, onError: (e) => toast.error(e),
  });
  const none = !f.biometric && !f.siteCheckIn && !f.remoteCheckIn;
  return (
    <Modal open={!!policy} onOpenChange={(o) => !o && onClose()} size="lg" title={policy?.id ? 'Edit policy' : 'New attendance policy'} description="Choose every way the people on this policy are allowed to mark attendance."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.name.trim() || none} onClick={() => m.mutate()}>Save policy</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Name" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Plant workers" /></Field><Field label="Description"><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field></div>
        <Method icon={Fingerprint} title="Biometric machine" hint="Punches from the fingerprint / face machines count towards attendance." checked={f.biometric} onChange={(v) => setF({ ...f, biometric: v })}>
          <Field label="Only on these machines" hint="Leave empty to accept any registered machine."><MultiCombobox value={f.deviceSerials} onChange={(v) => setF({ ...f, deviceSerials: v })} options={(machines.data ?? []).map((d) => ({ value: d.serial, label: d.name, hint: d.serial }))} placeholder="Any machine" /></Field>
        </Method>
        <Method icon={MapPin} title="Check in at a site" hint="Check in from the app while standing inside an approved site (location is verified)." checked={f.siteCheckIn} onChange={(v) => setF({ ...f, siteCheckIn: v })}>
          <Field label="Only at these sites" hint={sites.data?.length ? 'Leave empty to accept any active site.' : 'No sites yet - add them under Locations.'}><MultiCombobox value={f.siteIds} onChange={(v) => setF({ ...f, siteIds: v })} options={(sites.data ?? []).map((s) => ({ value: s.id, label: s.name, hint: `${s.radiusMeters} m` }))} placeholder="Any site" /></Field>
        </Method>
        <Method icon={Smartphone} title="Check in from anywhere" hint="Check in from the app without being at a site - for work from home and field staff." checked={f.remoteCheckIn} onChange={(v) => setF({ ...f, remoteCheckIn: v })}>
          <p className="text-xs text-muted">Where they were is still recorded, and shown if it happens to be inside a site.</p>
        </Method>
        {(f.siteCheckIn || f.remoteCheckIn) && <label className="flex items-center justify-between gap-4 rounded-xl border p-4 text-sm"><span><b>Always require the phone's location</b><br /><span className="text-xs text-muted">Reject app check-ins that cannot share a location.</span></span><Switch checked={f.requireLocation} onCheckedChange={(v) => setF({ ...f, requireLocation: v })} /></label>}
        {none && <p className="text-sm text-bad">Turn on at least one way to mark attendance.</p>}
        {!f.siteCheckIn && f.remoteCheckIn && <p className="text-xs text-muted">With "from anywhere" on, the site setting does not restrict anything. Keep it on only if you want sites recorded.</p>}
      </div>
    </Modal>
  );
}

function PeopleModal({ policy, onClose }: { policy: Policy | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const { options } = usePeople();
  const [ids, setIds] = useState<string[]>(policy?.userIds ?? []);
  const m = useMutation({ mutationFn: () => api.put(`/attendance/policies/${policy!.id}/people`, { userIds: ids }), onSuccess: () => { toast.success('People updated'); qc.invalidateQueries({ queryKey: ['att-policies'] }); onClose(); }, onError: (e) => toast.error(e) });
  return (
    <Modal open={!!policy} onOpenChange={(o) => !o && onClose()} title={`Who follows "${policy?.name}"?`} description="People you add here move off their current policy onto this one. Anyone not on a policy of their own uses the default."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()}>Save</Button></>}>
      <MultiCombobox value={ids} onChange={setIds} options={options} placeholder="Choose people" />
      <p className="mt-3 text-xs text-muted">{ids.length} {ids.length === 1 ? 'person' : 'people'} selected. Removing someone sends them back to the default policy.</p>
    </Modal>
  );
}

export default function Policies() {
  const toast = useToast();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Partial<Policy> | null>(null);
  const [who, setWho] = useState<Policy | null>(null);
  const [del, setDel] = useState<Policy | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['att-policies'], queryFn: () => api.get<Policy[]>('/attendance/policies') });
  const makeDefault = useMutation({ mutationFn: (id: string) => api.post(`/attendance/policies/${id}/default`), onSuccess: () => { toast.success('Default policy changed'); qc.invalidateQueries({ queryKey: ['att-policies'] }); }, onError: (e) => toast.error(e) });
  const chips = (p: Policy) => [
    p.biometric && <Badge key="b" tone="info"><Fingerprint className="h-3 w-3" />Biometric{p.deviceSerials.length ? ` · ${p.deviceSerials.length} machine${p.deviceSerials.length === 1 ? '' : 's'}` : ''}</Badge>,
    p.siteCheckIn && <Badge key="s" tone="ok"><MapPin className="h-3 w-3" />At site{p.siteNames.length ? ` · ${p.siteNames.join(', ')}` : ''}</Badge>,
    p.remoteCheckIn && <Badge key="r" tone="brand"><Smartphone className="h-3 w-3" />From anywhere</Badge>,
    (p.siteCheckIn || p.remoteCheckIn) && p.requireLocation && <Badge key="l" tone="outline">Location required</Badge>,
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="max-w-2xl text-sm text-muted">Decide how people may mark attendance. Everyone uses the default policy unless you put them on another one. Punches entered or imported by HR are always accepted.</p><Button onClick={() => setEdit({})}><Plus />New policy</Button></div>
      {isLoading ? <Skeleton className="h-40" /> : (
        <div className="grid gap-4 lg:grid-cols-2">{data?.map((p) => (
          <Card key={p.id} className="space-y-3 p-5">
            <div className="flex items-start justify-between gap-3"><div><h3 className="flex items-center gap-2 font-semibold">{p.name}{p.isDefault && <Badge tone="brand"><Star className="h-3 w-3" />Default</Badge>}</h3>{p.description && <p className="text-sm text-muted">{p.description}</p>}</div>
              <div className="flex gap-1"><Button size="icon-sm" variant="ghost" title="Edit" onClick={() => setEdit(p)}><Pencil /></Button>{!p.isDefault && <Button size="icon-sm" variant="ghost" className="text-bad" title="Delete" onClick={() => setDel(p)}><Trash2 /></Button>}</div></div>
            <div className="flex flex-wrap gap-1.5">{chips(p)}</div>
            <div className="flex items-center justify-between border-t pt-3 text-sm"><span className="flex items-center gap-2 text-muted"><Users2 className="h-4 w-4" />{p.isDefault ? `${p.userCount} ${p.userCount === 1 ? 'person' : 'people'} (everyone without their own policy)` : `${p.userCount} ${p.userCount === 1 ? 'person' : 'people'}`}</span>
              <div className="flex gap-1.5">{!p.isDefault && <Button size="sm" variant="outline" onClick={() => setWho(p)}>Choose people</Button>}{!p.isDefault && <Button size="sm" variant="ghost" loading={makeDefault.isPending && makeDefault.variables === p.id} onClick={() => makeDefault.mutate(p.id)}>Make default</Button>}</div></div>
          </Card>
        ))}</div>
      )}
      {edit && <PolicyModal key={edit.id ?? 'new'} policy={edit} onClose={() => setEdit(null)} />}
      {who && <PeopleModal key={who.id} policy={who} onClose={() => setWho(null)} />}
      <Confirm open={!!del} onOpenChange={(o) => !o && setDel(null)} destructive title={`Delete "${del?.name}"?`} description={del?.userCount ? `${del.userCount} ${del.userCount === 1 ? 'person goes' : 'people go'} back to the default policy.` : undefined} confirmLabel="Delete" onConfirm={async () => { try { await api.del(`/attendance/policies/${del!.id}`); qc.invalidateQueries({ queryKey: ['att-policies'] }); } catch (e) { toast.error(e); } }} />
    </div>
  );
}
