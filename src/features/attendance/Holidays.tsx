import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Download, FileUp, Pencil, PartyPopper, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Confirm, Modal } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { MultiCombobox } from '@/components/ui/combobox';
import { EmptyState, PageHeader } from '@/components/ui/misc';
import { Select } from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { readTable, toObjects } from '@/lib/csv';
import { fmtDate } from '@/lib/format';
import { idOf, useDepartments } from '@/lib/queries';
import { useToast } from '@/lib/toast';

export default function Holidays() {
  const { can } = useAuth();
  const manage = can('holidays.manage');
  const toast = useToast();
  const qc = useQueryClient();
  const [year, setYear] = useState(new Date().getFullYear());
  const { options: depts } = useDepartments();
  const { data } = useQuery({ queryKey: ['holidays', year], queryFn: () => api.get<any[]>('/holidays', { year }) });
  const [edit, setEdit] = useState<any | null>(null);
  const [del, setDel] = useState<any | null>(null);
  const [f, setF] = useState<any>({});
  useEffect(() => { if (edit) setF(edit.id ? { date: edit.date, name: edit.name, kind: edit.kind, departmentIds: (edit.departmentIds ?? []).map(String) } : { date: '', name: '', kind: 'public', departmentIds: [] }); }, [edit]);
  const save = useMutation({ mutationFn: () => (edit.id ? api.put(`/holidays/${edit.id}`, f) : api.post('/holidays', { items: [f] })), onSuccess: () => { qc.invalidateQueries({ queryKey: ['holidays'] }); qc.invalidateQueries({ queryKey: ['attendance'] }); setEdit(null); }, onError: (e) => toast.error(e) });
  const byMonth = new Map<number, any[]>();
  for (const h of data ?? []) byMonth.set(+h.date.slice(5, 7), [...(byMonth.get(+h.date.slice(5, 7)) ?? []), h]);
  return (
    <>
      <PageHeader title="Holidays" description="Days the whole company (or a department) is off. Attendance and leave honour them automatically."
        actions={<>
          <div className="inline-flex items-center rounded-lg border bg-surface shadow-sm"><Button variant="ghost" size="icon-sm" onClick={() => setYear(year - 1)}><ChevronLeft /></Button><span className="w-16 text-center text-sm font-medium tabular">{year}</span><Button variant="ghost" size="icon-sm" onClick={() => setYear(year + 1)}><ChevronRight /></Button></div>
          {manage && <label className="inline-flex"><input type="file" hidden accept=".csv,.xlsx,.xls" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; try { const items = toObjects(await readTable(file), { date: ['day'], name: ['holiday', 'title'] }).filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.name).map((r) => ({ date: r.date, name: r.name })); if (!items.length) return toast.warn('No rows found', 'Expected columns: Date (YYYY-MM-DD), Name'); await api.post('/holidays', { items }); toast.success(`Imported ${items.length} holidays`); qc.invalidateQueries({ queryKey: ['holidays'] }); } catch (er) { toast.error(er); } }} /><span className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border bg-surface px-4 text-sm font-medium shadow-sm hover:bg-surface-2"><FileUp className="h-4 w-4" />Import</span></label>}
          {manage && <a href="/holidays-demo.csv" download="holidays-demo.csv" className="inline-flex h-9 items-center gap-2 rounded-lg border bg-surface px-4 text-sm font-medium shadow-sm hover:bg-surface-2"><Download className="h-4 w-4" />Demo file</a>}
          {manage && <Button onClick={() => setEdit({})}><Plus />Add holiday</Button>}
        </>} />
      {!data?.length ? <Card><EmptyState icon={PartyPopper} title={`No holidays in ${year}`} description={manage ? 'Add them one by one or import a list.' : undefined} /></Card> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[...byMonth].sort((a, b) => a[0] - b[0]).map(([m, list]) => (
            <Card key={m} className="overflow-hidden"><div className="border-b bg-surface-2/60 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted">{fmtDate(`${year}-${String(m).padStart(2, '0')}-01`, 'MMMM')}</div>
              <ul className="divide-y">{list.map((h) => (
                <li key={idOf(h)} className="flex items-center gap-3 px-5 py-3"><div className="w-10 text-center leading-tight"><p className="text-lg font-semibold tabular">{h.date.slice(8)}</p><p className="text-[10px] uppercase text-muted">{fmtDate(h.date, 'EEE')}</p></div>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{h.name}</p><div className="mt-0.5 flex gap-1.5">{h.kind !== 'public' && <Badge tone="outline">{h.kind}</Badge>}{h.departmentIds?.length > 0 && <Badge tone="brand">{h.departmentIds.length} dept</Badge>}</div></div>
                  {manage && <><Button variant="ghost" size="icon-sm" onClick={() => setEdit(h)}><Pencil /></Button><Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => setDel(h)}><Trash2 /></Button></>}</li>
              ))}</ul></Card>
          ))}
        </div>
      )}
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? 'Edit holiday' : 'Add holiday'} footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={save.isPending} disabled={!f.date || !f.name?.trim()} onClick={() => save.mutate()}>Save</Button></>}>
        <div className="space-y-4"><Field label="Date" required><DatePicker value={f.date} onChange={(v) => setF({ ...f, date: v })} /></Field><Field label="Name" required><Input value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Type"><Select value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={[{ value: 'public', label: 'Public holiday' }, { value: 'company', label: 'Company holiday' }, { value: 'optional', label: 'Optional' }]} /></Field>
          <Field label="Only for these departments" hint="Leave empty to apply to everyone"><MultiCombobox value={f.departmentIds ?? []} onChange={(v) => setF({ ...f, departmentIds: v })} options={depts} placeholder="Everyone" /></Field></div>
      </Modal>
      <Confirm open={!!del} onOpenChange={(o) => !o && setDel(null)} destructive title={`Delete ${del?.name}?`} confirmLabel="Delete" onConfirm={async () => { await api.del(`/holidays/${idOf(del)}`); qc.invalidateQueries({ queryKey: ['holidays'] }); qc.invalidateQueries({ queryKey: ['attendance'] }); }} />
    </>
  );
}
