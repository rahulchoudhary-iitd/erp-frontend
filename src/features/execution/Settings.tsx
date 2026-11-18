import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PageHeader, Skeleton } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { useToast } from '@/lib/toast';

export default function ExecSettingsPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['exec-settings'], queryFn: () => api.get<any>('/execution/settings') });
  const [f, setF] = useState({ flagPercent: '', reminderDays: '', allowRequestsWithoutBoq: false });
  useEffect(() => { if (data) setF({ flagPercent: String(data.flagPercent), reminderDays: String(data.reminderDays), allowRequestsWithoutBoq: !!data.allowRequestsWithoutBoq }); }, [data]);
  const m = useMutation({ mutationFn: () => api.put('/execution/settings', { flagPercent: +f.flagPercent, reminderDays: +f.reminderDays, allowRequestsWithoutBoq: f.allowRequestsWithoutBoq }), onSuccess: () => { toast.success('Settings saved'); qc.invalidateQueries({ queryKey: ['exec-settings'] }); }, onError: (e) => toast.error(e) });
  const ok = +f.flagPercent >= 1 && +f.flagPercent <= 1000 && Number.isInteger(+f.reminderDays) && +f.reminderDays >= 0 && +f.reminderDays <= 60;
  return (
    <>
      <PageHeader title="Execution settings" />
      {!data ? <Skeleton className="h-48 max-w-xl" /> : (
        <Card className="max-w-xl space-y-5 p-5">
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" className="mt-1" checked={f.allowRequestsWithoutBoq} onChange={(e) => setF({ ...f, allowRequestsWithoutBoq: e.target.checked })} />
            <span className="text-sm"><span className="block font-medium">Allow material requests before the BOQ is approved</span><span className="text-muted">Off: a site needs an approved BOQ before its supervisor can request material. On: they can request any item from the store catalog until the BOQ is approved; those requests are not checked against a BOQ. Once a BOQ is approved, its limits apply again.</span></span>
          </label>
          <Field label="Flag requests at % of the BOQ" hint="A request line that takes an item's BOQ usage (on site + pending) to this percentage or more is flagged to its approvers. A project's BOQ can override it.">
            <Input type="number" min="1" max="1000" value={f.flagPercent} onChange={(e) => setF({ ...f, flagPercent: e.target.value })} />
          </Field>
          <Field label="Remind approvers after (days)" hint="Requests, transfers, POs, work orders, BOQs and BOQ changes waiting longer than this are reminded once a day. 0 turns reminders off.">
            <Input type="number" min="0" max="60" step="1" value={f.reminderDays} onChange={(e) => setF({ ...f, reminderDays: e.target.value })} />
          </Field>
          <div className="flex justify-end"><Button loading={m.isPending} disabled={!ok} onClick={() => m.mutate()}>Save</Button></div>
        </Card>
      )}
    </>
  );
}
