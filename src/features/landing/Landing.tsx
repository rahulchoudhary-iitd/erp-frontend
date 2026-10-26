import { ArrowRight, Armchair, Banknote, Boxes, Building2, CalendarCheck, Check, ClipboardCheck, Fingerprint, FolderKanban, HardHat, History, KeyRound, Layers, Megaphone, Palette, Plane, ShieldCheck, Sparkles, Truck, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';

const APP = (import.meta.env.VITE_APP_NAME as string | undefined) || 'Spine Infratech';
const CONTACT = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) || '';

const FEATURES = [
  { icon: FolderKanban, t: 'Projects & deliverables', d: 'Plan every job as a set of deliverables with owners, due dates, dependencies, discussion threads and a stage-by-stage tracker.' },
  { icon: Boxes, t: 'Inventory & costing', d: 'Weighted-average stock, material requests with approvals, returns, wastage and a transaction trail for every unit.' },
  { icon: Truck, t: 'Purchasing', d: 'Purchase requests, vendor quotes side by side, approved purchase orders and goods receipt into the store.' },
  { icon: HardHat, t: 'Site execution', d: 'Supervisors raise requests; managers allocate from the store, other sites, local buys or vendors - all tracked.' },
  { icon: Fingerprint, t: 'Attendance', d: 'Biometric devices, site geofencing and mobile check-in, with shifts, regularisation and policies per team.' },
  { icon: Plane, t: 'Leave', d: 'Leave types, balances and approvals by the reporting manager, with a calendar of who is away.' },
  { icon: Banknote, t: 'Billing', d: 'GST-ready invoices from your deliverables, payments, receivables ageing and project profitability.' },
  { icon: Megaphone, t: 'Social media', d: 'A content calendar with stages and approvals so campaigns ship on time.' },
];

const LINES = [
  { key: 'studio', icon: Palette, name: 'Studio', tag: 'Design & drawings', color: 'from-indigo-500 to-violet-500', points: ['A ready library of 122 architecture-studio deliverables', 'Stage-wise status tracker per project', 'Chat on every deliverable'] },
  { key: 'furniture', icon: Armchair, name: 'Furniture', tag: 'Workshop & materials', color: 'from-amber-500 to-orange-500', points: ['Bill of materials to material request in one click', 'Costed store, returns and wastage', 'Labour logs booked to each piece'] },
  { key: 'execution', icon: HardHat, name: 'Execution', tag: 'Sites & delivery', color: 'from-sky-500 to-cyan-500', points: ['Site requests with four ways to fulfil', 'Central store and per-site stock', 'Dispatch, receipt and return tracking'] },
];

const STEPS = [
  { icon: Building2, t: 'Set up your company', d: 'Switch on the modules you need, add departments and invite people. Nothing you do not use gets in the way.' },
  { icon: KeyRound, t: 'Decide who sees what', d: 'Roles and permissions are yours to shape - even down to which business line a person can see.' },
  { icon: Sparkles, t: 'Run the day', d: 'Everyone gets a home screen with their work, approvals and attendance. Every action leaves a trail.' },
];

const FAQ = [
  { q: 'Do we have to use every module?', a: 'No. Modules are switched on per company, and menus, permissions and dashboards adapt to what is enabled.' },
  { q: 'Can different teams see different things?', a: 'Yes. Studio, furniture and execution each have their own permissions to view and manage deliverables, trackers and templates.' },
  { q: 'How does biometric attendance work?', a: 'Supported devices push punches to the server; unknown device users are held until you map them. Policies decide which methods each person may use.' },
  { q: 'Is there an audit trail?', a: 'Requests, returns, approvals, orders and leave all keep a timeline of who did what and when, on top of a company-wide audit log.' },
];

