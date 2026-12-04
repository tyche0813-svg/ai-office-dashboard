/* 오늘뭐볼까 · OTT 순위판 — 상대 경로 기준 서비스워커 (GitHub Pages 하위 경로 대응) */
const VERSION = 'ott-rank-v1.0.0';
const CORE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './data/rankings.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon.png'
];
const abs = p => new URL(p, self.registration.scope).toString();

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(CORE.map(async p => {
      try { await cache.add(new Request(abs(p), { cache: 'reload' })); } catch (err) { /* 한 항목 실패는 무시 */ }
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('ott-rank-') && k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // 외부(OTT·유튜브)는 건드리지 않음

  // 페이지 이동: 네트워크 우선 → 오프라인 시 캐시된 첫 화면
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(VERSION);
        cache.put(abs('./index.html'), fresh.clone());
        return fresh;
      } catch (err) {
        const cached = await caches.match(abs('./index.html'));
        return cached || Response.error();
      }
    })());
    return;
  }

  // 정적 자원: 캐시 우선 + 백그라운드 갱신
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req).then(res => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    return cached || (await network) || Response.error();
  })());
});
