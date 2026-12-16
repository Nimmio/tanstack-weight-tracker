import { afterEach, describe, expect, it, vi } from "vitest";
import { isEmailConfigured, sendEmail } from "./email";

vi.mock("#/env", () => ({
	env: { EMAIL_DEBUG_LOG: false },
}));

describe("email delivery", () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
	});

	it("reports that no provider is configured", () => {
		expect(isEmailConfigured()).toBe(false);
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
	});

	it("does not claim delivery in production without a provider", async () => {
		vi.stubEnv("NODE_ENV", "production");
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
