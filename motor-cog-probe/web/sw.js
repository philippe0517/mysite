/*
 * Service Worker：实验端离线缓存（cache-first）。
 *
 * 设计约束（与项目「零外部资源、数据不上传」原则一致）：
 * - 只缓存同源实验端资产，不请求任何外部 URL；
 * - cache-first：实验一旦开始，页面与脚本来自缓存，保证离线与弱网下
 *   刺激呈现时序不被网络抖动影响；
 * - 更新机制：修改任何资产后必须递增 CACHE 版本号，旧缓存在 activate
 *   阶段清理；页面刷新即完成更新（skipWaiting + clients.claim）。
 */
'use strict';

var CACHE = 'mcp-web-v1';

var ASSETS = [
  'index.html',
  'styles.css',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'js/main.js',
  'js/tasks.js',
  'js/storage.js',
  'js/stats.js',
  'js/pointing.js',
  'js/fitts.js',
  'js/tracking.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      var stale = keys.filter(function (key) { return key !== CACHE; });
      return Promise.all(stale.map(function (key) { return caches['delete'](key); }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(function (cached) {
      return cached || caches.open(CACHE).then(function (cache) {
        return cache.add(event.request).then(function () {
          return caches.match(event.request, { ignoreSearch: true });
        });
      });
    })
  );
});
