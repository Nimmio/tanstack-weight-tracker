// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDatabase } from "#/test/db";

const mocks = vi.hoisted(() => ({
	env: {
		NODE_ENV: "production" as string | undefined,
		BETTER_AUTH_URL: "http://localhost:3000",
		BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-better-auth",
		ALLOW_SIGNUP: true,
		REQUIRE_EMAIL_VERIFICATION: false,
		EMAIL_ENABLED: false,
		EMAIL_DEBUG_LOG: false,
		DISABLE_PWNED_CHECK: true,
		TRUSTED_PROXY_HEADER: undefined as string | undefined,
		TRUSTED_ORIGINS: undefined as string | undefined,
		SMTP_URL: undefined as string | undefined,
		EMAIL_FROM: undefined as string | undefined,
	},
}));

vi.mock("#/env", () => ({ env: mocks.env }));
// No request to HaveIBeenPwned from tests.
vi.mock("better-auth/plugins", async (importOriginal) => ({
	...(await importOriginal<typeof import("better-auth/plugins")>()),
	isPasswordCompromised: async (password: string) =>
		password === "leaked-password-123",
}));

import { prisma } from "#/db";
import { auth } from "./auth";

async function signIn(email: string) {
	const response = await auth.handler(
		new Request("http://localhost:3000/api/auth/sign-in/email", {
			method: "POST",
			headers: {
				"content-type": "application/json",
				origin: "http://localhost:3000",
			},
			body: JSON.stringify({ email, password: "wrong-password" }),
		}),
	);
	return response.status;
}

describe("auth rate limiting without a trusted proxy", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("throttles per account instead of one shared unknown-IP bucket", async () => {
		for (let attempt = 0; attempt < 5; attempt += 1) {
			expect(await signIn("victim@example.com")).not.toBe(429);
		}
		expect(await signIn("victim@example.com")).toBe(429);

		// A different account must not be blocked by the victim's bucket, and no
		// shared no-trusted-ip bucket may be created.
		expect(await signIn("other@example.com")).not.toBe(429);
		const keys = await prisma.rateLimit.findMany({ select: { key: true } });
		expect(keys.some((row) => row.key.includes("no-trusted-ip"))).toBe(false);
		expect(
			keys.some((row) => row.key === "sign-in-email:victim@example.com"),
		).toBe(true);
	});
});

describe("compromised password check", () => {
	beforeEach(async () => {
		await resetDatabase();
		mocks.env.DISABLE_PWNED_CHECK = false;
		return () => {
			mocks.env.DISABLE_PWNED_CHECK = true;
		};
	});

	it.each([
		["/sign-up/email", { name: "A", email: "a@example.com" }, "password"],
		["/reset-password", { token: "unknown" }, "newPassword"],
	])("rejects a leaked password on %s", async (path, rest, field) => {
		const response = await auth.handler(
			new Request(`http://localhost:3000/api/auth${path}`, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					origin: "http://localhost:3000",
				},
				body: JSON.stringify({ ...rest, [field]: "leaked-password-123" }),
			}),
		);

		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({
			code: "PASSWORD_COMPROMISED",
		});
	});
});
