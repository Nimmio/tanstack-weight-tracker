import { createMiddleware } from "@tanstack/react-start";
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
			throw new Error("Something went wrong");
		}
	},
);
