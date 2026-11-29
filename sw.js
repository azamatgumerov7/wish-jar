// Service worker: приложение открывается без интернета, а при наличии сети всегда грузится свежая версия.
const CACHE = 'wishjar-v5';
const KEEP = ['wishjar-media']; // кэш фото и видео не трогаем при обновлении
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './badge-96.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Запросы к GitHub API и шрифтам идут напрямую, без кэша
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Страницу и скрипты всегда перепроверяем на сервере, чтобы обновления приходили сразу
  const fresh = e.request.mode === 'navigate' || /\/$|\.html$|\.js$|\.webmanifest$/.test(url.pathname);
  e.respondWith(
    (fresh ? fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(e.request))
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});

// Уведомление от робота: { title, body, tag, view }
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Банка желаний', {
    body: d.body || '',
    icon: 'icon-192.png',
    badge: 'badge-96.png',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { view: d.view || 'partner' }
  }));
});

// Нажатие на уведомление: открыть приложение на нужной банке
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const view = (e.notification.data && e.notification.data.view) || 'partner';
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if (c.url.indexOf(self.registration.scope) === 0 && 'focus' in c) { await c.focus(); c.postMessage({ view }); return; }
    }
    await self.clients.openWindow(self.registration.scope + '?view=' + view);
  })());
});
