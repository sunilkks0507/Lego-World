// Keeps a copy of the game so it still opens with no internet.
const CACHE = 'snapton-v1';

self.addEventListener('install', (e) => {
  // Save the page and the files it names, so one visit is enough to play offline.
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch('./', { cache: 'reload' });
    const html = await page.clone().text();
    await cache.put('./', page);
    const files = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
    await cache.addAll(files);
    for (const css of files.filter((f) => f.endsWith('.css'))) {
      const text = await (await cache.match(css)).text();
      const base = new URL(css, self.registration.scope);
      const fonts = [...text.matchAll(/url\(["']?([^"')]+)/g)].map((m) => m[1]).filter((u) => !u.startsWith('data:'));
      await cache.addAll(fonts.map((u) => new URL(u, base).href));
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Built files have a fingerprint in their name and never change, so the saved copy is right.
    if (url.pathname.includes('/assets/')) {
      const saved = await cache.match(e.request, { ignoreVary: true });
      if (saved) return saved;
    }
    try {
      const res = await fetch(e.request);
      if (res.ok) {
        if (e.request.mode === 'navigate') {
          await cache.put('./', res.clone());
          await prune(cache, await res.clone().text());
        } else await cache.put(e.request, res.clone());
      }
      return res;
    } catch (err) {
      const saved = await cache.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreVary: true });
      if (saved) return saved;
      throw err;
    }
  })());
});

/** Drop old scripts and styles once a new version of the page is out. */
async function prune(cache, html) {
  for (const req of await cache.keys()) {
    const name = new URL(req.url).pathname.split('/').pop();
    if (/\.(js|css)$/.test(name) && req.url.includes('/assets/') && !html.includes(name)) await cache.delete(req);
  }
}
