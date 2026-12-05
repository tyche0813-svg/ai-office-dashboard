/* 오늘뭐볼까 · OTT 순위판 — 상대 경로 기준 서비스워커 (GitHub Pages 하위 경로 대응) */
const VERSION = 'ott-rank-v1.2.0';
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

/* 같은 출처 정적 자원: 네트워크 우선(항상 최신) → 실패 시 캐시. 아이콘만 캐시 우선. */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // 외부(OTT·유튜브·포스터 image.tmdb.org)는 그대로 통과 — 가로채지 않음

  const isIcon = url.pathname.includes('/icons/');

  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    if (isIcon) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
    }
    try {
      const fresh = await fetch(req, { cache: 'no-cache' });
      if (fresh && fresh.ok && fresh.type === 'basic') {
        const key = req.mode === 'navigate' ? abs('./index.html') : req;
        cache.put(key, fresh.clone()).catch(() => {});
      }
      return fresh;
    } catch (err) {
      const cached = await cache.match(req, { ignoreSearch: true })
        || (req.mode === 'navigate' ? await cache.match(abs('./index.html')) : undefined);
      return cached || Response.error();
    }
  })());
});
