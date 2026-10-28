import { api } from './api';

/**
 * Web Push in this browser. Once subscribed, the service worker (public/sw.js) shows every alert - with or without
 * a tab open - and open tabs stop raising their own, so nothing appears twice.
 */
const FLAG = 'erp.push.endpoint';
export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
/** this browser is subscribed, so the service worker is the one that alerts */
export const pushActive = () => { try { return pushSupported() && Notification.permission === 'granted' && !!localStorage.getItem(FLAG); } catch { return false; } };

/** why the last attempt to subscribe failed (shown in Notification settings) */
export let lastPushError: string | null = null;

let registering: Promise<ServiceWorkerRegistration | null> | null = null;
/** Registers the service worker and resolves once it is ACTIVE - subscribing before that fails ("no active Service Worker"). */
export function registerWorker() {
  if (!pushSupported()) return Promise.resolve(null);
  registering ??= navigator.serviceWorker.register('/sw.js')
    .then(() => navigator.serviceWorker.ready)
    .catch((e) => { lastPushError = `Service worker: ${e?.message ?? e}`; registering = null; return null; });
  return registering;
}

const keyBytes = (b64: string) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

/** Subscribe (or refresh the subscription) and tell the server. Needs notification permission already granted. */
export async function enablePush(publicKey?: string | null) {
  if (!pushSupported()) { lastPushError = 'This browser does not support push notifications'; return false; }
  if (Notification.permission !== 'granted') { lastPushError = 'Notifications are not allowed for this site'; return false; }
  const key = publicKey ?? (await api.get<any>('/notifications/preferences').catch(() => null))?.push?.publicKey;
  if (!key) { lastPushError = 'Push is not set up on the server'; return false; }
  const reg = await registerWorker();
  if (!reg) return false;
  try {
    let sub = await reg.pushManager.getSubscription();
    // a subscription made with another key (e.g. before the keys were set) cannot be reused
    const current = sub?.options?.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
    const want = keyBytes(key);
    if (sub && current && (current.length !== want.length || current.some((b, i) => b !== want[i]))) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
    const json = sub.toJSON() as any;
    await api.post('/notifications/push-subscriptions', { endpoint: json.endpoint, keys: json.keys });
    try { localStorage.setItem(FLAG, json.endpoint); } catch { /* private mode */ }
    lastPushError = null;
    return true;
  } catch (e: any) {
    lastPushError = e?.message ?? String(e);
    console.warn('Push subscription failed:', e);
    return false;
  }
}

/** Stop pushes to this browser (alerts turned off, or signing out so the next person does not get them). */
export async function disablePush() {
  let endpoint: string | null = null;
  try { endpoint = localStorage.getItem(FLAG); localStorage.removeItem(FLAG); } catch { /* private mode */ }
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration('/sw.js').catch(() => undefined);
  const sub = await reg?.pushManager.getSubscription().catch(() => null);
  endpoint ??= sub?.endpoint ?? null;
  if (endpoint) await api.del('/notifications/push-subscriptions', { endpoint }).catch(() => undefined);
  await sub?.unsubscribe().catch(() => undefined);
}
