// Caches the app shell so it opens offline. Supabase calls are never cached.
// Network first, revalidating with the server (no browser HTTP-cache shortcut), so a new deploy is what
// opens next time -- on the main app and on installed trip apps alike, with nothing to reinstall.
var CACHE = 'kharcha-shell-v171';
var SHELL = ['./', './index.html', './styles.css?v=171', './modern.css?v=171', './glow.css?v=171', './wings.js?v=171', './modern.js?v=171', './pull.js?v=171', './insights.js?v=171', './card.js?v=171', './trips-home.js?v=171', './autopilot.js?v=171', './radar.js?v=171', './tax.js?v=171', './walletprompt.js?v=171', './kitchen.js?v=171', './safety.js?v=171', './smart.js?v=171', './phone.js?v=171', './ledger-logic.js?v=171', './app.js?v=171', './config.js?v=171', './manifest.webmanifest', './icon-192.png?v=171', './logo-mark.png?v=171', './icon-512.png?v=171', './trip.html', './trip.js?v=171'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(function (res) {
    if (res && res.status === 200) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (r) {
      if (r) return r;
      // Offline: a trip link (trip.html?t=...) opens the cached trip page, anything else the main app.
      if (req.mode === 'navigate' && /\/trip\.html$/.test(new URL(req.url).pathname)) {
        return caches.match('./trip.html', { ignoreSearch: true });
      }
      return caches.match('./index.html');
    });
  }));
});
