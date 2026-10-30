import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { forwardRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/lib/toast';
import { AuthLayout } from './AuthLayout';
import { ReportsToNote } from '@/components/ReportsTo';
import { Avatar } from '@/components/ui/misc';

const PasswordInput = forwardRef<HTMLInputElement, React.ComponentProps<typeof Input>>(function PasswordInput(props, ref) {
  const [show, setShow] = useState(false);
  return <Input ref={ref} {...props} type={show ? 'text' : 'password'} leading={<Lock />} trailing={<button type="button" tabIndex={-1} onClick={() => setShow(!show)} className="pointer-events-auto text-subtle hover:text-fg" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff /> : <Eye />}</button>} />;
});

export function LoginPage() {
  const { login, me } = useAuth();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const toast = useToast();
  const setup = useQuery({ queryKey: ['setup-status'], queryFn: () => api.pub<{ needsSetup: boolean }>('GET', '/setup/status'), retry: false });
  const f = useForm({ resolver: zodResolver(z.object({ email: z.string().email('Enter a valid e-mail'), password: z.string().min(1, 'Enter your password') })), defaultValues: { email: '', password: '' } });
  if (me) return <Navigate to={loc.state?.from ?? '/'} replace />;
  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your workspace" footer={
      <div className="space-y-4">
        {setup.data?.needsSetup && <p>First time here? <Link to="/setup" className="font-medium text-brand hover:underline">Set up the platform</Link></p>}
        <p className="border-t pt-4 text-xs">Explore <a href="https://clearnotion.live/" target="_blank" rel="noopener" className="font-medium text-brand underline underline-offset-4 hover:text-brand-strong">ClearNotion</a></p>
      </div>
    }>
      <form className="space-y-4" onSubmit={f.handleSubmit(async (v) => { try { await login(v.email, v.password); nav(loc.state?.from ?? '/', { replace: true }); } catch (e) { toast.error(e); } })}>
        <Field label="E-mail" error={f.formState.errors.email?.message}><Input type="email" autoComplete="username" autoFocus leading={<Mail />} placeholder="you@company.com" {...f.register('email')} /></Field>
        <Field label="Password" error={f.formState.errors.password?.message}><PasswordInput autoComplete="current-password" placeholder="••••••••" {...f.register('password')} /></Field>
        <div className="flex justify-end -mt-1"><Link to="/forgot-password" className="text-sm text-brand hover:underline">Forgot password?</Link></div>
        <Button type="submit" size="lg" className="w-full" loading={f.formState.isSubmitting}>Sign in</Button>
      </form>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  const toast = useToast();
  const [sent, setSent] = useState(false);
  const f = useForm({ resolver: zodResolver(z.object({ email: z.string().email('Enter a valid e-mail') })), defaultValues: { email: '' } });
  return (
    <AuthLayout title="Reset your password" subtitle="We'll e-mail you a link to choose a new one." footer={<Link to="/login" className="font-medium text-brand hover:underline">Back to sign in</Link>}>
      {sent ? <p className="rounded-xl bg-ok-soft p-4 text-sm text-ok">If that address belongs to an account, a reset link is on its way. It stays valid for 2 hours.</p> : (
        <form className="space-y-4" onSubmit={f.handleSubmit(async (v) => { try { await api.pub('POST', '/auth/forgot-password', v); setSent(true); } catch (e) { toast.error(e); } })}>
          <Field label="E-mail" error={f.formState.errors.email?.message}><Input type="email" autoFocus leading={<Mail />} {...f.register('email')} /></Field>
          <Button type="submit" size="lg" className="w-full" loading={f.formState.isSubmitting}>Send reset link</Button>
        </form>
      )}
    </AuthLayout>
  );
}

const pw = z.string().min(8, 'At least 8 characters');
export function SetPasswordPage() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const f = useForm({ resolver: zodResolver(z.object({ password: pw, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })), defaultValues: { password: '', confirm: '' } });
  const token = sp.get('token');
  if (!token) return <Navigate to="/login" replace />;
  return (
    <AuthLayout title="Choose a password" subtitle="Use at least 8 characters. You'll sign in with it from now on.">
      <form className="space-y-4" onSubmit={f.handleSubmit(async (v) => { try { await api.pub('POST', '/auth/set-password', { token, password: v.password }); toast.success('Password saved', 'You can sign in now.'); nav('/login', { replace: true }); } catch (e) { toast.error(e); } })}>
        <Field label="New password" error={f.formState.errors.password?.message}><PasswordInput autoComplete="new-password" autoFocus {...f.register('password')} /></Field>
        <Field label="Confirm password" error={f.formState.errors.confirm?.message}><PasswordInput autoComplete="new-password" {...f.register('confirm')} /></Field>
        <Button type="submit" size="lg" className="w-full" loading={f.formState.isSubmitting}>Save password</Button>
      </form>
    </AuthLayout>
  );
}

