self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Network only. Never cache pages, account data, chat or private meeting points.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.mode !== "navigate" || request.method !== "GET"
      || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(() => new Response(`<!doctype html>
    <html lang="it"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Connessione assente · EscoAPesca</title>
    <style>
      body{margin:0;background:#06121c;color:white;font:1rem/1.5 system-ui;display:grid;min-height:100dvh;place-items:center}
      main{max-width:23rem;padding:1.5rem}strong{color:#67e7d6}h1{font-size:1.65rem;line-height:1.2}
      p{color:#c3d4dd}a{display:inline-block;background:#67e7d6;color:#06121c;padding:.8rem 1.5rem;border-radius:2rem;text-decoration:none;font-weight:700}
    </style></head>
    <body><main><strong>EscoAPesca</strong><h1>Connessione non disponibile</h1>
    <p>Per aprire questa pagina serve una connessione a Internet. Controlla il segnale e riprova.</p>
    <a href="">Riprova</a></main></body></html>`, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  })));
});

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
