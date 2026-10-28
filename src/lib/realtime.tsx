import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { freshAccessToken } from './api';
import { useAuth } from './auth';

export interface RealtimeEvent { type: string; [k: string]: any }
type Listener = (e: RealtimeEvent) => void;

interface Ctx {
  /** true while the WebSocket is open - screens then poll only as a slow safety net */
  connected: boolean;
  subscribe: (fn: Listener) => () => void;
  send: (msg: Record<string, unknown>) => void;
  /** bumps every time the socket (re)opens, so screens can catch up on anything missed while it was down */
  epoch: number;
}
const RealtimeCtx = createContext<Ctx>({ connected: false, subscribe: () => () => undefined, send: () => undefined, epoch: 0 });
export const useRealtime = () => useContext(RealtimeCtx);

/** Calls `fn` for every live event while mounted (always the latest `fn`). */
export function useRealtimeEvent(fn: Listener) {
  const { subscribe } = useRealtime();
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => subscribe((e) => ref.current(e)), [subscribe]);
}

const PING_MS = 4 * 60_000; // API Gateway drops a WebSocket after 10 idle minutes
const BACKOFF = [1_000, 2_000, 5_000, 10_000, 30_000];

/**
 * One WebSocket per tab to the API Gateway WebSocket API (address from /me/bootstrap). It reconnects with backoff -
 * API Gateway closes every connection after 2 hours - and stays closed for signed-out users or without an address,
 * in which case every screen simply keeps polling.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const url = me?.kind === 'user' ? me.realtime?.url ?? null : null;
  const userId = me?.user.id;
  const [connected, setConnected] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const listeners = useRef(new Set<Listener>());
  const socket = useRef<WebSocket | null>(null);
  const api = useRef<Ctx>({
    connected: false, epoch: 0,
    subscribe: (fn) => { listeners.current.add(fn); return () => { listeners.current.delete(fn); }; },
    send: (msg) => { const s = socket.current; if (s?.readyState === WebSocket.OPEN) s.send(JSON.stringify(msg)); },
  });

  useEffect(() => {
    if (!url || !userId) return;
    let stopped = false, attempt = 0;
    let ping: number | undefined, retry: number | undefined;
    const open = async () => {
      if (stopped) return;
      const token = await freshAccessToken();
      if (!token || stopped) return;
      const ws = new WebSocket(`${url}?token=${encodeURIComponent(token)}`);
      socket.current = ws;
      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
        setEpoch((n) => n + 1);
        ping = window.setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send('{"action":"ping"}'); }, PING_MS);
      };
      ws.onmessage = (m) => {
        let e: RealtimeEvent;
        try { e = JSON.parse(m.data); } catch { return; }
        for (const fn of listeners.current) { try { fn(e); } catch { /* one screen's bug must not stop the others */ } }
      };
      ws.onclose = () => {
        window.clearInterval(ping);
        if (socket.current === ws) socket.current = null;
        setConnected(false);
        if (stopped) return;
        retry = window.setTimeout(open, BACKOFF[Math.min(attempt++, BACKOFF.length - 1)]);
      };
    };
    // a laptop waking up or a tab coming back reconnects straight away instead of waiting for the backoff
    const wake = () => { if (!document.hidden && !socket.current) { window.clearTimeout(retry); attempt = 0; open(); } };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    open();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      window.clearInterval(ping);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      socket.current?.close();
      socket.current = null;
      setConnected(false);
    };
  }, [url, userId]);

  const value = { ...api.current, connected, epoch };
  return <RealtimeCtx.Provider value={value}>{children}</RealtimeCtx.Provider>;
}
