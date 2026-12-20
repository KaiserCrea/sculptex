// Service worker de Sculptex.
// Isolation : Fitness et Sculptex partagent la même origine (kaisercrea.github.io).
// Ce fichier ne touche qu'aux caches dont le nom commence par « sculptex- »
// et ne répond qu'aux requêtes situées sous sa propre portée (/sculptex/).
const PREFIX = 'sculptex-';
const CACHE = PREFIX + 'v34';
const CORE = ['index.html', 'manifest.json'];                     // indispensables au hors connexion
const EXTRA = ['icon-192-v2.png', 'icon-512-v2.png', 'icon-mask-192-v3.png', 'icon-mask-512-v3.png'];
const SCOPE = self.registration.scope;                             // ex. https://kaisercrea.github.io/sculptex/
const own = k => k.startsWith(PREFIX);
const inScope = url => url.startsWith(SCOPE);

// Installation : les fichiers indispensables doivent tous être copiés, sinon la nouvelle version
// est abandonnée et l'ancienne reste en place (le hors connexion n'est jamais cassé).
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (const f of CORE) {
      const r = await fetch(new Request(f, { cache: 'reload' }));
      if (!r.ok) throw new Error('Fichier indispensable indisponible : ' + f);
      if (f === 'index.html' && !(r.headers.get('content-type') || '').includes('text/html')) throw new Error('index.html invalide');
      await c.put(f, r);
    }
    await Promise.all(EXTRA.map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })().catch(async err => { await caches.delete(CACHE); throw err; }));
});

// Activation : suppression des seuls anciens caches Sculptex, après vérification du nouveau.
// Les caches de Fitness (ou de toute autre appli de l'origine) ne sont jamais lus ni supprimés.
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    if (await c.match('index.html')) {
      const keys = await caches.keys();
      await Promise.all(keys.filter(k => own(k) && k !== CACHE).map(k => caches.delete(k)));
    }
    await self.clients.claim();
  })());
});

// L'appli s'ouvre tout de suite avec la version gardée sur le téléphone,
// puis la mise à jour se télécharge en arrière-plan pour la prochaine ouverture.
// Recherche limitée aux caches Sculptex ; aucune requête hors de /sculptex/ n'est interceptée.
async function fromOwnCaches(key) {
  const mine = await caches.open(CACHE);
  const hit = await mine.match(key, { ignoreSearch: true });
  if (hit) return hit;
  for (const k of (await caches.keys()).filter(k => own(k) && k !== CACHE)) {
    const old = await (await caches.open(k)).match(key, { ignoreSearch: true });
    if (old) return old;
  }
  return null;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !inScope(req.url)) return;
  const nav = req.mode === 'navigate';
  const key = nav ? 'index.html' : req;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const cached = await fromOwnCaches(key);
    const net = fetch(req).then(r => {
      const okType = !nav || (r.headers.get('content-type') || '').includes('text/html');
      if (r && r.ok && r.type === 'basic' && okType) c.put(key, r.clone());
      return r;
    }).catch(() => null);
    if (cached) { e.waitUntil(net); return cached; }
    const r = await net;
    return r || (nav ? await fromOwnCaches('index.html') : null) || Response.error();
  })());
});
