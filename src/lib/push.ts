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

const b64url = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** the endpoint this browser is registered with (for the settings test) */
export const pushEndpoint = () => { try { return localStorage.getItem(FLAG); } catch { return null; } };

let enabling: Promise<boolean> | null = null;
/**
 * Subscribe (or refresh the subscription) and tell the server. Needs notification permission already granted.
 * One at a time - across the tabs of this browser too - so two tabs loading together cannot register twice; and when
 * the browser's registration has changed, the old one is removed from the server.
 */
export function enablePush(publicKey?: string | null): Promise<boolean> {
  enabling ??= ((navigator as any).locks?.request ? (navigator as any).locks.request('erp-push', () => doEnable(publicKey)) : doEnable(publicKey)).finally(() => { enabling = null; });
  return enabling!;
}

async function doEnable(publicKey?: string | null) {
  if (!pushSupported()) { lastPushError = 'This browser does not support push notifications'; return false; }
  if (Notification.permission !== 'granted') { lastPushError = 'Notifications are not allowed for this site'; return false; }
  const key = publicKey ?? (await api.get<any>('/notifications/preferences').catch(() => null))?.push?.publicKey;
  if (!key) { lastPushError = 'Push is not set up on the server'; return false; }
  const reg = await registerWorker();
  if (!reg) return false;
  try {
    let sub = await reg.pushManager.getSubscription();
    // a subscription made with another key cannot be reused (compared as text: the bytes come back in different shapes)
    const current = sub?.options?.applicationServerKey ? b64url(sub.options.applicationServerKey) : null;
    if (sub && current && current !== key.replace(/=+$/, '')) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    const json = sub.toJSON() as any;
    const before = pushEndpoint();
    await api.post('/notifications/push-subscriptions', { endpoint: json.endpoint, keys: json.keys, replaces: before && before !== json.endpoint ? before : undefined });
    try { localStorage.setItem(FLAG, json.endpoint); } catch { /* private mode */ }
    lastPushError = null;
    return true;
  } catch (e: any) {
    lastPushError = e?.message ?? String(e);
    console.warn('Push subscription failed:', e);
    return false;
  }
}

/** Ask the server to push to this browser after a few seconds; resolves with the push service's answer. */
export async function testPush(delaySeconds = 5): Promise<{ result: string; message: string }> {
  const endpoint = pushEndpoint();
  if (!endpoint) return { result: 'not_registered', message: 'This browser is not registered for push yet' };
  return api.post('/notifications/push-test', { endpoint, delaySeconds });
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
