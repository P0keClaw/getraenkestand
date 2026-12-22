const CACHE = 'gstand-v3';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  ...['500', '600', '700', 'condensed-600', 'condensed-700'].map(f => `./fonts/barlow-${f}.woff2`),
  ...['icons', 'util', 'qr', 'store', 'sync', 'core', 'ui-kasse', 'ui-verlauf', 'ui-auswertung', 'ui-angebot',
    'ui-team', 'ui-anzeige', 'ui-einstellungen', 'app'].map(f => `./js/${f}.js`)
];

/* Alle Dateien gemeinsam holen, damit nie alte und neue gemischt laufen */
async function refresh() {
  const c = await caches.open(CACHE);
  const got = await Promise.all(ASSETS.map(async u => {
    const res = await fetch(new Request(u, { cache: 'no-cache' }));
    if (!res.ok) throw new Error(u);
    return [u, res];
  }));
  let changed = false;
  for (const [u, res] of got) {
    const old = await c.match(u);
    if (!old || await old.text() !== await res.clone().text()) changed = true;
  }
  if (changed) await Promise.all(got.map(([u, res]) => c.put(u, res)));
  return changed;
}

self.addEventListener('install', e => {
  e.waitUntil(refresh().then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Cache zuerst, beim Öffnen im Hintergrund aktualisieren */
let checked = 0;
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.mode === 'navigate' && Date.now() - checked > 60000) {
    checked = Date.now();
    e.waitUntil(refresh().then(async neu => {
      if (neu) (await self.clients.matchAll()).forEach(c => c.postMessage('neu'));
    }).catch(() => {}));
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
