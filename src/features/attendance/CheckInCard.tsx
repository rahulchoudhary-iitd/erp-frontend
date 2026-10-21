import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Fingerprint, Loader2, MapPin } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { hm12 } from '@/lib/format';
import { useNow } from '@/lib/hooks';
import { useToast } from '@/lib/toast';

function getPosition(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 10_000, maximumAge: 15_000 });
  });
}

/** Today at a glance + one-tap check-in (with location when the browser allows it). */
export default function CheckInCard({ summary }: { summary: { status: string; in?: string | null; out?: string | null; summary?: any } }) {
  const { can } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const now = useNow(30_000);
  const [locating, setLocating] = useState(false);
  const methods = useQuery({ queryKey: ['my-methods'], queryFn: () => api.get('/attendance/my-methods'), enabled: can('attendance.checkin'), staleTime: 60_000 });
  const mm = methods.data;
  const m = useMutation({
    mutationFn: async () => {
      setLocating(true);
      const pos = await getPosition();
      setLocating(false);
      return api.post('/attendance/check-in', pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) } : {});
    },
    onSuccess: (r) => { toast.success('Checked in', r.geo?.siteName ? `at ${r.geo.siteName}` : undefined); qc.invalidateQueries({ queryKey: ['dashboard'] }); qc.invalidateQueries({ queryKey: ['attendance'] }); },
    onError: (e) => { setLocating(false); toast.error(e); },
  });
  const time = new Date(now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return (
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-brand to-brand-strong p-5 text-brand-fg">
        <div className="flex items-center justify-between"><span className="text-xs font-medium uppercase tracking-wider opacity-80">Today</span><StatusBadge status={summary.status} /></div>
        <p className="mt-2 flex items-center gap-2 text-3xl font-semibold tabular"><Clock className="h-6 w-6 opacity-80" />{time}</p>
      </div>
      <div className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-3 text-sm"><div className="rounded-lg bg-surface-2 p-3"><p className="text-xs text-muted">First in</p><p className="mt-0.5 font-semibold tabular">{hm12(summary.in)}</p></div><div className="rounded-lg bg-surface-2 p-3"><p className="text-xs text-muted">Last out</p><p className="mt-0.5 font-semibold tabular">{hm12(summary.out)}</p></div></div>
        {can('attendance.checkin') && mm && !mm.canCheckInFromApp && <p className="flex items-start gap-2 rounded-lg bg-surface-2 p-3 text-sm text-muted"><Fingerprint className="mt-0.5 h-4 w-4 shrink-0 text-brand" /><span>{mm.biometric ? 'Mark your attendance on the biometric machine.' : 'Attendance is recorded for you by your administrator.'} <span className="block text-xs">Your policy: {mm.policy.name}</span></span></p>}
        {can('attendance.checkin') && (!mm || mm.canCheckInFromApp) && <Button className="w-full" size="lg" onClick={() => m.mutate()} loading={m.isPending}>{locating ? <><Loader2 className="animate-spin" />Finding you…</> : <><MapPin />Check in now</>}</Button>}
        {mm?.canCheckInFromApp && !mm.remoteCheckIn && <p className="text-center text-xs text-muted">Check-in works only at {mm.sites.length ? mm.sites.map((s: any) => `${s.name} (within ${s.radiusMeters} m)`).join(', ') : 'an approved site - none is set up yet'}.</p>}
        <Link to="/attendance" className="flex items-center justify-center gap-2 text-sm font-medium text-brand hover:underline"><Fingerprint className="h-4 w-4" />Open my attendance</Link>
        {summary.summary && <p className="flex items-center justify-center gap-1.5 text-xs text-muted"><CheckCircle2 className="h-3.5 w-3.5 text-ok" />{summary.summary.presentDays} of {summary.summary.workingDays} working days this month</p>}
      </div>
    </Card>
  );
}
