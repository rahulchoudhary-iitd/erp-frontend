import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isSameDay, isToday, isYesterday, parseISO } from 'date-fns';
import { ArrowDown, ArrowLeft, Bell, BellOff, Check, CheckCheck, Copy, CornerUpLeft, FileText, Info, Loader2, MessageSquarePlus, MessagesSquare, Paperclip, Pencil, RotateCcw, Search, SendHorizontal, Smile, Trash2, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MultiCombobox } from '@/components/ui/combobox';
import { Confirm, Modal, Sheet } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from '@/components/ui/menus';
import { Avatar, EmptyState, Skeleton, Switch } from '@/components/ui/misc';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { fmtDate } from '@/lib/format';
import { useDebounced, useMediaQuery } from '@/lib/hooks';
import { useRealtime, useRealtimeEvent } from '@/lib/realtime';
import { useToast } from '@/lib/toast';
import { canAskDesktop, desktopAlertsOn, setDesktopAlerts } from './unread';

// ----------------------------------------------------------------------------- helpers

const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🎉', '✅'];
const visible = () => !document.hidden;
const when = (s?: string) => {
  if (!s) return '';
  const d = parseISO(s);
  return isToday(d) ? fmtDate(d, 'h:mm a') : isYesterday(d) ? 'Yesterday' : fmtDate(d, Date.now() - d.getTime() < 6 * 864e5 ? 'EEE' : 'd MMM');
};
const dayLabel = (s: string) => { const d = parseISO(s); return isToday(d) ? 'Today' : isYesterday(d) ? 'Yesterday' : fmtDate(d, 'EEEE, d MMMM yyyy'); };
const isImage = (a: any) => /^image\//.test(a.contentType ?? '') || /\.(png|jpe?g|gif|webp)$/i.test(a.name);
const sizeLabel = (n?: number) => (!n ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const byTime = (a: any, b: any) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1);
const merge = (list: any[], incoming: any[]) => {
  const m = new Map(list.map((x) => [x.id, x]));
  for (const x of incoming) m.set(x.id, { ...m.get(x.id), ...x });
  return [...m.values()].sort(byTime);
};
const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;

/** Links become clickable and @mentions of members are highlighted; everything else is plain text. */
function RichText({ text, names }: { text: string; names: string[] }) {
  const parts = text.split(URL_RE);
  const mention = names.length ? new RegExp(`(@(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|')}))`, 'g') : null;
  return (
    <>
      {parts.map((p, i) => i % 2 === 1
        ? <a key={i} href={p} target="_blank" rel="noreferrer" className="break-all underline underline-offset-2">{p}</a>
        : mention ? p.split(mention).map((q, j) => (j % 2 === 1 ? <span key={`${i}-${j}`} className="rounded bg-brand/15 px-0.5 font-semibold text-brand-strong">{q}</span> : <Fragment key={`${i}-${j}`}>{q}</Fragment>)) : <Fragment key={i}>{p}</Fragment>)}
    </>
  );
}

function OnlineDot({ on, size = 40 }: { on?: boolean; size?: number }) {
  if (!on) return null;
  const d = Math.max(9, Math.round(size * 0.28));
  return <span title="Online" className="absolute bottom-0 right-0 rounded-full border-2 border-surface bg-ok" style={{ width: d, height: d }} />;
}

function ConvAvatar({ c, size = 40 }: { c: any; size?: number }) {
  if (c.kind === 'group') return <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-strong" style={{ width: size, height: size }}><Users style={{ width: size * 0.45, height: size * 0.45 }} /></span>;
  return <span className="relative inline-flex shrink-0"><Avatar name={c.name} size={size} /><OnlineDot on={c.other?.online} size={size} /></span>;
}

/** Messages arrive over the socket as the sender saw them; "mine" is worked out here for this person. */
const forMe = (m: any, uid?: string) => ({ ...m, mine: !!m.senderId && m.senderId === uid, reactions: (m.reactions ?? []).map((r: any) => ({ ...r, mine: (r.userIds ?? []).includes(uid) })) });

const usePeople = (enabled = true) => useQuery({ queryKey: ['chat-people'], queryFn: () => api.get<any[]>('/chat/people'), staleTime: 60_000, enabled });

// ----------------------------------------------------------------------------- start a chat

