// Service Worker — مؤسسة أثر (شبكة أولاً مع احتياطي من الكاش + إشعارات Web Push)
const CACHE = 'athar-v4';
const SHELL = [
  './', './index.html', './news.html', './join.html', './office.html',
  './privacy.html', './app/', './app/index.html',
  './assets/theme.css', './assets/supa.js', './assets/config.js',
  './assets/i18n.js', './assets/push.js',
  './assets/img/logo-light.png', './assets/img/logo-dark.png',
  './assets/img/icon-192.png', './assets/img/icon-512.png',
  './assets/img/hero/hero1-pyramids.jpg', './assets/img/hero/hero2-khartoum.jpg',
  './assets/img/hero/hero3-nile.jpg', './assets/img/hero/hero4-sunset.jpg'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // لا نتدخّل إطلاقاً في طلبات Supabase أو أي نطاق خارجي — تمرّ كما هي
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return r; })
      .catch(() => caches.match(e.request).then(m => m || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});

// ----- إشعارات Web Push -----
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = {}; }
  const title = d.title || 'مؤسسة أثر';
  const opts = {
    body: d.body || '',
    icon: d.icon || './assets/img/icon-192.png',
    badge: './assets/img/icon-192.png',
    tag: d.tag || undefined,
    data: { url: d.url || './' },
    dir: 'auto',
    lang: d.lang || 'ar'
  };
  e.waitUntil(self.registration.showNotification(title, opts));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) {
        try {
          if (new URL(c.url).pathname === new URL(target, self.location.origin).pathname && 'focus' in c) return c.focus();
        } catch (_) {}
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    })
  );
});
