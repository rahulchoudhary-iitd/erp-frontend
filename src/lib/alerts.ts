import { disablePush, enablePush, pushActive } from './push';

/**
 * Desktop alerts. With Web Push on in this browser the service worker raises them (tab open or not); otherwise an
 * open tab raises them itself while the window is not in focus. Either way bursts with the same tag are grouped.
 */
const KEY = 'erp.chat.desktop';
/** on by default once the browser allows notifications; the bell icon on the Chat page and Notification settings turn them off */
export const desktopAlertsOn = () => { try { return 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem(KEY) !== 'off'; } catch { return false; } };
/** the browser has not been asked yet (so a "turn on" prompt makes sense) */
export const canAskDesktop = () => 'Notification' in window && Notification.permission === 'default';
/** the person is not looking at this tab: it is hidden, or the window is behind another app */
export const away = () => document.hidden || !document.hasFocus();

export async function setDesktopAlerts(on: boolean) {
  if (on && 'Notification' in window && Notification.permission !== 'granted') {
    if ((await Notification.requestPermission()) !== 'granted') return false;
  }
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
  if (on) await enablePush(); else await disablePush();
  return on;
}

const recent = new Map<string, { at: number; count: number }>();
/**
 * Raise a desktop alert from this tab - unless the service worker handles alerts in this browser. Alerts with the
 * same tag within two minutes become one with a count ("3 new Site execution notifications").
 */
export function showDesktop(title: string, body: string | undefined, tag: string, onClick: () => void, group?: string) {
  if (!desktopAlertsOn() || pushActive()) return;
  const now = Date.now();
  const prev = recent.get(tag);
  const count = prev && now - prev.at < 120_000 ? prev.count + 1 : 1;
  recent.set(tag, { at: now, count });
  let t = title, b = body;
  if (count > 1) { if (group) { b = title; t = `${count} new ${group} notifications`; } else t = `${title} (${count} new)`; }
  try {
    const note = new Notification(t, { body: b, tag, renotify: true } as NotificationOptions);
    note.onclick = () => { window.focus(); onClick(); note.close(); };
  } catch { /* some mobile browsers only allow notifications from a service worker */ }
}
