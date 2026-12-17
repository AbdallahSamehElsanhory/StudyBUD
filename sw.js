// STUDYBUD service worker: cache-first app shell, network-first (cache fallback) for provider APIs.
const VERSION = 'studybud-v2';
const SHELL = [
 "./assets/fonts/Amiri-Bold.ttf",
 "./assets/fonts/Amiri-Regular.ttf",
 "./assets/fonts/NationalPark-Variable.ttf",
 "./assets/fonts/OFL-Amiri.txt",
 "./assets/fonts/OFL-NationalPark.txt",
 "./assets/icons/icon-192.png",
 "./assets/icons/icon-512.png",
 "./assets/icons/icon.svg",
 "./css/base.css",
 "./css/components.css",
 "./css/layout.css",
 "./css/responsive.css",
 "./css/themes.css",
 "./css/variables.css",
 "./data/adhkar-ar.json",
 "./data/adhkar-en.json",
 "./data/islamic-reminders-ar.json",
 "./data/islamic-reminders-en.json",
 "./data/motivational-ar.json",
 "./data/motivational-en.json",
 "./index.html",
 "./js/adhkar.js",
 "./js/alarms.js",
 "./js/analytics.js",
 "./js/app-helpers.js",
 "./js/app.js",
 "./js/clock.js",
 "./js/content-database.js",
 "./js/database.js",
 "./js/events.js",
 "./js/fasting.js",
 "./js/hijri-calendar.js",
 "./js/icons.js",
 "./js/local-calc.js",
 "./js/net.js",
 "./js/notifications.js",
 "./js/pomodoro.js",
 "./js/prayer-times.js",
 "./js/quran.js",
 "./js/router.js",
 "./js/scheduler.js",
 "./js/settings.js",
 "./js/sound.js",
 "./js/stopwatch.js",
 "./js/storage.js",
 "./js/study-planner.js",
 "./js/ticker.js",
 "./js/timer.js",
 "./js/translations.js",
 "./js/tz.js",
 "./js/ui.js",
 "./js/utils.js",
 "./js/views/calendar.js",
 "./js/views/clock-tools.js",
 "./js/views/dashboard.js",
 "./js/views/fasting.js",
 "./js/views/focus.js",
 "./js/views/prayer.js",
 "./js/views/quran.js",
 "./js/views/reminders.js",
 "./js/views/settings.js",
 "./js/views/study.js",
 "./js/weather.js",
 "./manifest.json"
];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('studybud-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) { // provider APIs: network first; the app itself handles caching of API data in IndexedDB
    e.respondWith(fetch(req).catch(() => caches.match(req).then((r) => r || new Response('', { status: 504 })))); return; }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return res; }).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('./')))); });
