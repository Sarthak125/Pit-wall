/*
 * Phone notifications (web push), loaded into Pit Wall's service worker (vite.config.ts, workbox.importScripts).
 * The "push" Edge Function sends { title, body, url, tag }; tapping the notification opens that page, reusing an open
 * Pit Wall window when there is one.
 */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Pit Wall', body: event.data ? event.data.text() : '' };
  }
  const scope = self.registration.scope;
  event.waitUntil(
    self.registration.showNotification(data.title || 'Pit Wall', {
      body: data.body || '',
      tag: data.tag || undefined,
      icon: scope + 'icons/icon-192.png',
      // Android draws the small icon from its shape only, so it needs a white mark on a transparent background.
      badge: scope + 'icons/badge-96.png',
      data: { url: scope + (typeof data.url === 'string' && data.url.startsWith('#/') ? data.url : '') },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
          return c.navigate(url).then((w) => (w || c).focus()).catch(() => c.focus());
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
