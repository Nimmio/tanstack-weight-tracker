/** Machine-readable error codes whose messages are safe to show to users. */
export type AppErrorCode =
	| "NOT_FOUND"
	| "CONFLICT"
	| "UNAUTHORIZED"
	| "INVALID"
	| "BAD_REQUEST"
	| "TOO_MANY_REQUESTS";

/** An error whose message is safe to show to the user. */
export class AppError extends Error {
	constructor(
		message: string,
		readonly code: AppErrorCode,
	) {
		super(message);
		this.name = "AppError";
	}
}

/**
 * Maps an application error code to the HTTP status used by API routes.
 *
 * @param code - Safe application error code.
 * @returns The matching HTTP status.
 */
export function httpStatusForErrorCode(code: AppErrorCode): number {
	switch (code) {
		case "UNAUTHORIZED":
			return 401;
		case "NOT_FOUND":
			return 404;
		case "CONFLICT":
			return 409;
		case "TOO_MANY_REQUESTS":
			return 429;
		default:
			return 400;
	}
}

/**
 * Checks an error after it crosses the server-function boundary, where the
 * original class identity is lost but `name` and own properties survive.
 *
 * @param error - Any caught value.
 * @returns True when the value is an {@link AppError}.
 */
export function isAppError(error: unknown): error is AppError {
	return (
		error instanceof AppError ||
		(error instanceof Error && error.name === "AppError" && "code" in error)
	);
}
