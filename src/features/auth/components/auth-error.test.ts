import { describe, expect, it } from "vitest";
import {
	isInvalidResetToken,
	isRateLimitError,
	mapLoginError,
	mapSignupError,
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

	it("maps known sign-up error codes to localized messages", () => {
		expect(mapSignupError({ code: "USER_ALREADY_EXISTS" })).toBe(
			"That email is already in use.",
		);
		expect(
			mapSignupError({ code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" }),
		).toBe("That email is already in use.");
		expect(mapSignupError({ code: "INVALID_EMAIL" })).toBe(
			"Enter a valid email",
		);
		expect(mapSignupError({ code: "PASSWORD_TOO_SHORT" })).toBe(
			"Use at least 8 characters",
		);
		expect(mapSignupError({ code: "PASSWORD_TOO_LONG" })).toBe(
			"Use at most 128 characters",
		);
		expect(mapSignupError({ code: "PASSWORD_COMPROMISED" })).toBe(
			"The password you entered has been compromised. Please choose a different password.",
		);
		expect(mapSignupError({ code: "TOO_MANY_REQUESTS" })).toBe(
			"Too many attempts. Please try again later.",
		);
	});

	it("falls back to a generic message for unknown sign-up errors", () => {
		expect(
			mapSignupError({ code: "SOMETHING_ELSE", message: "Raw server text" }),
		).toBe("Unable to create account");
		expect(mapSignupError({ status: 429 })).toBe(
			"Too many attempts. Please try again later.",
		);
		expect(mapSignupError(null)).toBe("Unable to create account");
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
