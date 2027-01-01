// The cache name is intentionally not versioned by hand. Hashed build assets
// under /assets/ are content-addressed, and every worker update activates
// immediately (skipWaiting + clients.claim) and removes old cache buckets.
//
// Keeping one cache name also protects tabs that were open before a deploy:
// their lazy-loaded hashed chunks live in this same cache and are not dropped
// by the old-cache cleanup in `activate`. If an uncached old chunk was removed
// from the server, its fetch fails with 404 and we return that response (or a
// plain-text 503 when offline) instead of the offline HTML page, so a dynamic
// import fails cleanly rather than with an HTML-as-JavaScript MIME error.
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

/**
 * Stores a response in the cache without letting a storage failure (quota,
 * closed cache, private mode) break the network response returned to the page.
 *
 * @param cache - Target cache, when opening it succeeded.
 * @param request - Request key.
 * @param response - Network response to clone before caching.
 */
async function cachePutSafely(cache, request, response) {
	if (!cache) return;
	try {
		await cache.put(request, response.clone());
	} catch (error) {
		console.warn("[sw] Cache write failed", error);
	}
}

/**
 * Returns a plain-text 503 for an uncached asset when the network is down.
 * Never return the offline HTML document for a script/style/image request:
 * that would turn a load failure into a confusing MIME/syntax error.
 *
 * @returns A minimal empty 503 response.
 */
function offlineAssetResponse() {
	return new Response("", {
		status: 503,
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
}

/**
 * Pre-caches the app shell one entry at a time. Individual failures (one 404
 * or flaky request) must not abort the whole install like `addAll` would.
 *
 * @param cache - Opened cache bucket.
 * @returns Settled results for every shell path.
 */
export async function cacheAppShell(cache) {
	return Promise.allSettled(APP_SHELL.map((path) => cache.add(path)));
}

/**
 * Cache-first handler with fetch and cache-write failures contained.
 *
 * @param request - Cacheable GET request.
 * @returns The cached or network response, or a 503 offline fallback.
 */
export async function cacheFirst(request) {
	let cache;
	try {
		cache = await caches.open(CACHE_NAME);
		const cached = await cache.match(request);
		if (cached) return cached;
	} catch (error) {
		console.warn("[sw] Cache read failed", error);
	}

	let response;
	try {
		response = await fetch(request);
	} catch {
		return offlineAssetResponse();
	}
	if (response.ok && response.type === "basic") {
		await cachePutSafely(cache, request, response);
	}
	return response;
}

/**
 * Network-first handler with cache fallback and contained storage failures.
 *
 * @param request - Network-first GET request.
 * @returns The network response, cached copy, or offline fallback.
 */
export async function networkFirst(request) {
	let cache;
	try {
		cache = await caches.open(CACHE_NAME);
	} catch (error) {
		console.warn("[sw] Cache open failed", error);
	}

	let response;
	try {
		response = await fetch(request);
	} catch {
		if (cache) {
			try {
				const cached = await cache.match(request);
				if (cached) return cached;
			} catch (error) {
				console.warn("[sw] Cache read failed", error);
			}
		}
		return offlineFallback();
	}
	if (response.ok && response.type === "basic") {
		await cachePutSafely(cache, request, response);
	}
	return response;
}

/**
 * Returns the cached offline page, falling back to a plain-text 503 so a
 * cache failure still yields a Response.
 *
 * @returns A response suitable for an offline navigation.
 */
async function offlineFallback() {
	try {
		const cache = await caches.open(CACHE_NAME);
		const offline = await cache.match("/offline.html");
		if (offline) return offline;
	} catch (error) {
		console.warn("[sw] Offline fallback failed", error);
	}
	return new Response("Offline", {
		status: 503,
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
}

self.addEventListener("install", (event) => {
	event.waitUntil(
		(async () => {
			try {
				const cache = await caches.open(CACHE_NAME);
				await cacheAppShell(cache);
			} catch (error) {
				console.warn("[sw] Failed to precache app shell", error);
			}
			// Activate the new worker immediately so updated routing and security
			// fixes take effect without waiting for every tab to close.
			await self.skipWaiting();
		})(),
	);
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		(async () => {
			try {
				const keys = await caches.keys();
				await Promise.all(
					keys
						.filter((key) => key !== CACHE_NAME)
						.map((key) => caches.delete(key)),
				);
			} catch (error) {
				console.warn("[sw] Failed to clean old caches", error);
			}
			// Claim open tabs so they are controlled by this worker right away.
			// The current cache bucket is kept, preserving hashed chunks an old
			// tab may still need for lazy imports.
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
		event.respondWith(fetch(request).catch(async () => offlineFallback()));
		return;
	}

	const strategy = getCacheStrategy(request.url);
	if (strategy === "network-only") return;
	if (strategy === "network-first") {
		event.respondWith(
			networkFirst(request).catch(async () => offlineFallback()),
		);
		return;
	}
	event.respondWith(
		cacheFirst(request).catch(async () => offlineAssetResponse()),
	);
});