function Mock() {
  const bars = [62, 80, 45, 90, 70];
  return (
    <div className="relative mx-auto w-full max-w-xl">
      <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-tr from-brand/30 via-violet-400/20 to-sky-300/20 blur-2xl" />
      <div className="relative overflow-hidden rounded-2xl border bg-surface shadow-2xl">
        <div className="flex items-center gap-1.5 border-b bg-surface-2 px-4 py-2.5"><span className="h-2.5 w-2.5 rounded-full bg-red-400" /><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /><span className="ml-3 text-xs text-muted">Good morning, Asha</span></div>
        <div className="space-y-4 p-5">
          <div className="rounded-xl bg-gradient-to-br from-brand to-brand-strong p-4 text-brand-fg"><p className="text-xs opacity-80">Today</p><p className="text-lg font-semibold">3 approvals waiting · 12 open deliverables</p></div>
          <div className="grid grid-cols-3 gap-3">
            {LINES.map((l) => (
              <div key={l.key} className="rounded-xl border p-3"><div className={cn('mb-2 h-1 rounded-full bg-gradient-to-r', l.color)} /><p className="text-xs font-medium">{l.name}</p><div className="mt-2 flex h-10 items-end gap-1">{bars.map((b, i) => <span key={i} className={cn('flex-1 rounded-sm bg-gradient-to-t opacity-80', l.color)} style={{ height: `${b * (0.6 + (i % 3) * 0.2)}%` }} />)}</div></div>
            ))}
          </div>
          <ul className="divide-y rounded-xl border text-sm">{['Approve plywood request #12', 'Foundation inspection - Villa 12', 'Review quotes for hinges'].map((x, i) => <li key={x} className="flex items-center gap-3 px-3 py-2.5"><span className={cn('flex h-6 w-6 items-center justify-center rounded-full', i === 0 ? 'bg-warn-soft text-warn' : 'bg-ok-soft text-ok')}><ClipboardCheck className="h-3.5 w-3.5" /></span>{x}</li>)}</ul>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  const [open, setOpen] = useState<number | null>(0);
  const cta = CONTACT ? { href: `mailto:${CONTACT}?subject=${encodeURIComponent(`${APP} access`)}`, label: 'Request access' } : null;
  return (
    <div className="min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-40 border-b bg-bg/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4">
          <Link to="/welcome" className="flex items-center gap-2.5"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand font-bold text-brand-fg">{APP[0]}</span><span className="text-lg font-semibold tracking-tight">{APP}</span></Link>
          <nav className="ml-6 hidden gap-6 text-sm text-muted md:flex"><a className="hover:text-fg" href="#features">Features</a><a className="hover:text-fg" href="#lines">Business lines</a><a className="hover:text-fg" href="#how">How it works</a><a className="hover:text-fg" href="#faq">FAQ</a></nav>
          <div className="ml-auto flex items-center gap-2">
            {cta && <a href={cta.href} className="hidden rounded-xl px-3 py-2 text-sm font-medium text-muted hover:text-fg sm:block">{cta.label}</a>}
            <Link to="/login" className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-medium text-brand-fg shadow-sm transition hover:opacity-90">Sign in<ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 -top-40 h-[34rem] bg-[radial-gradient(60%_60%_at_50%_0%,rgb(var(--brand)/0.18),transparent)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border bg-surface px-3 py-1 text-xs font-medium text-muted"><Sparkles className="h-3.5 w-3.5 text-brand" />One system for studio, workshop and sites</p>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">Run your whole business from <span className="bg-gradient-to-r from-brand to-violet-500 bg-clip-text text-transparent">one calm place</span>.</h1>
            <p className="mt-5 max-w-xl text-lg text-muted">Projects, stock, purchasing, site execution, attendance, leave and billing - connected, permissioned and auditable, with a home screen that shows each person exactly what needs them.</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/login" className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-medium text-brand-fg shadow-lg shadow-brand/25 transition hover:opacity-90">Sign in to your workspace<ArrowRight className="h-4 w-4" /></Link>
              {cta ? <a href={cta.href} className="rounded-xl border bg-surface px-5 py-3 text-sm font-medium hover:bg-surface-2">{cta.label}</a> : <a href="#features" className="rounded-xl border bg-surface px-5 py-3 text-sm font-medium hover:bg-surface-2">See what is inside</a>}
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">{['Switch on only the modules you need', 'Fine-grained roles', 'Full audit trail'].map((x) => <li key={x} className="flex items-center gap-1.5"><Check className="h-4 w-4 text-ok" />{x}</li>)}</ul>
          </div>
          <Mock />
        </div>
      </section>

      <section className="border-y bg-surface-2/50">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-10 text-center md:grid-cols-4">
          {[[Layers, '3', 'business lines, each with its own team'], [ShieldCheck, 'Per role', 'access down to a single line'], [History, 'Every step', 'recorded with who and when'], [Users, 'Any size', 'multi-company, one platform']].map(([I, n, l]: any) => (
            <div key={l}><I className="mx-auto h-5 w-5 text-brand" /><p className="mt-2 text-2xl font-semibold">{n}</p><p className="text-sm text-muted">{l}</p></div>
          ))}
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20">
        <div className="mx-auto max-w-2xl text-center"><h2 className="text-3xl font-semibold tracking-tight">Everything a project business runs on</h2><p className="mt-3 text-muted">Modules that talk to each other, so a deliverable, its materials, its people and its invoice are never in different places.</p></div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: I, t, d }) => (
            <div key={t} className="group rounded-2xl border bg-surface p-5 transition hover:-translate-y-0.5 hover:shadow-lg"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-brand-fg"><I className="h-5 w-5" /></span><h3 className="mt-4 font-semibold">{t}</h3><p className="mt-1.5 text-sm text-muted">{d}</p></div>
          ))}
        </div>
      </section>

      <section id="lines" className="scroll-mt-20 bg-surface-2/50 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mx-auto max-w-2xl text-center"><h2 className="text-3xl font-semibold tracking-tight">Three business lines. Each with its own people.</h2><p className="mt-3 text-muted">Studio, furniture and execution keep their own deliverables, templates and trackers. People see and manage only the lines they are given.</p></div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {LINES.map(({ key, icon: I, name, tag, color, points }) => (
              <div key={key} className="overflow-hidden rounded-2xl border bg-surface shadow-sm"><div className={cn('h-2 bg-gradient-to-r', color)} />
                <div className="p-6"><span className={cn('flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white', color)}><I className="h-6 w-6" /></span><h3 className="mt-4 text-xl font-semibold">{name}</h3><p className="text-sm text-muted">{tag}</p>
                  <ul className="mt-5 space-y-2.5 text-sm">{points.map((p) => <li key={p} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" />{p}</li>)}</ul></div></div>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20">
        <div className="mx-auto max-w-2xl text-center"><h2 className="text-3xl font-semibold tracking-tight">Up and running in three steps</h2></div>
        <div className="mt-12 grid gap-8 md:grid-cols-3">
          {STEPS.map(({ icon: I, t, d }, i) => (
            <div key={t} className="relative rounded-2xl border bg-surface p-6"><span className="absolute -top-4 left-6 flex h-8 w-8 items-center justify-center rounded-full bg-brand text-sm font-semibold text-brand-fg">{i + 1}</span><I className="h-6 w-6 text-brand" /><h3 className="mt-3 font-semibold">{t}</h3><p className="mt-1.5 text-sm text-muted">{d}</p></div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="grid items-center gap-8 rounded-3xl bg-gradient-to-br from-slate-900 to-slate-800 p-8 text-white md:grid-cols-2 md:p-12">
          <div><h2 className="text-3xl font-semibold tracking-tight">Control without the clutter</h2><p className="mt-3 text-white/70">Approvals go to the right person. Every request, return, order and leave keeps a timeline. Permissions decide what each role can open - and what they never see.</p></div>
          <ul className="grid gap-3 text-sm sm:grid-cols-2">{[[ShieldCheck, 'Role-based access'], [History, 'Timelines on every document'], [CalendarCheck, 'Manager-based approvals'], [Building2, 'Separate data per company']].map(([I, l]: any) => <li key={l} className="flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3"><I className="h-5 w-5 text-sky-300" />{l}</li>)}</ul>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 pb-20">
        <h2 className="text-center text-3xl font-semibold tracking-tight">Questions</h2>
        <div className="mt-8 divide-y rounded-2xl border bg-surface">
          {FAQ.map((f, i) => (
            <div key={f.q}><button type="button" onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium"><span>{f.q}</span><span className={cn('text-xl text-muted transition-transform', open === i && 'rotate-45')}>+</span></button>{open === i && <p className="px-5 pb-4 text-sm text-muted">{f.a}</p>}</div>
          ))}
        </div>
      </section>

      <section className="px-4 pb-20">
        <div className="mx-auto max-w-4xl rounded-3xl bg-gradient-to-br from-brand to-brand-strong p-10 text-center text-brand-fg shadow-xl">
          <h2 className="text-3xl font-semibold tracking-tight">Ready to get your team on one page?</h2>
          <p className="mx-auto mt-2 max-w-xl text-white/80">Sign in to your workspace{cta ? ' or ask us for access.' : '.'}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3"><Link to="/login" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-medium text-brand-strong">Sign in<ArrowRight className="h-4 w-4" /></Link>{cta && <a href={cta.href} className="rounded-xl bg-white/15 px-5 py-3 text-sm font-medium backdrop-blur hover:bg-white/25">{cta.label}</a>}</div>
        </div>
      </section>

      <footer className="border-t py-8 text-center text-sm text-muted">© {new Date().getFullYear()} {APP}. All rights reserved.</footer>
    </div>
  );
}
