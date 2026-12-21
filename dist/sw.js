const CACHE = 'balagh-v3';
const PRECACHE = ["/","/styles.css","/i18n.js","/app.js","/manifest.webmanifest","/assets/icon.svg","/search-index.json","/fonts/Lalezar-400-ar.woff2","/fonts/Lalezar-400-latin.woff2","/fonts/SalahSymbol-ar.woff2","/fonts/Tajawal-400-ar.woff2","/fonts/Tajawal-400-latin.woff2","/fonts/Tajawal-500-ar.woff2","/fonts/Tajawal-500-latin.woff2","/fonts/Tajawal-700-ar.woff2","/fonts/Tajawal-700-latin.woff2","/fonts/Tajawal-800-ar.woff2","/fonts/Tajawal-800-latin.woff2","/islam-intro/","/prophet-muhammad/"];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(PRECACHE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  /* التنقّل: الشبكة الأول وبعدين الكاش — ومفيش تخزين لردود التحويل */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok && !res.redirected && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match(req.url.replace(/\/$/, '') + '/') || caches.match('/')))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok && !res.redirected && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match('/')))
  );
});