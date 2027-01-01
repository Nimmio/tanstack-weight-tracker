import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "./errors";

const mocks = vi.hoisted(() => ({
	env: {
		NODE_ENV: "test" as string | undefined,
		TRUSTED_PROXY_HEADER: undefined as string | undefined,
	},
	consumeRateLimit: vi.fn(),
}));

vi.mock("#/env", () => ({ env: mocks.env }));
vi.mock("./rate-limit", () => ({
	consumeRateLimit: mocks.consumeRateLimit,
}));

import {
	assertRateLimit,
	clientIpFromHeaders,
	ipRateLimitKey,
	isProduction,
	productionLimit,
} from "./limits";

describe("production limits", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.env.NODE_ENV = "test";
		mocks.env.TRUSTED_PROXY_HEADER = undefined;
	});

	it("uses the production maximum only in production", () => {
		mocks.env.NODE_ENV = "production";
		expect(isProduction()).toBe(true);
		expect(productionLimit(5)).toBe(5);

		mocks.env.NODE_ENV = "test";
		expect(isProduction()).toBe(false);
		expect(productionLimit(5)).toBe(1000);
		expect(productionLimit(60, 10_000)).toBe(10_000);
	});
});

describe("assertRateLimit", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.consumeRateLimit.mockResolvedValue(true);
	});

	it("passes arguments through and resolves when allowed", async () => {
		await assertRateLimit("key", 60, 5, "Slow down");

		expect(mocks.consumeRateLimit).toHaveBeenCalledWith("key", 60, 5);
	});

	it("throws a safe TOO_MANY_REQUESTS error when the limit is reached", async () => {
		mocks.consumeRateLimit.mockResolvedValue(false);

		await expect(
			assertRateLimit("key", 60, 5, "Slow down"),
		).rejects.toMatchObject({
			name: "AppError",
			code: "TOO_MANY_REQUESTS",
			message: "Slow down",
		});
		await expect(assertRateLimit("key", 60, 5)).rejects.toBeInstanceOf(
			AppError,
		);
	});
});

describe("clientIpFromHeaders", () => {
	it("uses one coarse bucket unless a trusted proxy header is configured", () => {
		const headers = new Headers({ "x-forwarded-for": "203.0.113.9" });

		expect(clientIpFromHeaders(headers)).toBe("unknown");
	});

	it("reads the first address from the configured proxy header", () => {
		mocks.env.TRUSTED_PROXY_HEADER = "x-forwarded-for";

		expect(
			clientIpFromHeaders(
				new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }),
			),
		).toBe("203.0.113.9");
		expect(clientIpFromHeaders(new Headers())).toBe("unknown");
	});
});

describe("ipRateLimitKey", () => {
	it("builds a scoped bucket for a known IP", () => {
		expect(ipRateLimitKey("confirm-email", "203.0.113.9")).toBe(
			"confirm-email-ip:203.0.113.9",
		);
	});

	it("skips the bucket when the client IP is unknown or empty", () => {
		expect(ipRateLimitKey("confirm-email", "unknown")).toBeNull();
		expect(ipRateLimitKey("confirm-email", "")).toBeNull();
	});
});
