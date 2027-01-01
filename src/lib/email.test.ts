import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	EmailDeliveryError,
	emailLocaleFromHeaders,
	emailLocaleFromRequest,
	isEmailConfigured,
	sendEmail,
} from "./email";

const mocks = vi.hoisted(() => ({
	createTransport: vi.fn(),
	sendMail: vi.fn(),
	env: {
		NODE_ENV: "test" as string | undefined,
		EMAIL_DEBUG_LOG: false,
		EMAIL_ENABLED: true as boolean,
		SMTP_URL: undefined as string | undefined,
		EMAIL_FROM: undefined as string | undefined,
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

describe("email delivery", () => {
	beforeEach(() => {
		mocks.createTransport.mockReset();
		mocks.sendMail.mockReset();
		mocks.createTransport.mockReturnValue({ sendMail: mocks.sendMail });
		mocks.sendMail.mockResolvedValue({ messageId: "test-id" });
		mocks.env.NODE_ENV = "test";
		mocks.env.EMAIL_DEBUG_LOG = false;
		mocks.env.EMAIL_ENABLED = true;
		mocks.env.SMTP_URL = undefined;
		mocks.env.EMAIL_FROM = undefined;
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
	});

	it("reports that no provider is configured", () => {
		expect(isEmailConfigured()).toBe(false);
	});

	it("reports that a provider is configured when enabled and SMTP settings exist", () => {
		mocks.env.SMTP_URL = "smtp://localhost:1025";
		mocks.env.EMAIL_FROM = "noreply@example.com";

		expect(isEmailConfigured()).toBe(true);
	});

	it("stays disabled when EMAIL_ENABLED is false even with SMTP settings", () => {
		mocks.env.EMAIL_ENABLED = false;
		mocks.env.SMTP_URL = "smtp://localhost:1025";
		mocks.env.EMAIL_FROM = "noreply@example.com";

		expect(isEmailConfigured()).toBe(false);
	});

	it("sends through the configured SMTP transport", async () => {
		mocks.env.SMTP_URL = "smtp://user:pass@localhost:1026";
		mocks.env.EMAIL_FROM = "Weight Tracker <noreply@example.com>";

		await sendEmail({
			to: "ada@example.com",
			subject: "Reset your Weight Tracker password",
			text: "Choose a new password: https://example.com/reset-password?token=secret-token",
		});

		expect(mocks.createTransport).toHaveBeenCalledWith(
			"smtp://user:pass@localhost:1026",
		);
		expect(mocks.sendMail).toHaveBeenCalledWith({
			from: "Weight Tracker <noreply@example.com>",
			to: "ada@example.com",
			subject: "Reset your Weight Tracker password",
			text: "Choose a new password: https://example.com/reset-password?token=secret-token",
		});
	});

	it("reuses the transport for later messages", async () => {
		mocks.env.SMTP_URL = "smtp://localhost:1027";
		mocks.env.EMAIL_FROM = "noreply@example.com";

		await sendEmail({ to: "a@example.com", subject: "One", text: "Body" });
		await sendEmail({ to: "b@example.com", subject: "Two", text: "Body" });

		expect(mocks.createTransport).toHaveBeenCalledOnce();
		expect(mocks.sendMail).toHaveBeenCalledTimes(2);
	});

	it("throws a typed error without logging the body when delivery fails", async () => {
		mocks.env.SMTP_URL = "smtp://localhost:1028";
		mocks.env.EMAIL_FROM = "noreply@example.com";
		mocks.sendMail.mockRejectedValue(
			Object.assign(new Error("token=secret-token rejected"), {
				code: "EENVELOPE",
			}),
		);
		const info = vi.spyOn(console, "info").mockImplementation(() => {});
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const log = vi.spyOn(console, "log").mockImplementation(() => {});

		await expect(
			sendEmail({
				to: "ada@example.com",
				subject: "Reset your Weight Tracker password",
				text: "Choose a new password: https://example.com/reset-password?token=secret-token",
			}),
		).rejects.toBeInstanceOf(EmailDeliveryError);

		for (const spy of [info, error, warn, log]) {
			for (const call of spy.mock.calls) {
				expect(JSON.stringify(call)).not.toContain("secret-token");
				expect(JSON.stringify(call)).not.toContain("reset-password");
			}
		}
	});

	it("does not include the message body in the delivery error", async () => {
		mocks.env.SMTP_URL = "smtp://localhost:1029";
		mocks.env.EMAIL_FROM = "noreply@example.com";
		mocks.sendMail.mockRejectedValue(
			new Error("https://example.com/reset-password?token=secret-token"),
		);

		const error = await sendEmail({
			to: "ada@example.com",
			subject: "Reset your Weight Tracker password",
			text: "Choose a new password: https://example.com/reset-password?token=secret-token",
		}).catch((caught: unknown) => caught);

		expect(error).toBeInstanceOf(EmailDeliveryError);
		expect(String(error)).not.toContain("secret-token");
		expect(JSON.stringify(error)).not.toContain("secret-token");
	});

	it("logs a redacted hint outside production without token URLs", async () => {
		const info = vi.spyOn(console, "info").mockImplementation(() => {});
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const tokenUrl =
			"https://weight-tracker.example.com/reset-password?token=secret-token";

		await sendEmail({
			to: "ada@example.com",
			subject: "Reset your Weight Tracker password",
			text: `Choose a new password: ${tokenUrl}`,
		});

		expect(error).not.toHaveBeenCalled();
		expect(info).toHaveBeenCalledOnce();
		const logged = String(info.mock.calls[0]?.[0]);
		expect(logged).toContain("ada@example.com");
		expect(logged).not.toContain(tokenUrl);
		expect(logged).not.toContain("secret-token");
		expect(mocks.sendMail).not.toHaveBeenCalled();
	});

	it("derives the email locale from cookie, referer, or Accept-Language", () => {
		expect(
			emailLocaleFromHeaders(
				new Headers({ cookie: "theme=dark; PARAGLIDE_LOCALE=de" }),
			),
		).toBe("de");
		expect(
			emailLocaleFromHeaders(
				new Headers({ referer: "https://tracker.example/de/settings" }),
			),
		).toBe("de");
		expect(
			emailLocaleFromHeaders(
				new Headers({ "accept-language": "de-DE,de;q=0.9" }),
			),
		).toBe("de");
		expect(
			emailLocaleFromHeaders(new Headers({ "accept-language": "en-GB" })),
		).toBe("en");
		expect(emailLocaleFromHeaders()).toBe("en");
		expect(
			emailLocaleFromHeaders(
				new Headers({
					cookie: "PARAGLIDE_LOCALE=fr",
					"accept-language": "de-DE",
				}),
			),
		).toBe("de");
		expect(
			emailLocaleFromHeaders(
				new Headers({
					cookie: "PARAGLIDE_LOCALE=en",
					"accept-language": "de-DE",
				}),
			),
		).toBe("en");
		expect(
			emailLocaleFromRequest(
				new Request("https://tracker.example/de/forgot-password"),
			),
		).toBe("de");
		expect(emailLocaleFromRequest()).toBe("en");
	});

	it("sends optional headers such as List-Unsubscribe", async () => {
		mocks.env.SMTP_URL = "smtp://localhost:1025";
		mocks.env.EMAIL_FROM = "noreply@example.com";

		await sendEmail({
			to: "ada@example.com",
			subject: "Hello",
			text: "Body",
			headers: { "List-Unsubscribe": "<https://example.com/unsub>" },
		});

		expect(mocks.sendMail).toHaveBeenCalledWith({
			from: "noreply@example.com",
			to: "ada@example.com",
			subject: "Hello",
			text: "Body",
			headers: { "List-Unsubscribe": "<https://example.com/unsub>" },
		});
	});

	it("does not claim delivery in production without a provider", async () => {
		mocks.env.NODE_ENV = "production";
		const info = vi.spyOn(console, "info").mockImplementation(() => {});
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const tokenUrl =
			"https://weight-tracker.example.com/reset-password?token=secret-token";

		await sendEmail({
			to: "ada@example.com",
			subject: "Reset your Weight Tracker password",
			text: `Choose a new password: ${tokenUrl}`,
		});

		expect(info).not.toHaveBeenCalled();
		expect(error).toHaveBeenCalledOnce();
		const logged = String(error.mock.calls[0]?.[0]);
		expect(logged).toContain("message was not sent");
		expect(logged).not.toContain(tokenUrl);
		expect(logged).not.toContain("secret-token");
	});
});
