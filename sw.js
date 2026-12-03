const CACHE_NAME = "three-cat-chat-v57";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./script.js",
  "./manifest.json",
  "./assets/app-icon.svg",
  "./assets/app-icon-180.png",
  "./assets/app-icon-192.png",
  "./assets/app-icon-512.png",
  "./assets/cat-charlie.png",
  "./assets/cat-bailey.png",
  "./assets/cat-lexi.png",
  "./plugins/registry.json",
  "./plugins/manifest.schema.json",
  "./plugins/plugin-creator/manifest.json",
  "./plugins/plugin-creator/index.html",
  "./plugins/plugin-creator/creator.css",
  "./plugins/plugin-creator/creator.js",
  "./plugins/plugin-creator/README.md",
  "./plugins/gemini-hydrogen-rotator/manifest.json",
  "./plugins/gemini-hydrogen-rotator/index.html",
  "./plugins/gemini-hydrogen-rotator/styles.css",
  "./plugins/gemini-hydrogen-rotator/app.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(
        ASSETS.map((asset) => new Request(
          new URL(asset, self.registration.scope),
          { cache: "reload" }
        ))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith("three-cat-chat-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const appUrl = new URL("./index.html", self.registration.scope);
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const appWindow = windows.find((client) => {
      const clientUrl = new URL(client.url);
      return clientUrl.origin === appUrl.origin && clientUrl.pathname === appUrl.pathname;
    });
    if (appWindow) {
      await appWindow.focus();
      return;
    }
    await self.clients.openWindow(appUrl.href);
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;

  if (requestUrl.pathname.includes("/plugins/")) {
    event.respondWith(networkFirst(event.request));
    return;
  }

  event.respondWith(cacheFirst(event.request));
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const freshRequest = new Request(request, { cache: "no-store" });
    const response = await fetch(freshRequest);
    if (response && response.ok && response.type === "basic") {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
}