function NewChat({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState('');
  const { data, isLoading } = usePeople();
  const people = (data ?? []).filter((p) => `${p.name} ${p.email} ${p.designation ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const open = useMutation({ mutationFn: (userId: string) => api.post('/chat/direct', { userId }), onSuccess: (c: any) => { onClose(); nav(`/chat/${c.id}`); }, onError: (e) => toast.error(e) });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="New chat" description="Message anyone in your organisation.">
      <div className="space-y-3">
        <Input autoFocus leading={<Search />} placeholder="Search people…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="-mx-2 max-h-80 overflow-y-auto">
          {isLoading ? <Skeleton className="h-40" /> : !people.length ? <p className="py-8 text-center text-sm text-muted">Nobody matches.</p> : people.map((p) => (
            <button key={p.id} disabled={open.isPending} onClick={() => open.mutate(p.id)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-2">
              <span className="relative inline-flex"><Avatar name={p.name} size={34} /><OnlineDot on={p.online} size={34} /></span><span className="min-w-0"><span className="block truncate text-sm font-medium">{p.name}</span><span className="block truncate text-xs text-muted">{p.designation || p.email}</span></span>
              {open.isPending && open.variables === p.id && <Loader2 className="ml-auto h-4 w-4 animate-spin text-muted" />}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

function NewGroup({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const { data } = usePeople();
  const [f, setF] = useState({ name: '', description: '', memberIds: [] as string[] });
  const m = useMutation({ mutationFn: () => api.post('/chat/groups', { name: f.name, description: f.description || undefined, memberIds: f.memberIds }), onSuccess: (c: any) => { qc.invalidateQueries({ queryKey: ['chat-inbox'] }); onClose(); nav(`/chat/${c.id}`); }, onError: (e) => toast.error(e) });
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="New group" description="You will be the group's admin and can add or remove people later."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!f.name.trim() || !f.memberIds.length} onClick={() => m.mutate()}>Create group</Button></>}>
      <div className="space-y-4">
        <Field label="Group name" required><Input autoFocus value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Tower A site team" /></Field>
        <Field label="People" required><MultiCombobox value={f.memberIds} onChange={(v) => setF({ ...f, memberIds: v })} options={(data ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.designation ?? undefined }))} placeholder="Add people…" /></Field>
        <Field label="Description"><Input value={f.description} maxLength={500} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="What is this group for?" /></Field>
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- inbox

function Inbox({ activeId }: { activeId?: string }) {
  const nav = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 350);
  const [creating, setCreating] = useState<'chat' | 'group' | null>(null);
  const [alerts, setAlerts] = useState(desktopAlertsOn());
  const { connected } = useRealtime();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['chat-inbox'], queryFn: () => api.get<any[]>('/chat/conversations'), refetchInterval: () => (connected ? 60_000 : visible() ? 5_000 : 30_000) });
  useRealtimeEvent((e) => { if (e.type.startsWith('chat.') && e.type !== 'chat.typing') qc.invalidateQueries({ queryKey: ['chat-inbox'] }); });
  const found = useQuery({ queryKey: ['chat-search', dq], queryFn: () => api.get<any[]>('/chat/search', { q: dq }), enabled: dq.trim().length >= 2 });
  const list = (data ?? []).filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));
  const toggleAlerts = async () => {
    const next = await setDesktopAlerts(!alerts);
    if (!alerts && !next) toast.error('Allow notifications for this site in your browser to get desktop alerts');
    setAlerts(!!next);
  };
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 px-4 pb-2 pt-4">
        <h1 className="mr-auto text-lg font-semibold tracking-tight">Chat</h1>
        <Tooltip content={alerts ? 'Desktop alerts on' : 'Desktop alerts off'}><Button variant="ghost" size="icon-sm" onClick={toggleAlerts} aria-label="Desktop alerts">{alerts ? <Bell /> : <BellOff />}</Button></Tooltip>
        <Tooltip content="New group"><Button variant="ghost" size="icon-sm" onClick={() => setCreating('group')} aria-label="New group"><Users /></Button></Tooltip>
        <Tooltip content="New chat"><Button size="icon-sm" onClick={() => setCreating('chat')} aria-label="New chat"><MessageSquarePlus /></Button></Tooltip>
      </div>
      <div className="px-4 pb-3"><Input leading={<Search />} placeholder="Search chats and messages…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {!alerts && canAskDesktop() && (
        <div className="mx-4 mb-3 flex items-center gap-3 rounded-xl border border-brand/30 bg-brand-soft/60 p-3 text-xs">
          <Bell className="h-4 w-4 shrink-0 text-brand" /><span className="flex-1">Get desktop notifications for new messages, even when this tab is in the background.</span>
          <Button size="sm" onClick={toggleAlerts}>Turn on</Button>
        </div>
      )}
      {!alerts && 'Notification' in window && Notification.permission === 'denied' && (
        <p className="mx-4 mb-3 rounded-xl bg-surface-2 p-3 text-xs text-muted">Desktop notifications are blocked for this site. Allow them from the lock icon next to the address, then reload.</p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {isLoading ? <div className="space-y-2 px-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div> : (
          <>
            {!list.length && !q && <EmptyState icon={MessagesSquare} title="No chats yet" description="Start a chat with anyone in your organisation, or create a group." action={<Button size="sm" onClick={() => setCreating('chat')}><MessageSquarePlus />New chat</Button>} />}
            {list.map((c) => (
              <button key={c.id} onClick={() => nav(`/chat/${c.id}`)} className={cn('flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors', c.id === activeId ? 'bg-brand-soft' : 'hover:bg-surface-2')}>
                <ConvAvatar c={c} size={42} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2"><span className={cn('truncate text-sm', c.unread ? 'font-semibold' : 'font-medium')}>{c.name}</span><span className={cn('ml-auto shrink-0 text-[11px]', c.unread && !c.muted ? 'font-semibold text-brand' : 'text-subtle')}>{when(c.lastMessage?.at ?? c.lastMessageAt)}</span></span>
                  <span className="flex items-center gap-2">
                    <span className={cn('truncate text-xs', c.unread ? 'text-fg' : 'text-muted')}>{c.lastMessage ? `${c.lastMessage.mine ? 'You: ' : c.kind === 'group' && c.lastMessage.senderName ? `${c.lastMessage.senderName.split(' ')[0]}: ` : ''}${c.lastMessage.text}` : 'No messages yet'}</span>
                    {c.muted && <BellOff className="ml-auto h-3.5 w-3.5 shrink-0 text-subtle" />}
                    {c.unread > 0 && <span className={cn('ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold', c.muted ? 'bg-surface-2 text-muted' : 'bg-brand text-brand-fg')}>{c.unread > 99 ? '99+' : c.unread}</span>}
                  </span>
                </span>
              </button>
            ))}
            {q && !list.length && dq.trim().length < 2 && <p className="px-3 py-6 text-center text-sm text-muted">No chat named like that.</p>}
            {dq.trim().length >= 2 && (
              <div className="mt-3 border-t pt-3">
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-subtle">Messages</p>
                {found.isLoading ? <Skeleton className="mx-2 h-12" /> : !found.data?.length ? <p className="px-3 py-3 text-xs text-muted">No messages contain "{dq}".</p> : found.data.map((m) => (
                  <button key={m.id} onClick={() => nav(`/chat/${m.conversationId}`)} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-surface-2">
                    <span className="flex items-baseline gap-2 text-xs"><b className="truncate font-medium">{m.conversation?.name}</b><span className="ml-auto shrink-0 text-subtle">{when(m.createdAt)}</span></span>
                    <span className="line-clamp-2 text-xs text-muted">{m.mine ? 'You' : m.senderName}: {m.text}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      {creating === 'chat' && <NewChat onClose={() => setCreating(null)} />}
      {creating === 'group' && <NewGroup onClose={() => setCreating(null)} />}
    </div>
  );
}

// ----------------------------------------------------------------------------- conversation details

function Details({ conv, onClose }: { conv: any; onClose: () => void }) {
  const { me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const group = conv.kind === 'group';
  const people = usePeople(group && conv.admin);
  const [f, setF] = useState({ name: conv.name, description: conv.description ?? '' });
  const [adding, setAdding] = useState<string[]>([]);
  const [leaving, setLeaving] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['chat-conv', conv.id] }); qc.invalidateQueries({ queryKey: ['chat-inbox'] }); };
  const act = useMutation({ mutationFn: ({ method, path, body }: any) => (api as any)[method](path, body), onSuccess: refresh, onError: (e) => toast.error(e) });
  const outsiders = (people.data ?? []).filter((p) => !conv.members.some((m: any) => m.id === p.id));
  const leave = async () => { try { await api.del(`/chat/conversations/${conv.id}/members/${me?.user.id}`); qc.invalidateQueries({ queryKey: ['chat-inbox'] }); onClose(); nav('/chat'); } catch (e) { toast.error(e); } };
  const other = conv.other;
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={group ? 'Group details' : 'Chat details'}>
      <div className="space-y-6 p-5">
        <div className="flex flex-col items-center gap-2 text-center"><ConvAvatar c={conv} size={72} /><p className="text-lg font-semibold">{conv.name}</p>{!group && other?.designation && <p className="text-sm text-muted">{other.designation}</p>}{group && <p className="text-sm text-muted">{conv.memberCount} members</p>}</div>
        <label className="flex items-center justify-between rounded-xl border p-3 text-sm"><span className="flex items-center gap-2"><BellOff className="h-4 w-4 text-muted" />Mute this {group ? 'group' : 'chat'}<span className="text-xs text-muted">(no badge or alerts; mentions still reach you)</span></span>
          <Switch checked={conv.muted} onCheckedChange={(v) => act.mutate({ method: 'put', path: `/chat/conversations/${conv.id}/mute`, body: { muted: v } })} /></label>
        {group && conv.admin && (
          <div className="space-y-3">
            <Field label="Name"><Input value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Description"><Textarea rows={2} value={f.description} maxLength={500} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
            <div className="flex justify-end"><Button size="sm" disabled={!f.name.trim() || (f.name === conv.name && f.description === (conv.description ?? ''))} loading={act.isPending} onClick={() => act.mutate({ method: 'patch', path: `/chat/conversations/${conv.id}`, body: f })}>Save</Button></div>
          </div>
        )}
        {group && !conv.admin && conv.description && <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">{conv.description}</p>}
        {group && (
          <div>
            <p className="mb-2 text-sm font-semibold">Members</p>
            {conv.admin && (
              <div className="mb-3 flex gap-2"><div className="min-w-0 flex-1"><MultiCombobox value={adding} onChange={setAdding} options={outsiders.map((p) => ({ value: p.id, label: p.name, hint: p.designation ?? undefined }))} placeholder="Add people…" /></div>
                <Button size="sm" disabled={!adding.length} loading={act.isPending} onClick={() => act.mutate({ method: 'post', path: `/chat/conversations/${conv.id}/members`, body: { userIds: adding } }, { onSuccess: () => setAdding([]) })}><UserPlus />Add</Button></div>
            )}
            <ul className="divide-y rounded-xl border">{conv.members.map((m: any) => (
              <li key={m.id} className="flex items-center gap-3 px-3 py-2">
                <span className="relative inline-flex"><Avatar name={m.name} size={32} /><OnlineDot on={m.online} size={32} /></span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{m.name}{m.id === me?.user.id && ' (you)'}{!m.active && <span className="ml-1 text-xs text-muted">(inactive)</span>}</span><span className="block truncate text-xs text-muted">{m.designation ?? ''}</span></span>
                {m.role === 'admin' && <Badge tone="brand">Admin</Badge>}
                {conv.admin && m.id !== me?.user.id && (
                  <span className="flex gap-1">
                    <Tooltip content={m.role === 'admin' ? 'Remove admin' : 'Make admin'}><Button variant="ghost" size="icon-sm" onClick={() => act.mutate({ method: 'put', path: `/chat/conversations/${conv.id}/members/${m.id}/role`, body: { role: m.role === 'admin' ? 'member' : 'admin' } })}><Check className={m.role === 'admin' ? 'text-brand' : ''} /></Button></Tooltip>
                    <Tooltip content="Remove from group"><Button variant="ghost" size="icon-sm" className="text-bad" onClick={() => act.mutate({ method: 'del', path: `/chat/conversations/${conv.id}/members/${m.id}` })}><UserMinus /></Button></Tooltip>
                  </span>
                )}
              </li>
            ))}</ul>
            <Button variant="outline" className="mt-4 w-full text-bad" onClick={() => setLeaving(true)}>Leave group</Button>
          </div>
        )}
      </div>
      <Confirm open={leaving} onOpenChange={setLeaving} destructive title={`Leave ${conv.name}?`} description="You will stop getting its messages and lose access to its history. An admin can add you back." confirmLabel="Leave" onConfirm={leave} />
    </Sheet>
  );
}

// ----------------------------------------------------------------------------- composer

function Composer({ conv, replyTo, editing, onCancel, onSend, onEditSave, onEditLast, onTyping }: {
  conv: any; replyTo: any | null; editing: any | null; onCancel: () => void; onTyping: () => void;
  onSend: (body: { text: string; attachments: any[]; mentions: string[] }) => void; onEditSave: (text: string) => void; onEditLast: () => void;
}) {
  const toast = useToast();
  const { me } = useAuth();
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<any[]>([]);
  const [uploading, setUploading] = useState(0);
  const [mention, setMention] = useState<{ q: string; start: number } | null>(null);
  const [pick, setPick] = useState(0);
  const draftKey = `erp.chat.draft.${conv.id}`;
  const others = conv.members.filter((m: any) => m.id !== me?.user.id && m.active);

  useEffect(() => { try { setText(localStorage.getItem(draftKey) ?? ''); } catch { /* private mode */ } ref.current?.focus(); }, [draftKey]);
  useEffect(() => { if (!editing) { try { if (text) localStorage.setItem(draftKey, text); else localStorage.removeItem(draftKey); } catch { /* private mode */ } } }, [text, editing, draftKey]);
  useEffect(() => { if (editing) { setText(editing.text); setTimeout(() => ref.current?.focus(), 0); } }, [editing]);
  useEffect(() => { if (replyTo) ref.current?.focus(); }, [replyTo]);
  useLayoutEffect(() => { const t = ref.current; if (t) { t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight, 200)}px`; } }, [text]);

  const matches = mention ? others.filter((m: any) => m.name.toLowerCase().includes(mention.q.toLowerCase())).slice(0, 6) : [];
  const onType = (v: string, caret: number) => {
    setText(v);
    if (v.trim() && !editing) onTyping();
    if (conv.kind !== 'group') return;
    const m = /(^|\s)@([^\s@]{0,30})$/.exec(v.slice(0, caret));
    setMention(m ? { q: m[2], start: caret - m[2].length - 1 } : null);
    setPick(0);
  };
  const choose = (m: any) => {
    if (!mention) return;
    const caret = ref.current?.selectionStart ?? text.length;
    const next = `${text.slice(0, mention.start)}@${m.name} ${text.slice(caret)}`;
    setText(next);
    setMention(null);
    setTimeout(() => { const pos = mention.start + m.name.length + 2; ref.current?.setSelectionRange(pos, pos); ref.current?.focus(); }, 0);
  };
  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    const picked = [...list].slice(0, 10 - files.length);
    setUploading((n) => n + picked.length);
    for (const f of picked) {
      if (f.size > 4 * 1024 * 1024) { toast.error(`${f.name} is larger than 4 MB`); setUploading((n) => n - 1); continue; }
      try { const a = await api.upload(f, 'chat'); setFiles((x) => [...x, { key: a.key, name: a.name, size: a.size, contentType: a.contentType }]); } catch (e) { toast.error(e); } finally { setUploading((n) => n - 1); }
    }
  };
  const submit = () => {
    if (uploading) return;
    if (editing) { if (text.trim()) onEditSave(text); return; }
    if (!text.trim() && !files.length) return;
    const mentions = conv.kind === 'group' ? others.filter((m: any) => text.includes(`@${m.name}`)).map((m: any) => m.id) : [];
    onSend({ text, attachments: files, mentions });
    setText('');
    setFiles([]);
  };
  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mention && matches.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setPick((p) => (p + 1) % matches.length); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setPick((p) => (p - 1 + matches.length) % matches.length); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); choose(matches[pick]); return; }
      if (e.key === 'Escape') { setMention(null); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
    else if (e.key === 'Escape' && (editing || replyTo)) { onCancel(); if (editing) setText(''); }
    else if (e.key === 'ArrowUp' && !text && !editing) { e.preventDefault(); onEditLast(); }
  };
  return (
    <div className="border-t bg-surface p-3">
      {(replyTo || editing) && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border-l-4 border-brand bg-surface-2 px-3 py-2 text-xs">
          {editing ? <Pencil className="h-3.5 w-3.5 text-brand" /> : <CornerUpLeft className="h-3.5 w-3.5 text-brand" />}
          <span className="min-w-0 flex-1"><b className="block text-brand-strong">{editing ? 'Editing message' : `Replying to ${replyTo.mine ? 'yourself' : replyTo.senderName}`}</b><span className="block truncate text-muted">{(editing ?? replyTo).text || 'Attachment'}</span></span>
          <button onClick={() => { onCancel(); if (editing) setText(''); }} className="rounded p-1 text-muted hover:bg-surface hover:text-fg" aria-label="Cancel"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}
      {(files.length > 0 || uploading > 0) && (
        <div className="mb-2 flex flex-wrap gap-2">
          {files.map((f, i) => <span key={f.key} className="flex items-center gap-1.5 rounded-lg border bg-surface-2 px-2 py-1 text-xs"><FileText className="h-3.5 w-3.5 text-muted" /><span className="max-w-[12rem] truncate">{f.name}</span><button onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label="Remove" className="text-muted hover:text-bad"><X className="h-3 w-3" /></button></span>)}
          {uploading > 0 && <span className="flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" />Uploading…</span>}
        </div>
      )}
      <div className="relative flex items-end gap-2">
        {mention && matches.length > 0 && (
          <div className="absolute bottom-full left-10 z-10 mb-2 w-64 overflow-hidden rounded-xl border bg-surface shadow-pop">
            {matches.map((m: any, i: number) => <button key={m.id} onMouseDown={(e) => { e.preventDefault(); choose(m); }} className={cn('flex w-full items-center gap-2 px-3 py-2 text-left text-sm', i === pick ? 'bg-surface-2' : 'hover:bg-surface-2')}><Avatar name={m.name} size={24} /><span className="truncate">{m.name}</span></button>)}
          </div>
        )}
        <input ref={fileRef} hidden type="file" multiple onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
        <Tooltip content="Attach files"><Button variant="ghost" size="icon" disabled={!!editing || files.length >= 10} onClick={() => fileRef.current?.click()} aria-label="Attach files"><Paperclip /></Button></Tooltip>
        <textarea ref={ref} rows={1} value={text} maxLength={4000} onChange={(e) => onType(e.target.value, e.target.selectionStart)} onKeyDown={onKey}
          onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); upload(e.clipboardData.files); } }}
          placeholder={editing ? 'Edit your message' : conv.kind === 'group' ? `Message ${conv.name} - @ to mention` : `Message ${conv.name}`}
          className="max-h-[200px] min-h-[40px] flex-1 resize-none rounded-xl border bg-surface-2/60 px-3.5 py-2.5 text-sm outline-none transition-colors placeholder:text-subtle focus:border-brand focus:bg-surface" />
        <Button size="icon" disabled={!!uploading || (!text.trim() && !files.length)} onClick={submit} aria-label={editing ? 'Save' : 'Send'}>{editing ? <Check /> : <SendHorizontal />}</Button>
      </div>
      <p className="mt-1.5 hidden px-11 text-[11px] text-subtle sm:block">Enter to send · Shift+Enter for a new line{!editing && ' · ↑ to edit your last message'}</p>
    </div>
  );
}

