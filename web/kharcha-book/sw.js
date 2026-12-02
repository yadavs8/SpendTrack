// Caches the app shell so it opens offline. Supabase calls are never cached.
// Network first, revalidating with the server (no browser HTTP-cache shortcut), so a new deploy is what
// opens next time -- on the main app and on installed trip apps alike, with nothing to reinstall.
var CACHE = 'kharcha-shell-v164';
var SHELL = ['./', './index.html', './styles.css?v=164', './modern.css?v=164', './glow.css?v=164', './wings.js?v=164', './modern.js?v=164', './pull.js?v=164', './insights.js?v=164', './card.js?v=164', './trips-home.js?v=164', './autopilot.js?v=164', './radar.js?v=164', './tax.js?v=164', './walletprompt.js?v=164', './kitchen.js?v=164', './safety.js?v=164', './smart.js?v=164', './phone.js?v=164', './ledger-logic.js?v=164', './app.js?v=164', './config.js?v=164', './manifest.webmanifest', './icon-192.png?v=164', './logo-mark.png?v=164', './icon-512.png?v=164', './trip.html', './trip.js?v=164'];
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
