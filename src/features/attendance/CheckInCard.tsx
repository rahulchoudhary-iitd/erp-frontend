import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Fingerprint, LogIn, LogOut } from 'lucide-react';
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

/** Today at a glance with separate attendance actions, using the shared punch endpoint. */
export default function CheckInCard({ summary }: { summary: { status: string; in?: string | null; out?: string | null; summary?: any } }) {
  const { can } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const now = useNow(30_000);
  const [locating, setLocating] = useState(false);
  const methods = useQuery({ queryKey: ['my-methods'], queryFn: () => api.get('/attendance/my-methods'), enabled: can('attendance.checkin'), staleTime: 60_000 });
  const mm = methods.data;
  const m = useMutation({
    mutationFn: async (_action: 'in' | 'out') => {
      setLocating(true);
      const pos = await getPosition();
      setLocating(false);
      // The API records punches: the first is arrival, the latest is departure.
      return api.post('/attendance/check-in', pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) } : {});
    },
    onSuccess: async (r, action) => {
      toast.success(action === 'in' ? 'Checked in' : 'Checked out', r.geo?.siteName ? `at ${r.geo.siteName}` : undefined);
      await Promise.all([qc.invalidateQueries({ queryKey: ['dashboard'] }), qc.invalidateQueries({ queryKey: ['attendance'] })]);
    },
    onError: (e) => { setLocating(false); toast.error(e); },
  });
  const time = new Date(now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const disabled = m.isPending || !mm?.canCheckInFromApp;
  return (
    <Card className="overflow-hidden border-brand/20">
      <div className="grid md:grid-cols-[auto_1fr]">
        <div className="bg-gradient-to-br from-brand to-brand-strong p-4 text-brand-fg sm:p-5">
          <div className="flex items-center justify-between gap-4"><h2 className="text-sm font-semibold">Today's attendance</h2><StatusBadge status={summary.status} /></div>
          <p className="mt-2 flex items-center gap-2 text-2xl font-semibold tabular"><Clock className="h-5 w-5 opacity-80" />{time}</p>
          <p className="mt-2 text-xs opacity-90">First in: {hm12(summary.in)} · Last out: {hm12(summary.out)}</p>
        </div>
        <div className="space-y-3 p-4 sm:p-5">
          {can('attendance.checkin') && <>
            <div className="grid grid-cols-2 gap-3">
              <Button className="w-full px-3 text-sm sm:px-6" size="lg" onClick={() => m.mutate('in')} disabled={disabled || !!summary.in} loading={m.isPending && m.variables === 'in'}>{!(m.isPending && m.variables === 'in') && <LogIn />}Check In</Button>
              <Button className="w-full border-brand px-3 text-sm text-brand sm:px-6" variant="outline" size="lg" onClick={() => m.mutate('out')} disabled={disabled || !summary.in} loading={m.isPending && m.variables === 'out'}>{!(m.isPending && m.variables === 'out') && <LogOut />}Check Out</Button>
            </div>
            {locating && <p role="status" className="text-sm text-muted">Finding your location…</p>}
            {methods.isPending && <p role="status" className="text-sm text-muted">Loading your attendance options…</p>}
            {methods.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-bad">Could not load your attendance options.<Button variant="outline" size="sm" onClick={() => methods.refetch()}>Try again</Button></div>}
            {mm && !mm.canCheckInFromApp && <p className="flex items-start gap-2 text-sm text-muted"><Fingerprint className="mt-0.5 h-4 w-4 shrink-0 text-brand" /><span>{mm.biometric ? 'Mark your attendance on the biometric machine.' : 'Attendance is recorded for you by your administrator.'} <span className="block text-xs">Your policy: {mm.policy.name}</span></span></p>}
          </>}
          {mm?.canCheckInFromApp && !mm.remoteCheckIn && <p className="text-xs text-muted">Check-in and check-out work only at {mm.sites.length ? mm.sites.map((s: any) => `${s.name} (within ${s.radiusMeters} m)`).join(', ') : 'an approved site - none is set up yet'}.</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link to="/attendance" className="inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline"><Fingerprint className="h-4 w-4" />Open my attendance</Link>
            {summary.summary && <p className="flex items-center gap-1.5 text-xs text-muted"><CheckCircle2 className="h-3.5 w-3.5 text-ok" />{summary.summary.presentDays} of {summary.summary.workingDays} working days this month</p>}
          </div>
        </div>
      </div>
    </Card>
  );
}
