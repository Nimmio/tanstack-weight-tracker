import { describe, expect, it } from "vitest";
import { isCacheable } from "../../public/sw.js";

const origin = "https://tracker.example.com";

describe("isCacheable", () => {
	it("allows same-origin app shell and static assets", () => {
		expect(isCacheable(`${origin}/assets/index-123.js`, origin)).toBe(true);
		expect(isCacheable(`${origin}/icon-192.png`, origin)).toBe(true);
		expect(isCacheable(`${origin}/offline.html`, origin)).toBe(true);
	});

	it("rejects API and server-function requests", () => {
		expect(isCacheable(`${origin}/api/weights`, origin)).toBe(false);
		expect(isCacheable(`${origin}/api/auth/session`, origin)).toBe(false);
		expect(isCacheable(`${origin}/_serverFn/abc`, origin)).toBe(false);
	});

	it("rejects signed photo URLs and other origins", () => {
		expect(
			isCacheable(
				`${origin}/bucket/users/user-a/photos/p.jpg?X-Amz-Signature=abc`,
				origin,
			),
		).toBe(false);
		expect(
			isCacheable(
				"https://s3.example.com/bucket/users/user-a/photos/p.jpg?X-Amz-Signature=abc",
				origin,
			),
		).toBe(false);
		expect(isCacheable(`${origin}/users/user-a/photos/p.jpg`, origin)).toBe(
			false,
		);
		expect(isCacheable("https://other.example.com/icon-192.png", origin)).toBe(
			false,
		);
	});
});
