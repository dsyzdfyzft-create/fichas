// Service worker : le site reste lisible hors ligne.
// Pages du site : réseau d'abord (nouveautés), sinon copie en cache. CDN / polices / images : cache d'abord.
const CACHE = 'fichas-v4';
const BASE = new URL('./', self.location).href;
const CDN = ['https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js'];

async function precargar(soloNuevas = false) {
  const c = await caches.open(CACHE);
  const urls = ['', 'index.html', 'examen.html', 'errores.html', 'config.js', 'assets/comun.js', 'assets/estilo.css', 'manifest.webmanifest', 'assets/icono-180.png', 'assets/icono-512.png', 'data/fichas.json', 'data/qcm.json'].map(u => BASE + u);
  const [f, q] = await Promise.all(['data/fichas.json', 'data/qcm.json'].map(u => fetch(BASE + u).then(r => r.json()).catch(() => [])));
  urls.push(...f.map(x => `${BASE}fichas/${x.slug}.html`), ...q.map(x => `${BASE}qcm/${x.slug}.html`));
  // Une à une : une page manquante ne doit pas bloquer les autres. Les images (lourdes) se mettent en cache à la lecture.
  const enCache = soloNuevas ? new Set((await c.keys()).map(r => r.url)) : new Set();
  const falta = [...urls, ...CDN].filter(u => u.includes('/data/') || !enCache.has(u));
  await Promise.all(falta.map(u => fetch(u, { cache: 'reload' }).then(r => r.ok && c.put(u, r)).catch(() => { })));
}

// Demandé par config.js à chaque ouverture en ligne : nouvelles fiches (et tout rafraîchir une fois par jour).
self.addEventListener('message', e => { if (e.data && e.data.tipo === 'precargar') e.waitUntil(precargar(!e.data.todo)); });

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(precargar()); });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith('http')) return;
  const url = new URL(req.url);
  const pagina = url.href.startsWith(BASE) && !url.pathname.includes('/img/');
  e.respondWith(pagina ? redPrimero(req) : cachePrimero(req));
});

async function redPrimero(req) {
  const c = await caches.open(CACHE);
  try {
    const r = await fetch(req);
    if (r.ok) c.put(req.url.split('?')[0], r.clone());
    return r;
  } catch (e) {
    return (await c.match(req, { ignoreSearch: true })) || (await c.match(BASE + 'index.html')) || Response.error();
  }
}

async function cachePrimero(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req);
  if (hit) return hit;
  try {
    const r = await fetch(req);
    if (r.ok || r.type === 'opaque') c.put(req, r.clone());
    return r;
  } catch (e) { return Response.error(); }
}
