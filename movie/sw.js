/* 幕间 · Service Worker
   只为静态外壳做离线缓存，不缓存任何媒体流 */
const CACHE = 'mujian-v2';
const SHELL = [
  './',
  './index.html',
  './assets/app.css',
  './assets/app.js',
  './assets/sources.js',
  './data/catalog.js',
  './manifest.webmanifest',
  './icons/icon-192.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // 外部片源 / 平台链接直接走网络

  // 网络优先：保证改了样式/数据能立刻看到，断网时回落到缓存
  e.respondWith(
    fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req).then(hit => hit || caches.match('./index.html')))
  );
});
