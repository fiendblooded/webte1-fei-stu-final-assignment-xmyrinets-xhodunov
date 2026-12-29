// sw.js: service worker (PWA)
// Pri inštalácii uloží všetky súbory hry do cache, takže hra beží aj offline.
// Online sa súbory berú najprv zo siete (zmeny a nové úlohy v JSON sa prejavia hneď)
// a ich kópia sa uloží; bez siete sa použije cache. Pri zmene zoznamu súborov treba zvýšiť VERSION.

const VERSION = 'strike-v3';

const ASSETS = [
  './',
  'index.html',
  'navod.html',
  'manifest.webmanifest',
  'favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
  'css/tokens.css',
  'css/app.css',
  'css/help.css',
  'css/print.css',
  'fonts/archivo-latin.woff2',
  'fonts/archivo-latin-ext.woff2',
  'fonts/jbmono-latin.woff2',
  'fonts/jbmono-latin-ext.woff2',
  'data/puzzles.json',
  'js/main.js',
  'js/help.js',
  'js/i18n.js',
  'js/i18n/sk.js',
  'js/i18n/en.js',
  'js/store.js',
  'js/glyphs.js',
  'js/rules.js',
  'js/puzzles.js',
  'js/board.js',
  'js/drag.js',
  'js/game.js',
  'js/solution-anim.js',
  'js/recorder.js',
  'js/sensors.js',
  'js/ui/dom.js',
  'js/ui/topbar.js',
  'js/ui/home.js',
  'js/ui/play.js',
  'js/ui/art.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Najprv sieť (vždy aktuálne súbory), uloženie kópie do cache; bez siete sa použije cache.
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(VERSION).then(cache => cache.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))
      )
  );
});
