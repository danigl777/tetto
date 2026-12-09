// Service worker: instala o app na tela inicial e mostra as notificações.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

self.addEventListener("push", (e) => {
  let m = { titulo: "tetto.", texto: "", url: "/painel", tag: "tetto" };
  try { m = { ...m, ...e.data.json() }; } catch {}
  e.waitUntil(
    self.registration.showNotification(m.titulo, { body: m.texto, tag: m.tag, icon: "/icon-192.png", badge: "/icon-192.png", data: { url: m.url } }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/painel";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((abertas) => {
      for (const c of abertas) if ("focus" in c) { c.navigate(url); return c.focus(); }
      return self.clients.openWindow(url);
    }),
  );
});
