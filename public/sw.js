const CACHE_NAME = "weight-tracker-static-v1";
const APP_SHELL = [
	"/offline.html",
	"/manifest.webmanifest",
	"/favicon.svg",
	"/apple-touch-icon.png",
	"/icon-192.png",
	"/icon-512.png",
	"/icon-maskable-512.png",
];

/**
 * Decides whether a URL may be stored in the service worker cache. Only
 * same-origin static assets qualify; API routes, server functions, signed
 * photo URLs, and user photo paths are never cached.
 *
 * @param rawUrl - Absolute URL to inspect.
 * @param baseOrigin - App origin, injectable for tests.
 * @returns True when the request is safe to cache.
 */
export function isCacheable(rawUrl, baseOrigin = self.location.origin) {
	let url;
	try {
		url = new URL(rawUrl, baseOrigin);
	} catch {
		return false;
	}
	if (url.origin !== baseOrigin) return false;
	if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
		return false;
	}
	if (
		url.pathname === "/_serverFn" ||
		url.pathname.startsWith("/_serverFn/")
	) {
		return false;
	}
	if (url.pathname.includes("/users/")) return false;
	if (url.search.toLowerCase().includes("x-amz-")) return false;
	return true;
}

self.addEventListener("install", (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE_NAME);
			await cache.addAll(APP_SHELL);
			await self.skipWaiting();
		})(),
	);
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		(async () => {
			const keys = await caches.keys();
			await Promise.all(
				keys
					.filter((key) => key !== CACHE_NAME)
					.map((key) => caches.delete(key)),
			);
			await self.clients.claim();
		})(),
	);
});

self.addEventListener("fetch", (event) => {
	const { request } = event;
	if (request.method !== "GET") return;

	if (request.mode === "navigate") {
		event.respondWith(
			fetch(request).catch(async () => {
				const cache = await caches.open(CACHE_NAME);
				const offline = await cache.match("/offline.html");
				return (
					offline ??
					new Response("Offline", {
						status: 503,
						headers: { "Content-Type": "text/plain; charset=utf-8" },
					})
				);
			}),
		);
		return;
	}

	if (!isCacheable(request.url)) return;

	event.respondWith(
		(async () => {
			const cache = await caches.open(CACHE_NAME);
			const cached = await cache.match(request);
			if (cached) return cached;

			const response = await fetch(request);
			if (response.ok && response.type === "basic") {
				await cache.put(request, response.clone());
			}
			return response;
		})(),
	);
});
