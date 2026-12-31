// Service worker Mandi Sungai — cukup untuk installable PWA dan buka
// laju, tapi TIDAK akan perangkap pemain pada build lama:
//
// - Navigasi (index.html): network-first. Ada internet = sentiasa build
//   terbaru dari GitHub Pages. Cache hanya fallback bila offline.
// - Aset ber-hash dalam assets/: cache-first (nama fail bertukar setiap
//   build, jadi takkan basi).
// - Fail lain (manifest, ikon): stale-while-revalidate.
// - Cache lama dibuang masa activate; SW baru terus ambil alih
//   (skipWaiting + clients.claim).
//
// Naikkan nombor versi cache bila strategi cache berubah.

const CACHE = "mandi-sungai-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Jangan sentuh permintaan range (media) — biar browser urus sendiri.
  if (request.headers.has("range")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          const cache = await caches.open(CACHE);
          cache.put("./index.html", fresh.clone());
          return fresh;
        } catch {
          const cache = await caches.open(CACHE);
          const cached =
            (await cache.match("./index.html")) ||
            (await cache.match(request, { ignoreSearch: true }));
          if (cached) return cached;
          throw new Error("Offline dan tiada cache Mandi Sungai lagi.");
        }
      })(),
    );
    return;
  }

  if (url.pathname.includes("/assets/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((fresh) => {
          if (fresh.ok) cache.put(request, fresh.clone());
          return fresh;
        })
        .catch(() => cached);
      return cached || network;
    })(),
  );
});
