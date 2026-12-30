// Service Worker — مؤسسة أثر (شبكة أولاً مع احتياطي من الكاش + إشعارات Web Push)
const CACHE = 'athar-v32';
const SHELL = [
  './', './index.html', './news.html', './post.html', './join.html', './office.html',
  './support.html', './privacy.html', './app/', './app/index.html',
  './manifest.webmanifest', './app/manifest.webmanifest',
  './assets/theme.css', './assets/supa.js', './assets/config.js?v=1',
  './assets/i18n.js', './assets/push.js', './assets/onboard.js',
  './assets/img/logo-light.png', './assets/img/logo-dark.png',
  './assets/img/logo-en-light.png', './assets/img/logo-en-dark.png',
  './assets/img/icon-192.png', './assets/img/icon-512.png',
  './assets/img/icon-maskable-512.png', './assets/img/apple-touch-180.png',
  './assets/img/hero/hero1-pyramids.jpg', './assets/img/hero/hero2-khartoum.jpg',
  './assets/img/hero/hero3-nile.jpg', './assets/img/hero/hero4-sunset.jpg'
];

self.addEventListener('install', e => {
  // Precache per-item: a single missing/404 URL must NOT abort the whole install (addAll is atomic).
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.allSettled(SHELL.map(u => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// نخزّن فقط الاستجابات السليمة (لا 404/500 ولا opaque) حتى لا يُخدَّم خطأ من الكاش لاحقاً
function putGood(req, r) {
  if (r && r.ok && r.type === 'basic') {
    const cp = r.clone();
    caches.open(CACHE).then(c => c.put(req, cp));
  }
  return r;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  // لا نتدخّل إطلاقاً في طلبات Supabase أو أي نطاق خارجي — تمرّ كما هي
  if (req.method !== 'GET' || u.origin !== location.origin) return;

  const isNav = req.mode === 'navigate';
  // الأصول الثابتة/المُبصَّمة (?v= أو css/js/صور): الكاش أولاً — لا إعادة تنزيل في كل زيارة
  const isStatic = u.searchParams.has('v') || /\.(css|js|png|jpe?g|svg|webp|ico|woff2?)$/i.test(u.pathname);

  if (isStatic && !isNav) {
    e.respondWith(
      caches.match(req).then(m => m || fetch(req).then(r => putGood(req, r)))
    );
    return;
  }
  // صفحات HTML/التنقّل: الشبكة أولاً مع احتياطي من الكاش
  e.respondWith(
    fetch(req)
      .then(r => putGood(req, r))
      .catch(() => caches.match(req).then(m => m || (isNav ? caches.match('./index.html') : Response.error())))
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
