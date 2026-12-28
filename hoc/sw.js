/* Lưu app để học offline. Lấy bản mới từ mạng trước, mất mạng mới dùng bản đã lưu. */
var CACHE = 'hoc-theo-mon-v33';
var FILES = ['./', './index.html', './style.css', './app.js', './data/index.js', './data/dn-kit.js', './manifest.webmanifest', './icon.svg'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('hoc-theo-mon') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(function (res) {
    if (res && res.ok && new URL(e.request.url).origin === location.origin) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
    return res;
  }).catch(function () { return caches.match(e.request); }));
});
/* ⏰ Nhắc học: bấm thông báo thì mở app; Chrome Android (đã cài app) thỉnh thoảng đánh thức để nhắc nếu đã qua giờ học mà hôm nay chưa học. Cấu hình do app ghi vào cache 'hoc-nhac'. */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) if ('focus' in cs[i]) return cs[i].focus();
    return self.clients.openWindow(url);
  }));
});
self.addEventListener('periodicsync', function (e) {
  if (e.tag !== 'nhac-hoc') return;
  e.waitUntil(caches.open('hoc-nhac').then(function (c) { return c.match('./nhac-cfg.json'); }).then(function (r) { return r ? r.json() : null; }).then(function (d) {
    if (!d || !d.c || !d.c.notify) return;
    var now = new Date(), p2 = function (n) { return ('0' + n).slice(-2); }, today = now.getFullYear() + '-' + p2(now.getMonth() + 1) + '-' + p2(now.getDate());
    var code = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][now.getDay()], mins = now.getHours() * 60 + now.getMinutes();
    if (d.c.days.indexOf(code) < 0 || (d.c.skip && d.studied === today) || d.fired === today) return;
    var due = d.c.times.some(function (t) { var a = t.split(':'); var m = +a[0] * 60 + +a[1]; return mins >= m && mins - m < 180; });
    if (!due) return;
    d.fired = today;
    return caches.open('hoc-nhac').then(function (c) { return c.put('./nhac-cfg.json', new Response(JSON.stringify(d), { headers: { 'Content-Type': 'application/json' } })); })
      .then(function () { return self.registration.showNotification('📚 Học theo môn', { body: d.c.msg, icon: 'icon.svg', tag: 'nhac-hoc', renotify: true, requireInteraction: true, vibrate: [400, 200, 400, 200, 400], data: { url: d.url } }); });
  }));
});
