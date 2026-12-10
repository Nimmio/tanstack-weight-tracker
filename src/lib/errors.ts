/** An error whose message is safe to show to the user. */
export class AppError extends Error {
	constructor(
		message: string,
		readonly code:
			| "NOT_FOUND"
			| "CONFLICT"
			| "UNAUTHORIZED"
			| "INVALID"
			| "TOO_MANY_REQUESTS",
	) {
		super(message);
		this.name = "AppError";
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
