import { m } from "#/paraglide/messages";

/** Shape of a Better Auth client error returned by `authClient` calls. */
export type AuthClientError = {
	code?: string | null;
	status?: number;
	message?: string;
};

/**
 * Maps a sign-in error to a localized message. Better Auth error codes are
 * translated so raw English server text never reaches the user.
 *
 * @param error - The error returned by `signIn.email`.
 * @returns A localized, user-safe error message.
 */
export function mapLoginError(
	error: AuthClientError | null | undefined,
): string {
	if (!error) {
		return m.unable_sign_in();
	}
	switch (error.code) {
		case "INVALID_EMAIL_OR_PASSWORD":
		case "INVALID_PASSWORD":
		case "USER_NOT_FOUND":
			return m.auth_error_invalid_credentials();
		case "EMAIL_NOT_VERIFIED":
			return m.auth_error_email_not_verified();
		case "TOO_MANY_REQUESTS":
			return m.auth_error_too_many_requests();
		case "PASSWORD_COMPROMISED":
			return m.password_compromised();
		default:
			break;
	}
	if (error.status === 429) {
		return m.auth_error_too_many_requests();
	}
	return m.unable_sign_in();
}

/**
 * Maps a sign-up error to a localized message. Better Auth error codes are
 * translated so raw English server text never reaches the user. Duplicate
 * emails only surface as an error when the server is not returning its generic
 * duplicate response, so this keeps the existing enumeration behavior.
 *
 * @param error - The error returned by `signUp.email`.
 * @returns A localized, user-safe error message.
 */
export function mapSignupError(
	error: AuthClientError | null | undefined,
): string {
	if (!error) {
		return m.unable_create_account();
	}
	switch (error.code) {
		case "USER_ALREADY_EXISTS":
		case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
			return m.email_already_in_use();
		case "INVALID_EMAIL":
			return m.email_invalid();
		case "PASSWORD_TOO_SHORT":
			return m.password_min();
		case "PASSWORD_TOO_LONG":
			return m.password_too_long();
		case "PASSWORD_COMPROMISED":
			return m.password_compromised();
		case "TOO_MANY_REQUESTS":
			return m.auth_error_too_many_requests();
		case "EMAIL_PASSWORD_SIGN_UP_DISABLED":
			return m.signup_disabled_description();
		default:
			break;
	}
	if (error.status === 429) {
		return m.auth_error_too_many_requests();
	}
	return m.unable_create_account();
}

/**
 * Checks whether a Better Auth error represents rate limiting.
 *
 * @param error - The error returned by an auth call.
 * @returns True for HTTP 429 or the rate-limit error code.
 */
export function isRateLimitError(
	error: AuthClientError | null | undefined,
): boolean {
	return error?.status === 429 || error?.code === "TOO_MANY_REQUESTS";
}

/**
 * Checks whether a reset-password error means the token is invalid or expired.
 *
 * @param error - The error returned by `resetPassword`.
 * @returns True when the reset link cannot be used anymore.
 */
export function isInvalidResetToken(
	error: AuthClientError | null | undefined,
): boolean {
	return error?.code === "INVALID_TOKEN" || error?.code === "TOKEN_EXPIRED";
}
