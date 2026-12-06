/* Carnet Céto — service worker : fonctionnement hors ligne et mises à jour.
 * Les fichiers de l'app sont servis depuis le cache (démarrage instantané, même sans réseau).
 * La mise à jour compare version.json et ne remplace le cache qu'une fois tous les fichiers reçus. */
const CACHE = 'carnet-ceto-app';
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json; charset=utf-8', webmanifest: 'application/manifest+json', png: 'image/png', txt: 'text/plain; charset=utf-8' };
const typeOf = f => TYPES[(f.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
const scopeUrl = f => new URL(f, self.registration.scope).href;

async function fetchSet(base, manifest) {
  const out = [];
  for (const f of manifest.files) {
    const r = await fetch(new URL(f, base).href, { cache: 'no-store' });
    if (!r.ok) throw new Error(f + ' : ' + r.status);
    out.push([f, new Response(await r.arrayBuffer(), { headers: { 'content-type': typeOf(f) } })]);
  }
  return out;
}
async function installFrom(base) {
  const m = await (await fetch(new URL('version.json', base).href, { cache: 'no-store' })).json();
  const set = await fetchSet(base, m);
  const c = await caches.open(CACHE);
  for (const [f, r] of set) await c.put(scopeUrl(f), r);
  await c.put(scopeUrl('version.json'), new Response(JSON.stringify(m), { headers: { 'content-type': TYPES.json } }));
  if (set.some(([f]) => f === 'index.html')) await c.put(self.registration.scope, (await c.match(scopeUrl('index.html'))).clone());
  return m;
}

self.addEventListener('install', e => { e.waitUntil(installFrom(self.registration.scope).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const key = e.request.mode === 'navigate' ? scopeUrl('index.html') : url.origin + url.pathname;
    const hit = await c.match(key);
    if (hit) return hit;
    try {
      const r = await fetch(e.request);
      if (r.ok && !url.pathname.endsWith('/version.json')) c.put(key, r.clone());
      return r;
    } catch (err) {
      return (await c.match(scopeUrl('index.html'))) || Response.error();
    }
  })());
});

const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
self.addEventListener('message', e => {
  if (e.data?.type !== 'check-update') return;
  const reply = msg => e.source && e.source.postMessage(msg);
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    const cur = await c.match(scopeUrl('version.json')).then(r => r ? r.json() : { version: '0.0.0' }).catch(() => ({ version: '0.0.0' }));
    for (const base of [self.registration.scope, e.data.base].filter(Boolean)) {
      try {
        const m = await (await fetch(new URL('version.json', base).href, { cache: 'no-store' })).json();
        if (newer(m.version, cur.version)) { await installFrom(base); return reply({ type: 'update-ready', version: m.version }); }
      } catch (err) { /* source suivante */ }
    }
    reply({ type: 'up-to-date', manual: !!e.data.manual, version: cur.version });
  })());
});

/* Rappels de repas : notification envoyée par le relais (api/rappels). */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Carnet Céto', {
    body: d.body || 'Pensez à noter votre repas.', tag: d.tag || 'rappel', icon: 'icon-192.png', badge: 'icon-192.png',
    data: { url: new URL(d.url || './', self.registration.scope).href },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data?.url || self.registration.scope;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of wins) {
      if ('focus' in c) { await c.focus(); c.postMessage({ type: 'rappel', url }); return; }
    }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
