const CACHE_NAME = "caesar-command-v2";

const FILES_TO_CACHE = [
  "./",
  "./index.html",
  "./ai.html",
  "./legion.html",
  "./discover.html",
  "./academy.html",
  "./projects.html",
  "./manifest.json"
];

// Install and cache the main website pages
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(FILES_TO_CACHE);
    })
  );

  self.skipWaiting();
});

// Remove old caches
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    )
  );

  self.clients.claim();
});

// Handle network requests
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  // Keep CAESAR AI API requests online
  if (url.pathname.startsWith("/api/")) {
    return;
  }

  // Only handle GET requests
  if (request.method !== "GET") {
    return;
  }

  // Ignore requests from other websites
  if (url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then(response => {
        return response;
      })
      .catch(async () => {
        const cachedResponse = await caches.match(request);

        if (cachedResponse) {
          return cachedResponse;
        }

        // Offline fallback for website navigation
        if (request.mode === "navigate") {
          return caches.match("./index.html");
        }

        return new Response("You are offline.", {
          status: 503,
          statusText: "Service Unavailable",
          headers: {
            "Content-Type": "text/plain"
          }
        });
      })
  );
});
