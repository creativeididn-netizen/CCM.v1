'use strict';

const APP_VERSION = '3.6.6';
const scope = new URL(self.registration.scope);
const cachePrefix = 'ccm-pulse:' + scope.pathname + ':';
const cacheName = cachePrefix + APP_VERSION;
const appPage = new URL('index.html', scope);
const assets = new Set([
  'manifest.webmanifest',
  'icons/apple-touch-icon.png',
  'icons/badge-96.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png'
].map(path => new URL(path, scope).href));

function isAppPage(url) {
  return url.origin === scope.origin &&
    (url.pathname === appPage.pathname || url.pathname === scope.pathname);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const requests = [appPage.href, ...assets].map(url => new Request(url, { cache: 'reload' }));
    await cache.addAll(requests);
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'CCM_PWA_ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting());
});

async function loadAppPage(request) {
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (response.ok && !response.redirected && response.headers.get('content-type')?.includes('text/html')) {
      try {
        const cache = await caches.open(cacheName);
        await cache.put(appPage.href, response.clone());
      } catch (e) {}
    }
    if (response.status < 500) return response;
  } catch (e) {}

  try { return await caches.match(appPage.href, { cacheName }) || Response.error(); }
  catch (e) { return Response.error(); }
}

async function loadAsset(request) {
  try {
    const cached = await caches.match(request, { cacheName });
    if (cached) return cached;
  } catch (e) {}
  return fetch(request);
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && isAppPage(url)) {
    event.respondWith(loadAppPage(request));
  } else if (assets.has(url.href)) {
    event.respondWith(loadAsset(request));
  }
});

// Older CCM Pulse installs sent notification links through the main service worker.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    let target = appPage;
    if (event.notification.data?.url) {
      try {
        const supplied = new URL(event.notification.data.url, scope);
        if (isAppPage(supplied)) target = supplied;
      } catch (e) {}
    }
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => isAppPage(new URL(client.url)));
    if (existing) {
      await existing.focus();
      existing.postMessage({ type: 'CCM_OPEN_NOTIFICATION', url: target.href });
    } else {
      await self.clients.openWindow(target.href);
    }
  })());
});
