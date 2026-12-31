import { createMiddleware } from "@tanstack/react-start";
import { m } from "#/paraglide/messages";
import { isAppError } from "./errors";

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
			console.error("[server-fn]", error);
			// Localized here so the client shows a translated generic error
			// without leaking server details.
			throw new Error(m.error_generic());
		}
	},
);
