/* 트립볼트 서비스 워커 — GitHub Pages 하위 경로에서도 동작하도록 모든 주소를 ./ 기준 상대 경로로 둔다.
   앱 껍데기(HTML·CSS·JS·아이콘)는 미리 저장해 두고, 요청이 오면 저장본을 먼저 준다(없으면 네트워크). */
'use strict';

var VERSION = 'tripvault-v1';
var SHELL = [
  './',
  './index.html',
  './css/app.css',
  './js/exif.js',
  './js/db.js',
  './js/datesearch.js',
  './js/samples.js',
  './js/drive.js',
  './js/app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION)
      .then(function (cache) { return cache.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;      /* 구글 로그인·드라이브 API 는 건드리지 않는다 */

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(function () { return caches.match(scopeUrl('./index.html')); })
    );
    return;
  }

  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(VERSION).then(function (cache) { cache.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || new Response('', { status: 504, statusText: 'offline' });
      });
    })
  );
});
