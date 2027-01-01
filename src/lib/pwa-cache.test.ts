import { afterEach, describe, expect, it, vi } from "vitest";
import {
	cacheAppShell,
	cacheFirst,
	getCacheStrategy,
	isCacheable,
	networkFirst,
} from "../../public/sw.js";

const origin = "https://tracker.example.com";

describe("getCacheStrategy", () => {
	it("caches content-hashed assets and icons cache-first", () => {
		expect(getCacheStrategy(`${origin}/assets/index-123.js`, origin)).toBe(
			"cache-first",
		);
		expect(
			getCacheStrategy(`${origin}/assets/nested/chunk-abc.css`, origin),
		).toBe("cache-first");
		expect(getCacheStrategy(`${origin}/favicon.svg`, origin)).toBe(
			"cache-first",
		);
		expect(getCacheStrategy(`${origin}/icon-192.png`, origin)).toBe(
			"cache-first",
		);
		expect(getCacheStrategy(`${origin}/icon-maskable-512.png`, origin)).toBe(
			"cache-first",
		);
	});

	it("revalidates the manifest and offline page network-first", () => {
		expect(getCacheStrategy(`${origin}/manifest.webmanifest`, origin)).toBe(
			"network-first",
		);
		expect(getCacheStrategy(`${origin}/offline.html`, origin)).toBe(
			"network-first",
		);
	});

	it("keeps the service worker, HTML and unknown paths network-only", () => {
		expect(getCacheStrategy(`${origin}/sw.js`, origin)).toBe("network-only");
		expect(getCacheStrategy(`${origin}/`, origin)).toBe("network-only");
		expect(getCacheStrategy(`${origin}/history`, origin)).toBe("network-only");
		expect(getCacheStrategy(`${origin}/random.json`, origin)).toBe(
			"network-only",
		);
	});

	it("rejects API and server-function requests", () => {
		expect(getCacheStrategy(`${origin}/api/weights`, origin)).toBe(
			"network-only",
		);
		expect(getCacheStrategy(`${origin}/api/auth/session`, origin)).toBe(
			"network-only",
		);
		expect(getCacheStrategy(`${origin}/_serverFn/abc`, origin)).toBe(
			"network-only",
		);
	});

	it("rejects signed photo URLs and other origins", () => {
		expect(
			getCacheStrategy(
				`${origin}/bucket/users/user-a/photos/p.jpg?X-Amz-Signature=abc`,
				origin,
			),
		).toBe("network-only");
		expect(
			getCacheStrategy(
				"https://s3.example.com/bucket/users/user-a/photos/p.jpg?X-Amz-Signature=abc",
				origin,
			),
		).toBe("network-only");
		expect(
			getCacheStrategy(`${origin}/users/user-a/photos/p.jpg`, origin),
		).toBe("network-only");
		expect(
			getCacheStrategy("https://other.example.com/assets/app.js", origin),
		).toBe("network-only");
		expect(getCacheStrategy("not a url", origin)).toBe("network-only");
	});
});

describe("isCacheable", () => {
	it("allows only cacheable static assets", () => {
		expect(isCacheable(`${origin}/assets/index-123.js`, origin)).toBe(true);
		expect(isCacheable(`${origin}/icon-192.png`, origin)).toBe(true);
		expect(isCacheable(`${origin}/offline.html`, origin)).toBe(true);
		expect(isCacheable(`${origin}/manifest.webmanifest`, origin)).toBe(true);
	});

	it("rejects dynamic and private requests", () => {
		expect(isCacheable(`${origin}/sw.js`, origin)).toBe(false);
		expect(isCacheable(`${origin}/api/weights`, origin)).toBe(false);
		expect(isCacheable(`${origin}/_serverFn/abc`, origin)).toBe(false);
		expect(isCacheable(`${origin}/users/user-a/photos/p.jpg`, origin)).toBe(
			false,
		);
	});
});

function request(url = `${origin}/assets/chunk.js`): Request {
	return { url, method: "GET" } as unknown as Request;
}

function fakeCache(overrides: Record<string, unknown> = {}) {
	return {
		add: vi.fn().mockResolvedValue(undefined),
		put: vi.fn().mockResolvedValue(undefined),
		match: vi.fn().mockResolvedValue(undefined),
		...overrides,
	};
}

describe("service worker caching helpers", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("pre-caches app shell entries individually so one failure does not abort install", async () => {
		const cache = fakeCache({
			add: vi.fn((path: string) =>
				path === "/offline.html"
					? Promise.reject(new Error("offline page failed"))
					: Promise.resolve(),
			),
		});

		const results = await cacheAppShell(cache);

		expect(cache.add).toHaveBeenCalledTimes(7);
		expect(results).toHaveLength(7);
		expect(
			results.filter((result) => result.status === "rejected"),
		).toHaveLength(1);
	});

	it("returns the network response even when writing to the cache fails", async () => {
		const response = {
			ok: true,
			type: "basic",
			clone: () => response,
		};
		const cache = fakeCache({
			put: vi.fn().mockRejectedValue(new Error("quota exceeded")),
		});
		vi.stubGlobal("caches", {
			open: vi.fn().mockResolvedValue(cache),
		});
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
		vi.spyOn(console, "warn").mockImplementation(() => {});

		const result = await cacheFirst(request());

		expect(result).toBe(response);
		expect(cache.put).toHaveBeenCalledOnce();
	});

	it("returns a plain-text 503 fallback when an uncached asset fetch fails", async () => {
		const cache = fakeCache();
		vi.stubGlobal("caches", {
			open: vi.fn().mockResolvedValue(cache),
		});
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

		const result = await cacheFirst(request());

		expect(result.status).toBe(503);
		expect(result.headers.get("Content-Type")).toContain("text/plain");
	});

	it("still serves a network response when the cache cannot be opened", async () => {
		const response = {
			ok: true,
			type: "basic",
			clone: () => response,
		};
		vi.stubGlobal("caches", {
			open: vi.fn().mockRejectedValue(new Error("cache unavailable")),
		});
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
		vi.spyOn(console, "warn").mockImplementation(() => {});

		expect(await cacheFirst(request())).toBe(response);
	});

	it("falls back to the cached copy or offline page when network-first fails", async () => {
		const cached = new Response("cached", { status: 200 });
		const cache = fakeCache({
			match: vi.fn(async (key: unknown) => {
				if (key === "/offline.html") return undefined;
				return cached;
			}),
		});
		vi.stubGlobal("caches", {
			open: vi.fn().mockResolvedValue(cache),
		});
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

		expect(await networkFirst(request())).toBe(cached);

		cache.match.mockResolvedValue(undefined);
		const offline = await networkFirst(request());
		expect(offline.status).toBe(503);
		expect(await offline.text()).toBe("Offline");
	});
});
