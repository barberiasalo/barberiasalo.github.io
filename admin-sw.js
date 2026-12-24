// Recibe las notificaciones de la admin. Solo trabaja en admin.html: los clientes no lo usan ni ven nada de esto.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(Promise.all([self.clients.claim(), caches.delete('salo-avisos')])));
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (err) { /* sin texto: va el aviso general */ }
  e.waitUntil(self.registration.showNotification(m.t || 'Hay novedades en tu agenda', {
    // El .gs del 23/12 agrega qué recordatorio borrar: era parte de los botones de WhatsApp, que ya no van.
    body: (m.c || 'Tocá para verlas en la admin.').replace(/\. Borrá de WhatsApp .*$/, ''), icon: 'icon-192.png', tag: m.g || 'agenda', renotify: true, data: m.g || '', vibrate: [200, 100, 200]
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const d = e.notification.data, g = d && d.g || d; // hubo un tiempo en que venía adentro de g
  const turno = /^[\w-]{1,64}$/.test(g) ? g : ''; // te lleva a ese turno
  e.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: 'window' }); // solo las de la admin
    for (const v of abiertas) {
      try { await v.focus(); v.postMessage({ turno }); return; } catch (err) { /* no se pudo: abre otra */ }
    }
    await self.clients.openWindow('admin.html' + (turno ? '#turno=' + turno : ''));
  })());
});
