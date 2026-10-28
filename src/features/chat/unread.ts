import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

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
 * Unread chat messages, polled (the API has no sockets): every 15 s while the tab is visible, every minute in the
 * background. When the count goes up while the tab is hidden, a desktop notification shows the newest message.
 */
export function useChatUnread() {
  const { hasModule, me } = useAuth();
  const on = me?.kind === 'user' && hasModule('chat');
  const nav = useNavigate();
  const q = useQuery({
    queryKey: ['chat-unread'], queryFn: () => api.get<ChatUnread>('/chat/unread'), enabled: on,
    refetchInterval: () => (document.hidden ? 60_000 : 15_000), refetchIntervalInBackground: true,
  });
  const prev = useRef<number | null>(null);
  useEffect(() => {
    const n = q.data?.total;
    if (n === undefined) return;
    const was = prev.current;
    prev.current = n;
    if (was === null || n <= was || !document.hidden || !desktopAlertsOn()) return;
    api.get<any[]>('/chat/conversations').then((list) => {
      const c = list.filter((x) => x.unread > 0 && !x.muted && x.lastMessage && !x.lastMessage.mine).sort((a, b) => +new Date(b.lastMessageAt) - +new Date(a.lastMessageAt))[0];
      if (!c) return;
      const note = new Notification(c.kind === 'group' ? `${c.lastMessage.senderName ?? 'New message'} in ${c.name}` : c.name, { body: c.lastMessage.text, tag: `chat-${c.id}` });
      note.onclick = () => { window.focus(); nav(`/chat/${c.id}`); note.close(); };
    }).catch(() => undefined);
  }, [q.data?.total]); // eslint-disable-line react-hooks/exhaustive-deps
  return on ? q.data?.total ?? 0 : 0;
}