// ----------------------------------------------------------------------------- one message

function MessageRow({ m, first, conv, names, seen, onReply, onEdit, onDelete, onReact, onRetry, onDiscard }: {
  m: any; first: boolean; conv: any; names: string[]; seen: string | null;
  onReply: () => void; onEdit: () => void; onDelete: () => void; onReact: (emoji: string) => void; onRetry: () => void; onDiscard: () => void;
}) {
  const toast = useToast();
  const [emojiOpen, setEmojiOpen] = useState(false);
  if (m.kind === 'system') return <div className="my-3 text-center"><span className="rounded-full bg-surface-2 px-3 py-1 text-xs text-muted">{m.text}</span></div>;
  const mine = m.mine;
  const canDelete = mine || (conv.kind === 'group' && conv.admin);
  const images = m.attachments.filter(isImage), docs = m.attachments.filter((a: any) => !isImage(a));
  const memberById = (id: string) => conv.members.find((x: any) => x.id === id)?.name ?? 'Someone';
  return (
    <div className={cn('group flex gap-2.5 px-4', first ? 'mt-3' : 'mt-0.5', mine && 'flex-row-reverse')}>
      <div className="w-8 shrink-0">{first && !mine && conv.kind === 'group' && <Avatar name={m.senderName} size={32} />}</div>
      <div className={cn('flex min-w-0 max-w-[min(42rem,78%)] flex-col', mine ? 'items-end' : 'items-start')}>
        {first && <p className={cn('mb-1 flex items-baseline gap-2 px-1 text-xs', mine && 'flex-row-reverse')}>{!mine && conv.kind === 'group' && <b className="font-semibold">{m.senderName}</b>}<span className="text-subtle">{fmtDate(parseISO(m.createdAt), 'h:mm a')}</span></p>}
        <div className={cn('relative flex items-center gap-1', mine && 'flex-row-reverse')}>
          <div className={cn('min-w-0 rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm', m.deleted ? 'border border-dashed bg-transparent italic text-muted shadow-none' : mine ? 'bg-brand text-brand-fg' : 'border bg-surface', m.pending && 'opacity-70', m.failed && 'ring-2 ring-bad')}>
            {m.deleted ? 'This message was deleted' : (
              <>
                {m.replyTo && <div className={cn('mb-1.5 rounded-lg border-l-[3px] px-2 py-1 text-xs', mine ? 'border-brand-fg/60 bg-black/10' : 'border-brand bg-surface-2')}><b className="block">{m.replyTo.senderName}</b><span className="line-clamp-2 opacity-80">{m.replyTo.text}</span></div>}
                {!!images.length && <div className={cn('mb-1 grid gap-1', images.length > 1 && 'grid-cols-2')}>{images.map((a: any) => <a key={a.key} href={fileUrl(a.key)} target="_blank" rel="noreferrer"><img src={fileUrl(a.key)} alt={a.name} loading="lazy" className="max-h-64 w-full rounded-lg object-cover" /></a>)}</div>}
                {docs.map((a: any) => (
                  <a key={a.key} href={fileUrl(a.key)} target="_blank" rel="noreferrer" className={cn('mb-1 flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs', mine ? 'bg-black/10 hover:bg-black/20' : 'bg-surface-2 hover:bg-border/60')}>
                    <FileText className="h-5 w-5 shrink-0" /><span className="min-w-0"><span className="block truncate font-medium">{a.name}</span><span className="opacity-70">{sizeLabel(a.size)}</span></span>
                  </a>
                ))}
                {m.text && <p className="whitespace-pre-wrap break-words"><RichText text={m.text} names={names} /></p>}
                {m.editedAt && <span className="ml-1 text-[10px] opacity-60">(edited)</span>}
              </>
            )}
          </div>
          {!m.deleted && !m.pending && !m.failed && (
            <div className={cn('flex shrink-0 items-center gap-0.5 rounded-lg border bg-surface p-0.5 opacity-0 shadow-sm transition-opacity focus-within:opacity-100 group-hover:opacity-100', emojiOpen && 'opacity-100')}>
              <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
                <PopoverTrigger asChild><button className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="React"><Smile className="h-4 w-4" /></button></PopoverTrigger>
                <PopoverContent align={mine ? 'end' : 'start'} className="flex w-auto gap-0.5 p-1">{EMOJIS.map((e) => <button key={e} onClick={() => { onReact(e); setEmojiOpen(false); }} className="rounded-lg p-1.5 text-lg leading-none transition-transform hover:scale-125 hover:bg-surface-2">{e}</button>)}</PopoverContent>
              </Popover>
              <button onClick={onReply} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Reply"><CornerUpLeft className="h-4 w-4" /></button>
              {m.text && <button onClick={() => { navigator.clipboard?.writeText(m.text).then(() => toast.success('Copied')); }} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Copy"><Copy className="h-4 w-4" /></button>}
              {mine && <button onClick={onEdit} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Edit"><Pencil className="h-4 w-4" /></button>}
              {canDelete && <button onClick={onDelete} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-bad" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>}
            </div>
          )}
        </div>
        {m.reactions?.length > 0 && (
          <div className={cn('-mt-1 flex flex-wrap gap-1 px-1', mine && 'justify-end')}>
            {m.reactions.map((r: any) => (
              <Tooltip key={r.emoji} content={r.userIds.map(memberById).join(', ')}>
                <button onClick={() => onReact(r.emoji)} className={cn('flex items-center gap-1 rounded-full border bg-surface px-1.5 py-0.5 text-xs shadow-sm', r.mine && 'border-brand bg-brand-soft')}>{r.emoji}<span className="tabular text-muted">{r.count}</span></button>
              </Tooltip>
            ))}
          </div>
        )}
        {m.pending && <p className="mt-0.5 px-1 text-[11px] text-subtle">Sending…</p>}
        {m.failed && <p className="mt-0.5 flex gap-2 px-1 text-[11px] text-bad">Not sent<button className="flex items-center gap-0.5 font-medium underline" onClick={onRetry}><RotateCcw className="h-3 w-3" />Retry</button><button className="underline" onClick={onDiscard}>Discard</button></p>}
        {seen && <p className="mt-0.5 flex items-center gap-1 px-1 text-[11px] text-subtle"><CheckCheck className="h-3.5 w-3.5 text-brand" />{seen}</p>}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------- thread

function Thread({ id, onBack }: { id: string; onBack?: () => void }) {
  const { me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const uid = me?.user.id;
  const { connected, epoch, send: wsSend } = useRealtime();
  const live = useRef(connected);
  live.current = connected;
  const { data: conv, error } = useQuery({ queryKey: ['chat-conv', id], queryFn: () => api.get<any>(`/chat/conversations/${id}`), refetchInterval: connected ? 120_000 : 30_000 });
  const [typing, setTyping] = useState<Record<string, { name: string; until: number }>>({});
  const lastTyping = useRef(0);
  const [msgs, setMsgs] = useState<any[]>([]);
  const [reads, setReads] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [replyTo, setReplyTo] = useState<any | null>(null);
  const [editing, setEditing] = useState<any | null>(null);
  const [deleting, setDeleting] = useState<any | null>(null);
  const [details, setDetails] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [fresh, setFresh] = useState(0);
  const since = useRef<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const toBottom = (smooth = false) => { const el = scroller.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }); };
  const markRead = useCallback(() => {
    if (!visible()) return;
    api.post(`/chat/conversations/${id}/read`).then(() => { qc.invalidateQueries({ queryKey: ['chat-unread'] }); qc.invalidateQueries({ queryKey: ['chat-inbox'] }); }).catch(() => undefined);
  }, [id, qc]);

  // first page
  useEffect(() => {
    let live = true;
    api.get<any>(`/chat/conversations/${id}/messages`).then((r) => {
      if (!live) return;
      setMsgs(r.messages); setReads(r.reads); setHasMore(r.hasMore); since.current = r.serverTime; setLoaded(true);
      requestAnimationFrame(() => toBottom());
      markRead();
    }).catch((e) => { if (live) { toast.error(e); setLoaded(true); } });
    return () => { live = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // poll: every 3 s while visible, every 20 s in the background - or once a minute as a safety net while the socket is open
  const tickRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    let timer: number;
    let stopped = false;
    let busy = false;
    const tick = async () => {
      if (busy) return; // a reconnect asked while a poll is in flight: that poll covers it
      busy = true;
      window.clearTimeout(timer);
      if (since.current) {
        try {
          const r = await api.get<any>(`/chat/conversations/${id}/messages`, { since: since.current });
          since.current = r.serverTime;
          setReads(r.reads);
          if (r.messages.length) {
            setMsgs((cur) => {
              const known = new Set(cur.map((x) => x.id));
              const incoming = r.messages.filter((x: any) => !known.has(x.id) && !x.mine).length;
              if (incoming && !stick.current) setFresh((n) => n + incoming);
              return merge(cur, r.messages);
            });
            if (r.messages.some((x: any) => !x.mine)) markRead();
          }
        } catch { /* try again next tick */ }
      }
      busy = false;
      if (!stopped) timer = window.setTimeout(tick, live.current ? 60_000 : visible() ? 3_000 : 20_000);
    };
    tickRef.current = tick;
    timer = window.setTimeout(tick, 3_000);
    const onVis = () => { if (visible()) { window.clearTimeout(timer); tick(); markRead(); } };
    document.addEventListener('visibilitychange', onVis);
    return () => { stopped = true; window.clearTimeout(timer); document.removeEventListener('visibilitychange', onVis); };
  }, [id, markRead]);

  // the socket (re)opened: catch up on anything that happened while it was down
  useEffect(() => { if (epoch > 0) tickRef.current(); }, [epoch]);

  useRealtimeEvent((e) => {
    if (e.conversationId !== id) return;
    if (e.type === 'chat.message') {
      const m = forMe(e.message, uid);
      setMsgs((cur) => {
        const isNew = !cur.some((x) => x.id === m.id);
        if (isNew && !m.mine && !stick.current) setFresh((n) => n + 1);
        // my own message from another tab or before the send call returned: drop the matching "sending" copy
        const rest = m.mine && isNew ? cur.filter((x) => !(x.pending && x.text === m.text)) : cur;
        return merge(rest, [m]);
      });
      if (m.senderId) setTyping((t) => { if (!t[m.senderId]) return t; const n = { ...t }; delete n[m.senderId]; return n; });
      if (!m.mine) markRead();
    } else if (e.type === 'chat.read') {
      setReads((cur) => [...cur.filter((r) => r.userId !== e.userId), { userId: e.userId, lastReadAt: e.lastReadAt }]);
      if (e.userId === uid) qc.invalidateQueries({ queryKey: ['chat-unread'] });
    } else if (e.type === 'chat.typing' && e.userId !== uid) {
      setTyping((t) => ({ ...t, [e.userId]: { name: e.name ?? 'Someone', until: Date.now() + 6_000 } }));
    } else if (e.type === 'chat.conversation') {
      qc.invalidateQueries({ queryKey: ['chat-conv', id] });
    }
  });
  // "typing..." fades out 6 s after the last signal
  useEffect(() => {
    if (!Object.keys(typing).length) return;
    const t = window.setInterval(() => setTyping((cur) => { const now = Date.now(); const n = Object.fromEntries(Object.entries(cur).filter(([, v]) => v.until > now)); return Object.keys(n).length === Object.keys(cur).length ? cur : n; }), 1_000);
    return () => window.clearInterval(t);
  }, [typing]);
  const sendTyping = () => { if (!connected || Date.now() - lastTyping.current < 3_000) return; lastTyping.current = Date.now(); wsSend({ action: 'typing', conversationId: id }); };

  useLayoutEffect(() => { if (stick.current) toBottom(); }, [msgs]);
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stick.current = bottom;
    setAtBottom(bottom);
    if (bottom) setFresh(0);
  };
  const older = async () => {
    const first = msgs.find((m) => !m.pending);
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    const el = scroller.current;
    const h = el?.scrollHeight ?? 0;
    try {
      const r = await api.get<any>(`/chat/conversations/${id}/messages`, { before: first.id });
      stick.current = false;
      setMsgs((cur) => merge(cur, r.messages));
      setHasMore(r.hasMore);
      requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - h; });
    } catch (e) { toast.error(e); } finally { setLoadingOlder(false); }
  };

  const send = async (body: { text: string; attachments: any[]; mentions: string[] }, retryOf?: string) => {
    const tmp = retryOf ?? `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const reply = replyTo;
    const draft = { id: tmp, kind: 'text', mine: true, senderId: uid, senderName: me?.user.name, text: body.text, attachments: body.attachments, replyTo: reply ? { id: reply.id, senderName: reply.senderName, text: reply.text } : null, reactions: [], createdAt: new Date().toISOString(), pending: true, body: { ...body, replyToId: reply?.id } };
    stick.current = true;
    setMsgs((cur) => merge(cur.filter((x) => x.id !== tmp), [draft]));
    setReplyTo(null);
    try {
      const m = await api.post(`/chat/conversations/${id}/messages`, { text: body.text || undefined, attachments: body.attachments.length ? body.attachments : undefined, mentions: body.mentions.length ? body.mentions : undefined, replyToId: draft.body.replyToId });
      try { localStorage.removeItem(`erp.chat.draft.${id}`); } catch { /* private mode */ }
      setMsgs((cur) => merge(cur.filter((x) => x.id !== tmp), [m]));
      qc.invalidateQueries({ queryKey: ['chat-inbox'] });
    } catch (e) {
      setMsgs((cur) => cur.map((x) => (x.id === tmp ? { ...x, pending: false, failed: true } : x)));
      toast.error(e);
    }
  };
  const replace = (m: any) => setMsgs((cur) => merge(cur, [m]));
  const saveEdit = async (text: string) => {
    const target = editing;
    setEditing(null);
    try { replace(await api.patch(`/chat/messages/${target.id}`, { text })); } catch (e) { toast.error(e); }
  };
  const react = async (m: any, emoji: string) => { try { replace(await api.post(`/chat/messages/${m.id}/reactions`, { emoji })); } catch (e) { toast.error(e); } };
  const remove = async () => { const m = deleting; setDeleting(null); try { replace(await api.del(`/chat/messages/${m.id}`)); } catch (e) { toast.error(e); } };

  // "Seen" under my latest message: by the other person (direct) or by how many members (group)
  const seenLabel = useMemo(() => {
    const lastMine = [...msgs].reverse().find((m) => m.mine && !m.pending && !m.failed && !m.deleted);
    if (!lastMine || !conv) return { id: null as string | null, text: null as string | null };
    const by = reads.filter((r) => r.userId !== uid && r.lastReadAt >= lastMine.createdAt);
    if (!by.length) return { id: lastMine.id, text: null };
    return { id: lastMine.id, text: conv.kind === 'direct' ? 'Seen' : by.length >= conv.memberCount - 1 ? 'Seen by everyone' : `Seen by ${by.length}` };
  }, [msgs, reads, conv, uid]);

  if (error) return <div className="flex h-full items-center justify-center p-6"><EmptyState icon={MessagesSquare} title="This conversation is not available" description="You may have left it or been removed." action={<Button asChild variant="outline"><Link to="/chat">Back to chats</Link></Button>} /></div>;
  if (!conv) return <div className="space-y-3 p-6"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
  const names = conv.members.map((m: any) => m.name);
  const typers = Object.values(typing).map((t) => t.name.split(' ')[0]);
  const typingText = !typers.length ? null : typers.length === 1 ? `${typers[0]} is typing…` : typers.length === 2 ? `${typers[0]} and ${typers[1]} are typing…` : 'Several people are typing…';
  const subtitle = conv.kind === 'group' ? `${conv.memberCount} members${conv.description ? ` · ${conv.description}` : ''}` : conv.other?.online ? `Online${conv.other.designation ? ` · ${conv.other.designation}` : ''}` : conv.other?.designation ?? (conv.other?.active === false ? 'No longer active' : '');
  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b bg-surface px-3 sm:px-4">
        {onBack && <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Back"><ArrowLeft /></Button>}
        <button className="flex min-w-0 items-center gap-3 text-left" onClick={() => setDetails(true)}>
          <ConvAvatar c={conv} size={38} />
          <span className="min-w-0"><span className="flex items-center gap-1.5 truncate font-semibold">{conv.name}{conv.muted && <BellOff className="h-3.5 w-3.5 text-subtle" />}</span>{typingText ? <span className="block truncate text-xs font-medium text-brand">{typingText}</span> : subtitle && <span className="block truncate text-xs text-muted">{subtitle}</span>}</span>
        </button>
        <Tooltip content="Details"><Button variant="ghost" size="icon-sm" className="ml-auto" onClick={() => setDetails(true)} aria-label="Details"><Info /></Button></Tooltip>
      </div>
      <div className="relative min-h-0 flex-1">
        <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto bg-bg pb-4">
          {!loaded ? <div className="space-y-3 p-6">{[0, 1, 2].map((i) => <Skeleton key={i} className={cn('h-12 w-2/3', i % 2 && 'ml-auto')} />)}</div> : (
            <>
              {hasMore ? <div className="py-3 text-center"><Button variant="ghost" size="sm" loading={loadingOlder} onClick={older}>Load earlier messages</Button></div>
                : <div className="px-6 pb-2 pt-8 text-center"><ConvAvatar c={conv} size={56} /><p className="mt-2 font-semibold">{conv.name}</p><p className="text-xs text-muted">{conv.kind === 'group' ? 'This is the start of the group.' : `This is the start of your conversation with ${conv.name}.`}</p></div>}
              {msgs.map((m, i) => {
                const prev = msgs[i - 1];
                const newDay = !prev || !isSameDay(parseISO(prev.createdAt), parseISO(m.createdAt));
                const first = newDay || !prev || prev.kind === 'system' || prev.senderId !== m.senderId || parseISO(m.createdAt).getTime() - parseISO(prev.createdAt).getTime() > 5 * 60_000;
                return (
                  <Fragment key={m.id}>
                    {newDay && <div className="sticky top-2 z-[1] my-3 text-center"><span className="rounded-full border bg-surface px-3 py-1 text-[11px] font-medium text-muted shadow-sm">{dayLabel(m.createdAt)}</span></div>}
                    <MessageRow m={m} first={first} conv={conv} names={names} seen={seenLabel.id === m.id ? seenLabel.text : null}
                      onReply={() => { setEditing(null); setReplyTo(m); }} onEdit={() => { setReplyTo(null); setEditing(m); }} onDelete={() => setDeleting(m)} onReact={(e) => react(m, e)}
                      onRetry={() => send(m.body, m.id)} onDiscard={() => setMsgs((cur) => cur.filter((x) => x.id !== m.id))} />
                  </Fragment>
                );
              })}
            </>
          )}
        </div>
        {!atBottom && (
          <button onClick={() => { stick.current = true; toBottom(true); setFresh(0); }} className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border bg-surface px-3 py-1.5 text-xs font-medium shadow-pop">
            <ArrowDown className="h-3.5 w-3.5" />{fresh ? `${fresh} new message${fresh === 1 ? '' : 's'}` : 'Latest'}
          </button>
        )}
      </div>
      {typingText && <div className="flex items-center gap-2 bg-bg px-6 pb-1 text-xs text-muted"><span className="flex gap-0.5">{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-subtle" style={{ animationDelay: `${i * 150}ms` }} />)}</span>{typingText}</div>}
      <Composer conv={conv} replyTo={replyTo} editing={editing} onCancel={() => { setReplyTo(null); setEditing(null); }} onSend={(b) => send(b)} onEditSave={saveEdit} onTyping={sendTyping}
        onEditLast={() => { const last = [...msgs].reverse().find((m) => m.mine && !m.deleted && !m.pending && m.text); if (last) setEditing(last); }} />
      {details && <Details conv={conv} onClose={() => setDetails(false)} />}
      <Confirm open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} destructive title="Delete this message?" description="Everyone in the conversation will see that a message was deleted." confirmLabel="Delete" onConfirm={remove} />
    </div>
  );
}

// ----------------------------------------------------------------------------- page

export default function ChatPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const desktop = useMediaQuery('(min-width: 1024px)');
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] min-h-0">
      {(desktop || !id) && <aside className={cn('h-full shrink-0 border-r bg-surface', desktop ? 'w-80 xl:w-96' : 'w-full')}><Inbox activeId={id} /></aside>}
      {(desktop || id) && (
        <section className="h-full min-w-0 flex-1">
          {id ? <Thread key={id} id={id} onBack={desktop ? undefined : () => nav('/chat')} /> : (
            <div className="flex h-full items-center justify-center bg-bg p-6"><EmptyState icon={MessagesSquare} title="Pick a chat" description="Choose a conversation on the left, or start a new one with anyone in your organisation." /></div>
          )}
        </section>
      )}
    </div>
  );
}
