// Recibe las notificaciones de la admin. Solo trabaja en admin.html: los clientes no lo usan ni ven nada de esto.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// Lo que guarda cada notificación: g el turno, w lo de los botones de WhatsApp (b: los que faltan) y al, cuándo llegó.
const GUARDA = 'salo-avisos'; // de acá lee admin.html a quién escribirle
const UID = /^[\w-]{1,64}$/;
const datos = n => typeof n.data === 'string' ? { g: n.data } : n.data || {}; // las de antes traían solo el turno

function mostrar(titulo, texto, d, otraVez) {
  const o = { body: texto, icon: 'icon-192.png', tag: d.g || 'agenda', data: d };
  if (d.w) o.actions = d.w.b.map(b => ({ action: b[0], title: b[1] }));
  Object.assign(o, otraVez ? { silent: true } : { renotify: true, vibrate: [200, 100, 200] });
  return self.registration.showNotification(titulo, o);
}
// Deja solo los botones que faltan, sin volver a sonar. Si no falta ninguno, la saca.
async function dejar(n, faltan) {
  const d = datos(n);
  if (!faltan.length) return n.close();
  if (faltan.length < d.w.b.length) await mostrar(n.title, n.body, Object.assign({}, d, { w: Object.assign({}, d.w, { b: faltan }) }), true);
}

async function guardar(m) {
  const caja = await caches.open(GUARDA);
  const ayer = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  for (const k of await caja.keys()) {
    const x = await (await caja.match(k)).json();
    if (x.f < ayer || (m.v || []).includes(k.url.split('/').pop())) await caja.delete(k);
  }
  if (m.w) await caja.put('aviso/' + m.g, new Response(JSON.stringify(m.w)));
}

self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (err) { /* sin texto: va el aviso general */ }
  if (!m.w || !UID.test(m.g) || !Array.isArray(m.w.b)) delete m.w;
  e.waitUntil((async () => {
    try { await guardar(m); } catch (err) { delete m.w; } // sin eso, los botones no sabrían a quién escribirle
    await mostrar(m.t || 'Hay novedades en tu agenda', m.c || 'Tocá para verlas en la admin.', { g: m.g || '', w: m.w, al: Date.now() });
    // Las del horario que tenía antes ya no valen.
    for (const uid of m.v || []) (await self.registration.getNotifications({ tag: uid })).forEach(n => n.close());
  })());
});

self.addEventListener('notificationclick', e => {
  const n = e.notification, d = datos(n);
  const turno = UID.test(d.g) ? d.g : '';
  if (e.action && turno && d.w) { // un botón de WhatsApp
    const abre = self.clients.openWindow('admin.html#wa=' + turno + ',' + e.action);
    e.waitUntil(Promise.all([abre, dejar(n, d.w.b.filter(b => b[0] !== e.action))]));
    return;
  }
  n.close();
  e.waitUntil((async () => { // te lleva a ese turno
    const abiertas = (await self.clients.matchAll({ type: 'window' })).filter(v => !v.url.includes('#wa=')); // solo las de la admin
    for (const v of abiertas) {
      try { await v.focus(); v.postMessage({ turno }); return; } catch (err) { /* no se pudo: abre otra */ }
    }
    await self.clients.openWindow('admin.html' + (turno ? '#turno=' + turno : ''));
  })());
});

// La admin cuenta qué WhatsApp ya están hechos: { wa: { turno: 'rc' }, al: de cuándo es eso }.
self.addEventListener('message', e => {
  const x = e.data;
  if (!x || !x.wa) return;
  e.waitUntil((async () => {
    for (const n of await self.registration.getNotifications()) {
      const d = datos(n);
      if (!d.w || d.w.b[0][0] === 'x') continue;
      if (d.g in x.wa) await dejar(n, d.w.b.filter(b => !x.wa[d.g].includes(b[0])));
      else if (d.al < x.al - 60000) n.close(); // ese turno ya pasó, se canceló o cambió
    }
  })());
});
