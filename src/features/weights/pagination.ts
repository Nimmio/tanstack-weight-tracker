import { isValidIsoDate } from "#/lib/dates";

/** Plain `YYYY-MM-DD` date and entry ID identifying a page boundary. */
export type WeightCursor = {
	date: string;
	id: string;
};

const MAX_CURSOR_TOKEN_LENGTH = 512;
const CURSOR_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

/**
 * Encodes a `(date, id)` cursor as an opaque base64url JSON token.
 *
 * @param cursor - The last row of a page.
 * @returns An opaque cursor string safe to send to clients.
 */
export function encodeWeightCursor(cursor: WeightCursor): string {
	const json = JSON.stringify({ date: cursor.date, id: cursor.id });
	return btoa(json).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Decodes and validates an opaque pagination cursor. Anything malformed,
 * truncated, or with an out-of-range field is rejected rather than trusted so
 * a bad client value becomes a clean error instead of a database query.
 *
 * @param token - The cursor string received from the client.
 * @returns The cursor, or null when the token is malformed.
 */
export function decodeWeightCursor(token: string): WeightCursor | null {
	if (
		token.length === 0 ||
		token.length > MAX_CURSOR_TOKEN_LENGTH ||
		!BASE64URL_PATTERN.test(token)
	) {
		return null;
	}

	const normalized = token.replace(/-/g, "+").replace(/_/g, "/");
	const padding = "=".repeat((4 - (normalized.length % 4)) % 4);

	let parsed: unknown;
	try {
		parsed = JSON.parse(atob(normalized + padding));
	} catch {
		return null;
	}

	if (typeof parsed !== "object" || parsed === null) return null;
	const record = parsed as Record<string, unknown>;
	if (typeof record.date !== "string" || typeof record.id !== "string") {
		return null;
	}
	if (!isValidIsoDate(record.date) || !CURSOR_ID_PATTERN.test(record.id)) {
		return null;
	}

	return { date: record.date, id: record.id };
}
