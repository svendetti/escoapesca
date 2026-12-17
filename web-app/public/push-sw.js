self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = data.title || "EscoAPesca";
  const options = {
    body: data.body || "Hai un nuovo aggiornamento.",
    icon: "/icon-192.png",
    badge: "/notification-badge.png",
    tag: data.tag || "escoapesca-update",
    renotify: true,
    silent: false,
    vibrate: [220, 90, 220],
    data: { url: data.url || "/notifiche" },
  };
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, options),
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
      // Push payloads contain no account totals. Signal new activity until
      // a signed-in window synchronizes the authoritative unread count.
      try { await self.navigator.setAppBadge?.(); } catch { /* Optional OS support. */ }
      clients.forEach((client) => client.postMessage({ type: "escoapesca:push-received" }));
    }),
  ]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/notifiche", self.location.origin);
  const targetUrl = target.origin === self.location.origin ? target.href : self.location.origin + "/notifiche";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
    for (const client of clients) {
      if ("focus" in client) {
        await client.navigate(targetUrl);
        return client.focus();
      }
    }
    return self.clients.openWindow(targetUrl);
  }));
});
