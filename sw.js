const CACHE = 'cctv-dism-v6';
const FILES = ['./', './index.html'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function notifyUpdate() {
  const all = await self.clients.matchAll({ type: 'window' });
  all.forEach(c => c.postMessage('cctv-update'));
}

// Stale-while-revalidate: halaman langsung tampil dari cache (instan, juga di sinyal lemah),
// sementara versi terbaru diambil di latar belakang untuk pembukaan berikutnya.
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  // Hanya cache file aplikasi sendiri; permintaan ke Google Apps Script selalu lewat jaringan.
  if (req.method !== 'GET' || url.origin !== location.origin) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });

    const net = fetch(req).then(async res => {
      if (res && res.ok && res.type === 'basic') {
        try {
          if (cached) {
            const [a, b] = await Promise.all([cached.clone().text(), res.clone().text()]);
            if (a !== b) notifyUpdate();
          }
          await cache.put(req, res.clone());
        } catch (_) {}
      }
      return res;
    }).catch(() => null);

    if (cached) { e.waitUntil(net); return cached; }
    const res = await net;
    return res || (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
  })());
});
