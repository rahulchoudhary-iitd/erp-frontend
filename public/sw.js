/* Service worker for Web Push: shows notifications when no tab of the app is in front, groups bursts, opens the page. */

const GROUP_WINDOW_MS = 2 * 60 * 1000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch { p = { title: event.data && event.data.text() }; }
  event.waitUntil((async () => {
    // stay quiet only when the person is already looking at exactly this page (e.g. the chat the message is in);
    // anywhere else - another page of the app, another app, no tab at all - the notification shows
    const target = new URL(p.url || '/', self.location.origin);
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.some((w) => w.focused && w.visibilityState === 'visible' && new URL(w.url).pathname === target.pathname)) return;

    const tag = p.tag || 'notif-other';
    const now = Date.now();
    // several in a row with the same tag become one notification with a count
    const prev = (await self.registration.getNotifications({ tag }))[0];
    const recent = prev && prev.data && now - (prev.data.at || 0) < GROUP_WINDOW_MS;
    const count = recent ? (prev.data.count || 1) + 1 : 1;
    let title = p.title || 'Spine Infratech';
    let body = p.body || '';
    if (count > 1) {
      if (p.group) { body = title; title = `${count} new ${p.group} notifications`; }
      else title = `${title} (${count} new)`;
    }
    if (prev) prev.close();
    await self.registration.showNotification(title, {
      body, tag, renotify: true, icon: '/favicon.svg', badge: '/favicon.svg',
      data: { url: p.url || '/', at: now, count },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const same = wins.find((w) => new URL(w.url).origin === self.location.origin);
    if (same) {
      await same.focus();
      // the app handles the route change without a reload
      same.postMessage({ type: 'navigate', url: new URL(url).pathname + new URL(url).search });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
