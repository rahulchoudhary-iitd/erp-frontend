import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, Mail, MonitorSmartphone } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton, Switch } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { canAskDesktop, desktopAlertsOn, setDesktopAlerts } from '@/lib/alerts';
import { enablePush, lastPushError, pushActive, pushSupported, testPush } from '@/lib/push';
import { useToast } from '@/lib/toast';

/** This browser's alert status, with the one button that matters for it. */
function ThisBrowser({ available }: { available: boolean }) {
  const toast = useToast();
  const [, force] = useState(0);
  const [busy, setBusy] = useState(false);
  const on = desktopAlertsOn();
  const blocked = 'Notification' in window && Notification.permission === 'denied';
  const toggle = async () => {
    setBusy(true);
    const ok = await setDesktopAlerts(!on);
    setBusy(false);
    if (!on && !ok) toast.error('Allow notifications for this site in your browser first');
    else if (!on && ok && available && pushSupported() && !pushActive()) toast.warn('Alerts are on while a tab is open, but this browser could not register for alerts with the app closed', lastPushError ?? undefined);
    force((n) => n + 1);
  };
  let status: { tone: 'ok' | 'warn' | 'bad' | 'neutral'; text: string; hint: string };
  if (!('Notification' in window)) status = { tone: 'bad', text: 'Not supported', hint: 'This browser cannot show notifications.' };
  else if (blocked) status = { tone: 'bad', text: 'Blocked', hint: 'Notifications are blocked for this site. Allow them from the lock icon next to the address, then reload.' };
  else if (!on) status = { tone: 'neutral', text: 'Off', hint: canAskDesktop() ? 'Turn on to get alerts on this computer or phone.' : 'Alerts are off on this browser.' };
  else if (pushActive()) status = { tone: 'ok', text: 'On, even with the app closed', hint: 'Alerts arrive while the browser is running, even with every tab of the app closed. On iPhone, add the app to the home screen first.' };
  else status = { tone: 'warn', text: 'On while a tab is open', hint: available && pushSupported() ? `Alerts arrive only while a tab of the app is open.${lastPushError ? ` (${lastPushError})` : ''}` : 'Alerts arrive while a tab of the app is open - this browser cannot receive them with the app closed.' };
  const [testing, setTesting] = useState(false);
  const test = async () => {
    setTesting(true);
    toast.info('Test notification in 5 seconds', 'Switch to another window or app now to see it arrive.');
    try {
      const r = await testPush(5);
      if (r.result === 'sent') toast.success('Sent to this browser', `${r.message}. If nothing appeared, check your computer's notification settings for the browser and Do Not Disturb.`);
      else toast.warn('Could not send the test', r.message);
      if (r.result === 'gone' || r.result === 'not_registered') await enablePush();
    } catch (e) { toast.error(e); } finally { setTesting(false); force((n) => n + 1); }
  };
  const retry = async () => { setBusy(true); const ok = await enablePush(); setBusy(false); if (!ok) toast.warn('Could not register this browser', lastPushError ?? undefined); else toast.success('This browser now gets alerts with the app closed'); force((n) => n + 1); };
  return (
    <Card className="flex flex-wrap items-center gap-4 p-5">
      <MonitorSmartphone className="h-8 w-8 shrink-0 text-brand" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">Desktop & phone alerts on this browser <Badge tone={status.tone}>{status.text}</Badge></p>
        <p className="mt-0.5 text-xs text-muted">{status.hint}</p>
      </div>
      {on && pushActive() && <Button variant="outline" loading={testing} onClick={test}>Send test notification</Button>}
      {on && !pushActive() && available && pushSupported() && <Button loading={busy} onClick={retry}>Also when closed</Button>}
      {!blocked && 'Notification' in window && <Button variant={on ? 'outline' : 'default'} loading={busy} onClick={toggle}>{on ? 'Turn off' : 'Turn on'}</Button>}
    </Card>
  );
}

/** Per area: alerts (desktop / phone) and e-mail. The bell always keeps everything. */
export function NotificationSettings() {
  const toast = useToast();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['notif-prefs'], queryFn: () => api.get<any>('/notifications/preferences') });
  const save = useMutation({
    mutationFn: (channels: Record<string, { push?: boolean; email?: boolean }>) => api.put('/notifications/preferences', { channels }),
    onSuccess: (d) => qc.setQueryData(['notif-prefs'], d), onError: (e) => toast.error(e),
  });
  if (!data) return <Skeleton className="h-64" />;
  return (
    <div className="max-w-3xl space-y-5">
      <ThisBrowser available={!!data.push?.available} />
      <Card className="overflow-hidden">
        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-3 border-b bg-surface-2 px-5 py-2.5 text-xs font-semibold text-muted">
          <span>Area</span><span className="flex items-center justify-center gap-1"><BellRing className="h-3.5 w-3.5" />Alerts</span><span className="flex items-center justify-center gap-1"><Mail className="h-3.5 w-3.5" />E-mail</span>
        </div>
        <ul className="divide-y">{data.categories.map((c: any) => (
          <li key={c.key} className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-3 px-5 py-3">
            <span className="min-w-0"><span className="block text-sm font-medium">{c.label}</span><span className="block text-xs text-muted">{c.description}</span></span>
            <span className="flex justify-center"><Switch checked={c.push} aria-label={`${c.label} alerts`} onCheckedChange={(v) => save.mutate({ [c.key]: { push: v } })} /></span>
            <span className="flex justify-center"><Switch checked={c.email} aria-label={`${c.label} e-mail`} onCheckedChange={(v) => save.mutate({ [c.key]: { email: v } })} /></span>
          </li>
        ))}</ul>
        <p className="border-t px-5 py-3 text-xs text-muted">Everything still appears under the bell. Alerts are the pop-ups on your computer or phone (and in the app); e-mail goes out only for things the system e-mails about, such as leave decisions. Muting a single chat is done from the chat itself.</p>
      </Card>
    </div>
  );
}
