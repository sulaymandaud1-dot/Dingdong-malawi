// DingDong Malawi Service Worker v40.80 — P0/P1 audit fixes, parallel shell cache & real offline fallbacks
const CACHE_NAME = 'dingdong-mw-v40.80-audit-fixes';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './badge-96.png',
  './apple-touch-icon.png',
  './dingo-mascot.png'
];
const CDN_CACHE = 'dingdong-cdn-v1';
const CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

function offlineResponse(isNav) {
  if (isNav) {
    return new Response(
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — DingDong Malawi</title><style>body{margin:0;min-height:100svh;display:flex;align-items:center;justify-content:center;background:#1B0B24;color:#F6F2EB;font-family:system-ui,sans-serif;text-align:center;padding:24px}button{margin-top:16px;padding:12px 24px;border:0;border-radius:999px;background:#E2B24C;color:#1B0B24;font-weight:800;font-size:14px;cursor:pointer}</style></head><body><div><h2>You appear to be offline</h2><p style="opacity:.8">Check your data connection and tap below to reload DingDong Malawi.</p><button onclick="location.reload()">Try Again</button></div></body></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
  return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

function safeSameOriginUrl(raw) {
  try {
    const resolved = new URL(raw || './', self.location.origin);
    if (resolved.origin === self.location.origin && (resolved.protocol === 'https:' || resolved.protocol === 'http:')) {
      return resolved.href;
    }
  } catch {}
  return new URL('./', self.location.origin).href;
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        APP_SHELL.map((item) =>
          fetch(item, { cache: 'no-store' })
            .then((res) => (res && res.ok ? cache.put(item, res) : null))
            .catch(() => null)
        )
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== CDN_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never intercept live Supabase API, storage, or auth calls
  if (url.hostname.includes('supabase.co') || url.hostname.includes('cloudflare.com')) return;

  // Cache-first for pinned CDNs and fonts
  if (CDN_HOSTS.some((h) => url.hostname === h)) {
    event.respondWith(
      caches.open(CDN_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req)
            .then((res) => {
              if (res && (res.status === 200 || res.type === 'opaque')) {
                cache.put(req, res.clone()).catch(() => {});
              }
              return res;
            })
            .catch(() => offlineResponse(false));
        })
      )
    );
    return;
  }

  // Network-first for index.html so updates load immediately (real offline fallback)
  if (req.mode === 'navigate' || url.pathname.endsWith('index.html')) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        fetch(req, { cache: 'no-store' })
          .then((res) => {
            if (res && res.status === 200) {
              cache.put('./index.html', res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() =>
            cache.match('./index.html').then((cached) => cached || offlineResponse(true))
          )
      )
    );
    return;
  }

  // Cache-first for icons, manifest, and local static files
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            caches.open(CACHE_NAME).then((c) => c.put(req, res.clone())).catch(() => {});
          }
          return res;
        })
        .catch(() => offlineResponse(false));
    })
  );
});

self.addEventListener('push', (event) => {
  let data = { title: 'DingDong Malawi', body: 'You have a new update.' };
  try {
    if (event.data) data = Object.assign(data, event.data.json());
  } catch {
    if (event.data) data.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: './icon-192.png?v=4041',
      badge: './badge-96.png',
      tag: data.tag || 'dingdong-update',
      data: { url: safeSameOriginUrl(data.url) }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = safeSameOriginUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
