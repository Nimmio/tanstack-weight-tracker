import { createMiddleware } from "@tanstack/react-start";
import { m } from "#/paraglide/messages";
import { isAppError } from "./errors";
import { logError } from "./logging";
import { localizeValidationMessage } from "./validation";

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
			// Localized here so the client shows a translated generic error
			// without leaking server details.
			throw new Error(m.error_generic());
		}
	},
);

/**
 * Maps a caught server-function error to a localized message safe to show in
 * the UI. Mirrors the server middleware: only AppError messages are trusted to
 * cross the boundary, and known validation messages are translated. Anything
 * else uses the caller's localized fallback so raw server text never reaches
 * a toast.
 *
 * @param error - Any caught error.
 * @param fallback - Localized message used for unknown or unsafe errors.
 * @returns A user-facing localized error message.
 */
export function toSafeErrorMessage(error: unknown, fallback: string): string {
	if (!isAppError(error)) {
		return fallback;
	}
	return localizeValidationMessage(error.message);
}
