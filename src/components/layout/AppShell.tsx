import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, ChevronsLeft, KeyRound, LogOut, Menu, MessagesSquare, Moon, Search, Sun } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api, logoSrc } from '@/lib/api';
import { useAuth, type NavItem } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { ago, titleCase } from '@/lib/format';
import { useLocalState, useMediaQuery } from '@/lib/hooks';
import { iconFor } from '@/lib/icons';
import { useTheme } from '@/lib/theme';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownSeparator, DropdownTrigger, Popover, PopoverContent, PopoverTrigger, Tooltip } from '@/components/ui/menus';
import { Avatar, EmptyState, Kbd, Separator, Skeleton } from '@/components/ui/misc';
import { useChatUnread } from '@/features/chat/unread';
import { away, desktopAlertsOn, showDesktop } from '@/lib/alerts';
import { enablePush, pushActive, registerWorker } from '@/lib/push';
import { useRealtime, useRealtimeEvent } from '@/lib/realtime';
import { useToast } from '@/lib/toast';

function Brand({ collapsed }: { collapsed?: boolean }) {
  const { me } = useAuth();
  const name = me?.enterprise?.name ?? 'Spine Infratech';
  return (
    <Link to="/" className="flex h-14 items-center gap-3 px-4">
      {me?.enterprise?.branding.logoUrl ? <img src={logoSrc(me.enterprise.branding.logoUrl)} alt="" className="h-8 w-8 rounded-lg object-cover" /> : (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-sm font-bold text-brand-fg">{name.slice(0, 1)}</div>
      )}
      {!collapsed && <span className="truncate text-[15px] font-semibold tracking-tight">{name}</span>}
    </Link>
  );
}

