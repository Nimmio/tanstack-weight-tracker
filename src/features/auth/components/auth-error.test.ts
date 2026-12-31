import { describe, expect, it } from "vitest";
import {
	isInvalidResetToken,
	isRateLimitError,
	mapLoginError,
} from "./auth-error";

describe("auth-error helpers", () => {
	it("maps known sign-in error codes to localized messages", () => {
		expect(mapLoginError({ code: "INVALID_EMAIL_OR_PASSWORD" })).toBe(
			"Invalid email or password",
		);
		expect(mapLoginError({ code: "EMAIL_NOT_VERIFIED" })).toBe(
			"Please verify your email address before signing in.",
		);
		expect(mapLoginError({ code: "TOO_MANY_REQUESTS" })).toBe(
			"Too many attempts. Please try again later.",
		);
		expect(mapLoginError({ code: "PASSWORD_COMPROMISED" })).toBe(
			"The password you entered has been compromised. Please choose a different password.",
		);
	});

	it("falls back to a generic message for unknown errors", () => {
		expect(mapLoginError({ message: "Bad credentials" })).toBe(
			"Unable to sign in",
		);
		expect(mapLoginError({ status: 429 })).toBe(
			"Too many attempts. Please try again later.",
		);
		expect(mapLoginError(null)).toBe("Unable to sign in");
	});

	it("detects rate limiting and invalid reset tokens", () => {
		expect(isRateLimitError({ status: 429 })).toBe(true);
		expect(isRateLimitError({ code: "TOO_MANY_REQUESTS" })).toBe(true);
		expect(isRateLimitError({ status: 400 })).toBe(false);
		expect(isInvalidResetToken({ code: "INVALID_TOKEN" })).toBe(true);
		expect(isInvalidResetToken({ code: "TOKEN_EXPIRED" })).toBe(true);
		expect(isInvalidResetToken({ code: "SOMETHING_ELSE" })).toBe(false);
	});
});
