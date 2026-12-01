/**
 * Extracts a human-readable message from a TanStack Form / Zod error.
 *
 * @param error - An error value from a field's metadata.
 * @returns The message, or undefined when there is no error.
 */
export function getFieldError(error: unknown): string | undefined {
	if (!error) {
		return undefined;
	}

	if (typeof error === "string") {
		return error;
	}

	if (typeof error === "object" && error !== null && "message" in error) {
		return String(error.message);
	}

	return undefined;
}
