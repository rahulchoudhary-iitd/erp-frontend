import { Boxes, CalendarCheck, Fingerprint, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';

const points = [
  { icon: Fingerprint, t: 'Biometric attendance', d: 'eSSL devices push punches straight in.' },
  { icon: Boxes, t: 'Inventory & purchasing', d: 'Multi-location stock with true costing.' },
  { icon: CalendarCheck, t: 'Projects, leave & more', d: 'Switch on only the modules you need.' },
  { icon: ShieldCheck, t: 'Your rules, your roles', d: 'Fine-grained permissions per enterprise.' },
];

export function AuthLayout({ title, subtitle, children, footer, brandFooter }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; brandFooter?: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-violet-400/20 blur-3xl" />
        <div className="relative flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-lg font-bold backdrop-blur">S</div><span className="text-lg font-semibold tracking-tight">Spine Infratech</span></div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-semibold leading-tight tracking-tight">Run your whole business from one calm place.</h2>
          <ul className="mt-10 space-y-5">
            {points.map(({ icon: I, t, d }) => (
              <li key={t} className="flex gap-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/12 backdrop-blur"><I className="h-5 w-5" /></span><span><span className="block font-medium">{t}</span><span className="text-sm text-white/70">{d}</span></span></li>
            ))}
          </ul>
        </div>
        <div className="relative space-y-3">
          <p className="text-xs text-white/50">© {new Date().getFullYear()} Spine Infratech</p>
          {brandFooter && <div className="text-xs text-white/80">{brandFooter}</div>}
        </div>
      </div>
      <div className="flex items-center justify-center bg-bg p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 space-y-3 lg:hidden">
            <div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand font-bold text-brand-fg">S</div><span className="font-semibold">Spine Infratech</span></div>
            {brandFooter && <div className="text-xs text-muted">{brandFooter}</div>}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
