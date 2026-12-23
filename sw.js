const CACHE_NAME = 'dingdong-mw-v40.76-student-form-fixes';
const CDN_CACHE = 'dingdong-cdn-v1';
const APP_SHELL = [
  './',
  './index.html',
  './welcome-poster.jpg',
  './manifest.json?v=4041',
  './icon-192.png?v=4041',
  './icon-512.png?v=4041',
  './icon-monochrome-512.png?v=4041',
  './badge-96.png',
  './apple-touch-icon.png?v=4041',
  './favicon-32x32.png?v=4041',
  './favicon.ico?v=4041',
  './og-image.png',
  './dingo-mascot.png',
  './dingo-splash.png'
];
const CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

// Broadcast live asset progress to any open page showing the fluid bubble loader
async function notifyProgress(urlStr, fromCache) {
  try {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const parsed = new URL(urlStr, self.location.origin);
    const shortName = parsed.pathname.split('/').filter(Boolean).pop() || parsed.hostname;
    for (const client of clients) {
      client.postMessage({
        type: 'DD_NET_PROGRESS',
        url: urlStr,
        shortName,
        fromCache: Boolean(fromCache)
      });
    }
  } catch {}
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const item of APP_SHELL) {
        try {
          await cache.add(item);
          await notifyProgress(item, false);
        } catch {}
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const keep = new Set([CACHE_NAME, CDN_CACHE]);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Always keep live APIs, Supabase & Cloudflare Turnstile fresh (never cache bot checks)
  if (
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('challenges.cloudflare.com')
  ) return;

  // Cache-first for heavy immutable CDN libraries & fonts
  if (CDN_HOSTS.some((h) => url.hostname === h)) {
    event.respondWith(
      caches.open(CDN_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) {
            event.waitUntil(notifyProgress(req.url, true));
            return cached;
          }
          return fetch(req).then((res) => {
            if (res && (res.status === 200 || res.type === 'opaque')) {
              cache.put(req, res.clone()).catch((err) => console.warn('[dd-sw] cdn cache put:', err));
            }
            event.waitUntil(notifyProgress(req.url, false));
            return res;
          });
        })
      )
    );
    return;
  }

  // Network-first for index.html so updates always load immediately (offline fallback to cache)
  if (req.mode === 'navigate' || url.pathname.endsWith('index.html')) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        fetch(req, { cache: 'no-store' })
          .then((res) => {
            if (res && res.status === 200) {
              cache.put('./index.html', res.clone()).catch((err) => console.warn('[dd-sw] index cache put:', err));
            }
            event.waitUntil(notifyProgress('./index.html', false));
            return res;
          })
          .catch(() =>
            cache.match('./index.html').then((cached) => {
              if (cached) event.waitUntil(notifyProgress('./index.html', true));
              return cached;
            })
          )
      )
    );
    return;
  }

  // Cache-first for icons, manifest, and local static files
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) {
        event.waitUntil(notifyProgress(req.url, true));
        return cached;
      }
      return fetch(req).then((res) => {
        if (res && res.status === 200) {
          caches.open(CACHE_NAME).then((c) => c.put(req, res.clone())).catch((err) => console.warn('[dd-sw] asset cache put:', err));
        }
        event.waitUntil(notifyProgress(req.url, false));
        return res;
      }).catch(() => cached);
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
      data: { url: data.url || './' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
