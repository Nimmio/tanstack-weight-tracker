// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auth } from "#/lib/auth";
import { createTestUser, resetDatabase } from "#/test/db";

const mocks = vi.hoisted(() => ({
	createTransport: vi.fn(),
	sendMail: vi.fn(),
	env: {
		BETTER_AUTH_URL: "http://localhost:3000",
		BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-better-auth",
		ALLOW_SIGNUP: true,
		REQUIRE_EMAIL_VERIFICATION: false,
		DISABLE_PWNED_CHECK: true,
		TRUSTED_PROXY_HEADER: undefined as string | undefined,
		TRUSTED_ORIGINS: undefined as string | undefined,
		EMAIL_ENABLED: true,
		EMAIL_DEBUG_LOG: false,
		SMTP_URL: "smtp://localhost:1030" as string | undefined,
		EMAIL_FROM: "Weight Tracker <noreply@example.com>" as string | undefined,
	},
}));

vi.mock("nodemailer", () => ({
	default: {
		createTransport: mocks.createTransport,
	},
}));

vi.mock("#/env", () => ({
	env: mocks.env,
}));

async function requestReset(email: string) {
	const response = await auth.handler(
		new Request("http://localhost:3000/api/auth/request-password-reset", {
			method: "POST",
			headers: {
				"content-type": "application/json",
				origin: "http://localhost:3000",
			},
			body: JSON.stringify({
				email,
				redirectTo: "http://localhost:3000/reset-password",
			}),
		}),
	);
	return { status: response.status, body: await response.json() };
}

describe("password reset email", () => {
	beforeEach(async () => {
		await resetDatabase();
		vi.clearAllMocks();
		mocks.env.SMTP_URL = "smtp://localhost:1030";
		mocks.env.EMAIL_FROM = "Weight Tracker <noreply@example.com>";
		mocks.createTransport.mockReturnValue({ sendMail: mocks.sendMail });
		mocks.sendMail.mockResolvedValue({ messageId: "reset-id" });
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("sends a reset link through the configured transport", async () => {
		const user = await createTestUser({ email: "ada@example.com" });

		const result = await requestReset(user.email);

		expect(result.status).toBe(200);
		await vi.waitFor(() => {
			expect(mocks.sendMail).toHaveBeenCalledOnce();
		});
		const mail = mocks.sendMail.mock.calls[0]?.[0] as {
			from: string;
			to: string;
			subject: string;
			text: string;
		};
		expect(mail.from).toBe("Weight Tracker <noreply@example.com>");
		expect(mail.to).toBe(user.email);
		expect(mail.subject).toContain("Reset");
		expect(mail.text).toContain("/reset-password/");
		expect(mail.text).toContain(
			encodeURIComponent("http://localhost:3000/reset-password"),
		);
	});

	it("localizes the reset email from the request language", async () => {
		const user = await createTestUser({ email: "de@example.com" });
		const response = await auth.handler(
			new Request("http://localhost:3000/api/auth/request-password-reset", {
				method: "POST",
				headers: {
					"content-type": "application/json",
					origin: "http://localhost:3000",
					"accept-language": "de-DE,de;q=0.9",
				},
				body: JSON.stringify({
					email: user.email,
					redirectTo: "http://localhost:3000/reset-password",
				}),
			}),
		);

		expect(response.status).toBe(200);
		await vi.waitFor(() => {
			expect(mocks.sendMail).toHaveBeenCalledOnce();
		});
		const mail = mocks.sendMail.mock.calls[0]?.[0] as {
			subject: string;
			text: string;
		};
		expect(mail.subject).toBe("Setze dein Gewichtstracker-Passwort zurück");
		expect(mail.text).toContain("Wähle ein neues Passwort:");
	});

	it("returns the same response for known and unknown addresses", async () => {
		const user = await createTestUser({ email: "known@example.com" });
		// A hanging mail server shows the request does not wait for delivery.
		mocks.sendMail.mockReturnValue(new Promise(() => {}));

		const known = await requestReset(user.email);
		const unknown = await requestReset("unknown@example.com");

		expect(known.status).toBe(200);
		expect(unknown).toEqual(known);
	});

	it("does not send when email is not configured", async () => {
		const user = await createTestUser({ email: "ada@example.com" });
		mocks.env.SMTP_URL = undefined;
		mocks.env.EMAIL_FROM = undefined;

		const result = await requestReset(user.email);

		expect(result.status).toBe(200);
		expect(mocks.sendMail).not.toHaveBeenCalled();
	});

	it("keeps the response and log free of token URLs when sending fails", async () => {
		const user = await createTestUser({ email: "ada@example.com" });
		mocks.sendMail.mockRejectedValue(
			new Error("reset-password?token=secret-token rejected"),
		);
		const error = vi.spyOn(console, "error").mockImplementation(() => {});

		const result = await requestReset(user.email);

		expect(result.status).toBe(200);
		await vi.waitFor(() => {
			expect(error).toHaveBeenCalled();
		});
		const logged = error.mock.calls.map((call) => String(call[0])).join(" ");
		expect(logged).toContain("Failed to send reset email");
		expect(logged).not.toContain("secret-token");
	});
});
