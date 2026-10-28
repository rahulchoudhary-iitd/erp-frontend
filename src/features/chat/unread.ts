import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useRealtime, useRealtimeEvent } from '@/lib/realtime';
import { useToast } from '@/lib/toast';

export interface ChatUnread { total: number; conversations: number; muted: number }

const DESKTOP_KEY = 'erp.chat.desktop';
/** On by default once the browser allows notifications; the bell icon on the Chat page turns them off. */
export const desktopAlertsOn = () => { try { return 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem(DESKTOP_KEY) !== 'off'; } catch { return false; } };
/** the browser has not been asked yet (so a "turn on" prompt makes sense) */
export const canAskDesktop = () => 'Notification' in window && Notification.permission === 'default';
/** the person is not looking at this tab: it is hidden, or the window is behind another app */
export const away = () => document.hidden || !document.hasFocus();
export function showDesktop(title: string, body: string | undefined, tag: string, onClick: () => void) {
  try {
    const note = new Notification(title, { body, tag });
    note.onclick = () => { window.focus(); onClick(); note.close(); };
  } catch { /* some mobile browsers only allow notifications from a service worker */ }
}
export async function setDesktopAlerts(on: boolean) {
  if (on && 'Notification' in window && Notification.permission !== 'granted') {
    if ((await Notification.requestPermission()) !== 'granted') return false;
  }
  try { localStorage.setItem(DESKTOP_KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
  return on;
}

/**
 * Unread chat messages. With the WebSocket open, every chat event refreshes the count straight away and a message
 * from someone else shows a desktop notification while the tab is hidden; without it the count is polled (15 s
 * visible, 1 min hidden) and the alert comes from the count going up.
 */
export function useChatUnread() {
  const { hasModule, me } = useAuth();
  const { connected } = useRealtime();
  const qc = useQueryClient();
  const on = me?.kind === 'user' && hasModule('chat');
  const nav = useNavigate();
  const q = useQuery({
    queryKey: ['chat-unread'], queryFn: () => api.get<ChatUnread>('/chat/unread'), enabled: on,
    refetchInterval: () => (connected ? 120_000 : document.hidden ? 60_000 : 15_000), refetchIntervalInBackground: true,
  });
  const toast = useToast();
  const alert = (title: string, body: string, conversationId: string) => showDesktop(title, body, `chat-${conversationId}`, () => nav(`/chat/${conversationId}`));
  useRealtimeEvent((e) => {
    if (!on || !e.type.startsWith('chat.') || e.type === 'chat.typing') return;
    qc.invalidateQueries({ queryKey: ['chat-unread'] });
    const m = e.type === 'chat.message' ? e.message : null;
    // only brand-new messages from others (not edits / reactions), and not for muted chats
    if (!m || m.kind !== 'text' || m.senderId === me?.user.id || m.editedAt || m.deleted || Date.now() - new Date(m.createdAt).getTime() > 60_000) return;
    const inbox = qc.getQueryData<any[]>(['chat-inbox']);
    const c = inbox?.find((x) => x.id === e.conversationId);
    if (c?.muted) return;
    const title = c?.kind === 'group' ? `${m.senderName} in ${c.name}` : m.senderName ?? 'New message';
    const body = m.text || 'Sent a file';
    if (away()) { if (desktopAlertsOn()) alert(title, body, e.conversationId); return; }
    // looking at the app but not at this chat: a toast that opens it
    if (window.location.pathname !== `/chat/${e.conversationId}`) toast.action(title, body.length > 120 ? `${body.slice(0, 120)}…` : body, 'Open', () => nav(`/chat/${e.conversationId}`), `chat-${e.conversationId}`);
  });
  const prev = useRef<number | null>(null);
  useEffect(() => {
    const n = q.data?.total;
    if (n === undefined) return;
    const was = prev.current;
    prev.current = n;
    if (connected || was === null || n <= was || !away() || !desktopAlertsOn()) return;
    api.get<any[]>('/chat/conversations').then((list) => {
      const c = list.filter((x) => x.unread > 0 && !x.muted && x.lastMessage && !x.lastMessage.mine).sort((a, b) => +new Date(b.lastMessageAt) - +new Date(a.lastMessageAt))[0];
      if (c) alert(c.kind === 'group' ? `${c.lastMessage.senderName ?? 'New message'} in ${c.name}` : c.name, c.lastMessage.text, c.id);
    }).catch(() => undefined);
  }, [q.data?.total]); // eslint-disable-line react-hooks/exhaustive-deps
  return on ? q.data?.total ?? 0 : 0;
}
