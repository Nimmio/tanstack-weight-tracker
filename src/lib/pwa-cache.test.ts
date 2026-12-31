import { describe, expect, it } from "vitest";
import { getCacheStrategy, isCacheable } from "../../public/sw.js";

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
