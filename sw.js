const CACHE_NAME = "caesar-command-v3";

const FILES_TO_CACHE = [
"./",
"./index.html",
"./ai.html",
"./legion.html",
"./discover.html",
"./academy.html",
"./projects.html",
"./blueprint.html",
"./manifest.json"
];

// Install and cache the main website files
self.addEventListener("install", (event) => {
event.waitUntil(
caches.open(CACHE_NAME)
.then((cache) => cache.addAll(FILES_TO_CACHE))
.then(() => self.skipWaiting())
);
});

// Remove older caches
self.addEventListener("activate", (event) => {
event.waitUntil(
caches.keys().then((cacheNames) =>
Promise.all(
cacheNames
.filter((name) => name !== CACHE_NAME)
.map((name) => caches.delete(name))
)
).then(() => self.clients.claim())
);
});

// Handle website requests
self.addEventListener("fetch", (event) => {
const request = event.request;

if (request.method !== "GET") return;

const url = new URL(request.url);

// Do not intercept external websites
if (url.origin !== self.location.origin) return;

// API requests require an internet connection
if (url.pathname.startsWith("/api/")) {
event.respondWith(
fetch(request).catch(() =>
new Response(
JSON.stringify({
error: "You are offline. Connect to the internet and try again."
}),
{
status: 503,
headers: {
"Content-Type": "application/json"
}
}
)
)
);
return;
}

// Navigation: try network first, then cached page
if (request.mode === "navigate") {
event.respondWith(
fetch(request)
.then((response) => {
if (response && response.ok) {
const copy = response.clone();

        caches.open(CACHE_NAME).then((cache) => {
          cache.put(request, copy);
        });
      }

      return response;
    })
    .catch(async () => {
      const cachedPage = await caches.match(request);

      if (cachedPage) return cachedPage;

      return caches.match("./index.html");
    })
);

return;

}

// Other files: cache first, then network
event.respondWith(
caches.match(request).then((cachedResponse) => {
if (cachedResponse) return cachedResponse;

  return fetch(request).then((response) => {
    if (response && response.ok) {
      const copy = response.clone();

      caches.open(CACHE_NAME).then((cache) => {
        cache.put(request, copy);
      });
    }

    return response;
  });
})

);
});
