/* Vachari Service Worker: macht die App offline nutzbar.
 * Bei jedem Update die Versionsnummer unten erhöhen (und APP_VERSION in js/app.js), damit das Handy die neuen Dateien holt. */
const CACHE = "vachari-v1.0.3";
const FILES = [
  "./", "index.html", "manifest.webmanifest", "css/app.css",
  "js/i18n.js", "js/store.js", "js/watch.js", "js/app.js",
  "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png",
];
// cache: "reload" umgeht den Zwischenspeicher von GitHub, damit Updates sofort ankommen
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Erst Netz (immer frisch), bei Offline aus dem Cache. Fremde Adressen (Google, Aurena-Bilder) nicht anfassen.
self.addEventListener("fetch", e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (url.search) return;   // z. B. die Update-Prüfung (…?update-check=…): direkt ans Netz, nichts speichern
  e.respondWith(
    fetch(req, { cache: "no-cache" }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then(hit => hit || (req.mode === "navigate" ? caches.match("index.html") : undefined)))
  );
});
