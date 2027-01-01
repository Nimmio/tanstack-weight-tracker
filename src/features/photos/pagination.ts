import { AppError } from "#/lib/errors";

/** Default number of photos returned by one page request. */
export const PHOTO_PAGE_DEFAULT_LIMIT = 24;
/** Maximum number of photos accepted per page request. */
export const PHOTO_PAGE_MAX_LIMIT = 60;

/** Keyset position in the descending (takenOn, createdAt, id) photo order. */
export type PhotoPageCursor = {
	takenOn: string;
	createdAt: string;
	id: string;
};

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/**
 * Encodes UTF-8 text as unpadded base64url, browser and Node compatible.
 *
 * @param value - Plain text to encode.
 * @returns The base64url representation.
 */
function toBase64Url(value: string): string {
	const bytes = new TextEncoder().encode(value);
	let binary = "";
	for (const byte of bytes) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary)
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");
}

/**
 * Decodes unpadded base64url back to UTF-8 text.
 *
 * @param value - Base64url text.
 * @returns The decoded text.
 */
function fromBase64Url(value: string): string {
	const padded = value
		.replace(/-/g, "+")
		.replace(/_/g, "/")
		.padEnd(Math.ceil(value.length / 4) * 4, "=");
	const binary = atob(padded);
	const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
	return new TextDecoder().decode(bytes);
}

/**
 * Validates a calendar date string in `YYYY-MM-DD` form.
 *
 * @param value - Candidate date.
 * @returns True when the string is a real ISO calendar date.
 */
function isIsoDate(value: string): boolean {
	if (!ISO_DATE_PATTERN.test(value)) return false;
	const parsed = new Date(`${value}T00:00:00.000Z`);
	return (
		!Number.isNaN(parsed.getTime()) &&
		parsed.toISOString().slice(0, 10) === value
	);
}

/**
 * Serializes a page position into an opaque base64url cursor token.
 *
 * @param cursor - Last item's takenOn date, createdAt timestamp, and id.
 * @returns The opaque cursor token.
 */
export function encodePhotoCursor(cursor: PhotoPageCursor): string {
	return toBase64Url(
		JSON.stringify({
			takenOn: cursor.takenOn,
			createdAt: cursor.createdAt,
			id: cursor.id,
		}),
	);
}

/**
 * Parses an opaque cursor token. Any malformed, tampered, or incomplete token
 * is rejected as a bad request instead of silently restarting pagination.
 *
 * @param token - Cursor token produced by {@link encodePhotoCursor}.
 * @returns The validated cursor position.
 * @throws {AppError} With code `BAD_REQUEST` when the token is invalid.
 */
export function decodePhotoCursor(token: string): PhotoPageCursor {
	// Bound the input before decoding so oversized tokens cannot be parsed.
	if (typeof token !== "string" || token.length === 0 || token.length > 1024) {
		throw new AppError("Invalid cursor", "BAD_REQUEST");
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(fromBase64Url(token));
	} catch {
		throw new AppError("Invalid cursor", "BAD_REQUEST");
	}
	if (typeof parsed !== "object" || parsed === null) {
		throw new AppError("Invalid cursor", "BAD_REQUEST");
	}
	const record = parsed as Record<string, unknown>;
	const { takenOn, createdAt, id } = record;
	if (
		typeof takenOn !== "string" ||
		!isIsoDate(takenOn) ||
		typeof createdAt !== "string" ||
		!ISO_TIMESTAMP_PATTERN.test(createdAt) ||
		Number.isNaN(Date.parse(createdAt)) ||
		typeof id !== "string" ||
		id.length === 0 ||
		id.length > 64
	) {
		throw new AppError("Invalid cursor", "BAD_REQUEST");
	}
	return { takenOn, createdAt, id };
}
