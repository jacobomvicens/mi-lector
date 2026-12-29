// Permite abrir el lector sin conexión. Sube VERSION en cada cambio publicado.
const VERSION = "lector-2";
const BASE = ["./", "index.html", "app.js", "epub.js", "pack.js", "lib/jszip.min.js", "manifest.webmanifest", "iconos/icono-180.png", "iconos/icono-192.png", "iconos/icono-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(BASE.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== "letras").map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET") return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.host)) return e.respondWith(caches.open("letras").then(async c => await c.match(e.request) || fetch(e.request).then(r => { c.put(e.request, r.clone()); return r; })));
  if (u.origin === location.origin) e.respondWith(caches.open(VERSION).then(async c => await c.match(e.request, { ignoreSearch: true }) || fetch(e.request)));
});
