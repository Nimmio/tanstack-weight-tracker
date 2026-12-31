// The cache name is intentionally not versioned by hand. Hashed build assets
// under /assets/ are content-addressed, and every worker update activates
// immediately (skipWaiting + clients.claim) and removes old cache buckets.
const CACHE_NAME = "weight-tracker-static";
const IMMUTABLE_PREFIX = "/assets/";
const ICON_PATHS = [
	"/favicon.svg",
	"/apple-touch-icon.png",
	"/icon-192.png",
	"/icon-512.png",
	"/icon-maskable-512.png",
];
const ICON_PATH_SET = new Set(ICON_PATHS);
const NETWORK_FIRST_PATHS = new Set(["/manifest.webmanifest", "/offline.html"]);
const APP_SHELL = ["/offline.html", "/manifest.webmanifest", ...ICON_PATHS];

/**
 * Chooses a caching strategy for a same-origin GET request.
 *
 * Only content-hashed build assets and icons are cache-first. The manifest and
 * offline page revalidate over the network with a cache fallback. Everything
 * else (HTML navigations, `/sw.js`, API/server functions, signed photo URLs and
 * user photo paths) stays network-only so private data is never stored.
 *
 * @param rawUrl - Absolute URL to inspect.
 * @param baseOrigin - App origin, injectable for tests.
 * @returns `"cache-first"`, `"network-first"`, or `"network-only"`.
 */
export function getCacheStrategy(rawUrl, baseOrigin = self.location.origin) {
	let url;
	try {
		url = new URL(rawUrl, baseOrigin);
	} catch {
		return "network-only";
	}
	if (url.origin !== baseOrigin) return "network-only";
	const { pathname } = url;
	if (pathname === "/sw.js") return "network-only";
	if (pathname === "/api" || pathname.startsWith("/api/")) {
		return "network-only";
	}
	if (pathname === "/_serverFn" || pathname.startsWith("/_serverFn/")) {
		return "network-only";
	}
	if (pathname.includes("/users/")) return "network-only";
	if (url.search.toLowerCase().includes("x-amz-")) return "network-only";
	if (pathname.startsWith(IMMUTABLE_PREFIX)) return "cache-first";
	if (ICON_PATH_SET.has(pathname)) return "cache-first";
	if (NETWORK_FIRST_PATHS.has(pathname)) return "network-first";
	return "network-only";
}

/**
 * Decides whether a URL may be stored in the service worker cache.
 *
 * @param rawUrl - Absolute URL to inspect.
 * @param baseOrigin - App origin, injectable for tests.
 * @returns True when the URL uses a caching strategy.
 */
export function isCacheable(rawUrl, baseOrigin = self.location.origin) {
	return getCacheStrategy(rawUrl, baseOrigin) !== "network-only";
}

async function cacheFirst(request) {
	const cache = await caches.open(CACHE_NAME);
	const cached = await cache.match(request);
	if (cached) return cached;

	const response = await fetch(request);
	if (response.ok && response.type === "basic") {
		await cache.put(request, response.clone());
	}
	return response;
}

async function networkFirst(request) {
	const cache = await caches.open(CACHE_NAME);
	try {
		const response = await fetch(request);
		if (response.ok && response.type === "basic") {
			await cache.put(request, response.clone());
		}
		return response;
	} catch (error) {
		const cached = await cache.match(request);
		if (cached) return cached;
		throw error;
	}
}

async function offlineFallback() {
	const cache = await caches.open(CACHE_NAME);
	const offline = await cache.match("/offline.html");
	return (
		offline ??
		new Response("Offline", {
			status: 503,
			headers: { "Content-Type": "text/plain; charset=utf-8" },
		})
	);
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
		// Navigations stay network-only (never cached) so signed-in and signed-out
		// users cannot see each other's HTML; offline only shows the fallback page.
		event.respondWith(
			fetch(request).catch(async () => offlineFallback()),
		);
		return;
	}

	const strategy = getCacheStrategy(request.url);
	if (strategy === "network-only") return;
	if (strategy === "network-first") {
		event.respondWith(networkFirst(request));
		return;
	}
	event.respondWith(cacheFirst(request));
});
