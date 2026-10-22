import { Lock, Loader2 } from 'lucide-react';
import { Suspense, type ReactNode } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/misc';

export function PageLoader() {
  return <div className="flex h-64 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted" /></div>;
}

/** Everything under it needs a signed-in session. */
export function RequireAuth() {
  const { me, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="flex h-dvh items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-brand" /></div>;
  // with the optional landing page enabled, a signed-out visitor to the root sees it; every other page still goes to sign-in
  if (!me) return <Navigate to={import.meta.env.VITE_ENABLE_LANDING === 'true' && loc.pathname === '/' ? '/welcome' : '/login'} replace state={{ from: loc.pathname + loc.search }} />;
  return <Outlet />;
}

/** Route-level gate: the module must be on and the user must hold any of the permissions. */
export function Gate({ perms, module, superOnly, children }: { perms?: string[]; module?: string; superOnly?: boolean; children: ReactNode }) {
  const { can, hasModule, isSuper } = useAuth();
  const ok = superOnly ? isSuper : !isSuper && (!module || hasModule(module)) && (!perms?.length || can(...perms));
  if (!ok) {
    return (
      <EmptyState icon={Lock} title="You don't have access to this page" description="Ask an administrator to enable the feature or grant your role the permission." action={<Button asChild variant="outline"><Link to="/">Back to dashboard</Link></Button>} className="py-24" />
    );
  }
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}
