import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useRealtime, useRealtimeEvent } from '@/lib/realtime';

export interface ChatUnread { total: number; conversations: number; muted: number }

const DESKTOP_KEY = 'erp.chat.desktop';
export const desktopAlertsOn = () => { try { return localStorage.getItem(DESKTOP_KEY) === 'on' && 'Notification' in window && Notification.permission === 'granted'; } catch { return false; } };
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
  const alert = (title: string, body: string, conversationId: string) => {
    const note = new Notification(title, { body, tag: `chat-${conversationId}` });
    note.onclick = () => { window.focus(); nav(`/chat/${conversationId}`); note.close(); };
  };
  useRealtimeEvent((e) => {
    if (!on || !e.type.startsWith('chat.') || e.type === 'chat.typing') return;
    qc.invalidateQueries({ queryKey: ['chat-unread'] });
    const m = e.type === 'chat.message' ? e.message : null;
    // only brand-new messages from others (not edits / reactions), and not for muted chats
    if (!m || m.kind !== 'text' || m.senderId === me?.user.id || m.editedAt || m.deleted || Date.now() - new Date(m.createdAt).getTime() > 60_000) return;
    if (!document.hidden || !desktopAlertsOn()) return;
    const inbox = qc.getQueryData<any[]>(['chat-inbox']);
    const c = inbox?.find((x) => x.id === e.conversationId);
    if (c?.muted) return;
    alert(c?.kind === 'group' ? `${m.senderName} in ${c.name}` : m.senderName ?? 'New message', m.text || 'Sent a file', e.conversationId);
  });
  const prev = useRef<number | null>(null);
  useEffect(() => {
    const n = q.data?.total;
    if (n === undefined) return;
    const was = prev.current;
    prev.current = n;
    if (connected || was === null || n <= was || !document.hidden || !desktopAlertsOn()) return;
    api.get<any[]>('/chat/conversations').then((list) => {
      const c = list.filter((x) => x.unread > 0 && !x.muted && x.lastMessage && !x.lastMessage.mine).sort((a, b) => +new Date(b.lastMessageAt) - +new Date(a.lastMessageAt))[0];
      if (c) alert(c.kind === 'group' ? `${c.lastMessage.senderName ?? 'New message'} in ${c.name}` : c.name, c.lastMessage.text, c.id);
    }).catch(() => undefined);
  }, [q.data?.total]); // eslint-disable-line react-hooks/exhaustive-deps
  return on ? q.data?.total ?? 0 : 0;
}
