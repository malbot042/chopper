// Service worker: guarda el juego en caché para poder jugar sin conexión.
// Cada versión (VERSION) es una caché completa y coherente: al instalarse descarga todos los ficheros de la
// red, sin pasar por la caché HTTP del navegador (cache: 'reload'), y luego no se toca. Responde desde ella
// y, lo que no tenga, de la red sin guardarlo. Así nunca se mezclan ficheros de dos versiones (p. ej. un
// weapons.js viejo con un targets.js nuevo). Una versión nueva se activa sola y se ve en la siguiente
// visita. VERSION y FILES los pone tools/sw-version.mjs en cada commit.
// → spec.md §19 Sin conexión e instalación
const VERSION = 'apache-a10-6ff2b056ee';
const FILES = [
  './',
  'index.html',
  'favicon.ico',
  'icons/icon.svg',
  'icons/apple-touch-icon.png',
  'main.css',
  'vendor/three.min.js',
  'js/boot.js',
  'js/core.js',
  'js/release.js',
  'js/i18n.js',
  'js/missions.js',
  'js/terrain.js',
  'js/routes.js',
  'js/aircraft.js',
  'js/armor.js',
  'js/tads.js',
  'js/input.js',
  'js/flight.js',
  'js/mech.js',
  'js/fx.js',
  'js/radio.js',
  'js/targets.js',
  'js/enemies.js',
  'js/fighters.js',
  'js/secondary.js',
  'js/carrier.js',
  'js/blackhawk.js',
  'js/events.js',
  'js/tactics.js',
  'js/freeflight.js',
  'js/civilians.js',
  'js/weapons.js',
  'js/basedefense.js',
  'js/landing.js',
  'js/outposts.js',
  'js/ferry.js',
  'js/wingman.js',
  'js/support.js',
  'js/cmdkeys.js',
  'js/command.js',
  'js/camera.js',
  'js/hud.js',
  'js/cockpit.js',
  'js/sensors.js',
  'js/daylight.js',
  'js/weather.js',
  'js/menus.js',
  'js/objectives.js',
  'js/flir.js',
  'js/mapwin.js',
  'js/airhud.js',
  'js/loop.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches
      .open(VERSION)
      .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches
      .open(VERSION)
      .then(cache => cache.match(req, { ignoreSearch: true }))
      .then(cached => cached || fetch(req)),
  );
});