function Sidebar({ nav, collapsed, onNavigate, badges = {} }: { nav: NavItem[]; collapsed?: boolean; onNavigate?: () => void; badges?: Record<string, number> }) {
  const sections = useMemo(() => {
    const out: Array<{ name: string; items: NavItem[] }> = [];
    for (const n of nav) {
      const name = n.section ?? '';
      const s = out.find((x) => x.name === name) ?? (out.push({ name, items: [] }), out[out.length - 1]);
      s.items.push(n);
    }
    return out;
  }, [nav]);
  return (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-6 pt-2" aria-label="Main">
      {sections.map((s) => (
        <div key={s.name}>
          {s.name && !collapsed && <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-subtle">{s.name}</p>}
          <ul className="space-y-0.5">
            {s.items.map((n) => {
              const Icon = iconFor(n.icon);
              const link = (
                <NavLink to={n.path} end={n.path === '/'} onClick={onNavigate}
                  className={({ isActive }) => cn('group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors', collapsed && 'justify-center', isActive ? 'bg-brand-soft text-brand-strong' : 'text-muted hover:bg-surface-2 hover:text-fg')}>
                  <span className="relative"><Icon className="h-[18px] w-[18px] shrink-0" />{collapsed && badges[n.key] > 0 && <span className="absolute -right-1.5 -top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-bad" />}</span>
                  {!collapsed && <span className="truncate">{n.label}</span>}
                  {!collapsed && badges[n.key] > 0 && <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-bad px-1.5 text-[11px] font-bold text-white">{badges[n.key] > 99 ? '99+' : badges[n.key]}</span>}
                </NavLink>
              );
              return <li key={n.key}>{collapsed ? <Tooltip content={n.label} side="right">{link}</Tooltip> : link}</li>;
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

const CATEGORY_LABEL: Record<string, string> = { chat: 'Chat', execution: 'Site execution', inventory: 'Furniture inventory', procurement: 'Procurement', deliverable: 'Projects', task: 'Tasks', leave: 'Leave', attendance: 'Attendance', content: 'Content', other: 'new' };

function Notifications() {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const { connected } = useRealtime();
  // pushed over the WebSocket when it is open; the poll is the safety net (and the only source without a socket)
  const count = useQuery({ queryKey: ['notif-count'], queryFn: () => api.get<{ unread: number }>('/notifications/unread-count'), refetchInterval: connected ? 120_000 : 30_000, refetchIntervalInBackground: false });
  const list = useQuery({ queryKey: ['notifications', 'popover'], queryFn: () => api.get('/notifications', { limit: 12 }), enabled: open });
  useRealtimeEvent((e) => {
    if (e.type !== 'notification') return;
    count.refetch();
    if (open) list.refetch();
    const n = e.notification ?? {};
    if (e.alert === false) return; // this person turned alerts off for the area
    if (away()) {
      // a mention also arrives as a chat message, which raises its own alert
      if (n.type !== 'chat.mention') showDesktop(n.title ?? 'Notification', n.body ?? undefined, `notif-${n.category ?? 'other'}`, () => { if (n.link) nav(n.link); }, CATEGORY_LABEL[n.category] ?? 'new');
    } else if (!pushActive() && (n.type !== 'chat.mention' || !window.location.pathname.startsWith(n.link ?? '~'))) toast.info(n.title ?? 'Notification', n.body ?? undefined); // with push on, the system notification shows it
  });
  const n = count.data?.unread ?? 0;
  const read = async (id: string, link?: string) => { await api.post(`/notifications/${id}/read`); count.refetch(); list.refetch(); if (link) { setOpen(false); nav(link); } };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Notifications" className="relative">
          <Bell />
          {n > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-bad px-1 text-[10px] font-bold text-white">{n > 9 ? '9+' : n}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] max-w-[calc(100vw-1.5rem)]">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">Notifications</p>
          <button className="text-xs font-medium text-brand hover:underline disabled:opacity-40" disabled={!n} onClick={async () => { await api.post('/notifications/read-all'); count.refetch(); list.refetch(); }}>Mark all read</button>
        </div>
        <div className="max-h-96 overflow-y-auto">
          {list.isLoading ? <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div> : !list.data?.items?.length ? <EmptyState icon={Bell} title="You're all caught up" className="py-10" /> : list.data.items.map((x: any) => (
            <button key={x._id ?? x.id} onClick={() => read(x._id ?? x.id, x.link)} className={cn('flex w-full gap-3 border-b px-4 py-3 text-left last:border-0 hover:bg-surface-2', !x.readAt && 'bg-brand-soft/40')}>
              <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', x.readAt ? 'bg-transparent' : 'bg-brand')} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium leading-snug">{x.title}</span>
                {x.body && <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{x.body}</span>}
                <span className="mt-1 block text-[11px] text-subtle">{ago(x.createdAt)}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="flex gap-1 border-t p-2"><Button variant="ghost" size="sm" className="flex-1" onClick={() => { setOpen(false); nav('/notifications'); }}>View all</Button><Button variant="ghost" size="sm" className="flex-1" onClick={() => { setOpen(false); nav('/notifications?tab=settings'); }}>Settings</Button></div>
      </PopoverContent>
    </Popover>
  );
}

function Palette({ open, onOpenChange, nav }: { open: boolean; onOpenChange: (o: boolean) => void; nav: NavItem[] }) {
  const go = useNavigate();
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Quick search" description="Jump to any page" size="md">
      <Command className="-mx-5 -my-4" label="Command palette">
        <div className="flex items-center gap-2 border-b px-5"><Search className="h-4 w-4 text-subtle" /><Command.Input autoFocus placeholder="Where do you want to go?" className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-subtle" /></div>
        <Command.List className="max-h-80 overflow-y-auto p-2">
          <Command.Empty className="py-8 text-center text-sm text-muted">Nothing found</Command.Empty>
          {nav.map((n) => { const I = iconFor(n.icon); return (
            <Command.Item key={n.key} value={`${n.label} ${n.section ?? ''}`} onSelect={() => { onOpenChange(false); go(n.path); }} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm aria-selected:bg-surface-2">
              <I className="h-4 w-4 text-muted" /><span>{n.label}</span><span className="ml-auto text-xs text-subtle">{n.section}</span>
            </Command.Item>
          ); })}
        </Command.List>
      </Command>
    </Modal>
  );
}

export function AppShell() {
  const { me, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const loc = useLocation();
  const nav = useNavigate();
  const desktop = useMediaQuery('(min-width: 1024px)');
  const [collapsed, setCollapsed] = useLocalState('erp.sidebar.collapsed', false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [palette, setPalette] = useState(false);

  useEffect(() => { setMobileOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  // the browser tab shows the signed-in enterprise; sign-in pages and the platform admin keep the product name
  const entName = me?.enterprise?.name;
  const chatUnread = useChatUnread();
  useEffect(() => {
    document.title = `${chatUnread ? `(${chatUnread > 99 ? '99+' : chatUnread}) ` : ''}${entName || 'Spine Infratech'}`;
    return () => { document.title = 'Spine Infratech'; };
  }, [entName, chatUnread]);
  const badges = { chat: chatUnread };
  // alert settings per area (used to decide which live events raise an alert)
  useQuery({ queryKey: ['notif-prefs'], queryFn: () => api.get<any>('/notifications/preferences'), enabled: me?.kind === 'user', staleTime: 300_000 });
  // keep this browser's push subscription fresh, and let a clicked push notification move the open tab
  useEffect(() => {
    if (me?.kind !== 'user') return;
    if (desktopAlertsOn()) enablePush().catch(() => undefined);
    registerWorker();
    const onMsg = (ev: MessageEvent) => { if (ev.data?.type === 'navigate' && typeof ev.data.url === 'string') nav(ev.data.url); };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg);
  }, [me?.kind, me?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const items = me?.nav ?? [];
  const showCollapsed = desktop && collapsed;

  return (
    <div className="flex min-h-dvh">
      {desktop && (
        <aside className={cn('no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-surface transition-[width] duration-200 lg:flex', showCollapsed ? 'w-[68px]' : 'w-64')}>
          <Brand collapsed={showCollapsed} />
          <Sidebar nav={items} collapsed={showCollapsed} badges={badges} />
          <div className="border-t p-2"><Button variant="ghost" size="sm" className="w-full justify-start text-muted" onClick={() => setCollapsed(!collapsed)}><ChevronsLeft className={cn('transition-transform', showCollapsed && 'rotate-180')} />{!showCollapsed && 'Collapse'}</Button></div>
        </aside>
      )}
      <AnimatePresence>
        {!desktop && mobileOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
            <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: 'tween', duration: 0.18 }} className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r bg-surface shadow-pop">
              <Brand /><Sidebar nav={items} badges={badges} onNavigate={() => setMobileOpen(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-surface/85 px-3 backdrop-blur sm:px-5">
          {!desktop && <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu /></Button>}
          <button onClick={() => setPalette(true)} className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border bg-surface-2/60 px-3 text-sm text-subtle transition-colors hover:border-border-strong sm:max-w-sm">
            <Search className="h-4 w-4" /><span className="truncate">Search pages…</span><span className="ml-auto hidden gap-1 sm:flex"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
          </button>
          <div className="ml-auto flex items-center gap-1">
            <Tooltip content={theme === 'dark' ? 'Light mode' : 'Dark mode'}><Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">{theme === 'dark' ? <Sun /> : <Moon />}</Button></Tooltip>
            {me?.kind === 'user' && items.some((i) => i.key === 'chat') && (
              <Tooltip content="Chat"><Button variant="ghost" size="icon" aria-label="Chat" className="relative" onClick={() => nav('/chat')}>
                <MessagesSquare />{chatUnread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-bad px-1 text-[10px] font-bold text-white">{chatUnread > 9 ? '9+' : chatUnread}</span>}
              </Button></Tooltip>
            )}
            {me?.kind === 'user' && <Notifications />}
            <Separator orientation="vertical" className="mx-1 h-6" />
            <DropdownMenu>
              <DropdownTrigger asChild>
                <button className="flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-surface-2" aria-label="Account">
                  <Avatar name={me?.user.name} size={30} />
                  <span className="hidden text-left leading-tight md:block"><span className="block text-[13px] font-medium">{me?.user.name}</span><span className="block text-[11px] text-muted">{me?.user.role?.name ?? (me?.kind === 'superadmin' ? 'Platform admin' : '')}</span></span>
                </button>
              </DropdownTrigger>
              <DropdownContent align="end" className="w-60">
                <DropdownLabel>{me?.user.email}</DropdownLabel>
                {me?.kind === 'user' && <DropdownLabel className="pt-0 font-normal">{me.user.manager ? <>Reports to <b className="font-medium text-fg">{me.user.manager.name}</b></> : <span className="text-warn">Reports to: not set</span>}</DropdownLabel>}
                <DropdownSeparator />
                <DropdownItem onSelect={() => nav('/account')}><KeyRound />Account &amp; password</DropdownItem>
                <DropdownItem destructive onSelect={() => logout()}><LogOut />Sign out</DropdownItem>
              </DropdownContent>
            </DropdownMenu>
          </div>
        </header>
        <main className={cn('mx-auto w-full flex-1', loc.pathname.startsWith('/chat') ? 'max-w-none p-0' : 'max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8')}><Outlet /></main>
      </div>
      <Palette open={palette} onOpenChange={setPalette} nav={items} />
    </div>
  );
}
export { titleCase };
