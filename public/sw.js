// Service worker mínimo: permite instalar o app na tela inicial.
// Notificações push entram na fase 4.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
