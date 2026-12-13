self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "ALV SHOP",
    body: "Tienes una nueva notificación.",
    url: "/notificaciones",
    tag: "alv-notification",
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    image: undefined,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text();
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon || "/favicon.ico",
    badge: payload.badge || "/favicon.ico",
    image: payload.image || undefined,
    tag: payload.tag || "alv-notification",
    renotify: true,
    requireInteraction: false,
    silent: false,
    vibrate: [180, 70, 180],
    timestamp: Date.now(),
    data: { url: payload.url || "/" },
    actions: [{ action: "open", title: "Abrir en ALV SHOP" }],
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        const origin = self.location.origin;
        const fullTarget = targetUrl.startsWith("http")
          ? targetUrl
          : `${origin}${targetUrl.startsWith("/") ? targetUrl : `/${targetUrl}`}`;

        for (const client of windowClients) {
          if (client.url.startsWith(origin) && "focus" in client) {
            if ("navigate" in client) {
              client.navigate(fullTarget);
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(fullTarget);
        }
      })
  );
});
