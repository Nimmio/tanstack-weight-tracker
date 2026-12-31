// @vitest-environment node
import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createSignedToken, verifySignedToken } from "./signed-token";

const mocks = vi.hoisted(() => ({
	env: { BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-hmac" },
}));

vi.mock("#/env", () => ({ env: mocks.env }));

describe("signed tokens", () => {
	it("round-trips a subject for its purpose", () => {
		const token = createSignedToken("reminder-unsubscribe", "user-123");

		expect(verifySignedToken("reminder-unsubscribe", token)).toBe("user-123");
	});

	it("stays compatible with the existing `<encoded>.<hmac>` format", () => {
		const userId = "user-legacy";
		const encoded = Buffer.from(userId, "utf8").toString("base64url");
		const signature = createHmac("sha256", mocks.env.BETTER_AUTH_SECRET)
			.update(`weekly-summary-unsubscribe:${userId}`)
			.digest("base64url");

		expect(
			verifySignedToken(
				"weekly-summary-unsubscribe",
				`${encoded}.${signature}`,
			),
		).toBe(userId);
	});

	it("rejects a token issued for another purpose", () => {
		const token = createSignedToken("reminder-unsubscribe", "user-123");

		expect(verifySignedToken("weekly-summary-unsubscribe", token)).toBeNull();
	});

	it("rejects tampered, malformed, or empty tokens", () => {
		const token = createSignedToken("reminder-unsubscribe", "user-123");
		const signature = token.slice(token.lastIndexOf(".") + 1);
		const otherSubject = Buffer.from("user-456", "utf8").toString("base64url");

		expect(verifySignedToken("reminder-unsubscribe", `${token}x`)).toBeNull();
		expect(
			verifySignedToken("reminder-unsubscribe", `${otherSubject}.${signature}`),
		).toBeNull();
		expect(verifySignedToken("reminder-unsubscribe", "not-a-token")).toBeNull();
		expect(verifySignedToken("reminder-unsubscribe", ".")).toBeNull();
	});
});
