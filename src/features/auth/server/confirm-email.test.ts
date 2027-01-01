// @vitest-environment node
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "#/lib/errors";
import { overwriteGetLocale } from "#/paraglide/runtime";

const mocks = vi.hoisted(() => ({
	confirmEmailChange: vi.fn(),
	assertRateLimit: vi.fn(),
	ip: "203.0.113.5",
}));

vi.mock("./account.service", () => ({
	confirmEmailChange: mocks.confirmEmailChange,
}));

vi.mock("#/lib/limits", () => ({
	assertRateLimit: mocks.assertRateLimit,
	clientIpFromHeaders: () => mocks.ip,
	ipRateLimitKey: (scope: string, ip: string) =>
		!ip || ip === "unknown" ? null : `${scope}-ip:${ip}`,
	productionLimit: (prod: number) => prod,
}));

import { handleConfirmEmailGet, handleConfirmEmailPost } from "./confirm-email";

const BASE = "https://tracker.example/api/account/confirm-email";

function sha256(value: string): string {
	return createHash("sha256").update(value).digest("hex");
}

describe("confirm email landing page", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		overwriteGetLocale(() => "en");
		mocks.ip = "203.0.113.5";
		mocks.assertRateLimit.mockResolvedValue(undefined);
		mocks.confirmEmailChange.mockResolvedValue("confirmed");
	});

	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it("renders a POST form on GET, does not confirm, and is not rate limited", async () => {
		const response = await handleConfirmEmailGet(
			new Request(`${BASE}?token=confirm-token`),
		);

		expect(response.status).toBe(200);
		const body = await response.text();
		expect(body).toContain(`<html lang="en">`);
		expect(body).toContain(`<form method="post">`);
		expect(body).toContain(`name="token" value="confirm-token"`);
		expect(body).toContain("Confirm email address");
		expect(mocks.confirmEmailChange).not.toHaveBeenCalled();
		expect(mocks.assertRateLimit).not.toHaveBeenCalled();
	});

	it("escapes the token in the form and rejects a missing token", async () => {
		const token = `"><img src=x onerror=alert(1)>`;
		const withToken = await handleConfirmEmailGet(
			new Request(`${BASE}?token=${encodeURIComponent(token)}`),
		);
		const html = await withToken.text();
		expect(html).not.toContain("<img");
		expect(html).toContain("&quot;&gt;&lt;img");

		const missing = await handleConfirmEmailGet(new Request(BASE));
		expect(missing.status).toBe(400);
		expect(await missing.text()).toContain(
			"This confirmation link is invalid or has expired.",
		);
		expect(mocks.assertRateLimit).not.toHaveBeenCalled();
	});

	it("localizes the page and sets the lang attribute", async () => {
		overwriteGetLocale(() => "de");

		const response = await handleConfirmEmailGet(
			new Request(`${BASE}?token=confirm-token`),
		);
		const body = await response.text();

		expect(body).toContain(`<html lang="de">`);
		expect(body).toContain("Neue E-Mail-Adresse bestätigen");
		expect(body).toContain(`href="/de/"`);
	});

	it("confirms on POST using the query token", async () => {
		const response = await handleConfirmEmailPost(
			new Request(`${BASE}?token=confirm-token`, { method: "POST" }),
		);

		expect(mocks.confirmEmailChange).toHaveBeenCalledWith("confirm-token", {
			locale: "en",
			headers: expect.any(Headers),
		});
		expect(response.status).toBe(200);
		expect(await response.text()).toContain(
			"Your email address has been updated. You can close this page.",
		);
	});

	it("accepts the token from the form body", async () => {
		const response = await handleConfirmEmailPost(
			new Request(BASE, {
				method: "POST",
				headers: { "content-type": "application/x-www-form-urlencoded" },
				body: new URLSearchParams({ token: "body-token" }).toString(),
			}),
		);

		expect(mocks.confirmEmailChange).toHaveBeenCalledWith("body-token", {
			locale: "en",
			headers: expect.any(Headers),
		});
		expect(response.status).toBe(200);
	});

	it("maps taken addresses to 409 and invalid tokens to 400", async () => {
		mocks.confirmEmailChange.mockResolvedValueOnce("email_taken");
		const taken = await handleConfirmEmailPost(
			new Request(`${BASE}?token=x`, { method: "POST" }),
		);
		expect(taken.status).toBe(409);
		expect(await taken.text()).toContain(
			"That email address is already in use.",
		);

		mocks.confirmEmailChange.mockResolvedValueOnce("invalid");
		const invalid = await handleConfirmEmailPost(
			new Request(`${BASE}?token=x`, { method: "POST" }),
		);
		expect(invalid.status).toBe(400);
	});

	it("limits POST by a generous global bucket, token hash, and known IP", async () => {
		await handleConfirmEmailPost(
			new Request(`${BASE}?token=secret-token`, { method: "POST" }),
		);

		expect(mocks.assertRateLimit).toHaveBeenCalledWith(
			"confirm-email:global",
			900,
			600,
			"Too many requests. Try again later.",
		);
		expect(mocks.assertRateLimit).toHaveBeenCalledWith(
			`confirm-email-token:${sha256("secret-token")}`,
			900,
			10,
			"Too many requests. Try again later.",
		);
		expect(mocks.assertRateLimit).toHaveBeenCalledWith(
			"confirm-email-ip:203.0.113.5",
			900,
			30,
			"Too many requests. Try again later.",
		);
		const keys = mocks.assertRateLimit.mock.calls.map(([key]) => String(key));
		expect(keys.join(" ")).not.toContain("secret-token");
	});

	it("does not force a shared IP bucket when the client IP is unknown", async () => {
		mocks.ip = "unknown";

		await handleConfirmEmailPost(
			new Request(`${BASE}?token=secret-token`, { method: "POST" }),
		);

		const keys = mocks.assertRateLimit.mock.calls.map(([key]) => String(key));
		expect(keys).toEqual([
			"confirm-email:global",
			`confirm-email-token:${sha256("secret-token")}`,
		]);
	});

	it("returns a 429 page when a POST limit bucket is reached", async () => {
		mocks.assertRateLimit.mockImplementation(async (key: string) => {
			if (key.startsWith("confirm-email-ip:")) {
				throw new AppError(
					"Too many requests. Try again later.",
					"TOO_MANY_REQUESTS",
				);
			}
		});

		const response = await handleConfirmEmailPost(
			new Request(`${BASE}?token=x`, { method: "POST" }),
		);

		expect(response.status).toBe(429);
		expect(mocks.assertRateLimit).toHaveBeenCalledWith(
			"confirm-email-ip:203.0.113.5",
			expect.any(Number),
			expect.any(Number),
			"Too many requests. Try again later.",
		);
		expect(mocks.confirmEmailChange).not.toHaveBeenCalled();
	});
});
