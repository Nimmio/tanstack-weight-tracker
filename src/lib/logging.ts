const MAX_MESSAGE_LENGTH = 300;
const SAFE_NAME_PATTERN = /^[A-Za-z0-9_.$-]{1,80}$/;
const SAFE_CODE_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/;

/** Fields extracted from an unknown caught value for structured logging. */
type SafeErrorFields = {
	name: string;
	code?: string;
	message: string;
};

/**
 * Reads a string property from an object-like error without trusting its
 * prototype or shape.
 *
 * @param value - Caught value.
 * @param key - Property to read.
 * @returns The string value, or undefined.
 */
function readString(value: unknown, key: string): string | undefined {
	if (typeof value !== "object" || value === null) return undefined;
	const field = (value as Record<string, unknown>)[key];
	return typeof field === "string" ? field : undefined;
}

/**
 * Sanitizes a single-line log message.
 *
 * Prisma validation errors append the full query arguments (including user
 * input and query parameters) on later lines, so only the first line is kept.
 * Any query string on that line is redacted as well.
 *
 * @param message - Raw error message.
 * @returns A bounded, safe log message.
 */
function sanitizeMessage(message: string): string {
	const firstLine = message.split(/\r?\n/, 1)[0] ?? "";
	return firstLine
		.replace(/\?[^\s"'`]+/g, "?[redacted]")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, MAX_MESSAGE_LENGTH);
}

/**
 * Extracts only the safe, low-cardinality fields of an unknown error.
 *
 * Stack traces, Prisma `meta`/query objects, causes, and arbitrary enumerable
 * properties are deliberately dropped so PII and query parameters never reach
 * the logs.
 *
 * @param error - Caught value.
 * @returns Sanitized name, optional code, and message.
 */
function extractErrorFields(error: unknown): SafeErrorFields {
	const rawName =
		readString(error, "name") ??
		(error instanceof Error ? error.name : undefined) ??
		"Error";
	const name = SAFE_NAME_PATTERN.test(rawName) ? rawName : "Error";

	let code: string | undefined;
	if (typeof error === "object" && error !== null && "code" in error) {
		const rawCode = (error as Record<string, unknown>).code;
		if (
			(typeof rawCode === "string" || typeof rawCode === "number") &&
			SAFE_CODE_PATTERN.test(String(rawCode))
		) {
			code = String(rawCode);
		}
	}

	const rawMessage =
		readString(error, "message") ?? (typeof error === "string" ? error : "");
	const message = sanitizeMessage(rawMessage);

	return code === undefined ? { name, message } : { name, code, message };
}

/**
 * Logs a caught error without leaking request payloads or database arguments.
 *
 * Use this instead of `console.error(label, error)` anywhere an arbitrary
 * error (especially Prisma errors) can occur. Only the error name, optional
 * code, and a sanitized first message line are written.
 *
 * @param label - Context prefix such as `[export] Failed to build export:`.
 * @param error - Caught error value.
 */
export function logError(label: string, error: unknown): void {
	const { name, code, message } = extractErrorFields(error);
	const codeSuffix = code ? ` (${code})` : "";
	const messageSuffix = message ? `: ${message}` : "";
	console.error(`${label} ${name}${codeSuffix}${messageSuffix}`);
}
