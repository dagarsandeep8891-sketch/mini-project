/* CAMPORA Service Worker for External Web Push Notifications */

self.addEventListener("push", (event) => {
  let payload = {
    title: "CAMPORA Urgent Academic Alert",
    body: "A high-risk student alert requires review. Open CAMPORA to view details.",
    url: "/alerts",
    tag: "campora-high-risk-alert",
    requireInteraction: true,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      renotify: false,
      requireInteraction: Boolean(payload.requireInteraction),
      data: { url: payload.url || "/alerts" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = event.notification?.data?.url || "/alerts";
  const targetPath = typeof rawUrl === "string" && rawUrl.startsWith("/") && !rawUrl.startsWith("//")
    ? rawUrl
    : "/alerts";
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          return client.focus().then(() => {
            if ("navigate" in client) {
              return client.navigate(targetUrl);
            }
            return client;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});
