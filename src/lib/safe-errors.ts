import { createMiddleware } from "@tanstack/react-start";
import type { WeightUnit } from "#/features/settings/schemas";
import { m } from "#/paraglide/messages";
import { isAppError } from "./errors";
import { logError } from "./logging";
import type { UploadError } from "./upload";
import { localizeKnownMessage } from "./validation";

/**
 * Server-function middleware that logs unexpected errors and sends only a
 * generic message to the client. App errors are safe and pass through.
 */
export const safeErrors = createMiddleware({ type: "function" }).server(
	async ({ next }) => {
		try {
			return await next();
		} catch (error) {
			if (isAppError(error)) throw error;
			logError("[server-fn]", error);
			// Replaced so server details never leak. This text is only a last
			// resort: server-function URLs carry no locale prefix, so the client
			// shows its own localized fallback instead.
			throw new Error(m.error_generic());
		}
	},
);

/** Messages browsers use when `fetch` cannot reach the server. */
const NETWORK_ERROR = /Failed to fetch|NetworkError|Load failed/;

/**
 * Checks for an upload that never reached the storage. Compares the name, like
 * `isAppError`, so the upload code is not loaded here.
 *
 * @param error - Any caught error.
 * @returns True when the connection failed or the upload took too long.
 */
function isLostUpload(error: unknown): error is UploadError {
	return (
		error instanceof Error &&
		error.name === "UploadError" &&
		"reason" in error &&
		error.reason !== "rejected"
	);
}

/**
 * Explains a caught error in the app language, only when its cause is known and
 * safe to show. Raw server text is never returned.
 *
 * @param error - Any caught error.
 * @param unit - User's display unit for weight bounds.
 * @returns The localized reason, or null when the error is unknown.
 */
export function safeErrorReason(
	error: unknown,
	unit?: WeightUnit,
): string | null {
	if (
		isLostUpload(error) ||
		(error instanceof TypeError && NETWORK_ERROR.test(error.message))
	) {
		return m.auth_error_network();
	}
	if (!isAppError(error)) return null;
	if (error.code === "TOO_MANY_REQUESTS") {
		return m.auth_error_too_many_requests();
	}
	return localizeKnownMessage(error.message, unit);
}

/**
 * Maps a caught error to a localized message safe to show in the UI.
 *
 * @param error - Any caught error.
 * @param fallback - Localized message used for unknown or unsafe errors.
 * @param unit - User's display unit for weight bounds.
 * @returns A user-facing localized error message.
 */
export function toSafeErrorMessage(
	error: unknown,
	fallback: string,
	unit?: WeightUnit,
): string {
	return safeErrorReason(error, unit) ?? fallback;
}
