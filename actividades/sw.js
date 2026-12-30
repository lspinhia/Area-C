// Service worker: funcionamento sem rede. Ficheiros estáticos em cache primeiro
// (com actualização em segundo plano); dados e calendários: rede primeiro.
// O domínio lspinhia.github.io é partilhado com outras aplicações: só se mexe nas caches «actividades-…».
const VERSAO = '2.3.0';
const CACHE = `actividades-${VERSAO}`;
const BASE = [
  './', 'index.html', 'css/estilos.css',
  'js/regras.js', 'js/ics.js', 'js/qr.js', 'js/icons.js', 'js/state.js', 'js/pdf.js', 'js/github.js', 'js/views.js', 'js/app.js',
  'manifest.webmanifest', 'icons/favicon.ico', 'icons/icone-192.png', 'icons/icone-512.png', 'icons/icone-maskable-512.png', 'icons/icone-180.png',
  'img/area-cool-banner.webp', 'img/area-cool-1x1.webp',
  'data/index.json', 'data/config.json', 'data/equipa.json', 'data/actividades.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      await c.addAll(BASE);
      try {
        const r = await fetch('data/index.json', { cache: 'no-cache' });
        if (r.ok) {
          const idx = await r.json();
          const anosPaths = Object.values(idx?.ficheiros?.anos || {}).map((p) => `data/${p}`);
          if (anosPaths.length) await c.addAll(anosPaths);
        }
      } catch { /* sem rede ou partições indisponíveis */ }
    }).then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('actividades-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const url = new URL(req.url);
  const dinamico = url.pathname.endsWith('.json') || url.pathname.includes('/ics/');
  if (dinamico) {
    const cacheKey = new Request(url.origin + url.pathname);
    e.respondWith(
      fetch(req).then((r) => {
        if (r.ok) {
          const copia = r.clone();
          caches.open(CACHE).then((c) => c.put(cacheKey, copia));
        }
        return r;
      }).catch(() => caches.match(cacheKey).then((r) => r || Response.error())),
    );
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((emCache) => {
      const rede = fetch(req).then((r) => {
        if (r.ok) caches.open(CACHE).then((c) => c.put(req, r.clone()));
        return r;
      }).catch(() => emCache);
      return emCache || rede;
    }),
  );
});
