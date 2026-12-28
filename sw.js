// Lets phones install the page as an app. It keeps only this page and its icons for when there is no signal;
// the register itself always comes live from Google, so nothing about children is stored on the phone by this file.
var CACHE = 'polow-v3';
var FILES = ['./', 'index.html', 'alerts.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon.png', 'badge-96.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); })); self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return n !== CACHE; }).map(function (n) { return caches.delete(n); })); }));
  self.clients.claim();
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // the app from Google is never touched
  e.respondWith(fetch(e.request).then(function (r) {
    var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); return r;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }).then(function (r) { return r || caches.match('./'); }); }));
});

// Phone alerts (Version 79). The message is locked for this phone only and says just that something is new.
var GO = ['home', 'rota', 'notices', 'news', 'log'];
self.addEventListener('push', function (e) {
  var m = {};
  try { m = e.data ? e.data.json() : {}; } catch (x) { m = {}; }
  // iPhones take the permission away if a push shows nothing, so there is always something to show.
  e.waitUntil(self.registration.showNotification(String(m.t || 'Polow Altar Servers').slice(0, 60), {
    body: String(m.b || 'There is something new in the app. Tap to look.').slice(0, 200),
    icon: 'icon-192.png', badge: 'badge-96.png', tag: 'polow-' + String(m.tag || 'news'), renotify: true, lang: 'en-GB',
    data: { go: GO.indexOf(m.go) > -1 ? m.go : 'home' }
  }));
});
self.addEventListener('notificationclick', function (e) {
  var go = (e.notification.data || {}).go || 'home';
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    var here = list.filter(function (c) { return c.url.indexOf(self.registration.scope) === 0 && !/install\.html/.test(c.url); })[0];
    if (!here) return self.clients.openWindow('./?open=' + go);
    here.postMessage({ t: 'polow-go', go: go });
    return here.focus();
  }));
});