export function SetupPage() {
  const toast = useToast();
  const nav = useNavigate();
  const status = useQuery({ queryKey: ['setup-status'], queryFn: () => api.pub<{ needsSetup: boolean; setupTokenRequired: boolean }>('GET', '/setup/status'), retry: false });
  const f = useForm({ resolver: zodResolver(z.object({ name: z.string().min(2, 'Enter your name'), email: z.string().email(), password: z.string().min(10, 'At least 10 characters'), setupToken: z.string().optional() })), defaultValues: { name: '', email: '', password: '', setupToken: '' } });
  if (status.data && !status.data.needsSetup) return <Navigate to="/login" replace />;
  return (
    <AuthLayout title="Set up the platform" subtitle="Create the first platform administrator. They can create enterprises and choose which modules each one gets.">
      <form className="space-y-4" onSubmit={f.handleSubmit(async (v) => { try { await api.pub('POST', '/setup/superadmin', { ...v, setupToken: v.setupToken || undefined }); toast.success('Platform ready', 'Sign in with your new account.'); nav('/login', { replace: true }); } catch (e) { toast.error(e); } })}>
        <Field label="Your name" error={f.formState.errors.name?.message}><Input autoFocus {...f.register('name')} /></Field>
        <Field label="E-mail" error={f.formState.errors.email?.message}><Input type="email" {...f.register('email')} /></Field>
        <Field label="Password" error={f.formState.errors.password?.message}><PasswordInput autoComplete="new-password" {...f.register('password')} /></Field>
        {status.data?.setupTokenRequired && <Field label="Setup token" hint="The SETUP_TOKEN configured on the server"><Input {...f.register('setupToken')} /></Field>}
        <Button type="submit" size="lg" className="w-full" loading={f.formState.isSubmitting}>Create administrator</Button>
      </form>
    </AuthLayout>
  );
}

/** Change the sign-in e-mail: a code is sent to the NEW address and only that code is needed. */
function ChangeEmail({ current }: { current: string }) {
  const { logout } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { const r: any = await api.post('/me/email/request', { email: email.trim() }); setSentTo(r.email); setCode(''); toast.success('Code sent', `Check ${r.email}.`); } catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  const verify = async () => {
    setBusy(true);
    try {
      const r: any = await api.post('/me/email/verify', { code });
      toast.success('E-mail changed', `Sign in again with ${r.email}.`);
      await logout();
      nav('/login', { replace: true });
    } catch (e) { toast.error(e); setBusy(false); }
  };
  return (
    <div className="card space-y-4 p-5">
      <div><h2 className="font-semibold">Change e-mail</h2><p className="mt-1 text-sm text-muted">Your sign-in e-mail is {current}. Enter the new one - we send a code to it, and that code is all you need.</p></div>
      {!sentTo ? (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (email.trim()) send(); }}>
          <Field label="New e-mail"><Input type="email" autoComplete="email" leading={<Mail />} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></Field>
          <Button type="submit" loading={busy} disabled={!email.trim()}>Send code</Button>
        </form>
      ) : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) verify(); }}>
          <Field label={`6-digit code sent to ${sentTo}`} hint="Valid for 10 minutes. You will be signed out and sign in again with the new e-mail."><Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="tracking-[0.4em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="••••••" autoFocus /></Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={busy} disabled={code.length !== 6}>Verify and change</Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={send}>Send a new code</Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSentTo(null); setCode(''); }}>Use another e-mail</Button>
          </div>
        </form>
      )}
    </div>
  );
}

export function AccountPage() {
  const { me } = useAuth();
  const toast = useToast();
  const f = useForm({ resolver: zodResolver(z.object({ currentPassword: z.string().min(1, 'Required'), newPassword: pw })), defaultValues: { currentPassword: '', newPassword: '' } });
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div><h1 className="text-2xl font-semibold tracking-tight">Account</h1><p className="mt-1 text-sm text-muted">{me?.user.name} · {me?.user.email}</p></div>
      {me?.kind === 'user' && (
        <div className="card space-y-3 p-5">
          <h2 className="font-semibold">Reports to</h2>
          {me.user.manager ? (
            <div className="flex items-center gap-3"><Avatar name={me.user.manager.name} size={40} /><div><p className="font-medium">{me.user.manager.name}{me.user.manager.active === false && <span className="ml-2 text-xs font-normal text-bad">no longer active</span>}</p><p className="text-sm text-muted">{[me.user.manager.designation, me.user.manager.email].filter(Boolean).join(' · ')}</p></div></div>
          ) : <p className="text-sm text-muted">Nobody is set yet.</p>}
          <ReportsToNote what="leave and regularisation requests" />
        </div>
      )}
      {me?.kind === 'user' && <ChangeEmail current={me.user.email} />}
      <form className="card space-y-4 p-5" onSubmit={f.handleSubmit(async (v) => { try { await api.post('/auth/change-password', v); toast.success('Password changed'); f.reset(); } catch (e) { toast.error(e); } })}>
        <h2 className="font-semibold">Change password</h2>
        <Field label="Current password" error={f.formState.errors.currentPassword?.message}><PasswordInput autoComplete="current-password" {...f.register('currentPassword')} /></Field>
        <Field label="New password" error={f.formState.errors.newPassword?.message}><PasswordInput autoComplete="new-password" {...f.register('newPassword')} /></Field>
        <Button type="submit" loading={f.formState.isSubmitting}>Update password</Button>
      </form>
    </div>
  );
}
