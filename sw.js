// Recibe los avisos. No tiene datos propios: todo llega cifrado y se guarda solo en este dispositivo.
const CAJA = 'agente';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch (x) {}
  const titulo = m.t || 'Daniela';
  e.waitUntil((async () => {
    try {
      const c = await caches.open(CAJA);
      await c.put('./ultimo', new Response(JSON.stringify(Object.assign({ cuando: Date.now() }, m))));
      (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).forEach(w => w.postMessage('nuevo'));
    } catch (x) {}
    await self.registration.showNotification(titulo, { body: m.b || '', icon: 'icono-192.png', tag: m.g || 'agente' });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const v = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (v.length) { v[0].postMessage('nuevo'); return v[0].focus(); }
    return self.clients.openWindow('./');
  })());
});
